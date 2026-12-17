"""Single local CPU E5 process with supervised startup and request deadlines."""

from collections.abc import Callable
from contextlib import suppress
from multiprocessing import get_context
from multiprocessing.connection import Connection
from threading import Lock
from time import perf_counter

from app.modules.embedding_model import CpuEncoder, validate_vector
from app.modules.export_retrieval import (
    MODEL,
    RetrievalCancelled,
    RetrievalDeadline,
    TokenLimit,
    not_cancelled,
    remaining,
)
from app.modules.ingestion import IngestionError
from app.modules.knowledge_embeddings import QueryTokenLimit, SearchQuery, query_vector
from app.modules.retrieval_evaluation import peak_rss_mib

OPERATOR_WARMUP_SECONDS = 90


def _serve(channel: Connection) -> None:
    with channel:
        try:
            encoder = CpuEncoder(MODEL)
            channel.send(("ready", encoder.runtime()))
            while True:
                text = channel.recv()
                if text is None:
                    return
                try:
                    vector = query_vector(SearchQuery(text=text), encoder)
                except QueryTokenLimit:
                    channel.send(("token_limit", None))
                    continue
                channel.send(("vector", (vector, peak_rss_mib())))
        except (EOFError, BrokenPipeError):
            return
        except Exception:  # noqa: BLE001
            # Never send request text, paths or exception details to the caller.
            with suppress(OSError):
                channel.send(("unavailable", None))


class CpuRetrievalWorker:
    """Operator-prewarmed worker for one local retrieval runner."""

    def __init__(self):
        self._context = get_context("spawn")
        self._slot = Lock()
        self._process = None
        self._channel = None
        self.runtime: dict[str, str] = {}
        self.load_ms = 0.0
        self.peak_mib: float | None = None

    def start(self) -> None:
        with self._slot:
            if self._process is not None:
                return
            started = perf_counter()
            self.runtime = {}
            parent, child = self._context.Pipe()
            process = self._context.Process(target=_serve, args=(child,), daemon=True)
            self._channel = parent
            try:
                try:
                    process.start()
                    self._process = process
                finally:
                    child.close()
                status, runtime = self._receive(
                    started + OPERATOR_WARMUP_SECONDS, not_cancelled
                )
                if status != "ready":
                    raise IngestionError(
                        "storage", "The local retrieval worker is unavailable."
                    )
                self.runtime = runtime
                self.load_ms = (perf_counter() - started) * 1000
            except RetrievalDeadline:
                self._stop()
                raise IngestionError(
                    "storage", "The local retrieval warm-up timed out."
                ) from None
            except (IngestionError, OSError, EOFError):
                self._stop()
                raise IngestionError(
                    "storage", "The local retrieval worker is unavailable."
                ) from None

    def _receive(self, deadline: float, cancelled: Callable[[], bool]):
        while not self._channel.poll(min(0.025, remaining(deadline, cancelled))):
            pass
        remaining(deadline, cancelled)
        return self._channel.recv()

    def vector(
        self, query: SearchQuery, deadline: float, cancelled: Callable[[], bool]
    ) -> list[float]:
        if not self._slot.acquire(blocking=False):
            raise IngestionError("storage", "The local retrieval worker is busy.")
        try:
            if self._channel is None:
                raise IngestionError(
                    "storage", "The local retrieval worker is unavailable."
                )
            remaining(deadline, cancelled)
            self._channel.send(query.text)
            status, payload = self._receive(deadline, cancelled)
            if status == "token_limit":
                raise TokenLimit()
            if status != "vector":
                raise IngestionError(
                    "storage", "The local retrieval worker is unavailable."
                )
            vector, self.peak_mib = payload
            validate_vector(vector, MODEL.dimension)
            return vector
        except (IngestionError, RetrievalCancelled, RetrievalDeadline):
            self._stop()
            raise
        except (EOFError, OSError):
            self._stop()
            raise IngestionError(
                "storage", "The local retrieval worker is unavailable."
            ) from None
        finally:
            self._slot.release()

    def _stop(self) -> None:
        if self._channel is not None:
            self._channel.close()
            self._channel = None
        if self._process is not None:
            if self._process.is_alive():
                self._process.kill()
            self._process.join(timeout=0.15)
            if not self._process.is_alive():
                self._process.close()
                self._process = None

    def close(self) -> None:
        with self._slot:
            self._stop()

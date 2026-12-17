"""Permission-gated HTTP and content-addressed Bronze knowledge storage."""

import json
import re
import time
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import urljoin
from uuid import UUID

import httpx

from app.modules.evidence_etl import sha
from app.modules.ingestion import (
    PIPELINE_VERSION,
    ArtifactStore,
    IngestionError,
    LocalRuns,
    canonical_json,
    now,
    revision_checkpoint,
)
from app.modules.knowledge_catalog import (
    LICENSE,
    REUSE_DECISION,
    Candidate,
    check_document,
)
from app.modules.world_bank import RETRYABLE, retry_delay

MAX_BYTES = 2 * 1024 * 1024
FORMATS = {"text/html", "application/xhtml+xml"}


def gate(runs: LocalRuns, item: Candidate, *uses: str):
    return check_document(item, runs.source(item.source), *uses)


@dataclass(frozen=True)
class Download:
    content: bytes
    final_url: str
    media_type: str
    retrieved_at: datetime
    requests: int


def download(
    client: httpx.Client, item: Candidate, recheck, *, sleep=time.sleep
) -> Download:
    recheck()
    url = item.request_url
    for attempt in range(4):
        recheck()
        try:
            with client.stream(
                "GET",
                url,
                follow_redirects=False,
                timeout=httpx.Timeout(12, connect=5),
                headers={
                    "Accept": "application/xhtml+xml",
                    "Accept-Language": "eng",
                    "Accept-Encoding": "identity",
                },
            ) as response:
                if response.status_code in (301, 302, 303, 307, 308):
                    target = urljoin(url, response.headers.get("location", ""))
                    # CELLAR can return the historical HTTP identifier. Use only its
                    # exact, separately pinned HTTPS manifestation.
                    if target == item.content_url.replace("https://", "http://", 1):
                        target = item.content_url
                    if url != item.request_url or target != item.content_url:
                        raise IngestionError(
                            "authorization", "Unapproved document redirect."
                        )
                    url = target
                    continue
                if response.status_code == 200:
                    media = (
                        response.headers.get("content-type", "")
                        .split(";", 1)[0]
                        .strip()
                        .lower()
                    )
                    if (
                        media not in FORMATS
                        or response.headers.get("content-encoding", "identity").lower()
                        != "identity"
                    ):
                        raise IngestionError(
                            "validation",
                            "Unsupported document content type or encoding.",
                        )
                    content = bytearray()
                    deadline = time.monotonic() + 20
                    for part in response.iter_bytes():
                        if time.monotonic() >= deadline:
                            raise httpx.ReadTimeout(
                                "Document response exceeded its deadline."
                            )
                        if len(content) + len(part) > MAX_BYTES:
                            raise IngestionError(
                                "validation",
                                "Document exceeds the response size limit.",
                            )
                        content.extend(part)
                    if not content:
                        raise IngestionError(
                            "validation", "The document response is empty."
                        )
                    recheck()
                    return Download(bytes(content), url, media, now(), attempt + 1)
                if response.status_code not in RETRYABLE:
                    raise IngestionError(
                        "transport",
                        f"Official endpoint returned HTTP {response.status_code}.",
                    )
                wait = retry_delay(response.headers.get("retry-after"), attempt)
                failure = IngestionError(
                    "rate_limit" if response.status_code == 429 else "transport",
                    f"Official endpoint returned HTTP {response.status_code}.",
                )
        except httpx.TransportError as exc:
            failure = IngestionError(
                "timeout" if isinstance(exc, httpx.TimeoutException) else "transport",
                "Official document request failed.",
            )
            wait = retry_delay(None, attempt)
        if attempt == 3 or wait > 5:
            raise failure
        sleep(wait)
    raise IngestionError("transport", "Document request budget exhausted.")


def identity(item: Candidate, content: bytes) -> str:
    try:
        html = content.decode("utf-8-sig")
        title = re.search(r"<title[^>]*>([^<]{1,300})</title>", html, re.IGNORECASE)
        heading = title.group(1) if title else ""
        if (
            item.official_id not in heading
            or item.consolidated_on.strftime("%d.%m.%Y") not in heading
            or not re.search(r"\bEN\b", heading)
        ):
            raise ValueError
    except (UnicodeError, ValueError) as exc:
        raise IngestionError(
            "validation",
            "Document identity, language or edition could not be verified.",
        ) from exc
    return html


def metadata(item: Candidate) -> dict:
    return {
        "key": item.key,
        "source": item.source,
        "official_id": item.official_id,
        "edition": item.edition,
        "title": item.title,
        "authority": item.authority,
        "official_url": item.official_url,
        "edition_url": item.edition_url,
        "request_url": item.request_url,
        "language": item.language,
        "jurisdiction": item.jurisdiction,
        "published_on": item.published_on.isoformat() if item.published_on else None,
        "effective_on": item.effective_on.isoformat() if item.effective_on else None,
        "consolidated_on": item.consolidated_on.isoformat(),
        "permission_revision": item.permission_revision,
        "policy": item.policy,
        "policy_reviewed_on": item.reviewed_on.isoformat(),
        "reuse_decision": REUSE_DECISION,
        "license": LICENSE,
        "attribution": item.attribution,
        "permitted_use": list(item.permitted_use),
        "classification": "observed",
        "edition_type": "consolidation",
    }


class KnowledgeFiles:
    def __init__(self, store: ArtifactStore):
        self.store = store
        self.raw = store.path(store.root, "raw/knowledge")
        self.processed = store.path(store.root, "knowledge_base/processed")
        if store.root.resolve() != store.root:
            raise IngestionError(
                "storage", "Knowledge data root must remain in the repository."
            )

    def path(self, name: str, *, processed: bool = False):
        return self.store.path(self.processed if processed else self.raw, name)

    def write(self, name: str, content: bytes, *, processed: bool = False) -> None:
        self.store.write_once(self.path(name, processed=processed), content)

    def read_json(self, name: str, *, processed: bool = False) -> dict:
        try:
            path = self.path(name, processed=processed)
            if path.stat().st_size > 256 * 1024:
                raise ValueError
            value = json.loads(path.read_bytes())
            if not isinstance(value, dict):
                raise TypeError
        except (OSError, TypeError, ValueError, RecursionError) as exc:
            raise IngestionError(
                "storage", "Knowledge manifest is missing or invalid."
            ) from exc
        return value


def acquire(
    runs: LocalRuns, files: KnowledgeFiles, item: Candidate, client: httpx.Client
) -> dict:
    source = gate(runs, item, "retrieve", "retain")
    run = runs.start(source, "knowledge")
    try:

        def checked():
            return gate(runs, item, "retrieve", "retain")

        received = download(client, item, checked)
        identity(item, received.content)
        digest = sha(received.content)
        source = checked()
        files.write(f"{digest}.html", received.content)
        manifest = metadata(item) | {
            "run_id": str(run.id),
            "state": "raw_complete",
            "pipeline_version": PIPELINE_VERSION,
            "retention_rule": source.retention_rule,
            "final_url": received.final_url,
            "media_type": received.media_type,
            "bytes": len(received.content),
            "content_sha256": digest,
            "retrieved_at": received.retrieved_at.isoformat(),
            "requests": received.requests,
        }
        checked()
        files.write(f"{run.id}.manifest.json", canonical_json(manifest))
    except (IngestionError, OSError) as exc:
        runs.finish(
            run, failure=exc.code if isinstance(exc, IngestionError) else "storage"
        )
        if isinstance(exc, IngestionError):
            raise
        raise IngestionError(
            "storage", "Knowledge capture could not be saved."
        ) from None
    runs.finish(run, digest=digest)
    return manifest


def read_capture(
    runs: LocalRuns, files: KnowledgeFiles, item: Candidate, run_id: UUID
) -> tuple[dict, str]:
    source = gate(runs, item, "retain", "extract")
    row = runs.status(run_id)
    manifest = files.read_json(f"{run_id}.manifest.json")
    digest = manifest.get("content_sha256")
    expected = metadata(item) | {
        "run_id": str(run_id),
        "state": "raw_complete",
        "pipeline_version": PIPELINE_VERSION,
        "retention_rule": source.retention_rule,
    }
    if (
        any(manifest.get(key) != value for key, value in expected.items())
        or row["source"] != item.source
        or row["is_synthetic"]
        or row["run_type"] != "knowledge"
        or row["pipeline_version"] != PIPELINE_VERSION
        or row["status"] != "succeeded"
        or row["artifact_sha256"] != digest
        or not isinstance(digest, str)
        or not re.fullmatch(r"[0-9a-f]{64}", digest)
        or row["checkpoint"]
        != f"raw_complete:{digest}:{revision_checkpoint(source).split(':')[1]}"
        or manifest.get("media_type") not in FORMATS
        or manifest.get("final_url") not in item.allowed_urls
        or type(manifest.get("bytes")) is not int
        or not 0 < manifest["bytes"] <= MAX_BYTES
    ):
        raise IngestionError(
            "validation", "Knowledge capture identity or integrity mismatch."
        )
    try:
        retrieved = datetime.fromisoformat(manifest["retrieved_at"])
        if not row["started_at"] <= retrieved <= row["completed_at"]:
            raise ValueError
        path = files.path(f"{digest}.html")
        if path.stat().st_size != manifest["bytes"]:
            raise ValueError
        content = path.read_bytes()
        if sha(content) != digest:
            raise ValueError
    except (OSError, KeyError, ValueError, TypeError) as exc:
        raise IngestionError(
            "validation", "Knowledge capture is incomplete or corrupt."
        ) from exc
    gate(runs, item, "retain", "extract")
    return manifest, identity(item, content)

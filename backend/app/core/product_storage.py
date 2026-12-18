"""Loopback-only Storage client for server-derived product image keys."""

import re
from dataclasses import dataclass, field
from uuid import UUID

import httpx
from pydantic import SecretStr

BUCKET = "product-images"
GATEWAY = "http://127.0.0.1:54321"
OUTPUT_LIMIT = 2 * 1024 * 1024
_KEY_SEGMENT = r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"
_KEY = re.compile(rf"({_KEY_SEGMENT})/({_KEY_SEGMENT})/({_KEY_SEGMENT})\.webp")


class StorageFailure(Exception):
    def __init__(self, *, definitive: bool = False):
        self.definitive = definitive
        super().__init__("Product Storage is unavailable.")


class StorageObjectMissing(StorageFailure):
    pass


def object_key(value: str) -> str:
    result = _KEY.fullmatch(value)
    if not result or not all(UUID(value).int for value in result.groups()):
        raise StorageFailure(definitive=True)
    return value


@dataclass(frozen=True, slots=True)
class ProductStorage:
    http: httpx.AsyncClient = field(repr=False)
    secret: SecretStr = field(repr=False)
    gateway: str = GATEWAY

    def _headers(self) -> dict[str, str]:
        credential = self.secret.get_secret_value()
        if not re.fullmatch(r"sb_secret_[A-Za-z0-9_-]{16,}", credential):
            raise StorageFailure(definitive=True)
        return {"apikey": credential}

    def _url(self, key: str | None = None) -> str:
        base = f"{self.gateway}/storage/v1/object/{BUCKET}"
        return base if key is None else f"{base}/{object_key(key)}"

    async def upload(self, key: str, data: bytes) -> None:
        if not 0 < len(data) <= OUTPUT_LIMIT:
            raise StorageFailure(definitive=True)
        try:
            response = await self.http.post(
                self._url(key),
                headers={
                    **self._headers(),
                    "Content-Type": "image/webp",
                    "x-upsert": "false",
                    "Cache-Control": "no-store",
                },
                content=data,
                follow_redirects=False,
            )
        except httpx.HTTPError:
            raise StorageFailure() from None
        if response.status_code not in (200, 201):
            raise StorageFailure(
                definitive=response.status_code in (400, 401, 403, 404, 413, 415)
            )

    async def download(self, key: str, expected_bytes: int) -> bytes:
        url = (
            f"{self.gateway}/storage/v1/object/authenticated/{BUCKET}/{object_key(key)}"
        )
        try:
            async with self.http.stream(
                "GET", url, headers=self._headers(), follow_redirects=False
            ) as response:
                if response.status_code == 404:
                    raise StorageObjectMissing()
                if response.status_code == 400:
                    data = bytearray()
                    async for chunk in response.aiter_bytes():
                        if len(data) + len(chunk) > 4096:
                            raise StorageFailure()
                        data.extend(chunk)
                    try:
                        error = httpx.Response(400, content=bytes(data)).json()
                    except ValueError:
                        raise StorageFailure() from None
                    if (
                        isinstance(error, dict)
                        and str(error.get("statusCode")) == "404"
                    ):
                        raise StorageObjectMissing()
                    raise StorageFailure()
                if (
                    response.status_code != 200
                    or response.headers.get("content-type") != "image/webp"
                ):
                    raise StorageFailure()
                payload = bytearray()
                async for chunk in response.aiter_bytes():
                    if len(payload) + len(chunk) > min(expected_bytes, OUTPUT_LIMIT):
                        raise StorageFailure()
                    payload.extend(chunk)
                if len(payload) != expected_bytes:
                    raise StorageFailure()
                return bytes(payload)
        except httpx.HTTPError:
            raise StorageFailure() from None

    async def remove(self, key: str) -> None:
        try:
            response = await self.http.request(
                "DELETE",
                self._url(),
                headers=self._headers(),
                json={"prefixes": [object_key(key)]},
                follow_redirects=False,
            )
        except httpx.HTTPError:
            raise StorageFailure() from None
        if response.status_code != 200:
            raise StorageFailure()

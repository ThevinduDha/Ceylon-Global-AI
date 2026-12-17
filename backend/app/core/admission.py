"""Independent access-token and provider-session verification for FastAPI."""

import re
from typing import Literal
from uuid import UUID

import httpx
import jwt

TOKEN = re.compile(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")
KID = re.compile(r"[A-Za-z0-9_-]{1,128}")


class AdmissionError(Exception):
    def __init__(self, status: int) -> None:
        self.status = status


def canonical_uuid(value: object) -> UUID:
    if isinstance(value, str):
        try:
            identity = UUID(value)
            if identity.int and str(identity) == value:
                return identity
        except ValueError:
            pass
    raise AdmissionError(401)


async def provider_json(
    client: httpx.AsyncClient, url: str, headers: dict[str, str], *, session=False
) -> dict:
    try:
        response = await client.get(url, headers=headers)
        body = response.json()
    except (httpx.HTTPError, ValueError):
        raise AdmissionError(503) from None
    if not isinstance(body, dict):
        raise AdmissionError(503)
    if (
        session
        and response.status_code in (401, 403)
        and body.get("error_code")
        in ("session_not_found", "session_expired", "bad_jwt", "user_not_found")
    ):
        raise AdmissionError(401)
    if response.status_code != 200:
        raise AdmissionError(503)
    return body


async def admit(
    bearer: str,
    origin: str,
    key: str,
    client: httpx.AsyncClient,
    *,
    method: Literal["password", "otp"] = "password",
) -> UUID:
    if len(bearer) > 16384 or not TOKEN.fullmatch(bearer):
        raise AdmissionError(401)
    try:
        header = jwt.get_unverified_header(bearer)
    except (jwt.PyJWTError, ValueError, TypeError, OverflowError):
        raise AdmissionError(401) from None
    kid = header.get("kid")
    if (
        header.get("alg") != "ES256"
        or header.get("typ") != "JWT"
        or set(header) & {"jku", "jwk", "x5u", "x5c", "crit"}
        or not isinstance(kid, str)
        or not KID.fullmatch(kid)
    ):
        raise AdmissionError(401)
    issuer = f"{origin}/auth/v1"
    headers = {"apikey": key}
    inventory = (
        await provider_json(client, f"{issuer}/.well-known/jwks.json", headers)
    ).get("keys")
    if not isinstance(inventory, list) or not 1 <= len(inventory) <= 8:
        raise AdmissionError(503)
    matches = [
        jwk for jwk in inventory if isinstance(jwk, dict) and jwk.get("kid") == kid
    ]
    if not matches:
        raise AdmissionError(401)
    jwk = matches[0]
    if (
        len(matches) != 1
        or (jwk.get("alg"), jwk.get("kty"), jwk.get("crv"), jwk.get("use"))
        != ("ES256", "EC", "P-256", "sig")
        or jwk.get("key_ops") != ["verify"]
        or set(jwk) & {"d", "k", "jku", "x5u", "x5c"}
    ):
        raise AdmissionError(503)
    try:
        public_key = jwt.PyJWK.from_dict(jwk, algorithm="ES256").key
    except (jwt.PyJWTError, ValueError, TypeError, KeyError):
        raise AdmissionError(503) from None
    try:
        claims = jwt.decode(
            bearer,
            public_key,
            algorithms=["ES256"],
            issuer=issuer,
            audience="authenticated",
            options={"require": ["iat", "exp", "iss", "aud", "sub", "session_id"]},
        )
    except (jwt.PyJWTError, ValueError, TypeError, OverflowError):
        raise AdmissionError(401) from None

    issued, expires = claims["iat"], claims["exp"]
    identity = canonical_uuid(claims["sub"])
    session = canonical_uuid(claims["session_id"])
    if (
        type(issued) is not int
        or type(expires) is not int
        or issued <= 0
        or not 0 < expires - issued <= 3600
        or (
            "nbf" in claims
            and (type(claims["nbf"]) is not int or not 0 < claims["nbf"] < expires)
        )
        or claims["aud"] not in ("authenticated", ["authenticated"])
        or claims.get("role") != "authenticated"
        or claims.get("is_anonymous") is not False
        or claims.get("aal") not in ("aal1", "aal2")
        or "client_id" in claims
    ):
        raise AdmissionError(401)
    amr = claims.get("amr")
    if (
        not isinstance(amr, list)
        or len(amr) != 1
        or not isinstance(amr[0], dict)
        or set(amr[0]) != {"method", "timestamp"}
        or amr[0]["method"] != method
        or type(amr[0]["timestamp"]) is not int
        or not 0 < amr[0]["timestamp"] <= issued
    ):
        raise AdmissionError(403)
    user = await provider_json(
        client,
        f"{issuer}/user",
        {**headers, "Authorization": f"Bearer {bearer}"},
        session=True,
    )
    if not isinstance(user.get("id"), str) or "email_confirmed_at" not in user:
        raise AdmissionError(503)
    if user["id"] != str(identity) or (
        "session_id" in user and user["session_id"] != str(session)
    ):
        raise AdmissionError(401)
    confirmed = user["email_confirmed_at"]
    if confirmed is None or confirmed == "":
        raise AdmissionError(403)
    if not isinstance(confirmed, str):
        raise AdmissionError(503)
    return identity

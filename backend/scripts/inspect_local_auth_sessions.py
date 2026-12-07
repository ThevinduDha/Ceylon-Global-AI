"""Inspect signed local Auth session evidence without granting application access."""

import argparse
import logging
import re
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from getpass import GetPassWarning
from pathlib import Path
from uuid import UUID

import httpx
import jwt
from jwt import PyJWK
from supabase_auth import SyncGoTrueClient
from supabase_auth.errors import AuthError
from supabase_auth.types import AuthResponse, Session

from scripts.smoke_local_supabase_auth import (
    API_URL,
    DOCKER,
    MAILPIT_URL,
    PROJECT_ID,
    SmokeTestError,
    check_apis,
    expect_status,
    fixture_signup_status,
    open_auth,
    open_local_http,
    read_cli_key,
    read_code,
    read_command_json,
    read_hidden,
    read_local_database_json,
    read_password,
    response_object,
)

ISSUER = f"{API_URL}/auth/v1"
AUDIENCE = "authenticated"
JWKS_PATH = "/auth/v1/.well-known/jwks.json"
FIXTURE_EMAILS = {
    "A": "artisan-c49d2f72c64a4ff6b5bfc74fc2989a0e@example.test",
    "B": "artisan-e5791cbf17214cd2842774dde93e56de@example.test",
    "C": "artisan-7eb0317b30e24ef0a9b1c4120371c546@example.test",
}
FIXTURE_IDS = {
    "A": UUID("4735c168-f3d6-4404-a80d-19c29c851ce6"),
    "B": UUID("9ba8e246-5ea9-4eb5-ab64-eff190bd0872"),
}
MODES = (
    "check",
    "password",
    "recovery",
    "signup",
    "recovery-update",
    "signout",
    "parallel",
)
AUTH_SETTINGS = {
    "GOTRUE_JWT_ISSUER": ISSUER,
    "GOTRUE_JWT_AUD": AUDIENCE,
    "GOTRUE_JWT_EXP": "3600",
    "GOTRUE_MAILER_AUTOCONFIRM": "false",
    "GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED": "true",
    "GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL": "10",
    "GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_ENABLED": "false",
}


def check_auth_configuration() -> None:
    root = Path(__file__).resolve().parents[2]
    container = f"supabase_auth_{PROJECT_ID}"
    labels = read_command_json(
        [*DOCKER, "inspect", "--format", "{{json .Config.Labels}}", container],
        root,
        "Local Auth container inspection",
    )
    workdir = labels.get("com.supabase.cli.workdir")
    if (
        labels.get("com.supabase.cli.project") != PROJECT_ID
        or not isinstance(workdir, str)
        or Path(workdir) != root
    ):
        raise SmokeTestError("The Auth container does not belong to this checkout.")

    # Print only these fixed non-secret settings. The captured JSON stays in memory.
    settings = ",".join(f'"{name}":"%s"' for name in AUTH_SETTINGS)
    values = " ".join(
        '"${GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_ENABLED:-false}"'
        if name == "GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_ENABLED"
        else f'"${name}"'
        for name in AUTH_SETTINGS
    )
    command = f"printf '{{{settings}}}' {values}"
    if (
        read_command_json(
            [*DOCKER, "exec", container, "sh", "-c", command],
            root,
            "Local Auth settings",
        )
        != AUTH_SETTINGS
    ):
        raise SmokeTestError(
            "Running Auth settings differ from the pinned inspection configuration."
        )


def required_uuid(value: object) -> UUID:
    if isinstance(value, str):
        try:
            parsed = UUID(value)
            if str(parsed) == value and parsed.int:
                return parsed
        except ValueError:
            pass
    raise SmokeTestError("Expected a canonical, nonzero Auth UUID.")


def read_jwks(http: httpx.Client) -> dict[str, PyJWK]:
    body = response_object(expect_status(http.get(JWKS_PATH), 200, "Local JWKS"))
    keys = body.get("keys")
    if not isinstance(keys, list) or not 1 <= len(keys) <= 8:
        raise SmokeTestError("Unexpected local JWKS key inventory.")
    trusted = {}
    for key in keys:
        if (
            not isinstance(key, dict)
            or key.get("alg") != "ES256"
            or key.get("kty") != "EC"
            or key.get("crv") != "P-256"
            or key.get("use") != "sig"
            or key.get("key_ops") != ["verify"]
            or set(key) & {"d", "k", "jku", "x5u"}
        ):
            raise SmokeTestError("Expected only public ES256 P-256 verification keys.")
        kid = key.get("kid")
        if (
            not isinstance(kid, str)
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", kid)
            or kid in trusted
        ):
            raise SmokeTestError("Invalid or duplicate local JWKS key identifier.")
        try:
            trusted[kid] = PyJWK.from_dict(key, algorithm="ES256")
        except (jwt.PyJWTError, ValueError, TypeError, KeyError):
            raise SmokeTestError("Invalid local public verification key.") from None
    return trusted


@dataclass(frozen=True)
class Evidence:
    session_id: UUID
    aal: str
    method: str | None
    method_at: int | None

    @property
    def eligible(self) -> bool:
        return self.method == "password"


def verify_token(token: str, keys: dict[str, PyJWK], fixture_id: UUID) -> Evidence:
    if (
        not isinstance(token, str)
        or len(token) > 16_384
        or not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", token)
    ):
        raise SmokeTestError("Invalid access token format or size.")
    try:
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
        if (
            header.get("alg") != "ES256"
            or header.get("typ") != "JWT"
            or set(header) & {"jku", "jwk", "x5u", "x5c", "crit"}
            or not isinstance(kid, str)
            or kid not in keys
        ):
            raise SmokeTestError("Access token uses an unapproved header or key.")
        claims = jwt.decode(
            token,
            keys[kid].key,
            algorithms=["ES256"],
            issuer=ISSUER,
            audience=AUDIENCE,
            options={
                "require": [
                    "iss",
                    "aud",
                    "iat",
                    "exp",
                    "sub",
                    "session_id",
                    "role",
                    "is_anonymous",
                ]
            },
        )
    except (jwt.PyJWTError, ValueError, TypeError, OverflowError):
        raise SmokeTestError(
            "Access token signature or registered claims failed verification."
        ) from None

    issued, expires = claims["iat"], claims["exp"]
    if (
        type(issued) is not int
        or type(expires) is not int
        or issued <= 0
        or not 0 < expires - issued <= 3600
        or (
            "nbf" in claims
            and (type(claims["nbf"]) is not int or not 0 < claims["nbf"] < expires)
        )
        or claims["aud"] not in (AUDIENCE, [AUDIENCE])
    ):
        raise SmokeTestError("Access token has unexpected timestamps or audience.")
    if (
        required_uuid(claims["sub"]) != fixture_id
        or claims["role"] != "authenticated"
        or claims["is_anonymous"] is not False
        or "client_id" in claims
    ):
        raise SmokeTestError(
            "Access token does not match the expected non-anonymous fixture."
        )
    session_id = required_uuid(claims["session_id"])
    aal = claims.get("aal")
    if aal not in ("aal1", "aal2"):
        raise SmokeTestError("Access token has an unexpected assurance level.")
    amr = claims.get("amr")
    if isinstance(amr, list) and len(amr) == 1 and isinstance(entry := amr[0], dict):
        method, timestamp = entry.get("method"), entry.get("timestamp")
        if (
            set(entry) == {"method", "timestamp"}
            and method in ("password", "otp")
            and type(timestamp) is int
            and 0 < timestamp <= issued
        ):
            return Evidence(session_id, aal, method, timestamp)
    return Evidence(session_id, aal, None, None)


def fixture_id(fixture: str) -> UUID:
    email = FIXTURE_EMAILS[fixture]
    state, value = fixture_signup_status(email)
    if state != "confirmed" or value is None:
        raise SmokeTestError(
            "The selected fixture is not confirmed on this local stack."
        )
    identity = required_uuid(value)
    if (fixture in FIXTURE_IDS and identity != FIXTURE_IDS[fixture]) or (
        fixture == "C" and identity in FIXTURE_IDS.values()
    ):
        raise SmokeTestError(
            "Local fixture identity did not match its approved binding."
        )
    return identity


@dataclass(repr=False)
class InspectedSession:
    http: httpx.Client
    key: str
    keys: dict[str, PyJWK]
    fixture: str
    identity: UUID
    active: dict[UUID, Session]

    def verify(self, result: AuthResponse) -> tuple[Session, Evidence]:
        session = result.session
        if session is None:
            raise SmokeTestError(
                "Provider returned no usable session. Cleanup may be uncertain."
            )
        try:
            evidence = verify_token(session.access_token, self.keys, self.identity)
        except SmokeTestError:
            print(
                "An issued bearer could not be verified. Its session cleanup is uncertain."
            )
            raise
        self.active[evidence.session_id] = session
        if (
            not session.refresh_token
            or result.user is None
            or result.user.id != str(self.identity)
        ):
            raise SmokeTestError(
                "Provider response did not match the signed fixture session."
            )
        return session, evidence

    def bearer(self, session: Session) -> dict[str, str]:
        return {"apikey": self.key, "Authorization": f"Bearer {session.access_token}"}

    def live(self, session: Session) -> bool:
        response = self.http.get("/auth/v1/user", headers=self.bearer(session))
        if response.status_code >= 500:
            raise SmokeTestError("Provider outage during session lookup.")
        if (
            response.status_code == 403
            and response_object(response).get("error_code") == "session_not_found"
        ):
            return False
        user = response_object(
            expect_status(response, 200, "Exact-bearer session lookup")
        )
        if (
            user.get("id") != str(self.identity)
            or user.get("email") != FIXTURE_EMAILS[self.fixture]
            or not isinstance(user.get("email_confirmed_at"), str)
            or not user["email_confirmed_at"]
        ):
            raise SmokeTestError(
                "Provider lookup did not confirm the expected fixture identity."
            )
        return True

    def report(
        self, label: str, session: Session, evidence: Evidence, *, live: bool
    ) -> None:
        active = self.live(session)
        print(
            f"{label} | signature and fixture verified | AMR {evidence.method or 'ineligible/invalid'}"
            f" | {evidence.aal} | candidate eligible {evidence.eligible}"
            f" | provider session active {active} | hypothetical admission {active and evidence.eligible}"
        )
        if active != live:
            raise SmokeTestError(
                "Provider session liveness differed from the expected result."
            )

    def start(
        self, result: AuthResponse, method: str, label: str
    ) -> tuple[Session, Evidence]:
        session, evidence = self.verify(result)
        self.report(label, session, evidence, live=True)
        if evidence.method != method:
            raise SmokeTestError(
                "Signed AMR did not match the expected session origin."
            )
        return session, evidence

    def refresh(
        self, auth: SyncGoTrueClient, original: tuple[Session, Evidence]
    ) -> tuple[Session, Evidence]:
        before, evidence = original
        previous_refresh = before.refresh_token
        session, refreshed = self.verify(auth.refresh_session(previous_refresh))
        if refreshed != evidence:
            raise SmokeTestError(
                "Refresh changed the signed session binding, AMR, or AAL."
            )
        if session.refresh_token == previous_refresh:
            raise SmokeTestError(
                "Explicit refresh did not rotate its refresh credential."
            )
        self.report(
            "Refreshed, same session and AMR, credential rotated",
            session,
            refreshed,
            live=True,
        )
        return session, refreshed

    def logout(self, session_id: UUID) -> None:
        session = self.active[session_id]
        response = self.http.post(
            "/auth/v1/logout", params={"scope": "local"}, headers=self.bearer(session)
        )
        if response.status_code >= 500:
            raise SmokeTestError("Provider outage during local sign-out.")
        expect_status(response, 204, "Local sign-out acknowledgment")
        del self.active[session_id]
        print("Provider acknowledged local-scope sign-out.")

    def revoked(self, original: tuple[Session, Evidence]) -> None:
        session, evidence = original
        if verify_token(session.access_token, self.keys, self.identity) != evidence:
            raise SmokeTestError(
                "Stale bearer evidence differed from the recorded session."
            )
        self.report("Revocation observation", session, evidence, live=False)
        self.active.pop(evidence.session_id, None)
        response = self.http.post(
            "/auth/v1/token",
            params={"grant_type": "refresh_token"},
            headers={"apikey": self.key},
            json={"refresh_token": session.refresh_token},
        )
        if response.is_success:
            # Track any verified fixture session returned unexpectedly for cleanup.
            body = response_object(response)
            token = body.get("access_token")
            if not isinstance(token, str):
                raise SmokeTestError(
                    "Unexpected successful refresh. Cleanup may be uncertain."
                )
            minted = verify_token(token, self.keys, self.identity)
            self.active[minted.session_id] = session.model_copy(
                update={"access_token": token}
            )
            raise SmokeTestError("A revoked session unexpectedly refreshed.")
        if response.status_code >= 500:
            raise SmokeTestError("Provider outage during refresh rejection check.")
        expect_status(response, 400, "Revoked refresh credential")
        if response_object(response).get("error_code") not in (
            "refresh_token_not_found",
            "session_not_found",
        ):
            raise SmokeTestError("Refresh failure did not confirm session revocation.")
        print("Provider rejected the revoked session's refresh credential.")


@contextmanager
def inspected(
    http: httpx.Client, key: str, keys: dict[str, PyJWK], fixture: str, identity: UUID
) -> Iterator[InspectedSession]:
    probe = InspectedSession(http, key, keys, fixture, identity, {})
    try:
        yield probe
    finally:
        failed = sys.exc_info()[0] is not None
        cleanup_failed = False
        for session_id in tuple(probe.active):
            try:
                probe.logout(session_id)
            except (SmokeTestError, httpx.HTTPError):
                cleanup_failed = True
                print(
                    "Local session cleanup was not confirmed. Review the local runbook."
                )
        if cleanup_failed and not failed:
            raise SmokeTestError("One or more session cleanups could not be confirmed.")


def password_login(
    auth: SyncGoTrueClient, probe: InspectedSession, password: str, label: str
) -> tuple[Session, Evidence]:
    return probe.start(
        auth.sign_in_with_password(
            {"email": FIXTURE_EMAILS[probe.fixture], "password": password}
        ),
        "password",
        label,
    )


def recovery_login(
    auth: SyncGoTrueClient, probe: InspectedSession
) -> tuple[Session, Evidence]:
    email = FIXTURE_EMAILS[probe.fixture]
    auth.reset_password_for_email(email)
    print(f"Open {MAILPIT_URL} for the selected fixture's recovery code.")
    return probe.start(
        auth.verify_otp(
            {"email": email, "token": read_code("Recovery OTP"), "type": "recovery"}
        ),
        "otp",
        "Recovery OTP",
    )


def signup_c(auth: SyncGoTrueClient) -> tuple[UUID, AuthResponse, bool]:
    email = FIXTURE_EMAILS["C"]
    state, value = fixture_signup_status(email)
    if state == "confirmed":
        raise SmokeTestError(
            "Fixture C is already confirmed. First-confirmation evidence cannot be replayed."
        )
    if state == "missing":
        password = read_password("New Fixture C password")
        result = auth.sign_up({"email": email, "password": password})
        if result.session is not None:
            # The caller can attempt cleanup once the signed identity is bound.
            state, value = fixture_signup_status(email)
            if value is None or state != "confirmed":
                raise SmokeTestError("Unexpected signup session. Cleanup is uncertain.")
            identity = required_uuid(value)
            if identity in FIXTURE_IDS.values():
                raise SmokeTestError(
                    "Unexpected signup identity. Cleanup is uncertain."
                )
            return identity, result, False
        state, value = fixture_signup_status(email)
        if result.user is None or result.user.id != value or result.user.email != email:
            raise SmokeTestError(
                "Signup did not return the designated Fixture C identity."
            )
    else:
        choice = input("Press Enter to use the current signup code, or type RESEND: ")
        if choice == "RESEND":
            auth.resend({"email": email, "type": "signup"})
        elif choice:
            raise SmokeTestError("Signup confirmation was cancelled.")
    if state != "pending" or value is None:
        raise SmokeTestError(
            "Fixture C did not reach the expected pending signup state."
        )
    identity = required_uuid(value)
    if identity in FIXTURE_IDS.values():
        raise SmokeTestError("Fixture C overlaps an existing preserved fixture.")
    print(f"Open {MAILPIT_URL} for Fixture C's signup code.")
    return (
        identity,
        auth.verify_otp(
            {"email": email, "token": read_code("Signup OTP"), "type": "signup"}
        ),
        True,
    )


def run_scenario(
    http: httpx.Client,
    key: str,
    keys: dict[str, PyJWK],
    args: argparse.Namespace,
    transport: httpx.BaseTransport | None,
) -> None:
    if args.mode == "signup":
        with open_auth(API_URL, key, transport) as auth:
            identity, result, otp_verified = signup_c(auth)
            with inspected(http, key, keys, "C", identity) as probe:
                if not otp_verified:
                    probe.verify(result)
                    raise SmokeTestError(
                        "Signup issued a session before OTP confirmation."
                    )
                session = probe.start(result, "otp", "Signup OTP")
                probe.refresh(auth, session)
        return

    identity = fixture_id(args.fixture)
    with inspected(http, key, keys, args.fixture, identity) as probe:
        if args.mode == "recovery":
            with open_auth(API_URL, key, transport) as auth:
                probe.refresh(auth, recovery_login(auth, probe))
            return

        password = read_hidden("Selected fixture password: ")
        with open_auth(API_URL, key, transport) as auth:
            ordinary = password_login(auth, probe, password, "Fresh password login")
            if args.mode == "password":
                probe.refresh(auth, ordinary)
                return
        if args.mode == "signout":
            probe.logout(ordinary[1].session_id)
            probe.revoked(ordinary)
            return
        if args.mode == "parallel":
            with open_auth(API_URL, key, transport) as auth:
                survivor = password_login(
                    auth, probe, password, "Parallel password login"
                )
                if survivor[1].session_id == ordinary[1].session_id:
                    raise SmokeTestError(
                        "Parallel logins did not issue distinct sessions."
                    )
                probe.logout(ordinary[1].session_id)
                probe.revoked(ordinary)
                probe.refresh(auth, survivor)
            return

        replacement = read_password("Replacement Fixture C password")
        if replacement == password:
            raise SmokeTestError("Choose a different disposable Fixture C password.")
        with open_auth(API_URL, key, transport) as auth:
            recovery = recovery_login(auth, probe)
            if recovery[1].session_id == ordinary[1].session_id:
                raise SmokeTestError(
                    "Recovery unexpectedly reused the ordinary session."
                )
            updated = response_object(
                expect_status(
                    http.put(
                        "/auth/v1/user",
                        headers=probe.bearer(recovery[0]),
                        json={"password": replacement},
                    ),
                    200,
                    "Fixture C password update",
                )
            )
            if (
                updated.get("id") != str(identity)
                or updated.get("email") != FIXTURE_EMAILS["C"]
            ):
                raise SmokeTestError(
                    "Password update did not confirm the designated fixture."
                )
            recovery = probe.refresh(auth, recovery)
            probe.revoked(ordinary)
            probe.logout(recovery[1].session_id)
        with open_auth(API_URL, key, transport) as auth:
            fresh = password_login(
                auth, probe, replacement, "Fresh password login after recovery"
            )
            if fresh[1].session_id in (ordinary[1].session_id, recovery[1].session_id):
                raise SmokeTestError(
                    "Password login did not establish a fresh session."
                )


def main(
    argv: list[str] | None = None, *, transport: httpx.BaseTransport | None = None
) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=MODES)
    parser.add_argument("--fixture", choices=("A", "B", "C"))
    args = parser.parse_args(argv)
    if args.mode in ("signup", "recovery-update"):
        if args.fixture != "C":
            parser.error("This scenario requires --fixture C.")
    elif args.mode == "check":
        if args.fixture is not None:
            parser.error("The read-only check does not take a fixture.")
    elif args.fixture not in ("A", "B"):
        parser.error("Choose --fixture A or --fixture B.")

    live = args.mode != "check"
    if live and not (sys.stdin.isatty() and sys.stdout.isatty()):
        print("Use an interactive terminal for approved local Auth scenarios.")
        return 2
    saved_logging = logging.root.manager.disable
    logging.disable(logging.CRITICAL)
    try:
        if (
            live
            and input(
                f"After Developer A approves, type RUN {args.mode} {args.fixture}: "
            )
            != f"RUN {args.mode} {args.fixture}"
        ):
            print("Cancelled before local operations.")
            return 2
        key = read_cli_key()
        check_auth_configuration()
        check_apis(API_URL, key, transport)
        with open_local_http(API_URL, key, transport) as http:
            health = response_object(
                expect_status(http.get("/auth/v1/health"), 200, "Auth version")
            )
            if health.get("name") != "GoTrue" or health.get("version") != "v2.199.0":
                raise SmokeTestError(
                    "Local GoTrue version does not match the inspected pin."
                )
            discovery = response_object(
                expect_status(
                    http.get("/auth/v1/.well-known/openid-configuration"),
                    200,
                    "Local issuer discovery",
                )
            )
            if (
                discovery.get("issuer") != ISSUER
                or discovery.get("jwks_uri") != f"{API_URL}{JWKS_PATH}"
            ):
                raise SmokeTestError(
                    "Local Auth discovery does not match the pinned issuer and JWKS."
                )
            keys = read_jwks(http)
            if read_local_database_json(
                "SELECT json_build_object('version', current_setting('server_version'));",
                "PostgreSQL version",
            ) != {"version": "17.12"}:
                raise SmokeTestError(
                    "Local PostgreSQL version does not match the inspected pin."
                )
            print(
                f"Verified local issuer, GoTrue v2.199.0, PostgreSQL 17.12, and {len(keys)} public ES256 verification key(s)."
            )
            if live:
                run_scenario(http, key, keys, args, transport)
        return 0
    except SmokeTestError as error:
        print(error)
    except httpx.HTTPError:
        print("Local network or transport failure. Provider outcome may be uncertain.")
    except AuthError:
        print("Local Auth request failed. Stop and review provider and cleanup state.")
    except (KeyboardInterrupt, EOFError, GetPassWarning):
        print("Stopped. A request already sent may have taken effect.")
    except Exception:  # noqa: BLE001 - Never expose provider diagnostics or credential-bearing tracebacks.
        print("Inspection stopped due to an unexpected failure.")
    finally:
        logging.disable(saved_logging)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())

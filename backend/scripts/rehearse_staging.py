"""Run the staging SQL and provider checks in fresh, disconnected Docker resources."""

import base64
import hashlib
import hmac
import io
import ipaddress
import json
import os
import secrets
import subprocess
import tarfile
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

ROOT = Path(__file__).resolve().parents[2]
POSTGRES = "public.ecr.aws/supabase/postgres:17.12.0.006"
AUTH = "public.ecr.aws/supabase/gotrue:v2.199.0"
STORAGE = "public.ecr.aws/supabase/storage-api:v1.103.0"
PORT = "25432"
FIXTURES = ROOT / "backend/tests/sql"
PHOTO = base64.b64decode("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA")


class Rehearsal:
    def __init__(self):
        self.name = "cgai-rehearsal-" + secrets.token_hex(6)
        self.network = self.name
        self.database = self.name + "-db"
        self.auth = self.name + "-auth"
        self.storage = self.name + "-storage"
        self.password = secrets.token_hex(24)
        self.runtime_passwords = {}
        self.jwt_secret = secrets.token_hex(32)
        self.containers = []
        self.created_network = False
        self.ca, self.key = self.certificate()

    def certificate(self):
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, self.database)])
        now = datetime.now(UTC)
        certificate = (
            x509.CertificateBuilder()
            .subject_name(name)
            .issuer_name(name)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - timedelta(minutes=1))
            .not_valid_after(now + timedelta(days=1))
            .add_extension(
                x509.BasicConstraints(ca=True, path_length=None), critical=True
            )
            .add_extension(
                x509.SubjectAlternativeName(
                    [
                        x509.DNSName(self.database),
                        x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
                    ]
                ),
                critical=False,
            )
            .sign(key, hashes.SHA256())
        )
        return (
            certificate.public_bytes(serialization.Encoding.PEM),
            key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            ),
        )

    def docker(self, *args, data=None, values=None, expected_error=None):
        result = subprocess.run(
            ["docker", *args],
            input=data.encode("utf-8") if isinstance(data, str) else data,
            capture_output=True,
            env={**os.environ, **(values or {})},
            check=False,
            timeout=90,
        )
        result.stdout = result.stdout.decode("utf-8", "replace")
        result.stderr = result.stderr.decode("utf-8", "replace")
        if expected_error:
            if result.returncode == 0 or expected_error not in result.stderr:
                raise RuntimeError(
                    "Expected error was not observed in the isolated operation"
                )
        elif result.returncode:
            detail = result.stderr or result.stdout
            for secret in (
                self.password,
                self.jwt_secret,
                *self.runtime_passwords.values(),
            ):
                detail = detail.replace(secret, "<redacted>")
            raise RuntimeError(f"Docker {args[0]} failed: {detail.strip()}")
        return result

    def sql(self, script, role="supabase_admin", *, expected_error=None):
        return self.docker(
            "exec",
            "-i",
            "-e",
            "PGPASSWORD",
            "-e",
            "PGSSLMODE=verify-full",
            "-e",
            "PGSSLROOTCERT=/tmp/server.crt",
            self.database,
            "psql",
            "-XqAt",
            "-v",
            "ON_ERROR_STOP=1",
            "-h",
            "127.0.0.1",
            "-p",
            PORT,
            "-U",
            role,
            "-d",
            "postgres",
            data=script,
            values={"PGPASSWORD": self.runtime_passwords.get(role, self.password)},
            expected_error=expected_error,
        ).stdout.strip()

    def start(self, name, image, *, args=(), command=(), values=None):
        values = values or {}
        environment = [flag for key in values for flag in ("-e", key)]
        self.docker(
            "create",
            "--pull=never",
            "--name",
            name,
            "--network",
            self.network,
            "--tmpfs",
            "/tmp:rw,mode=1777",
            *environment,
            *args,
            image,
            *command,
            values=values,
        )
        self.containers.append(name)
        if name != self.database:
            with io.BytesIO() as archive:
                with tarfile.open(fileobj=archive, mode="w") as files:
                    entry = tarfile.TarInfo("rehearsal-ca.pem")
                    entry.size = len(self.ca)
                    entry.mode = 0o644
                    files.addfile(entry, io.BytesIO(self.ca))
                self.docker("cp", "-", f"{name}:/", data=archive.getvalue())
        self.docker("start", name)

    def start_database(self):
        for image in (POSTGRES, AUTH, STORAGE):
            self.docker("image", "inspect", image)
        self.docker("network", "create", "--internal", self.network)
        self.created_network = True
        if (
            self.docker(
                "network", "inspect", "--format", "{{.Internal}}", self.network
            ).stdout.strip()
            != "true"
        ):
            raise RuntimeError(
                "Rehearsal requires a private Docker network with no external route"
            )
        self.start(
            self.database,
            POSTGRES,
            args=("--user", "postgres", "--entrypoint", "bash"),
            command=("-c", "exec sleep infinity"),
        )

    def bootstrap_database(self):
        # The init cluster and socket live only in this container's tmpfs.
        subnet = ipaddress.ip_network(
            self.docker(
                "network",
                "inspect",
                "--format",
                "{{(index .IPAM.Config 0).Subnet}}",
                self.network,
            ).stdout.strip()
        )
        for filename, data in (("server.crt", self.ca), ("server.key", self.key)):
            self.docker(
                "exec",
                "-i",
                self.database,
                "bash",
                "-c",
                f"umask 077; cat >/tmp/{filename}",
                data=data,
            )
        self.docker(
            "exec",
            "-i",
            "-e",
            "CG_REHEARSAL_PASSWORD",
            self.database,
            "bash",
            "-s",
            values={"CG_REHEARSAL_PASSWORD": self.password},
            data=(
                "set -eu\n"
                "printf '%s\\n' \"$CG_REHEARSAL_PASSWORD\" >/tmp/pg-password\n"
                "initdb -D /tmp/pgdata -U supabase_admin "
                "-A scram-sha-256 --pwfile=/tmp/pg-password >/dev/null\n"
                "rm /tmp/pg-password\n"
                f"printf '\\nhostssl all all {subnet} scram-sha-256\\n' >>/tmp/pgdata/pg_hba.conf\n"
                f"pg_ctl -D /tmp/pgdata -o \"-k /tmp -p {PORT} -h '*' "
                '-c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key" -w start\n'
            ),
        )
        self.sql(
            f"""
            CREATE ROLE postgres LOGIN CREATEROLE BYPASSRLS PASSWORD '{self.password}';
            ALTER DATABASE postgres OWNER TO postgres;
            CREATE ROLE anon NOLOGIN;
            CREATE ROLE authenticated NOLOGIN;
            CREATE ROLE service_role NOLOGIN BYPASSRLS;
            CREATE ROLE authenticator NOLOGIN;
            CREATE ROLE supabase_auth_admin LOGIN PASSWORD '{self.password}';
            CREATE ROLE supabase_storage_admin LOGIN PASSWORD '{self.password}';
            GRANT anon, authenticated, service_role TO supabase_storage_admin;
            CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
            CREATE SCHEMA storage AUTHORIZATION supabase_storage_admin;
            CREATE SCHEMA extensions AUTHORIZATION postgres;
            GRANT USAGE ON SCHEMA extensions TO supabase_auth_admin, supabase_storage_admin;
            CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
            CREATE EXTENSION vector WITH SCHEMA extensions;
            ALTER ROLE supabase_auth_admin SET search_path = auth, public, extensions;
            ALTER ROLE supabase_storage_admin SET search_path = storage, public, extensions;
            GRANT USAGE ON SCHEMA auth TO postgres;
            GRANT USAGE ON SCHEMA storage TO postgres;
            ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
                GRANT ALL ON TABLES TO anon, authenticated, service_role;
            ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
                GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
            ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
                GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
            ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
                GRANT SELECT ON TABLES TO anon;
            CREATE SCHEMA supabase_migrations AUTHORIZATION postgres;
            """
        )

    def database_url(self, role):
        return (
            f"postgresql://{role}:{self.password}@{self.database}:{PORT}/postgres"
            "?sslmode=verify-full&sslrootcert=/rehearsal-ca.pem"
        )

    def start_auth(self):
        url = f"http://{self.auth}:29999"
        self.start(
            self.auth,
            AUTH,
            values={
                "GOTRUE_API_HOST": "0.0.0.0",
                "GOTRUE_API_PORT": "29999",
                "API_EXTERNAL_URL": url,
                "GOTRUE_SITE_URL": url,
                "GOTRUE_DB_DRIVER": "postgres",
                "GOTRUE_DB_DATABASE_URL": self.database_url("supabase_auth_admin"),
                "GOTRUE_DB_NAMESPACE": "auth",
                "GOTRUE_JWT_SECRET": self.jwt_secret,
                "GOTRUE_JWT_ADMIN_ROLES": "service_role",
                "GOTRUE_JWT_AUD": "authenticated",
                "GOTRUE_JWT_DEFAULT_GROUP_NAME": "authenticated",
                "GOTRUE_EXTERNAL_EMAIL_ENABLED": "true",
                "GOTRUE_MAILER_AUTOCONFIRM": "true",
            },
        )
        self.wait_http(url + "/health")
        self.sql(
            """
            GRANT SELECT ON auth.users, auth.identities, auth.sessions, auth.refresh_tokens,
                auth.one_time_tokens TO postgres;
            GRANT REFERENCES (id), TRIGGER ON auth.users TO postgres;
            ALTER TABLE auth.users ENABLE ROW LEVEL SECURITY;
            """,
            role="supabase_auth_admin",
        )

    def wait_http(self, url):
        for _ in range(40):
            try:
                if self.http(url)[0] == 200:
                    return
            except RuntimeError:
                pass
            time.sleep(0.5)
        service = url.split("/")[2].split(":")[0]
        logs = self.docker("logs", "--tail", "8", service)
        detail = (logs.stderr + logs.stdout).replace(self.password, "<redacted>")
        raise RuntimeError("Isolated HTTP service did not become healthy: " + detail)

    def http(self, url, *, method="GET", token=None, body=None, headers=()):
        command = [
            "curl",
            "-s",
            "--max-time",
            "3",
            "-w",
            "\n%{http_code}",
            "-X",
            method,
        ]
        if token:
            command += ["-H", f"Authorization: Bearer {token}"]
        for header in headers:
            command += ["-H", header]
        if body is not None:
            command += ["--data-binary", "@-"]
        result = self.docker("exec", "-i", self.database, *command, url, data=body)
        response, _, status = result.stdout.rpartition("\n")
        return int(status), response

    def run_migrations(self):
        hardening = ROOT / "supabase/verification/harden_staging_postgres_defaults.sql"
        self.sql(hardening.read_text(encoding="utf-8"), role="postgres")
        self.sql(
            "CREATE TABLE supabase_migrations.schema_migrations (version text PRIMARY KEY);",
            role="postgres",
        )
        migrations = sorted(
            path
            for path in (ROOT / "supabase/migrations").glob("*.sql")
            if path.name <= "20261218100000_create_sandbox_marketplace.sql"
        )
        assert len(migrations) == 24
        for index, path in enumerate(migrations, 1):
            version = path.name.split("_", 1)[0]
            source = path.read_text(encoding="utf-8").strip()
            if source.startswith("BEGIN;"):
                assert source.endswith("COMMIT;")
                source = source.removeprefix("BEGIN;").removesuffix("COMMIT;")
            ledger = f"INSERT INTO supabase_migrations.schema_migrations VALUES ('{version}');"
            if index in (17, 18, 20, 22):
                self.sql(
                    f"BEGIN;\n{source}\n{ledger}\nDO $$ BEGIN RAISE EXCEPTION 'rehearsal rollback'; END $$;\nCOMMIT;",
                    role="postgres",
                    expected_error="rehearsal rollback",
                )
                assert self.sql(
                    "SELECT count(*) FROM supabase_migrations.schema_migrations",
                    role="postgres",
                ) == str(index - 1)
            self.sql(f"BEGIN;\n{source}\n{ledger}\nCOMMIT;", role="postgres")
            print(f"PASS migration {index:02} {version}", flush=True)

    def signup(self, label, role=None):
        origin = f"http://{self.auth}:29999"
        email = f"{label}@example.test"
        handle = secrets.token_hex(32)
        marker = secrets.token_hex(32)
        handle_hash = hashlib.sha256(handle.encode()).hexdigest()
        marker_hash = hashlib.sha256(marker.encode()).hexdigest()
        if role:
            assert (
                self.sql(
                    f"SELECT app_access.reserve_enrolment('{email}','{role}',"
                    f"decode('{handle_hash}','hex'),decode('{marker_hash}','hex'));",
                    role="cgai_actor_enrol_login",
                )
                == "t"
            )
        status, body = self.http(
            origin + "/signup",
            method="POST",
            body=json.dumps(
                {
                    "email": email,
                    "password": self.password,
                    "data": {"_cgai_enrolment": marker},
                }
            ),
            headers=("Content-Type: application/json",),
        )
        if status != 200:
            raise RuntimeError(f"Fictional signup failed: HTTP {status}")
        session = json.loads(body)
        subject = str(UUID(session["user"]["id"]))
        token = session["access_token"]
        status, body = self.http(origin + "/user", token=token)
        assert (
            status == 200 and "_cgai_enrolment" not in json.loads(body)["user_metadata"]
        )
        if role:
            finalize = f"SELECT app_access.finalize_enrolment(decode('{handle_hash}','hex'),'{subject}','{role}');"
            if label == "artisan-one":
                self.sql(
                    f"UPDATE auth.users SET email_confirmed_at = NULL WHERE id = '{subject}';",
                    role="supabase_auth_admin",
                )
                assert self.sql(finalize, role="cgai_actor_enrol_login") == "f"
                self.sql(
                    f"UPDATE auth.users SET email_confirmed_at = statement_timestamp(), "
                    f"raw_user_meta_data = jsonb_build_object('_cgai_enrolment','{marker}') "
                    f"WHERE id = '{subject}';",
                    role="supabase_auth_admin",
                )
                status, body = self.http(origin + "/user", token=token)
                assert (
                    status == 200
                    and "_cgai_enrolment" not in json.loads(body)["user_metadata"]
                )
            assert self.sql(finalize, role="cgai_actor_enrol_login") == "t"
        else:
            assert (
                self.sql(
                    f"SELECT count(*) FROM app_access.actor_accounts WHERE auth_user_id = '{subject}';"
                )
                == "0"
            )
        return subject, token

    def actor_query(self, role, subject, query, expected, *, read_only=False):
        mode = " READ ONLY" if read_only else ""
        result = self.sql(
            f"BEGIN{mode}; SET LOCAL cgai.profile_user_id = '{subject}'; {query}; COMMIT;",
            role=role,
        )
        if result != expected:
            raise RuntimeError(f"Unexpected synthetic assertion for {role}")

    def verify_password_signup(self):
        path = (
            ROOT
            / "supabase/migrations/20261218110000_add_staging_password_enrolment.sql"
        )
        self.sql(
            f"BEGIN;\n{path.read_text(encoding='utf-8')}\nINSERT INTO supabase_migrations.schema_migrations VALUES ('20261218110000');\nCOMMIT;",
            role="postgres",
        )
        for login in ("cgai_actor_enrol_login", "cgai_actor_lookup_login"):
            if login not in self.runtime_passwords:
                self.runtime_passwords[login] = secrets.token_hex(24)
                self.sql(
                    f"ALTER ROLE {login} LOGIN PASSWORD '{self.runtime_passwords[login]}';"
                )
        origin = f"http://{self.auth}:29999"
        for role in ("artisan", "buyer"):
            email = f"password-demo-{role}@example.test"
            marker = secrets.token_hex(32)
            handle_hash = hashlib.sha256(secrets.token_bytes(32)).hexdigest()
            marker_hash = hashlib.sha256(marker.encode()).hexdigest()
            reserve = f"SELECT app_access.reserve_password_enrolment('{email}','{role}',decode('{handle_hash}','hex'),decode('{marker_hash}','hex'));"
            assert self.sql(reserve, role="cgai_actor_enrol_login") == "open"
            signup = json.dumps(
                {
                    "email": email,
                    "password": self.password,
                    "data": {"_cgai_enrolment": marker},
                }
            )
            status, body = self.http(
                origin + "/signup",
                method="POST",
                body=signup,
                headers=("Content-Type: application/json",),
            )
            assert status == 200
            session = json.loads(body)
            assert session.get("access_token") and session["user"]["email_confirmed_at"]
            subject = str(UUID(session["user"]["id"]))
            assert self.sql(reserve, role="cgai_actor_enrol_login") == "bound"
            assert self.http(
                origin + "/signup",
                method="POST",
                body=signup,
                headers=("Content-Type: application/json",),
            )[0] in (400, 422)
            status, body = self.http(
                origin + "/token?grant_type=password",
                method="POST",
                body=json.dumps({"email": email, "password": self.password}),
                headers=("Content-Type: application/json",),
            )
            assert status == 200 and json.loads(body)["user"]["id"] == subject
            legacy = f"SELECT app_access.finalize_enrolment(decode('{handle_hash}','hex'),'{subject}','{role}');"
            assert self.sql(legacy, role="cgai_actor_enrol_login") == "f"
            finish = f"SELECT app_access.finalize_enrolment(decode('{handle_hash}','hex'),'{subject}','{role}','password_unverified');"
            assert (
                self.sql(
                    finish.replace(
                        f"'{role}','password_unverified'",
                        "'operator','password_unverified'",
                    ),
                    role="cgai_actor_enrol_login",
                )
                == "f"
            )
            assert self.sql(finish, role="cgai_actor_enrol_login") == "t"
            assert self.sql(finish, role="cgai_actor_enrol_login") == "t"
            assert self.sql(reserve, role="cgai_actor_enrol_login") == "consumed"
            assert (
                self.sql(
                    f"SELECT reason FROM app_access.actor_role_events WHERE auth_user_id='{subject}';"
                )
                == "signup_password_unverified"
            )
            self.actor_query(
                "cgai_actor_lookup_login",
                subject,
                "SELECT role FROM app_access.actor_accounts",
                role,
                read_only=True,
            )
            print(
                f"PASS isolated {role} password signup, login, duplicate denial, proof separation and unverified provenance",
                flush=True,
            )
        operator, _ = self.signup("password-demo-operator")
        assert (
            self.sql(
                f"SET ROLE cgai_actor_maintenance; SELECT app_access.assign_reviewed_actor('{operator}','operator','trusted_provision');"
            )
            == "t"
        )
        status, body = self.http(
            origin + "/token?grant_type=password",
            method="POST",
            body=json.dumps(
                {
                    "email": "password-demo-operator@example.test",
                    "password": self.password,
                }
            ),
            headers=("Content-Type: application/json",),
        )
        assert status == 200 and json.loads(body)["user"]["id"] == operator
        self.actor_query(
            "cgai_actor_lookup_login",
            operator,
            "SELECT role FROM app_access.actor_accounts",
            "operator",
            read_only=True,
        )
        print("PASS existing trusted Operator password login", flush=True)

    def verify_actors(self):
        self.sql(
            (FIXTURES / "staging_rehearsal_catalog.sql").read_text(encoding="utf-8")
        )
        assert (
            self.sql("""SELECT EXISTS (
            SELECT FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a
            WHERE d.defaclrole = 'supabase_admin'::regrole AND d.defaclnamespace = 'public'::regnamespace
              AND a.grantee = 'anon'::regrole AND a.privilege_type = 'SELECT')""")
            == "t"
        )
        print(
            "PASS ACLs, RLS, definer paths and removal of temporary role grants",
            flush=True,
        )
        for role in (
            "cgai_profile_login",
            "cgai_publication_login",
            "cgai_actor_lookup_login",
            "cgai_actor_enrol_login",
            "cgai_buyer_login",
            "cgai_operator_login",
        ):
            password = secrets.token_hex(24)
            self.runtime_passwords[role] = password
            self.sql(f"ALTER ROLE {role} LOGIN PASSWORD '{password}';")
            assert (
                self.sql(
                    "SELECT current_user = session_user AND "
                    "(SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid());",
                    role=role,
                )
                == "t"
            )
        artisan, _ = self.signup("artisan-one", "artisan")
        other_artisan, _ = self.signup("artisan-two", "artisan")
        buyer, buyer_token = self.signup("buyer-one", "buyer")
        other_buyer, _ = self.signup("buyer-two", "buyer")
        operator, _ = self.signup("operator")
        self.sql(
            f"SET ROLE cgai_actor_maintenance; "
            f"SELECT app_access.assign_reviewed_actor('{operator}','operator','trusted_provision');"
        )
        assert (
            self.sql(
                f"SELECT role FROM app_access.actor_accounts WHERE auth_user_id = '{operator}';"
            )
            == "operator"
        )
        fixture = (FIXTURES / "staging_rehearsal_artisan.sql").read_text(
            encoding="utf-8"
        )
        self.sql(
            fixture.replace("{artisan}", artisan)
            .replace("{other_artisan}", other_artisan)
            .replace("{byte_size}", str(len(PHOTO)))
        )
        self.actor_query(
            "cgai_profile_login",
            artisan,
            "SELECT app_access.require_active_artisan(false) "
            "AND (SELECT count(*) = 1 FROM public.portfolios) "
            "AND (SELECT count(*) = 1 FROM product_ai.analyses) "
            "AND (SELECT count(*) = 1 FROM public.product_images)",
            "t",
            read_only=True,
        )
        self.actor_query(
            "cgai_profile_login",
            other_artisan,
            "SELECT (SELECT count(*) = 0 FROM public.portfolios) "
            "AND (SELECT count(*) = 0 FROM product_ai.analyses) "
            "AND (SELECT count(*) = 0 FROM public.product_images)",
            "t",
        )
        self.actor_query(
            "cgai_profile_login",
            artisan,
            "SELECT marketplace.approve('00000000-0000-4000-8000-000000000011',1,true,10)",
            "t",
        )
        self.actor_query(
            "cgai_buyer_login",
            buyer,
            "INSERT INTO gallery.saved_items(buyer_id,kind,target) "
            f"VALUES ('{buyer}','artisan','artisan-0000000000000001'); "
            "SELECT app_access.require_dashboard_actor('buyer',true) "
            "AND (SELECT count(*) = 1 FROM gallery.saved_items) "
            "AND (SELECT count(*) = 2 FROM gallery.current_items) "
            "AND marketplace.place_order('00000000-0000-4000-8000-000000000014',"
            "1,1200,'LKR',2,gen_random_uuid()) IS NOT NULL",
            "t",
        )
        self.actor_query(
            "cgai_buyer_login",
            other_buyer,
            "SELECT (SELECT count(*) = 0 FROM gallery.saved_items) "
            "AND (SELECT count(*) = 0 FROM marketplace.orders_for('buyer'))",
            "t",
            read_only=True,
        )
        self.actor_query(
            "cgai_profile_login",
            artisan,
            "SELECT (SELECT count(*) = 1 FROM marketplace.orders_for('artisan')) "
            "AND NOT marketplace.fulfil((SELECT (o->>'reference')::uuid "
            "FROM marketplace.orders_for('artisan') o),'processing')",
            "t",
        )
        self.actor_query(
            "cgai_operator_login",
            operator,
            "SELECT app_access.require_dashboard_actor('operator',false) "
            "AND (SELECT count(*) > 0 FROM operations.sources) "
            "AND (marketplace.monitor() #>> '{counts,pending}') = '1'",
            "t",
            read_only=True,
        )
        self.actor_query(
            "cgai_operator_login", buyer, "SELECT marketplace.monitor() IS NULL", "t"
        )
        self.actor_query(
            "cgai_buyer_login",
            operator,
            "SELECT app_access.require_dashboard_actor('buyer',false)",
            "f",
        )
        assert (
            self.sql(
                "SELECT NOT has_table_privilege(current_user,'public.portfolios','SELECT');",
                role="cgai_buyer_login",
            )
            == "t"
        )
        self.sql(
            "SELECT id FROM product_ai.analyses;",
            role="cgai_operator_login",
            expected_error="permission denied for schema product_ai",
        )
        self.actor_query(
            "cgai_profile_login",
            artisan,
            "DELETE FROM public.portfolio_publications WHERE slug = 'artisan-0000000000000001' RETURNING slug",
            "artisan-0000000000000001",
        )
        self.actor_query(
            "cgai_buyer_login",
            buyer,
            "SELECT (SELECT count(*) = 0 FROM gallery.current_items) "
            "AND (SELECT count(*) = 1 FROM marketplace.orders_for('buyer'))",
            "t",
            read_only=True,
        )
        print(
            "PASS Auth trigger, six TLS/SCRAM logins, three actors, private data and pending payments",
            flush=True,
        )
        image_key = self.sql(
            f"BEGIN READ ONLY; SET LOCAL cgai.profile_user_id = '{artisan}'; "
            f"SELECT object_key FROM public.product_images WHERE byte_size = {len(PHOTO)}; COMMIT;",
            role="cgai_profile_login",
        )
        assert image_key.endswith(".webp")
        return buyer_token, image_key

    def verify_storage(self, buyer_token, image_key):
        origin = f"http://{self.storage}:25000"
        service = self.token("service_role")
        self.start(
            self.storage,
            STORAGE,
            values={
                "SERVER_PORT": "25000",
                "ANON_KEY": self.token("anon"),
                "SERVICE_KEY": service,
                "POSTGREST_URL": "http://127.0.0.1:9",
                "PGRST_JWT_SECRET": self.jwt_secret,
                "DATABASE_URL": self.database_url("supabase_storage_admin"),
                "DB_INSTALL_ROLES": "false",
                "FILE_SIZE_LIMIT": "2097152",
                "STORAGE_BACKEND": "file",
                "FILE_STORAGE_BACKEND_PATH": "/tmp/rehearsal-storage",
                "TENANT_ID": "rehearsal",
                "REGION": "local",
                "GLOBAL_S3_BUCKET": "rehearsal",
                "IS_MULTITENANT": "false",
            },
        )
        self.wait_http(origin + "/status")
        # The standalone image expects the provider bootstrap to grant API roles
        # access to storage; object visibility is still enforced by its RLS.
        self.sql(
            """
            GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
            GRANT SELECT, INSERT, UPDATE, DELETE ON storage.buckets, storage.objects
                TO anon, authenticated, service_role;
            GRANT SELECT ON storage.buckets, storage.objects TO postgres;
            """,
            role="supabase_storage_admin",
        )
        assert (
            self.sql(
                "SELECT count(*) = 2 FROM pg_tables WHERE schemaname = 'storage' "
                "AND tablename IN ('buckets', 'objects') AND rowsecurity;"
            )
            == "t"
        )
        status, _ = self.http(
            origin + "/bucket",
            method="POST",
            token=service,
            body=json.dumps(
                {
                    "id": "product-images",
                    "name": "product-images",
                    "public": False,
                    "allowed_mime_types": ["image/webp"],
                    "file_size_limit": 2097152,
                }
            ),
            headers=("Content-Type: application/json",),
        )
        if status not in (200, 201):
            raise RuntimeError(f"Private bucket creation failed: HTTP {status}")
        path = origin + "/object/product-images/" + image_key
        status, _ = self.http(
            path,
            token=service,
            method="POST",
            body=PHOTO,
            headers=("Content-Type: image/webp",),
        )
        if status not in (200, 201):
            raise RuntimeError(f"Private upload failed: HTTP {status}")
        private = origin + "/object/authenticated/product-images/" + image_key
        status, body = self.http(private, token=service)
        assert status == 200 and body.startswith("RIFF") and "WEBP" in body
        for token in (None, buyer_token):
            assert self.http(private, token=token)[0] in (400, 401, 403, 404)
        assert self.http(origin + "/object/public/product-images/" + image_key)[0] in (
            400,
            404,
        )
        print(
            "PASS Auth and private Storage HTTP with no PostgREST service", flush=True
        )

    def token(self, role):
        def encode(data):
            return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

        header = encode(b'{"alg":"HS256","typ":"JWT"}')
        body = encode(
            json.dumps({"role": role, "exp": int(time.time()) + 300}).encode()
        )
        signing_input = f"{header}.{body}"
        signature = hmac.digest(
            self.jwt_secret.encode(), signing_input.encode(), "sha256"
        )
        return f"{signing_input}.{encode(signature)}"

    def cleanup(self):
        for container in reversed(self.containers):
            self.docker("rm", "--force", "--volumes", container)
        if self.created_network:
            self.docker("network", "rm", self.network)


def main():
    if not __debug__:
        raise RuntimeError("Rehearsal assertions must be enabled")
    rehearsal = Rehearsal()
    try:
        rehearsal.start_database()
        rehearsal.bootstrap_database()
        rehearsal.start_auth()
        rehearsal.run_migrations()
        buyer, image_key = rehearsal.verify_actors()
        rehearsal.verify_storage(buyer, image_key)
        rehearsal.verify_password_signup()
        preflight = ROOT / "docs/deployment/staging-preflight.sql"
        rehearsal.sql(preflight.read_text(encoding="utf-8"), role="postgres")
        print("PASS hosted preflight SQL against the isolated catalog", flush=True)
    finally:
        rehearsal.cleanup()


if __name__ == "__main__":
    main()

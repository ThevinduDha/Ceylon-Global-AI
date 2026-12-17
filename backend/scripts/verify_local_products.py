"""Opt-in product integration. All synthetic records are retained for review."""

import asyncio
import os
import secrets
import sys
from contextlib import ExitStack
from io import BytesIO
from uuid import UUID, uuid4

import httpx
from PIL import Image
from pydantic import SecretStr

from app.core.config import Settings
from app.main import create_app
from scripts.product_storage_cli import local_storage_secret
from scripts.smoke_local_supabase_auth import (
    API_URL,
    MAILPIT_URL,
    SmokeTestError,
    open_auth,
    read_cli_key,
    read_local_database_json,
    verified_temporary_session,
)
from scripts.verify_local_business_onboarding import (
    BUSINESS,
    bearer,
    checked,
    mail_ids,
    otp,
)
from scripts.verify_local_otp_lifecycle import check_mailpit_configuration
from scripts.verify_local_profile_runtime_access import require, verify_ports

PRODUCTS = "/me/products"


def preserved(identities):
    excluded = ",".join(f"'{UUID(str(identity))}'::uuid" for identity in identities)
    mask = f"NOT IN ({excluded})" if excluded else "IS NOT NULL"
    storage = (
        "WHERE split_part(name,'/',1) NOT IN "
        f"(SELECT id::text FROM public.business_profiles WHERE owner_profile_id IN ({excluded}))"
        if excluded
        else ""
    )
    return read_local_database_json(
        f"""SELECT json_build_object(
        'auth', (SELECT md5(jsonb_agg(to_jsonb(u) ORDER BY id)::text) FROM auth.users u WHERE id {mask}),
        'profiles', (SELECT md5(jsonb_agg(to_jsonb(p) ORDER BY id)::text) FROM public.profiles p WHERE id {mask}),
        'business', (SELECT md5(jsonb_agg(to_jsonb(b) ORDER BY id)::text) FROM public.business_profiles b
            WHERE owner_profile_id {mask}),
        'objects', (SELECT md5(jsonb_agg(to_jsonb(o) ORDER BY id)::text) FROM storage.objects o {storage})
        )""",
        "Preserved local record fingerprints",
    )


def inbox(mail):
    response = mail.get("/api/v1/messages", params={"limit": 500})
    require(response.is_success, "Could not verify existing Mailpit messages")
    return {item["ID"] for item in response.json()["messages"] or []}


def fixture_image():
    with Image.new("RGB", (420, 320), "#1e6458") as synthetic, BytesIO() as output:
        exif = Image.Exif()
        exif[274] = 6
        exif[270] = "Synthetic private source metadata"
        synthetic.save(output, format="JPEG", exif=exif)
        return output.getvalue()


async def exercise(settings, accounts, signup_token, cleanup):
    app = create_app(settings)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as api,
        httpx.AsyncClient(
            base_url=API_URL,
            trust_env=False,
            follow_redirects=False,
            timeout=5,
        ) as provider,
    ):
        first, second = [bearer(token) for _, token in accounts]
        checked(await api.get(PRODUCTS), 401, "Missing session", "AUTH_REQUIRED")
        checked(
            await api.get(PRODUCTS, headers=bearer(signup_token)),
            403,
            "Signup session",
            "FORBIDDEN",
        )
        checked(
            await api.get(PRODUCTS, headers=first),
            409,
            "Missing profile",
            "PROFILE_REQUIRED",
        )
        business = []
        for headers in (first, second):
            checked(
                await api.post(
                    "/me/profile",
                    headers=headers,
                    json={"full_name": "Synthetic Product Maker"},
                ),
                201,
                "Profile setup",
            )
            checked(
                await api.get(PRODUCTS, headers=headers),
                409,
                "Missing business",
                "ONBOARDING_REQUIRED",
            )
            row = checked(
                await api.post(
                    "/me/onboarding/complete", headers=headers, json=BUSINESS
                ),
                201,
                "Business setup",
            )
            business.append(row["id"])
        cleanup["business_ids"] = business
        ids = []
        payload = {
            "name": "Batik Écharpe බතික් துணி",
            "category": "accessory",
            "craft_type": "batik",
            "selling_price": "0",
            "production_cost": "19.90",
            "currency": "LKR",
        }
        key = {**first, "Idempotency-Key": str(uuid4())}
        saved = checked(
            await api.post(PRODUCTS, headers=key, json=payload), 201, "Create product"
        )
        ids.append(saved["id"])
        cleanup["product_ids"] = ids
        require(
            saved["selling_price"] == "0.00" and saved["production_cost"] == "19.90",
            "Money lost precision",
        )
        replay = checked(
            await api.post(
                PRODUCTS, headers=key, json={**payload, "selling_price": "0.00"}
            ),
            200,
            "Canonical create replay",
        )
        require(replay == saved, "Replay changed the product")
        peer = checked(
            await api.post(
                PRODUCTS,
                headers={**second, "Idempotency-Key": str(uuid4())},
                json={**payload, "name": "Other tenant sample"},
            ),
            201,
            "Other owner create",
        )
        ids.append(peer["id"])
        path = f"{PRODUCTS}/{saved['id']}"
        for needle, count in [
            ("BATIK", 1),
            ("ÉCHARPE", 1),
            ("බතික්", 1),
            ("துணி", 1),
            ("%", 0),
            ("_", 0),
            ("Other tenant", 0),
        ]:
            page = checked(
                await api.get(
                    PRODUCTS,
                    headers=first,
                    params={"q": needle, "category": "accessory"},
                ),
                200,
                "Unicode and literal search",
            )
            require(
                len(page["items"]) == count,
                "Unicode search or owner isolation differed",
            )
        checked(
            await api.get(path, headers=second),
            404,
            "Cross-owner product",
            "RESOURCE_NOT_FOUND",
        )
        changed = {**payload, "description": "A hand-dyed textile"}
        equivalent = checked(
            await api.put(
                path, headers=first, json={"product": payload, "expected_revision": 1}
            ),
            200,
            "Equivalent edit",
        )
        require(equivalent == saved, "Equivalent update advanced revision")
        revised = checked(
            await api.put(
                path, headers=first, json={"product": changed, "expected_revision": 1}
            ),
            200,
            "Product edit",
        )
        require(revised["revision"] == 2, "Product edit did not increment")
        checked(
            await api.put(
                path, headers=first, json={"product": changed, "expected_revision": 1}
            ),
            409,
            "Stale product edit",
            "PRODUCT_VERSION_CONFLICT",
        )
        active = checked(
            await api.put(
                path + "/status",
                headers=first,
                json={"status": "active", "expected_revision": 2},
            ),
            200,
            "Activate",
        )["product"]
        require(active["revision"] == 3, "Activation revision differed")

        source = fixture_image()
        image_path = path + "/images"
        upload_key = {**first, "Idempotency-Key": str(uuid4())}

        async def send(url: str, revision: int, headers=None, replace=False):
            request_headers = headers or {**first, "Idempotency-Key": str(uuid4())}
            return await api.request(
                "PUT" if replace else "POST",
                url,
                headers=request_headers,
                files={"file": ("ignored.txt", source, "application/octet-stream")},
                data={
                    "expected_revision": str(revision),
                    "alt_text": "Synthetic fabric",
                },
            )

        result = checked(
            await send(image_path, 3, upload_key), 201, "First image upload"
        )
        first_id = result["image_id"]
        cleanup["image_ids"] = [first_id]
        require(
            checked(await send(image_path, 3, upload_key), 200, "Upload replay")
            == result,
            "Equivalent upload did not replay",
        )
        first_url = f"{image_path}/{first_id}"
        object_key = f"{business[0]}/{saved['id']}/{first_id}.webp"
        cleanup["storage_keys"] = [object_key]
        private = await api.get(first_url, headers=first)
        require(
            private.status_code == 200
            and private.headers.get("content-type") == "image/webp"
            and private.headers.get("cache-control") == "private, no-store",
            "Private image delivery differed",
        )
        with Image.open(BytesIO(private.content)) as image:
            require(
                image.size == (320, 420)
                and not image.getexif()
                and "xmp" not in image.info,
                "Orientation or metadata removal differed",
            )
        checked(
            await api.get(first_url, headers=second),
            404,
            "Cross-owner image",
            "RESOURCE_NOT_FOUND",
        )

        publishable = settings.local_supabase_publishable_key.get_secret_value()
        for identity_headers in ({}, first, second):
            provider_headers = {"apikey": publishable, **identity_headers}
            for table in ("products", "product_images"):
                direct = await provider.get(
                    "/rest/v1/" + table,
                    params={"select": "id"},
                    headers=provider_headers,
                )
                require(
                    direct.status_code in (401, 403)
                    and direct.json().get("code") == "42501",
                    "Direct Data API did not return the expected permission denial",
                )
            for route in ("object/authenticated", "object/public"):
                direct = await provider.get(
                    f"/storage/v1/{route}/product-images/{object_key}",
                    headers=provider_headers,
                )
                require(
                    direct.status_code in (400, 401, 403, 404),
                    "An ordinary caller reached private Storage",
                )
            listed = await provider.post(
                "/storage/v1/object/list/product-images",
                headers=provider_headers,
                json={"prefix": f"{business[0]}/{saved['id']}"},
            )
            require(
                listed.status_code in (400, 401, 403, 404)
                or (listed.is_success and listed.json() == []),
                "An ordinary caller could list private Storage",
            )
            direct_write = await provider.post(
                f"/storage/v1/object/product-images/{business[0]}/{saved['id']}/{uuid4()}.webp",
                headers={**provider_headers, "Content-Type": "image/webp"},
                content=private.content,
            )
            require(
                direct_write.status_code in (400, 401, 403, 404),
                "An ordinary caller could write private Storage",
            )

        revision = 4
        for _ in range(5):
            result = checked(
                await send(image_path, revision), 201, "Add image to limit"
            )
            cleanup["image_ids"].append(result["image_id"])
            cleanup["storage_keys"].append(
                f"{business[0]}/{saved['id']}/{result['image_id']}.webp"
            )
            revision = result["product"]["revision"]
        checked(
            await send(image_path, revision),
            409,
            "Exactly six image limit",
            "IMAGE_LIMIT_REACHED",
        )
        ordered_ids = list(reversed(cleanup["image_ids"]))
        ordered = checked(
            await api.put(
                image_path,
                headers=first,
                json={
                    "expected_revision": revision,
                    "images": [{"image_id": i, "alt_text": None} for i in ordered_ids],
                },
            ),
            200,
            "Reorder and select primary",
        )["product"]
        require(
            ordered["primary_image"]["id"] == ordered_ids[0],
            "Primary selection differed",
        )
        replacement = checked(
            await send(first_url, ordered["revision"], replace=True),
            200,
            "Replace at limit",
        )
        cleanup["image_ids"].append(replacement["image_id"])
        cleanup["storage_keys"].append(
            f"{business[0]}/{saved['id']}/{replacement['image_id']}.webp"
        )
        checked(await api.get(first_url, headers=first), 404, "Retired image")
        current = replacement["product"]
        removed = checked(
            await api.delete(
                f"{image_path}/{replacement['image_id']}",
                headers=first,
                params={"expected_revision": current["revision"]},
            ),
            200,
            "Retire replacement",
        )
        require(
            len(removed["product"]["images"]) == 5, "Removal did not compact image list"
        )
        archived = checked(
            await api.put(
                path + "/status",
                headers=first,
                json={
                    "status": "archived",
                    "expected_revision": removed["product"]["revision"],
                },
            ),
            200,
            "Archive",
        )
        require(
            not checked(
                await api.get(PRODUCTS, headers=first),
                200,
                "Default list after archive",
            )["items"],
            "Archived product remained in default list",
        )
        restored = checked(
            await api.put(
                path + "/status",
                headers=first,
                json={
                    "status": "draft",
                    "expected_revision": archived["product"]["revision"],
                },
            ),
            200,
            "Restore",
        )
        require(
            restored["product"]["status"] == "draft"
            and len(restored["product"]["images"]) == 5,
            "Restore changed private image data",
        )
        print(
            "Two-owner product operations, Unicode search, real private image delivery and direct access denial passed."
        )


def main():
    if sys.argv[1:] != ["--local-disposable"]:
        print(
            "Use --local-disposable to create and retain two synthetic local businesses."
        )
        return 2
    if os.name == "nt":
        os.environ["DOCKER_HOST"] = "npipe:////./pipe/docker_engine"
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    cleanup = {"auth": {}, "mailpit_ids": []}
    try:
        verify_ports()
        check_mailpit_configuration()
        key = read_cli_key()
        settings = Settings().model_copy(
            update={
                "local_auth": True,
                "local_supabase_url": API_URL,
                "local_supabase_publishable_key": SecretStr(key),
                "local_product_storage_secret": local_storage_secret(),
            }
        )
        baseline = preserved([])
        with httpx.Client(
            base_url=MAILPIT_URL, trust_env=False, follow_redirects=False, timeout=5
        ) as mail:
            before_mail = inbox(mail)
            try:
                with ExitStack() as stack:
                    accounts = []
                    for _ in range(2):
                        email = f"product-verify-{uuid4().hex}@example.test"
                        auth = stack.enter_context(open_auth(API_URL, key, None))
                        credentials = {
                            "email": email,
                            "password": secrets.token_urlsafe(28),
                        }
                        signup = auth.sign_up(credentials)
                        require(
                            signup.user is not None and signup.session is None,
                            "Unexpected local signup",
                        )
                        identity = UUID(signup.user.id)
                        cleanup["auth"][email] = str(identity)
                        proof = auth.verify_otp(
                            {
                                "email": email,
                                "type": "signup",
                                "token": otp(mail, email, set()),
                            }
                        )
                        stack.enter_context(
                            verified_temporary_session(
                                auth, proof, email, str(identity)
                            )
                        )
                        signup_token = proof.session.access_token
                        login = auth.sign_in_with_password(credentials)
                        stack.enter_context(
                            verified_temporary_session(
                                auth, login, email, str(identity)
                            )
                        )
                        accounts.append((identity, login.session.access_token))
                    asyncio.run(exercise(settings, accounts, signup_token, cleanup))
            finally:
                for email in cleanup["auth"]:
                    cleanup["mailpit_ids"].extend(sorted(mail_ids(mail, email)))
                require(
                    inbox(mail) - set(cleanup["mailpit_ids"]) == before_mail,
                    "Unrelated Mailpit records changed",
                )
                require(
                    preserved(cleanup["auth"].values()) == baseline,
                    "Unrelated Auth, profile, business or Storage rows changed",
                )
                print(
                    "Unrelated Auth, profile, business, Storage and Mailpit records preserved."
                )
        return 0
    except SmokeTestError as exc:
        print(exc)
        return 1
    except Exception as exc:  # noqa: BLE001 - provider failures can include credentials
        print(f"Live product verification stopped ({type(exc).__name__}).")
        return 1
    finally:
        print(f"Retained disposable cleanup candidates: {cleanup}")


if __name__ == "__main__":
    raise SystemExit(main())

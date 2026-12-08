"""Verify Step 6.4 in loopback Chromium with two retained disposable accounts."""

import json
import os
import secrets
import shutil
import subprocess
import sys
from contextlib import ExitStack
from uuid import UUID, uuid4

import httpx

from scripts.smoke_local_supabase_auth import (
    API_URL,
    MAILPIT_URL,
    SmokeTestError,
    open_auth,
    read_cli_key,
    read_local_database_json,
)
from scripts.verify_local_business_onboarding import BUSINESS, checked, mail_ids
from scripts.verify_local_product_browser import (
    FRONTEND,
    HERO,
    LONG_NAME,
    account,
    catalogue,
    inbox,
    preserved,
    require,
    synthetic_photo,
    verify_ports,
)

ARTIFACTS = FRONTEND / "tests" / "products" / "test-results" / "editor"
PRODUCT_BUCKET = "product-images"


def product_fingerprints(records):
    ids = [
        f"'{UUID(record['business_id'])}'::uuid"
        for record in records
        if "business_id" in record
    ]
    mask = f"NOT IN ({','.join(ids)})" if ids else "IS NOT NULL"
    return read_local_database_json(
        f"""SELECT json_build_object(
        'products', (SELECT md5(jsonb_agg(to_jsonb(p) ORDER BY id)::text)
            FROM public.products p WHERE business_id {mask}),
        'images', (SELECT md5(jsonb_agg(to_jsonb(i) ORDER BY id)::text)
            FROM public.product_images i WHERE business_id {mask}),
        'bucket', (SELECT md5(to_jsonb(b)::text) FROM storage.buckets b WHERE id = 'product-images'),
        'ledger', (SELECT jsonb_agg(version ORDER BY version) FROM supabase_migrations.schema_migrations)
        )""",
        "Preserved local products, private bucket and migration ledger",
    )


def catalogue_scope(record):
    business = UUID(record["business_id"])
    return read_local_database_json(
        f"""SELECT json_build_object(
        'product_ids', ARRAY(SELECT id FROM public.products WHERE business_id = '{business}' ORDER BY id),
        'images', COALESCE((SELECT jsonb_agg(jsonb_build_object(
            'id', i.id, 'product_id', i.product_id, 'state', i.state, 'object_key', i.object_key
            ) ORDER BY i.id) FROM public.product_images i WHERE business_id = '{business}'), '[]'::jsonb),
        'physical_object_keys', ARRAY(SELECT name FROM storage.objects WHERE
            bucket_id = 'product-images' AND split_part(name, '/', 1) = '{business}' ORDER BY name)
        )""",
        "Exact disposable catalogue ownership",
    )


def atelier_catalogues(api, tokens, records, artifacts):
    records[0].update(product_ids=[], image_ids=[], object_keys=[])
    hero, _, _ = catalogue(api, tokens[0], records[0])
    solo = checked(
        api.post(
            "/me/products",
            headers={**tokens[1], "Idempotency-Key": str(uuid4())},
            json={
                "name": "Cinnamon Border Textile",
                "category": "home_textile",
                "craft_type": "handloom",
                "materials": ["cotton"],
            },
        ),
        201,
        "Create disposable single-catalogue product",
    )
    checked(
        api.post(
            f"/me/products/{solo['id']}/images",
            headers={**tokens[1], "Idempotency-Key": str(uuid4())},
            files={
                "file": (
                    "sample.png",
                    (artifacts / "sample-2.png").read_bytes(),
                    "image/png",
                )
            },
            data={
                "expected_revision": str(solo["revision"]),
                "alt_text": "Synthetic ochre textile pattern",
            },
        ),
        201,
        "Create single-catalogue review photo",
    )
    return {
        "CEYLON_ATELIER_HERO_ID": hero,
        "CEYLON_ATELIER_HERO_NAME": HERO,
        "CEYLON_ATELIER_LONG_NAME": LONG_NAME,
        "CEYLON_ATELIER_SOLO_ID": solo["id"],
    }


def run():
    atelier = sys.argv[1:] == ["--local-disposable", "--atelier"]
    if not atelier and sys.argv[1:] != ["--local-disposable"]:
        print(
            "Use --local-disposable with optional --atelier to retain exact isolated local fixtures."
        )
        return 2
    if os.name == "nt":
        os.environ["DOCKER_HOST"] = "npipe:////./pipe/docker_engine"
        os.environ.pop("DOCKER_CONTEXT", None)
    node = shutil.which("node")
    require(node is not None, "Node is required for the local Chromium runner")
    artifacts = ARTIFACTS.with_name("atelier") if atelier else ARTIFACTS
    browser_artifacts = artifacts.relative_to(FRONTEND).as_posix()
    manifest = artifacts / "cleanup-candidates.json"
    require(
        not manifest.exists(),
        "An editor fixture manifest already exists. Preserve it before starting a separate run.",
    )
    verify_ports()
    key = read_cli_key()
    records = [{}, {}]
    emails = [f"editor-verify-{uuid4().hex}@example.test" for _ in records]
    password = secrets.token_urlsafe(28)
    with (
        httpx.Client(
            base_url=MAILPIT_URL, trust_env=False, follow_redirects=False, timeout=10
        ) as mail,
        httpx.Client(
            base_url="http://127.0.0.1:8000",
            trust_env=False,
            follow_redirects=False,
            timeout=10,
        ) as api,
        httpx.Client(
            base_url="http://localhost:3000",
            trust_env=False,
            follow_redirects=False,
            timeout=30,
        ) as web,
    ):
        require(
            api.get("/me/products").status_code == 401,
            "Start the Storage-enabled FastAPI service first",
        )
        require(
            web.get("/products/new").status_code in (303, 307, 308),
            "Start the local Auth-enabled Next.js server first",
        )
        before, before_products, before_inbox = (
            preserved([]),
            product_fingerprints([]),
            inbox(mail),
        )
        artifacts.mkdir(parents=True, exist_ok=True)
        palettes = (
            ("#d5d5ca", "#244859", "#1c3b4b", "#e6d6a7"),
            ("#e6d2aa", "#a15e32", "#8b4a29", "#f1dc9e"),
            ("#d6dac9", "#426b57", "#345b47", "#e4d6a2"),
        )
        for index, palette in enumerate(palettes, start=1):
            (artifacts / f"sample-{index}.png").write_bytes(
                synthetic_photo(palette, index)
            )

        try:
            with ExitStack() as stack:
                tokens = []
                for email, record in zip(emails, records, strict=True):
                    auth = stack.enter_context(open_auth(API_URL, key, None))
                    headers = account(auth, mail, email, password, stack, record)
                    checked(
                        api.post(
                            "/me/profile",
                            headers=headers,
                            json={"full_name": "Synthetic Product Editor"},
                        ),
                        201,
                        "Create disposable editor profile",
                    )
                    profile = checked(
                        api.post(
                            "/me/onboarding/complete",
                            headers=headers,
                            json={**BUSINESS, "name": "Synthetic Handloom Studio"},
                        ),
                        201,
                        "Create disposable editor business",
                    )
                    record["business_id"] = profile["id"]
                    tokens.append(headers)
                atelier_env = (
                    atelier_catalogues(api, tokens, records, artifacts)
                    if atelier
                    else {}
                )
                specs = (
                    ["atelier.spec.ts", "editor.spec.ts"]
                    if atelier
                    else ["editor.spec.ts"]
                )
                result = subprocess.run(
                    [
                        node,
                        "node_modules/@playwright/test/cli.js",
                        "test",
                        "--config",
                        "playwright.products.config.ts",
                        "--output",
                        browser_artifacts + "/live",
                        *specs,
                    ],
                    cwd=FRONTEND,
                    env=dict(
                        os.environ,
                        CEYLON_PRODUCTS_BROWSER="1",
                        CEYLON_EDITOR_EMAIL_A=emails[0],
                        CEYLON_EDITOR_EMAIL_B=emails[1],
                        CEYLON_EDITOR_PASSWORD=password,
                        CEYLON_EDITOR_ARTIFACTS=browser_artifacts,
                        **atelier_env,
                    ),
                    timeout=360,
                    check=False,
                )
        finally:
            for record in records:
                if "email" in record:
                    record["mailpit_ids"] = sorted(mail_ids(mail, record["email"]))
                if "business_id" in record:
                    record.update(catalogue_scope(record))
            manifest.write_text(
                json.dumps({"bucket": PRODUCT_BUCKET, "owners": records}, indent=2)
                + "\n",
                encoding="utf-8",
            )
            require(
                inbox(mail)
                - {
                    message
                    for record in records
                    for message in record.get("mailpit_ids", [])
                }
                == before_inbox,
                "Unrelated Mailpit messages changed",
            )
            require(
                preserved(
                    [
                        record["auth_profile_id"]
                        for record in records
                        if "auth_profile_id" in record
                    ]
                )
                == before,
                "Unrelated Auth, profile, business or Storage records changed",
            )
            require(
                product_fingerprints(records) == before_products,
                "Unrelated products, image metadata, bucket or migration ledger changed",
            )
            print(
                f"Preserved unrelated data and {len(before_inbox)} existing Mailpit messages."
            )
            print(
                f"Exact retained fixture identifiers: frontend/{browser_artifacts}/cleanup-candidates.json"
            )
        return result.returncode


def main():
    try:
        return run()
    except SmokeTestError as exc:
        print(exc)
    except Exception as exc:  # noqa: BLE001 - provider and subprocess exceptions can carry credentials
        print(f"Product editor verification stopped ({type(exc).__name__}).")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())

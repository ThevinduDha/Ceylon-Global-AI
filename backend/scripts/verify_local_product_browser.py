"""Seed a disposable local catalogue through FastAPI and verify it in Chromium."""

import json
import os
import secrets
import shutil
import subprocess
import sys
from contextlib import ExitStack
from io import BytesIO
from uuid import UUID, uuid4

import httpx
from PIL import Image, ImageDraw

from scripts.smoke_local_supabase_auth import (
    API_URL,
    MAILPIT_URL,
    SmokeTestError,
    open_auth,
    read_cli_key,
    verified_temporary_session,
)
from scripts.verify_local_business_onboarding import (
    BUSINESS,
    bearer,
    checked,
    mail_ids,
    otp,
)
from scripts.verify_local_onboarding_browser import FRONTEND
from scripts.verify_local_products import inbox, preserved
from scripts.verify_local_profile_runtime_access import require, verify_ports

ARTIFACTS = FRONTEND / "tests" / "products" / "test-results" / "visual"
PRODUCTS = "/me/products"
HERO = "Écharpe Indigo · බතික්"
LONG_NAME = "கைத்தறி பருத்தித் துணி · අතින් වියන ලද කපු රෙදිපිළි සහ මුද්‍රිත වර්ණ රටා"
ARCHIVED = "Archived trial weave"


def synthetic_photo(palette, variation):
    background, fabric, ink, detail = palette
    with Image.new("RGB", (840, 630), background) as image, BytesIO() as buffer:
        draw = ImageDraw.Draw(image)
        draw.polygon([(100, 98), (733, 77), (756, 556), (75, 574)], fill=detail)
        draw.rectangle((123, 104, 710, 541), fill=fabric)
        for y in range(108, 541, 4):
            draw.line((123, y, 710, y), fill=ink, width=1)
        draw.rectangle((144, 126, 689, 522), outline=detail, width=2)
        for y in range(168, 503, 62):
            for x in range(177, 672, 65):
                shift = variation * 7 if (y // 62) % 2 else 0
                draw.polygon(
                    [
                        (x + shift, y - 20),
                        (x + shift + 19, y),
                        (x + shift, y + 20),
                        (x + shift - 19, y),
                    ],
                    fill=fabric,
                    outline=detail,
                    width=2,
                )
                draw.ellipse((x + shift - 4, y - 4, x + shift + 4, y + 4), fill=detail)
        image.save(buffer, "PNG", optimize=True)
        return buffer.getvalue()


def account(auth, mail, email, password, stack, record):
    credentials = {"email": email, "password": password}
    signup = auth.sign_up(credentials)
    require(
        signup.user is not None
        and signup.user.email == email
        and signup.session is None,
        "Disposable signup did not return the expected identity",
    )
    identity = UUID(signup.user.id)
    record.update(email=email, auth_profile_id=str(identity))
    proof = auth.verify_otp(
        {"email": email, "type": "signup", "token": otp(mail, email, set())}
    )
    stack.enter_context(verified_temporary_session(auth, proof, email, str(identity)))
    login = auth.sign_in_with_password(credentials)
    stack.enter_context(verified_temporary_session(auth, login, email, str(identity)))
    return bearer(login.session.access_token)


def catalogue(api, headers, record):
    products = record["product_ids"]
    samples = [
        {
            "name": HERO,
            "category": "accessory",
            "craft_type": "batik",
            "description": "A synthetic review sample with an indigo wax-resist pattern. Fine lines frame repeated diamond motifs.",
            "materials": ["cotton"],
            "colours": ["blue", "white"],
            "production_technique": "wax_resist",
            "length": "142.50",
            "width": "34.00",
            "dimension_unit": "cm",
            "weight": "95.00",
            "weight_unit": "g",
            "selling_price": "0.00",
            "currency": "LKR",
            "availability": "made_to_order",
            "lead_time_days": 0,
        },
        {
            "name": LONG_NAME,
            "category": "textile_fabric",
            "craft_type": "handloom",
            "materials": ["cotton", "linen"],
            "colours": ["green", "beige"],
            "production_technique": "hand_weaving",
        },
        {
            "name": "Ochre border · table runner",
            "category": "home_textile",
            "craft_type": "other_handmade_textile",
            "materials": ["linen"],
            "colours": ["yellow", "brown"],
        },
        {"name": ARCHIVED, "category": "textile_fabric", "craft_type": "handloom"},
        *[
            {
                "name": f"Collection study {n:02d}",
                "category": "apparel",
                "craft_type": "batik",
            }
            for n in range(1, 19)
        ],
    ]
    rows = []
    for sample in samples:
        product = checked(
            api.post(
                PRODUCTS,
                headers={**headers, "Idempotency-Key": str(uuid4())},
                json=sample,
            ),
            201,
            "Create disposable catalogue row",
        )
        products.append(product["id"])
        rows.append(product)
    for row, status in [(rows[0], "active"), (rows[3], "archived")]:
        changed = checked(
            api.put(
                f"{PRODUCTS}/{row['id']}/status",
                headers=headers,
                json={"status": status, "expected_revision": row["revision"]},
            ),
            200,
            "Set disposable lifecycle",
        )["product"]
        rows[0 if status == "active" else 3] = changed
    palettes = [
        ("#d5d5ca", "#244859", "#1c3b4b", "#e6d6a7"),
        ("#d6dac9", "#426b57", "#345b47", "#e4d6a2"),
        ("#e6d2aa", "#a15e32", "#8b4a29", "#f1dc9e"),
    ]
    for index in (2, 1, 0):
        row = rows[index]
        for photo in range(2 if index == 0 else 1):
            result = checked(
                api.post(
                    f"{PRODUCTS}/{row['id']}/images",
                    headers={**headers, "Idempotency-Key": str(uuid4())},
                    files={
                        "file": (
                            "synthetic.png",
                            synthetic_photo(palettes[index], photo),
                            "image/png",
                        )
                    },
                    data={
                        "expected_revision": str(row["revision"]),
                        "alt_text": f"Synthetic textile pattern, view {photo + 1}",
                    },
                ),
                201,
                "Create disposable private image",
            )
            image_id = result["image_id"]
            record["image_ids"].append(image_id)
            record["object_keys"].append(
                f"{record['business_id']}/{row['id']}/{image_id}.webp"
            )
            row = result["product"]
        rows[index] = row
    return rows[0]["id"], rows[0]["primary_image"]["id"], rows[3]["id"]


def main():
    if sys.argv[1:] != ["--local-disposable"]:
        print("Use --local-disposable to retain two isolated local review fixtures.")
        return 2
    if os.name == "nt":
        os.environ["DOCKER_HOST"] = "npipe:////./pipe/docker_engine"
        os.environ.pop("DOCKER_CONTEXT", None)
    node = shutil.which("node")
    if not node:
        print("Node is required for the local Chromium runner.")
        return 1
    records = [
        {"product_ids": [], "image_ids": [], "object_keys": []} for _ in range(2)
    ]
    emails = [f"product-verify-{uuid4().hex}@example.test" for _ in records]
    password = secrets.token_urlsafe(28)
    try:
        verify_ports()
        key = read_cli_key()
        with (
            httpx.Client(
                base_url=MAILPIT_URL, trust_env=False, follow_redirects=False, timeout=5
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
                timeout=15,
            ) as web,
        ):
            require(
                api.get(PRODUCTS).status_code == 401,
                "Start the Storage-enabled project backend before running this verifier",
            )
            require(
                web.get("/products").status_code in (303, 307, 308),
                "Start the admitted Next.js development server before running this verifier",
            )
            before, before_inbox = preserved([]), inbox(mail)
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
                                json={"full_name": "Synthetic Review Owner"},
                            ),
                            201,
                            "Create disposable display profile",
                        )
                        business = checked(
                            api.post(
                                "/me/onboarding/complete",
                                headers=headers,
                                json={**BUSINESS, "name": "Synthetic Textile Studio"},
                            ),
                            201,
                            "Create disposable review business",
                        )
                        record["business_id"] = business["id"]
                        tokens.append(headers)
                    product_id, image_id, archived_id = catalogue(
                        api, tokens[0], records[0]
                    )
                    env = dict(
                        os.environ,
                        CEYLON_PRODUCTS_BROWSER="1",
                        CEYLON_PRODUCTS_EMAIL_A=emails[0],
                        CEYLON_PRODUCTS_EMAIL_B=emails[1],
                        CEYLON_PRODUCTS_PASSWORD=password,
                        CEYLON_PRODUCTS_HERO_ID=product_id,
                        CEYLON_PRODUCTS_HERO_NAME=HERO,
                        CEYLON_PRODUCTS_IMAGE_ID=image_id,
                        CEYLON_PRODUCTS_ARCHIVED_ID=archived_id,
                        CEYLON_PRODUCTS_LONG_NAME=LONG_NAME,
                    )
                    result = subprocess.run(
                        [
                            node,
                            "node_modules/@playwright/test/cli.js",
                            "test",
                            "--config",
                            "playwright.products.config.ts",
                        ],
                        cwd=FRONTEND,
                        env=env,
                        timeout=360,
                        check=False,
                    )
            finally:
                for record in records:
                    record["mailpit_ids"] = (
                        sorted(mail_ids(mail, record["email"]))
                        if "email" in record
                        else []
                    )
                ARTIFACTS.mkdir(parents=True, exist_ok=True)
                (ARTIFACTS / "cleanup-candidates.json").write_text(
                    json.dumps(
                        {"bucket": "product-images", "owners": records}, indent=2
                    )
                    + "\n",
                    encoding="utf-8",
                )
                require(
                    inbox(mail) - {i for r in records for i in r["mailpit_ids"]}
                    == before_inbox,
                    "Unrelated Mailpit messages changed",
                )
                require(
                    preserved(
                        [
                            r["auth_profile_id"]
                            for r in records
                            if "auth_profile_id" in r
                        ]
                    )
                    == before,
                    "Unrelated Auth, profile, business or Storage records changed",
                )
                print(
                    "Preservation verified. Exact retained fixture identifiers are in frontend/tests/products/test-results/visual/cleanup-candidates.json."
                )
        return result.returncode
    except SmokeTestError as exc:
        print(exc)
        return 1
    except Exception as exc:  # noqa: BLE001 - provider failures may carry credentials
        print(f"Product browser verification stopped ({type(exc).__name__}).")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

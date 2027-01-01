"""Exercise simulated payments on fresh, disconnected Docker resources only."""

import json
import secrets
import sys
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

from scripts.rehearse_staging import FIXTURES, PHOTO, ROOT, Rehearsal

MIGRATION = ROOT / "supabase/migrations/20261231100000_add_payment_simulation.sql"
PRODUCT = "00000000-0000-4000-8000-000000000011"
ASSET = "00000000-0000-4000-8000-000000000014"


def query(run, role, actor, sql):
    return run.sql(
        f"BEGIN; SET LOCAL cgai.profile_user_id='{actor}'; {sql}; COMMIT;", role=role
    )


def main():
    if sys.argv[1:] != ["--disposable"] or not __debug__:
        raise SystemExit("Use --disposable with assertions enabled.")
    run = Rehearsal()
    try:
        run.start_database()
        run.bootstrap_database()
        run.start_auth()
        run.run_migrations()
        for role in (
            "cgai_profile_login",
            "cgai_actor_enrol_login",
            "cgai_buyer_login",
            "cgai_operator_login",
            "cgai_payment_login",
        ):
            password = secrets.token_hex(24)
            run.runtime_passwords[role] = password
            run.sql(f"ALTER ROLE {role} LOGIN PASSWORD '{password}';")
        artisan, _ = run.signup("simulation-artisan", "artisan")
        other_artisan, _ = run.signup("simulation-other-artisan", "artisan")
        buyer, _ = run.signup("simulation-buyer", "buyer")
        other_buyer, _ = run.signup("simulation-other-buyer", "buyer")
        operator, _ = run.signup("simulation-operator")
        assert (
            run.sql(
                f"SET ROLE cgai_actor_maintenance; SELECT app_access.assign_reviewed_actor('{operator}','operator','trusted_provision');"
            )
            == "t"
        )
        source = (FIXTURES / "staging_rehearsal_artisan.sql").read_text(
            encoding="utf-8"
        )
        run.sql(
            source.replace("{artisan}", artisan)
            .replace("{other_artisan}", other_artisan)
            .replace("{byte_size}", str(len(PHOTO)))
        )
        assert (
            query(
                run,
                "cgai_profile_login",
                artisan,
                f"SELECT marketplace.approve('{PRODUCT}',1,true,10)",
            )
            == "t"
        )
        provider_key = str(uuid4())
        provider = json.loads(
            query(
                run,
                "cgai_buyer_login",
                buyer,
                f"SELECT marketplace.place_order('{ASSET}',1,1200,'LKR',2,'{provider_key}')",
            )
        )
        before = run.sql("SELECT to_jsonb(o) FROM marketplace.orders o")
        migration = MIGRATION.read_text(encoding="utf-8")
        run.sql("BEGIN;\n" + migration + "\nROLLBACK;", role="postgres")
        assert run.sql("SELECT to_jsonb(o) FROM marketplace.orders o") == before
        assert (
            run.sql(
                "SELECT count(*) FROM information_schema.columns WHERE table_schema='marketplace' AND table_name='orders' AND column_name='payment_mode'"
            )
            == "0"
        )
        run.sql("BEGIN;\n" + migration + "\nCOMMIT;", role="postgres")
        assert (
            run.sql("SELECT to_jsonb(o) - 'payment_mode' FROM marketplace.orders o")
            == before
        )
        print(
            "PASS full 24-migration baseline, forward migration and rollback preserve existing provider order",
            flush=True,
        )

        def place(key):
            return query(
                run,
                "cgai_buyer_login",
                buyer,
                f"SELECT marketplace.place_simulated_order('{ASSET}',1,1200,'LKR',2,'{key}')",
            )

        def complete(reference, outcome, actor=buyer):
            return query(
                run,
                "cgai_buyer_login",
                actor,
                f"SELECT marketplace.simulate_payment('{reference}','{outcome}')",
            )

        assert place(provider_key) == ""
        assert complete(provider["reference"], "success") == ""
        refs = {}
        for outcome, status in (
            ("success", "verified"),
            ("failed", "failed"),
            ("cancelled", "cancelled"),
        ):
            key = str(uuid4())
            pending = place(key)
            assert place(key) == pending
            order = json.loads(pending)
            ref = order["reference"]
            refs[outcome] = ref
            assert (
                order["payment_mode"] == "simulation"
                and order["payment_status"] == "pending"
            )
            assert complete(ref, outcome, other_buyer) == ""
            assert complete(ref, outcome, "") == ""
            assert (
                run.sql(
                    f"SELECT marketplace.notify('{ref}',2400,'LKR','verified','fictional-provider')",
                    role="cgai_payment_login",
                )
                == "f"
            )
            result = complete(ref, outcome)
            assert complete(ref, outcome) == result
            assert place(key) == result
            saved = json.loads(result)
            assert saved["payment_status"] == status
            assert saved["order_status"] == (
                "placed" if outcome == "success" else "cancelled"
            )
            assert saved["provider_reference"] is None
            assert (
                complete(ref, "cancelled" if outcome == "success" else "success") == ""
            )
            assert (
                json.loads(
                    query(
                        run,
                        "cgai_profile_login",
                        artisan,
                        "SELECT jsonb_agg(o) FROM marketplace.orders_for('artisan') o",
                    )
                )[-1]
                is not None
            )
        assert run.sql("SELECT remaining FROM marketplace.offers") == "6"
        assert (
            query(
                run,
                "cgai_buyer_login",
                other_buyer,
                "SELECT count(*) FROM marketplace.orders_for('buyer')",
            )
            == "0"
        )
        assert (
            query(
                run,
                "cgai_profile_login",
                other_artisan,
                "SELECT count(*) FROM marketplace.orders_for('artisan')",
            )
            == "0"
        )
        rows = json.loads(
            query(
                run,
                "cgai_profile_login",
                artisan,
                "SELECT jsonb_agg(o) FROM marketplace.orders_for('artisan') o",
            )
        )
        assert {
            o["reference"]: o["payment_status"]
            for o in rows
            if o["payment_mode"] == "simulation"
        } == {
            refs["success"]: "verified",
            refs["failed"]: "failed",
            refs["cancelled"]: "cancelled",
        }
        monitored = json.loads(
            query(run, "cgai_operator_login", operator, "SELECT marketplace.monitor()")
        )
        assert monitored["counts"] == {
            "pending": 1,
            "verified": 1,
            "failed": 1,
            "cancelled": 1,
        }
        assert monitored["totals"] == {"LKR": "2400.00"}
        assert len(monitored["recent"]) == 4
        assert (
            query(
                run,
                "cgai_profile_login",
                artisan,
                f"SELECT marketplace.fulfil('{refs['failed']}','processing')",
            )
            == "f"
        )
        assert (
            query(
                run,
                "cgai_profile_login",
                artisan,
                f"SELECT marketplace.fulfil('{refs['success']}','processing')",
            )
            == "t"
        )
        print(
            "PASS three outcomes, retries, stock release, cross-buyer denial and shared Buyer/Artisan/Operator state",
            flush=True,
        )

        pending = json.loads(place(str(uuid4())))
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(
                pool.map(
                    lambda outcome: complete(pending["reference"], outcome),
                    ("success", "failed"),
                )
            )
        assert sum(bool(result) for result in results) == 1
        chosen = json.loads(next(result for result in results if result))
        expected_remaining = "4" if chosen["payment_status"] == "verified" else "6"
        assert run.sql("SELECT remaining FROM marketplace.offers") == expected_remaining
        assert (
            run.sql(
                f"SELECT marketplace.notify('{provider['reference']}',2400,'LKR','verified','fixture-provider')",
                role="cgai_payment_login",
            )
            == "t"
        )
        for role in (
            "anon",
            "authenticated",
            "service_role",
            "cgai_operator_login",
            "cgai_profile_login",
            "cgai_payment_login",
        ):
            assert (
                run.sql(
                    f"SELECT has_function_privilege('{role}','marketplace.simulate_payment(uuid,text)','EXECUTE')"
                )
                == "f"
            )
        assert (
            run.sql(
                "SELECT has_table_privilege('cgai_buyer_login','marketplace.orders','UPDATE')"
            )
            == "f"
        )
        run.sql(
            "SELECT marketplace.simulate_payment(gen_random_uuid(),'success')",
            role="cgai_profile_login",
            expected_error="permission denied",
        )
        run.sql(
            f"SET ROLE cgai_actor_maintenance; SELECT app_access.assign_reviewed_actor('{buyer}','buyer','trusted_provision');"
        )
        assert complete(refs["success"], "success", operator) == ""
        print(
            "PASS concurrent conflicting outcomes settle once, provider separation and restricted grants",
            flush=True,
        )
    finally:
        run.cleanup()
        print(
            "Removed only this rehearsal's disposable containers and network",
            flush=True,
        )


if __name__ == "__main__":
    main()

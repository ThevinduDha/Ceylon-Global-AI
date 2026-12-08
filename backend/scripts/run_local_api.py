"""Run the local API on a selector loop compatible with async Psycopg on Windows."""

import asyncio
import sys

import uvicorn


def main() -> None:
    application = "app.main:app"
    if sys.argv[1:] == ["--product-storage"]:
        from app.core.config import Settings
        from app.main import create_app
        from scripts.product_storage_cli import local_storage_secret
        from scripts.smoke_local_supabase_auth import SmokeTestError

        try:
            settings = Settings()
            if not settings.local_auth or settings.environment != "development":
                raise SmokeTestError(
                    "Enable the existing local account flow before product Storage."
                )
            application = create_app(
                settings.model_copy(
                    update={
                        "local_product_storage_secret": local_storage_secret(),
                    }
                )
            )
        except SmokeTestError as exc:
            raise SystemExit(str(exc)) from None
    server = uvicorn.Server(
        uvicorn.Config(application, host="127.0.0.1", port=8000, access_log=False)
    )
    loop = (
        asyncio.SelectorEventLoop()
        if sys.platform == "win32"
        else asyncio.new_event_loop()
    )
    try:
        asyncio.set_event_loop(loop)
        loop.run_until_complete(server.serve())
        loop.run_until_complete(loop.shutdown_asyncgens())
    finally:
        asyncio.set_event_loop(None)
        loop.close()


if __name__ == "__main__":
    main()

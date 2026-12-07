"""Run the local API on a selector loop compatible with async Psycopg on Windows."""

import asyncio
import sys

import uvicorn


def main() -> None:
    server = uvicorn.Server(
        uvicorn.Config("app.main:app", host="127.0.0.1", port=8000, access_log=False)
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

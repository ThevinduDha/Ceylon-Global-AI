import asyncio
import hmac
from contextlib import AsyncExitStack, asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import SecretStr
from starlette.exceptions import HTTPException

from app.api.router import api_router
from app.api.routes.export_assessment import method_error
from app.core.config import Settings
from app.core.profile_database import (
    LocalActorEnrolDatabase,
    LocalActorLookupDatabase,
    LocalBuyerDatabase,
    LocalMarketDatabase,
    LocalOperatorDatabase,
    LocalPaymentDatabase,
    LocalProfileDatabase,
    LocalPublicationDatabase,
    LocalTradeDatabase,
    ProfileDatabaseError,
    open_local_profile_pool,
)
from app.core.staging import staging_database, validate_staging
from app.modules.export_consultant import QueryQuota, RestrictedAssessment
from app.modules.export_llama import LocalDraftProvider
from app.modules.export_response import response_provider
from app.modules.export_retrieval import VectorWorker
from app.modules.export_rule_evidence import (
    RULE_RECORDS,
    LocalRuleEvidence,
    ProofProvider,
    RuleRuntime,
)


def create_app(
    settings: Settings | None = None,
    *,
    export_worker: VectorWorker | None = None,
    regulatory_proofs: ProofProvider | None = None,
) -> FastAPI:
    config = settings if settings is not None else Settings()
    if config.hosted_staging:
        validate_staging(config)
    target = staging_database(config) if config.staging_enabled else None

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with AsyncExitStack() as resources:
            if config.local_vision_enabled:
                from app.modules.products.hybrid_vision import (
                    analyzer,
                    configured_runtime,
                )

                runtime = await asyncio.to_thread(configured_runtime, config)
                app.state.product_analyzer = analyzer(runtime)
                if not runtime.cpu:
                    app.state.product_embedding_encoder = runtime
            if config.gemini_product_enabled:
                from app.modules.products.gemini_vision import analyzer

                app.state.product_analyzer = analyzer(app.state.gemini_client)
            app.state.product_image_slots = asyncio.Semaphore(2)
            app.state.product_decode_slots = asyncio.Semaphore(1)
            app.state.product_analysis_slot = asyncio.Lock()
            app.state.product_embedding_slot = asyncio.Lock()
            app.state.auth_http = await resources.enter_async_context(
                httpx.AsyncClient(timeout=4, trust_env=False, follow_redirects=False)
            )
            pool = None
            lock = asyncio.Lock()
            publication_pool = None
            publication_lock = asyncio.Lock()

            async def get_profile_pool():
                nonlocal pool
                async with lock:
                    if pool is None:
                        if not config.account_enabled:
                            raise ProfileDatabaseError(
                                "Local profile access is disabled"
                            )
                        pool = await resources.enter_async_context(
                            open_local_profile_pool(
                                LocalProfileDatabase(
                                    config.profile_db_password,
                                    actor_enforced=config.actors_enabled,
                                    staging_target=target,
                                )
                            )
                        )
                    return pool

            app.state.get_profile_pool = get_profile_pool
            actor_pools = {}
            actor_lock = asyncio.Lock()

            async def get_actor_pool(*, enrolment: bool = False):
                async with actor_lock:
                    if not config.actors_enabled:
                        raise ProfileDatabaseError("Local actor access is disabled")
                    if enrolment not in actor_pools:
                        database = (
                            LocalActorEnrolDatabase(
                                config.actor_enrol_db_password, staging_target=target
                            )
                            if enrolment
                            else LocalActorLookupDatabase(
                                config.actor_lookup_db_password, staging_target=target
                            )
                        )
                        actor_pools[enrolment] = await resources.enter_async_context(
                            open_local_profile_pool(database)
                        )
                    return actor_pools[enrolment]

            app.state.get_actor_pool = get_actor_pool

            dashboard_pools = {}
            dashboard_lock = asyncio.Lock()

            async def get_dashboard_pool(role: str):
                async with dashboard_lock:
                    if not config.actors_enabled:
                        raise ProfileDatabaseError("Local dashboard access is disabled")
                    if role not in dashboard_pools:
                        databases = {
                            "buyer": (LocalBuyerDatabase, config.buyer_db_password),
                            "operator": (
                                LocalOperatorDatabase,
                                config.operator_db_password,
                            ),
                        }
                        database, password = databases[role]
                        dashboard_pools[role] = await resources.enter_async_context(
                            open_local_profile_pool(
                                database(password, staging_target=target)
                            )
                        )
                    return dashboard_pools[role]

            app.state.get_dashboard_pool = get_dashboard_pool
            payment_pool = None
            payment_lock = asyncio.Lock()

            async def get_payment_pool():
                nonlocal payment_pool
                async with payment_lock:
                    if payment_pool is None:
                        from app.modules.payhere import enabled

                        if not enabled(config):
                            raise ProfileDatabaseError("Sandbox payment is disabled")
                        payment_pool = await resources.enter_async_context(
                            open_local_profile_pool(
                                LocalPaymentDatabase(
                                    config.payment_db_password, staging_target=target
                                )
                            )
                        )
                    return payment_pool

            app.state.get_payment_pool = get_payment_pool

            async def get_publication_pool():
                nonlocal publication_pool
                async with publication_lock:
                    if publication_pool is None:
                        if not config.account_enabled:
                            raise ProfileDatabaseError(
                                "Local publication access is disabled"
                            )
                        publication_pool = await resources.enter_async_context(
                            open_local_profile_pool(
                                LocalPublicationDatabase(
                                    config.publication_db_password,
                                    staging_target=target,
                                )
                            )
                        )
                    return publication_pool

            app.state.get_publication_pool = get_publication_pool
            market_pool = None
            market_lock = asyncio.Lock()

            async def get_market_pool():
                nonlocal market_pool
                async with market_lock:
                    if market_pool is None:
                        if not config.account_enabled:
                            raise ProfileDatabaseError(
                                "Local market access is disabled"
                            )
                        market_pool = await resources.enter_async_context(
                            open_local_profile_pool(
                                LocalMarketDatabase(
                                    config.market_db_password, staging_target=target
                                )
                            )
                        )
                    return market_pool

            app.state.get_market_pool = get_market_pool
            trade_pool = None
            trade_lock = asyncio.Lock()

            async def get_trade_pool():
                nonlocal trade_pool
                async with trade_lock:
                    if trade_pool is None:
                        if not config.account_enabled:
                            raise ProfileDatabaseError(
                                "Local trade context is disabled"
                            )
                        trade_pool = await resources.enter_async_context(
                            open_local_profile_pool(
                                LocalTradeDatabase(
                                    config.retrieval_db_password, staging_target=target
                                )
                            )
                        )
                    return trade_pool

            app.state.get_trade_pool = get_trade_pool
            yield

    api = FastAPI(
        title=config.app_name,
        description="Backend API for the Ceylon Global AI platform",
        version=config.app_version,
        debug=config.debug and config.environment == "development",
        lifespan=lifespan,
    )
    api.state.settings = config
    api.state.export_rule_runtime = (
        RuleRuntime(
            RULE_RECORDS,
            regulatory_proofs,
            LocalRuleEvidence(
                config.regulatory_db_password, config.retrieval_db_password
            ).read,
        )
        if RULE_RECORDS and regulatory_proofs is not None and not config.staging_enabled
        else None
    )
    # The synchronous qualified retrieval worker has a loopback-only connection.
    # Staging must never give it hosted credentials or activate an unqualified worker.
    api.state.export_assessment = RestrictedAssessment(
        None if config.staging_enabled else export_worker,
        password=SecretStr("")
        if config.staging_enabled
        else config.retrieval_db_password,
    )
    local_draft = (
        LocalDraftProvider()
        if (
            config.local_consultant_article1_enabled
            or config.local_portfolio_description_enabled
        )
        and config.local_auth
        and config.environment == "development"
        else None
    )
    api.state.export_local_draft = (
        local_draft
        if config.local_consultant_article1_enabled
        and config.export_response_provider == "deterministic"
        else None
    )
    api.state.portfolio_local_draft = (
        local_draft if config.local_portfolio_description_enabled else None
    )
    api.state.gemini_client = None
    if config.gemini_enabled:
        from app.core.gemini import GeminiClient
        from app.modules.gemini_draft import GeminiDraft

        api.state.gemini_client = GeminiClient(config)
        if config.gemini_portfolio_enabled:
            api.state.portfolio_local_draft = GeminiDraft(api.state.gemini_client)
        if config.gemini_consultant_enabled:
            api.state.export_local_draft = GeminiDraft(api.state.gemini_client)
    api.state.portfolio_draft_quota = QueryQuota()
    api.state.export_quota = QueryQuota()
    api.state.readiness_quota = QueryQuota()
    api.state.export_response_provider = response_provider(
        config.export_response_provider
    )

    api.add_middleware(
        CORSMiddleware,
        allow_origins=config.cors_allowed_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )
    if config.staging_enabled:

        @api.middleware("http")
        async def staging_gateway(request: Request, call_next):
            sandbox_notification = (
                config.payhere_sandbox_enabled
                and request.method == "POST"
                and request.url.path == "/marketplace/payhere/notify"
            )
            if request.url.path != "/health" and not sandbox_notification:
                presented = request.headers.getlist("x-ceylon-staging-key")
                expected = config.staging_gateway_key.get_secret_value().encode()
                if len(presented) != 1 or not hmac.compare_digest(
                    presented[0].encode(), expected
                ):
                    return JSONResponse(
                        {"error": {"code": "FORBIDDEN", "message": "Access denied."}},
                        status_code=403,
                        headers={"Cache-Control": "no-store"},
                    )
            return await call_next(request)

    api.include_router(api_router)
    api.add_exception_handler(HTTPException, method_error)
    return api


app = create_app()

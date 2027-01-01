# Gemini setup for the reduced MVP

Prepared on 2026-12-31. No key, live Gemini request, billing activation or deployment was performed during implementation.

**January 1, 2027 owner decision:** keep all AI integrations disabled. The current
integration checkout is `feature/hackathon-mvp-completion`, with one phase branch
active at a time. The activation examples below are retained future setup
instructions, not the current enabled configuration or a current model-access
qualification. Recheck official model access, terms and unbilled availability
before any separately authorized activation. Operator runtime status reports
configuration only and makes no inference request.

## Model and account

Use `gemini-3.5-flash-lite`. Google currently documents text/image inputs, structured output and free-tier input/output pricing. New projects should use current models rather than the restricted older 2.5 family. Access and quotas still depend on the account, project and region. [Model capabilities and pricing](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Model availability](https://aistudio.google.com/docs/models)

The application never creates a billing account or switches to another model. A model allowlist, explicit free-project acknowledgement and a default 20-request UTC-day cap limit accidental use. That cap is in memory per backend process; restarting or using multiple workers resets/multiplies it. It cannot inspect or guarantee your Google billing state. Use one backend worker and an unbilled project. Do not enable paid services to work around a quota error. [Free and paid tiers](https://aistudio.google.com/docs/pricing)

## Obtain the API key

1. Sign in at [Google AI Studio API keys](https://aistudio.google.com/apikey) with an account you control.
2. Create/select a dedicated project for the hackathon. Confirm its billing is disabled and that AI Studio shows free-tier access. Do not attach a billing account, payment method or paid upgrade.
3. Create an API key in that project. AI Studio currently creates authorization keys restricted to the Generative Language API by default. Follow any project-verification requirement using Google's own interface; if free access is unavailable, leave the feature disabled.
4. Copy the key directly into the ignored backend environment file below. Do not paste it into chat, screenshots, browser code or Git. A new authorization key may take about a minute to activate. [Official key instructions](https://aistudio.google.com/docs/api-key)

## Configure the backend

Use the `backend/.env` belonging to the reviewed active checkout, preserving its existing authentication/database settings. Do not modify another worktree or cloud settings during this preparation. Real environment files must stay ignored.

```dotenv
CEYLON_GEMINI_API_KEY=replace_locally_with_your_key
CEYLON_GEMINI_MODEL=gemini-3.5-flash-lite
CEYLON_GEMINI_FREE_TIER_CONFIRMED=true
CEYLON_GEMINI_DAILY_REQUEST_LIMIT=20
CEYLON_GEMINI_ENABLED=true
CEYLON_GEMINI_PORTFOLIO_ENABLED=true
CEYLON_GEMINI_PRODUCT_ENABLED=true
CEYLON_GEMINI_CONSULTANT_ENABLED=true
```

Set `CEYLON_GEMINI_FREE_TIER_CONFIRMED=true` only after verifying the project is unbilled. Leave `CEYLON_GEMINI_ENABLED=false` until the real key is present. No Gemini variable or key belongs in `frontend/.env.local`, a `NEXT_PUBLIC_*` variable, a browser request or a command-line argument.

For a feature using Gemini, turn off its corresponding local switch:

```dotenv
CEYLON_LOCAL_PORTFOLIO_DESCRIPTION_ENABLED=false
CEYLON_LOCAL_VISION_ENABLED=false
CEYLON_LOCAL_CONSULTANT_ARTICLE1_ENABLED=false
```

The local Qwen/vision implementation and artifact checks are preserved. To use it later, disable the corresponding Gemini feature and restore that feature's existing local switch and retained model artifacts. Provider selection is explicit; a failed or uncertain remote request never silently retries or switches providers.

## Verify before a rollout

Restart the reviewed backend after changing its environment. From its `backend/` directory, using the configured Python 3.14 virtual environment:

```powershell
.\.venv314\Scripts\python.exe -m scripts.check_gemini
.\.venv314\Scripts\python.exe -m scripts.check_gemini --live
.\.venv314\Scripts\python.exe -m scripts.check_gemini --live --include-synthetic-image
```

The first command makes no network request. Each `--live` invocation sends one synthetic request and consumes quota. An isolated worktree can use the original checkout's virtual-environment Python executable with the worktree's `backend/` as the working directory. No check prints the key or raw provider errors. A transport pass establishes API reachability and structured output, not recognition accuracy or multilingual quality.

After the key works, test authenticated description generation in English, Sinhala and Tamil; manual editing and explicit save; selected-photo consent, suggestions and human confirmation; quota/error behavior; and supported evidence-backed consultant responses. Hosted testing and deployment require separate approval. These features are not marked live-verified while the key is missing.

## Data boundaries and MVP scope

Portfolio requests send only owner-confirmed craft/category/material codes and the selected language. Drafts must match reviewed multilingual wording and never save automatically. Product Intelligence sends only the authorized, prepared photo after explicit consent; visible suggestions require human review. It withholds material, technique and craft provenance claims that cannot be verified from an image. Product descriptions use the existing reviewed visual-description choices. The expanded manual craft catalogue does not qualify new categories for automatic recognition; non-textile analysis remains gated pending evaluation.

The Export Consultant reuses existing evidence selection, supported Article 1 wording, citations, owner checks and evidence rechecks. Gemini drafting does not populate a knowledge base or make regulatory decisions. Missing or unavailable evidence still produces the existing abstention/unavailable behavior. The current hosted staging boundary deliberately disables unqualified local retrieval; a hosted knowledge-reader rollout remains a separately reviewed dependency. General regulatory chat and uncited advice are not enabled.

Google's free tier may use inputs and outputs to improve its products. Do not upload confidential, personal or unlicensed photos. The Studio discloses this before photo processing. API calls use a fixed HTTPS endpoint, a server-only header, bounded payloads, timeouts, no redirects, no tools, no file/search APIs and no automatic retries. TLS verification stays enabled. [REST generation contract](https://aistudio.google.com/api-reference/generate-content) · [Service terms](https://aistudio.google.com/docs/terms)

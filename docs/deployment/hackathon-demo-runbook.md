# Lotus Bloom demo startup and recovery

Use Windows PowerShell on the verified local hackathon host. The repository contains the launcher and the synthetic image generator. A fresh checkout still needs the approved local Supabase data, restricted role credentials, cached CLI, project dependencies and retained model artifacts provisioned on that host.

## Local stack

1. Start Docker Desktop in Linux-container mode and let the existing lightweight Supabase project come up. From the repository root, list the project containers with `docker ps -a --filter "name=_Ceylon-Global-AI" --format "{{.Names}} {{.Status}}"`. If Docker Desktop stopped existing containers, start those same containers in Docker Desktop. The demo uses PostgreSQL, Kong, GoTrue, PostgREST, Storage and Mailpit.
2. If the containers were removed or a fresh database needs provisioning, use the [local Supabase runbook](local-supabase-development.md#start-and-stop) with the approved local schema and artifacts. Keep pending commercial and regulatory migrations outside the demo. Escalate a missing pre-provisioned stack to the project owner before running commands that initialize a database or apply migrations.
3. Use two separate PowerShell terminals from the repository root for the API and frontend. The [README](../../README.md#local-setup) covers Node dependencies and the Python virtual environment. Leave Docker running during short app restarts.

| Listener | Check |
| --- | --- |
| Next.js on 3000 | `http://localhost:3000/login` and `/artisans` return 200 |
| FastAPI on 8000 | `http://127.0.0.1:8000/health` returns 200 and anonymous `/me` returns 401 |
| Supabase gateway on 54321 | `/auth/v1/health` and `/storage/v1/status` return 200 at `http://127.0.0.1:54321` |
| PostgreSQL on 54322 | Loopback endpoint for the existing restricted database roles |
| Mailpit on 54324 | `http://127.0.0.1:54324` returns 200. Match signup messages to the new fictional address. |

## Credentials and runtime

| Setting | Where it comes from |
| --- | --- |
| `CEYLON_PROFILE_DB_PASSWORD`, `CEYLON_MARKET_DB_PASSWORD`, `CEYLON_RETRIEVAL_DB_PASSWORD` | Existing approved values in the API's ignored `backend/.env`, `.env.market` and `.env.retrieval`, respectively |
| `CEYLON_EVIDENCE_DB_PASSWORD` | Separate operator CLI configuration in ignored `backend/.env.ingestion` |
| `CEYLON_PUBLICATION_DB_PASSWORD`, `CEYLON_PUBLICATION_SIGNING_KEY` | API terminal only. Enter the existing restricted publication reader password at a hidden prompt. The launcher generates a signing key in the child process if none was provided. A restart with a fresh key expires pending preview approvals. |
| `CEYLON_LOCAL_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY` | Launcher captures the verified local publishable key from the cached CLI |
| `CEYLON_LOCAL_PRODUCT_STORAGE_SECRET` | Launcher obtains it through the existing checkout-verified Storage helper and passes it only to FastAPI |
| `CEYLON_ENVIRONMENT`, `CEYLON_LOCAL_AUTH`, `CEYLON_LOCAL_SUPABASE_URL`, `CEYLON_CORS_ALLOWED_ORIGINS`, `NEXT_PUBLIC_CEYLON_LOCAL_AUTH`, `NEXT_PUBLIC_LOCAL_SUPABASE_URL`, `CEYLON_API_ORIGIN` | Launcher selects the loopback development origins and local Auth |
| `CEYLON_LOCAL_VISION_ENABLED`, `CEYLON_LOCAL_VISION_RUNTIME`, `CEYLON_LOCAL_VISION_PYTHON`, `CEYLON_LOCAL_VISION_MODEL_DIR` | Launcher selects the pinned Studio CPU worker |
| `CEYLON_LOCAL_CONSULTANT_ARTICLE1_ENABLED`, `CEYLON_LOCAL_CONSULTANT_ARTICLE1_HISTORY_ENABLED`, `CEYLON_LOCAL_PORTFOLIO_DESCRIPTION_ENABLED`, `CEYLON_EXPORT_RESPONSE_PROVIDER` | Launcher enables the scoped local AI paths and keeps the deterministic Consultant fallback |

Keep CLI status output, hidden prompts, credentials and OTPs off the shared screen. If the publication reader credential is unavailable, use the private preview and the retained visitor evidence.

The existing Studio CPU interpreter lives at `backend/test-results/phase-13-2/candidate-cpu/Scripts/python.exe`. Its pinned OpenCLIP checkpoint is under `research/local/hybrid-evaluation/cache/1a25a446712ba5ee05982a381eed697ef9b435cf`. Consultant and portfolio drafting use `research/local/generation-preflight/Qwen_Qwen3.5-2B-Q4_K_M.gguf` and the retained `b13146-win-cpu-x64` llama.cpp bundle in the same directory. Copy the approved artifacts from the prepared demo environment when provisioning a new host. The application applies its existing integrity checks. The following preflight checks file presence without loading models or hashing them.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Check
```

In the **API terminal**, enter the publication reader credential before launching. Press Enter at the hidden prompt to use private preview only.

```powershell
$demoPublicationPassword = Read-Host 'Existing local publication reader password' -AsSecureString
try {
    $env:CEYLON_PUBLICATION_DB_PASSWORD = [System.Net.NetworkCredential]::new('', $demoPublicationPassword).Password
    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Api
} finally {
    Remove-Item Env:CEYLON_PUBLICATION_DB_PASSWORD -ErrorAction SilentlyContinue
    $demoPublicationPassword.Dispose()
    Remove-Variable demoPublicationPassword
}
```

In the **frontend terminal**:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Frontend
```

In a **third terminal**, check the routes and Auth and Mailpit configuration:

```powershell
$demoUrls = @(
    'http://localhost:3000/login', 'http://localhost:3000/artisans',
    'http://127.0.0.1:8000/health', 'http://127.0.0.1:8000/me',
    'http://127.0.0.1:54321/auth/v1/health', 'http://127.0.0.1:54321/storage/v1/status',
    'http://127.0.0.1:54324'
)
foreach ($demoUrl in $demoUrls) {
    curl.exe --silent --output NUL --max-time 15 --write-out "%{http_code} $demoUrl`n" $demoUrl
}
Set-Location backend
.\.venv314\Scripts\python.exe -B -m scripts.smoke_local_supabase_auth --check --cli-key
.\.venv314\Scripts\python.exe -B -c "from scripts.verify_local_otp_lifecycle import check_mailpit_configuration; check_mailpit_configuration(); print('Local Mailpit configuration verified')"
```

## Multi-actor startup and switching

Use the prepared Windows account and the existing checkout-local Supabase stack. Run the following from the repository root. Keep credentials and the initial password entry off the shared screen.

Load the existing H7.1 runtime configuration into each PowerShell process.

```powershell
$demoActorVaultPath = '.\backend\test-results\h7-1b\shared-local-credentials.dpapi'
$demoActorVaultSecure = ConvertTo-SecureString -String (Get-Content -Raw -LiteralPath $demoActorVaultPath)
$demoActorVault = [Net.NetworkCredential]::new('', $demoActorVaultSecure).Password | ConvertFrom-Json
$env:CEYLON_LOCAL_ACTOR_ACCESS = 'true'
$env:CEYLON_ACTOR_ENROLMENT_KEY = $demoActorVault.coordinator
```

In the API terminal, keep the profile credential in the existing ignored `backend/.env` and configure the four restricted actor and dashboard logins.

```powershell
$env:CEYLON_LOCAL_DEMO_ACCOUNTS = 'false'
$env:CEYLON_ACTOR_LOOKUP_DB_PASSWORD = $demoActorVault.lookup
$env:CEYLON_ACTOR_ENROL_DB_PASSWORD = $demoActorVault.enrol
$demoDashboardSecure = ConvertTo-SecureString -String (Get-Content -Raw -LiteralPath '.\backend\test-results\h7-4-7\dashboard-runtime.dpapi')
$demoDashboardVault = [Net.NetworkCredential]::new('', $demoDashboardSecure).Password | ConvertFrom-Json
$env:CEYLON_BUYER_DB_PASSWORD = $demoDashboardVault.cgai_buyer_login
$env:CEYLON_OPERATOR_DB_PASSWORD = $demoDashboardVault.cgai_operator_login
$demoActorVaultSecure.Dispose()
$demoDashboardSecure.Dispose()
Remove-Variable demoActorVault, demoActorVaultSecure, demoActorVaultPath, demoDashboardVault, demoDashboardSecure
$demoReaderSecure = Read-Host 'Existing local publication reader password (Enter to skip)' -AsSecureString
if ($demoReaderSecure.Length -gt 0) {
    $env:CEYLON_PUBLICATION_DB_PASSWORD = [Net.NetworkCredential]::new('', $demoReaderSecure).Password
}
$demoReaderSecure.Dispose()
Remove-Variable demoReaderSecure
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Api
```

In the frontend terminal, discard the temporary vault variables and explicitly opt in to the selector. The launcher loads the three existing passwords into the dedicated local Next.js process environment. Use the same command without `-EnableActorSwitching` for ordinary sign-in with the selector disabled.

```powershell
$demoActorVaultSecure.Dispose()
Remove-Variable demoActorVault, demoActorVaultSecure, demoActorVaultPath
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Frontend -EnableActorSwitching
```

Open `http://localhost:3000/login/artisan` and sign in to `artisan@demo.example` with the existing vault password using the private procedure in the H7.1 report. Use one browser tab for the presenter workspace. Choose **Switch demo actor** in the toolbar, then **Global Buyer Gallery**, **Intelligence Command Centre**, and **Artisan Atelier**. If the switch fails, use **Reload workspace** to recheck the session. The ordinary sign-out and portal links remain available at `/login/artisan`, `/login/buyer`, and `/login/operator`. Close both PowerShell terminals after stopping the applications to clear their process credentials. [H7.1 private sign-in and rehearsal gates](../architecture/hackathon-h7-1-multi-actor-authentication.md#start-the-accepted-local-demo)

Keep the fictional Artisan products and approved Buyer listing in their existing state. The publication reader is required for anonymous public discovery and showcase media. Preserve the final rehearsal checks for those routes and for the approved pre-existing Artisan login and historical private image. [H7.4–H7.7 evidence](../architecture/hackathon-h7-4-7-multi-actor-dashboards.md#verification-and-screenshots)

## Studio rehearsal and recovery

Keep one browser window open and check available RAM just before each AI segment with `node -p "Math.floor(require('node:os').freemem()/1048576)"`. Studio needs at least 3,072 MiB at worker entry and applies its existing post-import check. Allow 4,096 MiB before either local Qwen segment. Run Studio, Consultant and portfolio generation sequentially.

Before the demo, use the [fictional data recipe](../demo/hackathon-walkthrough.md#prepare-the-fictional-data) and perform one genuine Studio analysis on the private image. In DevTools Network verify HTTP 201 for the analysis POST. Review the model's suggestions or abstentions, save and explicitly confirm a review, then reopen Studio and verify that the same confirmed result and catalogue revision are recovered. Close DevTools before screen sharing. Keep the verified stack running. H6.3 records an intermittent cold-start import timeout at the existing 24-second worker deadline. The project owner accepted that risk for this local demo.

If Studio times out, retain the allowlisted API timing output and use **Edit manually**. Use the [backup plan](../demo/hackathon-walkthrough.md#backup-demonstration) for a live AI segment that cannot complete. If Auth or Storage fails, review the exact origins and existing restricted credentials. If publication fails, use the private preview and check the reader credential before preparing a fresh approval. Reload the authoritative saved revision before repeating a mutation whose result is uncertain.

Stop Next.js and FastAPI with Ctrl+C in their respective terminals and wait for ports 3000 and 8000 to close before relaunching. Close the API terminal when finished. Leave the existing Supabase stack running for routine app restarts. If a full shutdown is necessary, follow the [volume-preserving stop and Mailpit backup procedure](local-supabase-development.md#start-and-stop).

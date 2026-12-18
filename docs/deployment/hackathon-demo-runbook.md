# Lotus Bloom demo startup and recovery

Use Windows PowerShell on the verified local hackathon host. The repository contains the launcher and the synthetic image generator. A fresh checkout still needs the approved local Supabase data, restricted role credentials, cached CLI, project dependencies and retained model artifacts provisioned on that host.

## Local stack

1. Start Docker Desktop in Linux-container mode and let the existing lightweight Supabase project come up. From the repository root, list the project containers with `docker ps -a --filter "name=_Ceylon-Global-AI" --format "{{.Names}} {{.Status}}"`. If Docker Desktop stopped existing containers, start those same containers in Docker Desktop. The demo uses PostgreSQL, Kong, GoTrue, PostgREST, Storage and Mailpit.
2. If the containers were removed or a fresh database needs provisioning, use the [local Supabase runbook](local-supabase-development.md#start-and-stop) with the approved local schema and artifacts. Keep pending commercial and regulatory migrations outside the demo. Escalate a missing pre-provisioned stack to the project owner before running commands that initialize a database or apply migrations.
3. Use the one-command launcher from the repository root. The [README](../../README.md#local-setup) covers Node dependencies and the Python virtual environment. Leave Docker running during short app restarts.

| Listener | Check |
| --- | --- |
| Next.js on 3000 | `http://localhost:3000/portals` renders the workspace chooser |
| FastAPI on 8000 | `http://127.0.0.1:8000/health` returns 200 and anonymous `/me` returns 401 |
| Supabase gateway on 54321 | `/auth/v1/health` and `/storage/v1/status` return 200 at `http://127.0.0.1:54321` |
| PostgreSQL on 54322 | Loopback endpoint for the existing restricted database roles |
| Mailpit on 54324 | `http://127.0.0.1:54324` returns 200. Match signup messages to the new fictional address. |

## Credentials and runtime

| Setting | Where it comes from |
| --- | --- |
| `CEYLON_PROFILE_DB_PASSWORD`, `CEYLON_MARKET_DB_PASSWORD`, `CEYLON_RETRIEVAL_DB_PASSWORD` | Existing approved values in the API's ignored `backend/.env`, `.env.market` and `.env.retrieval`, respectively |
| Actor coordinator and restricted dashboard credentials | Start mode loads the existing Windows-encrypted H7.1 and H7.4–H7.7 vaults under `backend/test-results/` through the child launches. Use the Windows account that prepared them. The separate API and frontend modes accept `-ActorRuntime`. |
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
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Check -ActorRuntime
```

## Multi-actor startup and switching

From the repository root, launch both application listeners with one command.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -EnableActorSwitching
```

Start mode checks Auth, Storage and the PostgreSQL listener. Missing Mailpit is reported separately because password sessions can still work. The launcher reuses matching healthy listeners, starts missing ones on the pinned loopback addresses, waits for the API and workspace chooser, and reports public directory availability. An incompatible listener on either app port stops startup with a message. Check the local files under `backend/test-results/demo-startup/` if a newly launched process exits or times out.

**Shutdown.** Press **Ctrl+C** in the launcher terminal. The launcher stops the application process trees it started. Stop reused listeners from their original terminals when you need to restart them. Supabase should stay running.

**Publication reader.** If the prepared API settings already supply the approved reader password, startup uses it. Otherwise, start with a stopped API and add `-PromptPublicationReader` to the command. Enter the existing password in the secure prompt. Enter with an empty field keeps the existing configuration. The prompt passes the value only to the API launch. A running API must be stopped before it can load the password. When no signing key is configured, the API launch generates an ephemeral key. Reopen and reapprove any pending publication preview after a restart with a fresh key. If the approved password is unavailable, continue with the private preview and retained visitor evidence.

On the owner-prepared H8.7.1 stack, anonymous `GET http://127.0.0.1:8000/public/artisans` returned **200**, and the seeded showcase photo loaded for both a signed-out visitor and the Buyer. Reuse the healthy listeners when they already serve those paths. Verify withdrawal on a separate authorized fictional edition. Republishing an edition issues new public photo IDs, so use the seeded edition for read-only presentation. [Publication verification](../architecture/hackathon-h8-7-final-integration-and-acceptance.md#h871--live-publication-recovery)

The individual modes remain available for diagnosing one listener. Use two separate PowerShell terminals for these commands.

```powershell
# API terminal
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Api -ActorRuntime

# Frontend terminal
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Frontend -ActorRuntime -EnableActorSwitching
```

Open the workspace chooser at `http://localhost:3000/portals`. In a signed-out browser, choose **Try demo** on Artisan Atelier, Global Buyer Gallery, or Data Operator. The server reads the existing seeded account password from the prepared vault and opens a genuine session. In the workspace, **Switch workspace** opens another demo role and ends the previous session. The moon icon opens appearance preferences, and the account menu contains sign-out. Launch the frontend without `-EnableActorSwitching` to use ordinary sign-in and sign-out only.

For ordinary password sign-in, select **Sign in** on the corresponding workspace card. The existing aliases are `artisan@demo.example`, `buyer@demo.example`, and `operator@demo.example`. Use the owner’s password manager entry or the matching `artisan`, `buyer`, or `operator` field from the H7.1 vault. An active session offers **Open your workspace** and **Sign out** on the login screen.

If using the clipboard, turn off Windows clipboard history and sync first. Privately run this in a third PowerShell terminal under the prepared Windows account. Select the matching role by changing `$demoRole` among `artisan`, `buyer`, and `operator`. Paste into the matching password field and clear the clipboard immediately. The command copies the password without displaying it.

```powershell
$demoRole = 'artisan'
$demoSecure = ConvertTo-SecureString -String (Get-Content -Raw -LiteralPath '.\backend\test-results\h7-1b\shared-local-credentials.dpapi')
try {
    $demoPrivate = [Net.NetworkCredential]::new('', $demoSecure).Password | ConvertFrom-Json
    Set-Clipboard -Value $demoPrivate.$demoRole
} finally {
    $demoSecure.Dispose()
    Remove-Variable demoSecure, demoPrivate, demoRole -ErrorAction SilentlyContinue
}
```

Run `Set-Clipboard -Value ''` immediately after pasting into the password field.

To test Artisan or Buyer registration, use a fresh fictional address. Once the code form appears, choose **Open Mailpit inbox**. Mailpit opens at `http://127.0.0.1:54324` in a separate tab. Find the message addressed to your fictional account, copy its six-digit code, and return to the original form to verify. Then perform a fresh password sign-in. The recovery code form offers the same link. The button appears only on the canonical loopback app with demo access enabled. Registration keeps the generic response for duplicate addresses to protect account privacy. [H7.1 rehearsal gates](../architecture/hackathon-h7-1-multi-actor-authentication.md#conditional-acceptance-and-final-h7-rehearsal)

## Check the running stack

Run these checks in a third terminal. Health and anonymous responses confirm reachability. Complete a real portal login to verify actor admission.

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

## Studio rehearsal and recovery

Keep one browser window open and check available RAM just before each AI segment with `node -p "Math.floor(require('node:os').freemem()/1048576)"`. Studio needs at least 3,072 MiB at worker entry and applies its existing post-import check. Allow 4,096 MiB before either local Qwen segment. Run Studio, Consultant and portfolio generation sequentially.

Before the demo, use the [fictional data recipe](../demo/hackathon-walkthrough.md#prepare-the-fictional-data) and perform one genuine Studio analysis on the private image. In DevTools Network verify HTTP 201 for the analysis POST. Review the model's suggestions or abstentions, save and explicitly confirm a review, then reopen Studio and verify that the same confirmed result and catalogue revision are recovered. Close DevTools before screen sharing. Keep the verified stack running. H6.3 records an intermittent cold-start import timeout at the existing 24-second worker deadline. The project owner accepted that risk for this local demo.

If Studio reports an unavailable service, check the analysis POST and the allowlisted `vision worker` timings in the current launcher run's `api.err.log`. In the Artisan acceptance run, HTTP 503 `PROVIDER_UNAVAILABLE` corresponded to 2,243 MiB available before import, below the 3,072 MiB admission floor. HTTP 504 `ANALYSIS_TIMEOUT` corresponded to a different attempt that passed admission and exceeded the 24-second deadline during the pinned Transformers import, before loading model weights. Close unused browser tabs and other memory-heavy apps, keep the demo stack and the signed-in Artisan tab open, and recheck memory before retrying once. Use **Edit manually** and the [backup plan](../demo/hackathon-walkthrough.md#backup-demonstration) if the retry still times out. The CPU profile supports photo analysis, review and confirmation. The **Generate product intelligence** action is gated pending vector compatibility qualification. [Studio runtime and vector boundaries](../architecture/hackathon-h2-ai-product-studio.md)

If Auth or Storage fails, review the exact origins and existing restricted credentials. If publication fails, use the private preview and check the reader credential before preparing a fresh approval. Reload the authoritative saved revision before repeating a mutation whose result is uncertain.

Stop Next.js and FastAPI with Ctrl+C in their respective terminals and wait for ports 3000 and 8000 to close before relaunching. Close the API terminal when finished. Leave the existing Supabase stack running for routine app restarts. If a full shutdown is necessary, follow the [volume-preserving stop and Mailpit backup procedure](local-supabase-development.md#start-and-stop).

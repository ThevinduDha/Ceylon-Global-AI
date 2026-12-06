# Local Supabase development

Step 2.3.3.3.10 records Developer A's successful local Auth and REST smoke tests, signup and recovery smoke test, and restart verification for the lightweight stack.

## Prerequisites and configuration

- Use PowerShell on Windows with Node.js 22.18.0, npm, WSL2, and Docker Desktop running Linux containers. Use `npx.cmd supabase@3.5.0` from the repository root.
- Use the standard stack and `supabase/config.jsonc`. Leave the experimental stack disabled. Local and hosted PostgreSQL were both verified at 17.12. The local config selects major version 17 and the default storage engine.
- The local project ID is `Ceylon-Global-AI`. The Data API and migrations are enabled. New public objects created by `postgres` require explicit grants for Data API access. Seeding is disabled pending an approved dataset. Application schema, grants and RLS belong in reviewed migrations. [Database and migration conventions](../architecture/supabase.md)

## Start and stop

Start the lightweight stack from the repository root when it is stopped.

```powershell
npx.cmd supabase@3.5.0 start --exclude 'realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'
```

The standard stack keeps PostgreSQL, GoTrue, PostgREST, Kong and Mailpit. GoTrue and PostgREST use PostgreSQL. Kong fronts Auth and PostgREST and serves local email templates to GoTrue. GoTrue sends mail to Mailpit over the Docker network, so the host SMTP port can stay unpublished. CLI 3.5.0 recognizes every exclusion above. Its service selection ties Postgres Meta to Studio, imgproxy to Storage image transformation, and Logflare and Vector to Analytics.

Realtime, Storage, Studio, Edge Runtime, Analytics and the connection pooler are disabled in the config. The exclusions also cover their companion containers. Use the normal startup health checks.

Stop this project and keep its local data volumes with the following command. Leave `--no-backup` off.

```powershell
npx.cmd supabase@3.5.0 stop --project-id Ceylon-Global-AI
```

| Service | Local address |
| --- | --- |
| Application origin | `http://localhost:3000` |
| Kong API gateway | `http://127.0.0.1:54321` |
| GoTrue through Kong | `http://127.0.0.1:54321/auth/v1` |
| PostgREST through Kong | `http://127.0.0.1:54321/rest/v1` |
| PostgreSQL | `127.0.0.1:54322` |
| Shadow PostgreSQL, when a diff command needs it | `127.0.0.1:54320` |
| Mailpit inbox | `http://127.0.0.1:54324` |

Developer A verified that Docker published the gateway, database and Mailpit ports on IPv4 and IPv6 loopback addresses before and after restart. The CLI displays a generic network-accessibility warning. Check Docker's published host bindings for the actual listeners. Loopback bindings alone cannot establish complete network isolation.

## Auth and Mailpit

| Setting | Local configuration and hosted comparison |
| --- | --- |
| Providers | Auth and email signup enabled with email confirmation required. Anonymous sign-in, manual linking, SMS, external OAuth and third-party Auth are disabled, in line with the development baseline. |
| Password and email changes | Minimum 12 characters, no composition rules, secure password change enabled, current-password requirement disabled, and confirmation required at both email addresses for changes. |
| Codes and sessions | Six-digit email OTPs expire after 600 seconds. The resend interval is 60 seconds. JWTs expire after 3,600 seconds. Refresh rotation is enabled with a 10-second reuse interval. |
| Site and redirects | `http://localhost:3000` is the canonical browser origin. The additional Auth redirect allowlist is empty because the approved flows use same-origin form posts and plain links to the app. |
| Delivery and rate limits | Local Auth uses Mailpit. Hosted development uses custom Gmail SMTP and is subject to its configured Auth cap and Gmail quota. The exact hosted cap was not recorded. The local file retains `auth.rate_limit.email_sent = 2`, which the standard CLI applies only with custom SMTP. CLI 3.5.0 supplies `360000` emails per hour to GoTrue on the Mailpit path. The 60-second resend interval remains configured separately. The file also retains the generated refresh, signup/sign-in and OTP verification limits of 150, 30 and 30 per five minutes per IP, respectively. Verify effective throttling at runtime before relying on it. |

Keep local accounts, keys, signing material and data separate from hosted development. Mailpit captures messages locally, so leave external SMTP unconfigured and keep Gmail credentials out of local files. The existing frontend and backend Supabase clients require an HTTPS project origin. The smoke utility uses its own client for the local HTTP gateway. [Hosted Auth settings](supabase-auth-configuration.md)

## Run the smoke checks manually

From the repository root, run the read-only mode to check the gateway without creating an account or sending mail.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.smoke_local_supabase_auth --check --cli-key
```

`--cli-key` is the recommended workflow for both modes. It verifies that the running Kong container belongs to the `Ceylon-Global-AI` project and this checkout. From that checkout it runs `npx.cmd --offline --no-install supabase@3.5.0 status --workdir . -o json`, captures the result in memory, and uses only the publishable key if the reported API origin is exactly `http://127.0.0.1:54321`. Use a terminal with access to Docker Desktop and the cached CLI. A failed lookup stops the check without switching key sources. The utility rejects HTTP redirects, disables environment proxies, and uses no application environment credentials. [Supabase CLI status](https://supabase.com/docs/reference/cli/supabase-status)

To use the manual hidden prompt, omit `--cli-key` and paste only the local publishable key value from this stack's startup or status summary. Keep raw status output and keys out of shared logs.

| Read-only probe | Expected on the standard CLI 3.5.0 stack |
| --- | --- |
| `GET /auth/v1/health` | `200` without a key. |
| `GET /auth/v1/settings` | `200` with and without a key. Email is available, signup is enabled, and email auto-confirmation is off. |
| `GET /auth/v1/user` | `401` without a bearer. With only the local publishable key, Kong supplies an anonymous bearer and Auth responds with `403 bad_jwt` because the bearer has no user subject. |
| GET of the reserved missing relation under `/rest/v1/` | `404 PGRST205` with and without the publishable key. This identifies a response from PostgREST without an application table or row read. |

If manual key entry yields `401 no_authorization` on the keyed user probe, rerun with `--check --cli-key`. A synthetic nonmatching key reproduced the response, but the original interactive failures remain unexplained. Kong maps the matching local publishable key to an anonymous bearer, which GoTrue rejects with `403 bad_jwt` on the user endpoint. The script requires this exact response and fails on unexpected access. PostgREST reachability establishes neither table grants nor RLS behavior. [GoTrue bearer handling](https://github.com/supabase/auth/blob/v2.199.0/internal/api/auth.go) · [PostgREST response codes](https://docs.postgrest.org/en/stable/references/errors.html)

For approved signup and recovery, run the following from `backend/` in an interactive terminal. Type `RUN` to confirm account creation. The utility then retrieves the local key and runs the read-only preflight. Enter two distinct disposable passwords at the hidden prompts. The utility creates a unique `@example.test` account, checks unconfirmed login rejection, verifies signup, and signs in and out. It then uses a separate in-memory client to verify recovery and update the password. A fresh client checks replacement-password login and local sign-out.

```powershell
.\.venv\Scripts\python.exe -m scripts.smoke_local_supabase_auth --live --cli-key
```

### Mailpit checklist

1. Open `http://127.0.0.1:54324` when prompted. Match the newest message to the current operation and the synthetic `@example.test` recipient.
2. For signup, check the subject **Verify your Ceylon Global AI email**, the account verification copy, and the plain link to `http://localhost:3000/register`.
3. For recovery, check the subject **Your Ceylon Global AI password reset code**, the password reset copy, and the plain link to `http://localhost:3000/reset-password`.
4. Check the branding and confirm both bodies display six digits, including any leading zero. Inspect link destinations for the expected local path and the absence of any OTP or token parameter. Enter each code only at the matching hidden prompt. Keep codes, passwords and tokens out of screenshots, logs and traces.
5. Check that `auth.email.otp_expiry` is `600` and `auth.email.max_frequency` is `"60s"` in the local config. Both messages should describe the 10-minute expiry. This run sends one message per operation. Expiry, reuse and resend enforcement need separate runtime checks.

If delivery or password change fails, stop and review the local state before another run. Keep secure password change enabled if Auth asks for reauthentication. Any disposable account or Mailpit messages created during the run remain in the local stack. [Local templates and variables](https://supabase.com/docs/guides/local-development/customizing-email-templates)

## Resource checks and troubleshooting

Developer A measured 222.15 MiB of container memory, 4.56 GB available system RAM and 57.25 GB free disk space during local verification. Available resources change with Docker, WSL2 and other applications. Recheck host and Docker capacity before starting, especially if missing images need to be pulled and unpacked.

```powershell
docker version
docker system df
Get-CimInstance Win32_OperatingSystem | Select-Object FreePhysicalMemory, TotalVisibleMemorySize
Get-PSDrive -PSProvider FileSystem | Select-Object Name, Free
```

- If an image pull fails, check Docker Desktop status, registry connectivity, the Docker proxy or VPN configuration, and free space on Docker's storage drive. Retry the pinned startup command after resolving the reported error.
- If services are killed or health checks time out, free RAM by closing unused apps and stopping other workloads you own. Check Docker Desktop and WSL2 memory settings and the failing service's logs. Keep the lightweight exclusions and rerun with health checks enabled.
- If a port is busy, find the owning process with `Get-NetTCPConnection -LocalPort 54320,54321,54322,54324 -ErrorAction SilentlyContinue`. Resolve the conflict before retrying. Keep development ports on a trusted machine.
- When a later phase needs a deferred service, stop this project with data preservation, enable its config section and remove its exclusion. Re-enable Postgres Meta with Studio, Logflare and Vector with Analytics, and imgproxy if Storage image processing is needed. Start again and check service health. Set seed paths only after the dataset is approved.

## Reproduce the environment

1. Check out the reviewed configuration and set up the backend virtual environment. Run the following from the repository root to make the pinned CLI available and validate the JSONC config and template paths without resolving environment values. [Backend setup](../../backend/README.md)

   ```powershell
   npx.cmd supabase@3.5.0 --version
   npx.cmd supabase@3.5.0 config validate
   ```

2. Start Docker Desktop and run the lightweight startup command from the repository root. Confirm the five services and loopback bindings. Open Mailpit on port `54324` to check the UI.

   ```powershell
   docker ps --filter 'label=com.supabase.cli.project=Ceylon-Global-AI' --format '{{.Names}}  {{.Status}}  {{.Ports}}'
   ```

3. Run `--check --cli-key` for read-only verification. Use `--live --cli-key` and the Mailpit checklist only for an approved signup and recovery check. Use the documented stop command to preserve local data.

## Verified results

Developer A verified five running containers, PostgreSQL connectivity and 14 available schemas. Ports `54321`, `54322` and `54324` were reachable. Mailpit initially opened with an empty inbox.

- **Read-only smoke.** Automatic publishable key retrieval, Auth health and email signup settings, gateway key acceptance, the protected Auth endpoint's user-session requirement, and PostgREST reachability passed.
- **Signup and recovery.** A synthetic local account was created. Password login was rejected before confirmation. Signup OTP delivery through Mailpit, verification, confirmed password login and local sign-out passed. Recovery OTP delivery and verification, password update, fresh login with the replacement password and final local sign-out also passed. These observations cover delivery and flow behavior. Visual approval of the templates was not recorded.
- **Restart.** The safe stop command reported a backup to a Docker volume and no Supabase containers remained running. Startup reported restoration from the backup and completed health checks. PostgreSQL, Auth, Kong and Mailpit were healthy, PostgREST was running, and the read-only Auth and REST smoke test passed again.

| Persistence check | Before restart | After restart |
| --- | --- | --- |
| PostgreSQL version | 17.12 | 17.12 |
| Total Auth users | 1 | 1 |
| Confirmed Auth users | 1 | 1 |

The version and account counts matched across the restart. Complete record integrity and password login after restart were outside the verification.

### Pending runtime verification

- Rejection of cross-purpose, expired and already-used OTPs, and enforcement of the 60-second resend interval.
- Recovery-session authorization isolation and server-side token revocation. The recovery client isolates its local in-memory session. Application authorization and provider revocation require independent checks.
- Anonymous and two-user RLS isolation, direct profile Data API denial, and transaction-local ownership through FastAPI after the relevant application work lands.

Local results cannot establish hosted security behavior. Repeat applicable checks in the separately approved hosted development environment. [Authentication testing strategy](../architecture/authentication-testing-strategy.md)

# Configure Supabase locally

Use the existing Supabase project's dashboard **Connect** dialog to obtain the HTTPS project URL and the modern publishable key. Add the same pair to the two ignored local files and keep both example files blank.

| Local file | Variable | Purpose |
| --- | --- | --- |
| `frontend/.env.local` | `NEXT_PUBLIC_SUPABASE_URL` | HTTPS project origin for the browser and Next.js server clients |
| `frontend/.env.local` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase publishable key |
| `frontend/.env.local` | `NEXT_PUBLIC_API_BASE_URL` | FastAPI base URL, defaulting to `http://127.0.0.1:8000` |
| `backend/.env` | `SUPABASE_URL` | Same HTTPS project origin for FastAPI |
| `backend/.env` | `SUPABASE_PUBLISHABLE_KEY` | Same Supabase publishable key for FastAPI |

Restart both applications after changing local configuration. Next.js embeds `NEXT_PUBLIC_` values in the browser bundle at build time, so keep the browser configuration limited to the project URL, publishable key, and API base URL. A privileged, legacy or user-session key belongs in neither file.

## Read-only connectivity check

From the repository root in PowerShell, after configuring the backend environment:

```powershell
Set-Location backend
.\.venv314\Scripts\python.exe -m scripts.check_supabase
```

The command reports three outcomes.

1. **API reachability** reports whether the configured host returned an HTTP response. HTTP errors can still establish reachability.
2. **Key acceptance** compares the public Auth settings response without a key and with the configured publishable key. A 401 or 403 without a key followed by HTTP 200 with the expected Auth settings shape confirms key acceptance at that endpoint.
3. **Database query** is skipped by default. Auth settings do not prove Data API or database access. After an approved anonymous-readable test relation with a non-sensitive column exists, run the following from `backend/`, substituting its identifiers:

```powershell
.\.venv314\Scripts\python.exe -m scripts.check_supabase --table approved_table --column approved_column
```

The optional probe sends a read-only HEAD SELECT through the Data API with a one-row limit and prints no row data. A successful query can match zero rows and does not verify authenticated access or user-specific RLS behavior. A missing relation or a rejected query leaves database verification pending. The CLI prints stage results and HTTP statuses without displaying credentials or response bodies.

Step 1.5 requires no test relation, user, bucket or cloud setting change. See [architecture and migration conventions](../architecture/supabase.md).

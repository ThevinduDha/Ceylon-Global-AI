# GitHub Actions CI

The [CI workflow](../../.github/workflows/ci.yml) runs on pushes to `main` and `develop`, and pull requests targeting either branch. It uses GitHub-hosted Ubuntu runners and read-only repository contents permission. Checkout credentials are discarded after checkout. The workflow uses no cloud credentials or deployment jobs.

| Job | Runtime and cache | Checks |
| --- | --- | --- |
| Frontend | Node.js 22.18.0 and the npm download cache keyed by `frontend/package-lock.json` | `npm ci`, ESLint, TypeScript, Vitest, production build, Chromium installation and Playwright |
| Backend | Python 3.10 and the pip download cache keyed by both backend requirements files | Install development requirements, `pip check`, Ruff lint and format, Pytest |

Each job runs its commands from its application directory. Caches accelerate dependency downloads. Each job still installs dependencies from the lockfile or requirements. The hosted Chromium install includes the browser's Linux system dependencies. Browser tests use only local application traffic, and the backend tests mock Supabase traffic.

## Local verification and review

Run the commands in [the testing strategy](../architecture/testing-strategy.md) before opening a pull request. Include results and any outstanding limitations in the PR. Keep manifest and lockfile changes together. Use credentials only for the separate read-only Supabase check described in [local configuration](supabase-local.md).

If `npm ci` fails, check that the manifest and lockfile agree and that Node matches the workflow. If Playwright fails to start the app, build first and check whether port 3100 is occupied. The workflow retains the Playwright report, screenshots and traces for seven days when the browser step fails. For backend failures, use the existing virtual environment and compare its Python version and installed packages with `requirements-dev.txt` and `requirements.txt`.

The workflow is configured and validated locally. **GitHub-hosted execution is pending Step 1.9**, when the workflow can be pushed and a real run observed.

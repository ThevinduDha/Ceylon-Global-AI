# Developer B Phase 4: disabled AI and accurate provider status

January 1, 2027. Branch `feature/devb-phase-04-ai-status`, following pushed Phase 3
`51c26093`. The owner explicitly keeps AI integrations disabled. No model was
enabled, no key was supplied and no live inference or billing action was performed.

## Implemented

The Operator configuration projection now recognizes the existing Gemini and local
Qwen adapters, retains the two local vision runtimes, and adds portfolio drafting.
Consultant reporting distinguishes deterministic evidence responses from model
drafting and respects its disabled response boundary. Backend/OpenAPI and frontend
contracts are aligned. The frontend defaults a missing portfolio status to disabled
when reading an older response; release the updated applications together because
older strict clients do not accept newly added response fields.

English, Sinhala and Tamil identify configured Gemini/Qwen as not live-verified.
The panel explicitly states that it does not run models or verify availability or
quality. No credential, model path or private endpoint is included in the projection.
Existing consent, editable draft, explicit save, uncertain-result withholding,
textile scope, rate/quota controls and preserved local fallback adapters remain.
The Gemini setup guide records the current owner decision and active-checkout
workflow; its future activation instructions are not live qualification.

## Verification

- 81 backend actor/provider/transport tests passed using synthetic configuration
  and mocked model boundaries. No external provider was contacted. The two
  existing dependency deprecation warnings remain.
- 16 frontend runtime-panel and locale-contract tests passed across all three
  languages. Strict TypeScript, targeted ESLint and backend Ruff lint/format passed.
- After restarting the actual local API, authenticated Operator status returned
  disabled vision, disabled portfolio drafting and deterministic consultant
  responses. Authenticated disabled portfolio generation returned 503, without a
  fabricated draft or model call.
- The guarded browser check exercises fresh Operator password sign-in and the
  actual disabled/deterministic panel. Local evidence stays ignored under
  `backend/test-results/devb-live/`.

## Local diagnostic correction

A failed test assertion initially received the whole local environment string,
which caused the assertion library to print it. The guard now asserts a boolean,
accepts the actual disabled defaults, and cannot include that environment in an
assertion failure. The payment harness's environment guards were corrected too.
No exposed value was copied to source or documentation.

The isolated demo's ten restricted database passwords, two gateway mappings,
enrollment coordinator and publication approval signing secret were rotated.
The prior privileged gateway key was rejected by Storage and old gateway mappings
were removed. Public Auth settings and the REST root are anonymously reachable,
so they were not used as evidence of key revocation. All user/business/product/order
row counts were preserved; JWT signing keys, account passwords and database grants
were unchanged. Both services were restarted with the rotated ignored environment
files. No original or cloud project was changed. The diagnostic rotation helper
and its sanitized audit remain ignored, never committed.

## Outstanding acceptance

BUG-003/live generation is deliberately unqualified under the owner's AI-off
instruction. Actual provider access, current free-tier/model availability, image
quality and English/Sinhala/Tamil generated output require separate authorized
activation and evaluation. Configuration/unit tests are not substituted for those
gates. Continue independent data, evidence and UI work with truthful unavailable
states rather than fabricate AI output.

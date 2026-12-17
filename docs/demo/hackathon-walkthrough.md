# Lotus Bloom judge walkthrough

Lotus Bloom gives Sri Lankan artisans and small craft businesses one workspace to maintain a catalogue, explore export decisions and publish an edition they approve. The demo follows a fictional batik workshop from a private product photo to a public showcase, then shows the operator controls behind the evidence.

## Start and inspect the prepared demo

From the repository root, run the tracked launcher in Windows PowerShell after Docker Desktop starts the existing Supabase project.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -EnableActorSwitching
```

Start at [the landing page](http://localhost:3000/), show the photographic slideshow and scroll into the actor cards. Open [the workspace chooser](http://localhost:3000/portals) and use **Try demo** to enter the seeded Artisan. Review the catalogue and workflows below. Use **Switch workspace** for the Buyer gallery and saved collection, then the Operator source registry and evidence. Sign out from the account menu. Confirm that the landing and a workspace fit on a phone and use the language or appearance controls for Sinhala, Tamil, and light mode.

The publication reader determines whether to demonstrate live anonymous discovery and public media. Use the launcher's readiness message and an unsigned window to confirm both before the presentation. If delivery is unavailable, show the private preview, approved Buyer listing metadata, and the retained public delivery evidence below. Save live inference for a planned demonstration or integration diagnosis. Retained Studio, Consultant and portfolio outputs can be identified as prior runs. [Startup and credential setup](../deployment/hackathon-demo-runbook.md) · [H8.7 acceptance](../architecture/hackathon-h8-7-final-integration-and-acceptance.md)

H8.7.1 verified the seeded showcase and photo in an unsigned browser and in the Buyer gallery. Present that edition without edits. If you want to demonstrate opt-out or withdrawal, use a separate authorized fictional edition. Opt-out keeps the direct showcase and approved image available. Withdrawal removes both links, and a later approval assigns new photo IDs. [Live lifecycle verification](../architecture/hackathon-h8-7-final-integration-and-acceptance.md#h871--live-publication-recovery)

## Prepare the fictional data

Use a dedicated local browser profile and a new synthetic `@example.test` address for this demo session. Keep the address, password, private product URL and the approved public URL in private operator notes. Never adopt a similarly named account or product as the fixture. When rerunning setup, sign into the dedicated account, search that account's catalogue and reopen the recorded product. Reuse its saved image and draft. After an uncertain save, reload and inspect before creating another. If the saved record cannot be verified as yours, use a fresh synthetic identity.

| Field | Demo value |
| --- | --- |
| Display name and business | `Demo Artisan` and `Indigo Loom Studio` |
| Onboarding | Small business or workshop, Galle, selling, Batik, improve pricing and build a portfolio |
| Catalogue | `Indigo Tide Batik Scarf`, Accessory, Batik, Cotton, Blue, 170 × 45 cm |
| Catalogue description | `Fictional demonstration product. Indigo cotton batik scarf with a repeated geometric motif.` |
| Image alt text | `Synthetic illustration of an indigo textile with a repeated geometric border` |
| Destinations | Germany first, United Kingdom as an illustrative second comparison |
| Private portfolio | Title `Indigo Loom Studio · Fictional demo`. Add the scarf, select its approved synthetic image and set it as the cover. Include the fictional disclosure in the saved introduction after adopting AI text. |
| Optional public contact | `indigo-loom-demo@example.test`, a fictional address for the showcase only. Leave it blank for a demo without contact links. |

The catalogue stores `Blue`. Use `indigo` in prose. The existing project-owned generator produces a repeated geometric motif, so the recipe uses that description instead of the suggested waves. Use its bytes for private upload and explicitly approve the resulting image for public publication. The image depicts a fictional textile and contains no artisan identity. Generate it from the tracked verifier, writing only to the ignored demo output directory.

```powershell
Set-Location backend
.\.venv314\Scripts\python.exe -B -c "from pathlib import Path; from scripts.verify_local_product_browser import synthetic_photo; p = Path('test-results/h6-4/indigo-tide-synthetic.png'); p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(synthetic_photo(('#d5d5ca', '#244859', '#1c3b4b', '#e6d6a7'), 1)); print(p)"
```

1. Register at `/register`, verify the new address using its Mailpit message, sign in normally, save the display profile at `/account` and complete `/onboarding`. Do this offstage. Show the registration and onboarding entry points onstage without showing secrets or another user's inbox.
2. Save the dedicated product, upload the generated PNG from the product editor and verify that its private WebP loads as the owner. Record the product URL. Make the product active before adding it to the portfolio.
3. Complete the [Studio rehearsal](../deployment/hackathon-demo-runbook.md#studio-rehearsal-and-recovery). Prepare the product's market, pricing and readiness views in one owner window. Keep a separate unsigned browser context for the public journey. At show time save and publish only the exact edition the demo owner has reviewed.
4. When finished, opt out of discovery or withdraw the demo edition using the owner controls. The directory opt-out leaves its direct link available. Withdrawal also removes the public edition and media, while the private draft remains. Keep the dedicated fixture private for a planned repeat. Any later removal of local rows or Storage must be scoped to the recorded fixture and follow the existing approved cleanup procedure.

## 6 minute 40 second live sequence

| Time | Actor and screen | Demonstrate and say |
| --- | --- | --- |
| 0:00–0:35 | Artisan, landing and dashboard | “A small batik workshop has to prepare products for export, find trustworthy information and explain its work to overseas buyers. Lotus Bloom brings those tasks into one workspace.” Show the register and onboarding entry points, then switch to the existing demo account. |
| 0:35–1:35 | Artisan, catalogue and Product Studio | Open the scarf. Show the private image upload in the product editor. If this is a fresh show fixture, upload the prepared PNG, then use the saved image for genuine analysis. With a rehearsed fixture, reopen the existing image to avoid a duplicate. Explain that the local model can abstain. Correct a visible field or confirm a valid suggestion, save the review and reopen the confirmed result. |
| 1:35–2:30 | Artisan, Market Intelligence, pricing and Export Readiness | Open Germany and point to the WDI attribution, dates and missing values. Show the fictional marketplace mode under its own label and select UK briefly. In Cost-based pricing, use EUR 40 per item, 10% fee and 25% markup, marking the other four cost components inapplicable for this illustration. With the verified pre-tax per-item inputs the break-even is EUR 44.45 and target is EUR 55.56. Show readiness coverage, one next action and the state of regulatory evidence. |
| 2:30–3:30 | Artisan, Export Consultant | Select EU and English and ask “What does Article 1 of Regulation (EU) 1007/2011 cover?” Opt in to saving the answer, submit once and point to the edition and European Union attribution. Reopen the consultation in history. Describe it as general information in the approved scope. |
| 3:30–4:45 | Artisan, portfolio | Open the description assistant, choose Batik, Accessory and Cotton, confirm the facts and generate one draft. Adopt it, edit it to include the fictional disclosure and save. Open the private preview, approve and publish that exact edition, then explicitly enable public discovery. |
| 4:45–5:35 | Public visitor, unsigned context | Open `/artisans`. Search for Indigo Loom Studio, apply Batik or Accessory filtering and open the approved showcase. Show the image, description and any approved fictional contact. Narrow the viewport and switch the interface to Sinhala and Tamil, then return to English. Explain that visitors can browse without accounts. |
| 5:35–6:40 | Internal operator and close | Show the registered source and a pre-opened read-only quality result. Explain retained WDI, synthetic marketplace and pinned regulatory evidence. Close with the proposed benefit of helping small teams prepare and share their work while keeping the owner in control. |

Pre-open the next screen wherever possible. Finish each model request before starting the next one. For a three-minute slot, use the prepared catalogue, run Studio as the sole live AI request, show a saved Consultant result and approved showcase, and close with one operator result. For a longer slot, run the fresh registration, email verification, ordinary login and initial upload before the Studio segment using a separate dedicated show fixture. Pause screen sharing for passwords and OTPs.

## Operator commands and evidence transparency

Run from `backend/` in the restricted operator terminal. Open the results before the presentation to avoid exposing any other terminal history. These commands inspect registered permissions, preview ingestion or validate the retained bundle. The WDI quality command uses the retained run installed on the prepared host.

```powershell
.\.venv314\Scripts\python.exe -B -m scripts.ingest_evidence source world-bank-wdi
.\.venv314\Scripts\python.exe -B -m scripts.ingest_evidence world-bank --dry-run
.\.venv314\Scripts\python.exe -B -m scripts.etl_evidence quality b7113e24-025c-438f-af36-3ed996f2dead
.\.venv314\Scripts\python.exe -B -m scripts.ingest_evidence synthetic --dry-run
.\.venv314\Scripts\python.exe -B -m scripts.ingest_knowledge source eu-textiles
.\.venv314\Scripts\python.exe -B -m scripts.ingest_knowledge retrieve eu-textiles --dry-run
```

| Evidence or AI path | What judges are seeing |
| --- | --- |
| WDI | Genuine retained aggregate observations with source, dates, indicator, units and permission revision. The retained bundle has 90 accepted rows and one missing value warning. It provides country-level context. |
| Marketplace | Seeded fictional textile cohort with 300 listings and 900 observations. Demonstrates matching and asking-price presentation. Observed commercial integrations stay inactive. |
| EUR-Lex | A retained, individually cleared edition. The ingestion path permission-checks capture, validates and normalizes the retained document, and builds versioned citation locators. The dry run checks the planned scope with zero external requests. Link-only sources stay separately classified. |
| Studio | Pinned OpenCLIP CPU scores from the private image, with validated suggestions or abstentions and explicit owner confirmation. CPU vector matching remains disabled pending compatibility qualification. |
| Consultant and portfolio | Local Qwen. Consultant delivers validated claims in a narrow Article 1 scope with attributed citations and optional owner-only history. The portfolio assistant drafts from confirmed facts and leaves editing and publication to the owner. |
| Pricing and readiness | Deterministic pricing uses explicit values and assumptions. Readiness identifies preparatory gaps and evidence coverage. Export eligibility and wider regulatory findings retain their separate approval gates. |

## Presentation outline

1. **Problem and users.** Sri Lankan artisans and small craft workshops face a fragmented path from catalogue preparation to export research and buyer visibility. International visitors need a clear way to see approved work. Operators need to show where evidence came from.
2. **Product and value.** Show the private-to-public journey with a single textile. The owner reviews suggestions, decides what to publish and can withdraw a public edition.
3. **Architecture.** Next.js presents the workspace and visitor views. FastAPI enforces owner authorization and validates model outputs. Supabase Auth, PostgreSQL and Storage hold accounts, versioned catalogue data, images and restricted projections. Separate offline CLIP and local Qwen workers provide the AI paths.
4. **Data engineering and access.** Point to the source registry, retained raw capture, normalization, quality report and restricted delivery. Show the multilingual interface and keyboard-accessible controls. Distinguish verified local behavior from broader language and accessibility evaluation.
5. **Impact and next steps.** Explain the intended benefit as a shorter, more understandable route to catalogue preparation and informed export decisions. Future evaluation covers real artisan usability, native language review, broader document scope, cold-start performance, hosted security and separately approved commercial sources. Offer no measured impact or traction claims.

## Backup demonstration

Use a clearly visible **Retained evidence** label when switching to past results. The H5 interface captures below illustrate screens and may use controlled fixtures. Use the H6.3 report to substantiate which genuine requests succeeded.

| If the live segment stops | Show and say |
| --- | --- |
| Studio import timeout | Use **Edit manually** on the current product. Show the prior [Studio screen](../architecture/assets/hackathon-h5-4/after-studio-1440-en-light-result.webp) and the [verified genuine Studio measurements and recovery](../architecture/hackathon-h6-3-demo-stability.md#findings-and-verification). |
| Consultant or portfolio generation is unavailable | Show a genuine saved result if available, identifying it as a prior run. Otherwise show the [Consultant interface capture](../architecture/assets/hackathon-h5-4/after-consultant-1440-en-light-result.webp), the [portfolio editor capture](../architecture/assets/hackathon-h5-5/portfolio-en-1440-light.webp) and the retained verification report. Continue by editing the private draft. |
| Public delivery or networking fails | Show the [directory capture](../architecture/assets/hackathon-h5-5/directory-en-1440-light.webp), [Tamil mobile showcase capture](../architecture/assets/hackathon-h5-5/showcase-ta-375-dark.webp) and [H4 delivery and withdrawal verification](../architecture/hackathon-h4-feature-api-actor-completion.md#h43-public-artisan-discovery-and-source-verification). |
| Operator artifacts are unavailable | Show the [H4 registry, retained evidence and dry-run report](../architecture/hackathon-h4-feature-api-actor-completion.md#h43-public-artisan-discovery-and-source-verification). Keep the captured source date and missing value visible. |

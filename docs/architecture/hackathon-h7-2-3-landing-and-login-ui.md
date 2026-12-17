# H7.2 and H7.3 landing and actor login

Issue #52 · `feature/multi-actor-auth-premium-ui` · Baseline `d97be5a`

**PASS for the combined H7.2 and H7.3 local UI review.** The change is ready for project-owner commit approval. H7.1 remains a technical **PARTIAL PASS** under its conditional hackathon acceptance. The final H7 rehearsal still covers a pre-existing Artisan's password login, historical private image delivery to that owner, and anonymous public discovery over HTTP. [Approved design](hackathon-h7-0-multi-actor-ui-ux-specification.md) · [H7.1 acceptance](hackathon-h7-1-multi-actor-authentication.md)

## Landing and portals

The six-slide hero, saree image and crop, Lotus Bloom mark, navy and gold styling, campaign typography, carousel behavior, navigation targets and calls to action retain their existing implementation. The approved hero already animates its text. The new portal section follows the hero, with a separate `/portals` route accessible from the chooser and footer.

Lower sections use a single Intersection Observer for one-time transform reveals. Capability rows and portal cards have short bounded entrance delays. Content starts visible, and the hero keeps its own motion. Reduced motion disables the decorative movement. Keyboard focus keeps the section and cards still without restarting their entrance when focus leaves. Portal images have a short hover treatment and reserved geometry. The portal cards and links work without JavaScript.

The Atelier and Gallery cards have separate editorial images, palettes and login links. The smaller, staff-labelled Command Centre entry has no product imagery. Anonymous discovery uses the existing `/artisans` link.

## Login and local access

- **Artisan Atelier** uses royal navy, antique gold and the existing artisan-craftsmanship illustration. Its sign-up link goes to `/register/artisan`.
- **Global Buyer Gallery** uses ivory and emerald alongside the existing Royal Product Showcase. It links to `/register/buyer` and anonymous discovery.
- **Intelligence Command Centre** uses navy and muted sapphire with a static technical grid. Its existing recovery link remains, and public Operator registration returns 404.

The three pages share the Lotus Bloom header, language and appearance controls, recovery links, password visibility toggle, validation, loading and error feedback. They reuse the H7.1 callback and authorized destinations. The role identity and public exit render even when actor access is disabled. Credential forms and demo aliases require the existing server-side local actor gate. The separate `CEYLON_LOCAL_DEMO_ACCESS=true` variable is optional and shows only fictional email aliases on `/portals` in the authorized local frontend. Keep provisioning disabled for ordinary demo use and enter the existing demo passwords privately. [Startup and credential handling](hackathon-h7-1-multi-actor-authentication.md#start-the-accepted-local-demo)

The two reused images are existing illustrative brand assets with disclosures on the new surfaces. No new photography or animation dependencies were added. [Existing illustration provenance](design-system.md#approved-illustrative-brand-collection) · [Royal Product Showcase provenance](phase-12-6b-public-auth-redesign.md)

## Verification and screenshots

| Check | Result |
| --- | --- |
| Frontend static checks | ESLint, TypeScript, production build and Git whitespace checks passed. |
| Focused Vitest | 12 passed in `auth-login-registration.test.tsx`. |
| Playwright with local actor access enabled | 27 passed at 375, 768 and 1440 px. Coverage includes role identity, labelled inputs, validation focus, password visibility, error feedback and role destinations using a controlled callback. |
| Playwright on the production build with actor access disabled | 40 passed and 14 skipped by the hero suite's viewport rules. The 27 portal and login checks confirmed public guidance, hidden forms and aliases, absence of Operator registration, keyboard and no-JavaScript navigation, focus without entrance replay, reduced motion and Sinhala and Tamil wrapping in dark appearance. The 13 hero checks covered playback, slide selection, mobile swipe, delayed assets and stable layout. |
| Additional Chromium checks | The landing page, standalone portal chooser and all three logins fit at 320, 1024 and 1920 px, with no page or hydration errors observed. Touch navigation and a visible keyboard focus indicator passed at 375 px. |

The hero, header and six source studies match the branch baseline. The first study's SHA-256 matches the approved H5 saree asset. Browser assertions and screenshots cover frontend behavior. The live authentication, cross-role and private-media evidence is recorded under H7.1. Native-speaker, physical-device and screen-reader reviews were outside this local pass.

Reviewed 18 PNGs at 375, 768 and 1440 px. The set contains the landing hero (`landing-*`), the embedded chooser (`landing-portals-*`), the standalone chooser (`portals-*`) and each role login (`login-*`). The desktop Artisan capture shows the fully loaded illustration. Login fields are empty in the captures, and the standalone portal captures use the production build with demo access disabled. [Screenshot folder](../../frontend/test-results/h7-2-3-review/)

## Changed files

- Public surfaces — `frontend/src/app/page.tsx`, `frontend/src/app/portals/page.tsx`, `frontend/src/features/landing/components/actor-portals.tsx`, `frontend/src/features/landing/components/actor-portals.css`, `frontend/src/features/landing/components/landing-motion.tsx`, `frontend/src/features/landing/components/landing-footer.tsx` and `frontend/src/features/landing/heritage.css`.
- Authentication presentation — `frontend/src/features/auth/components/actor-pages.tsx`, `frontend/src/features/auth/components/actor-auth.css`, `frontend/src/features/auth/components/auth-shell.tsx`, `frontend/src/features/auth/components/login-form.tsx` and `frontend/src/features/auth/components/public-auth-header.tsx`.
- Configuration, locales and verification — `frontend/.env.example`, `frontend/playwright.config.ts`, `frontend/src/i18n/messages/en.json`, `frontend/src/i18n/messages/si.json`, `frontend/src/i18n/messages/ta.json`, `frontend/tests/components/auth-login-registration.test.tsx` and `frontend/tests/e2e/actor-portals.spec.ts`.
- Documentation — this report and `docs/architecture/development-roadmap.md`.

The working tree contains 21 changed files at `d97be5a`, with 13 tracked modifications and eight new files. The resumed review fixed the confirmed focus replay in `heritage.css`, added a Playwright regression case and finalized this report and the roadmap. The H7.1 authentication code, database state and original H3 stash (`e1c4a9b`) were preserved. Commit, push and H7.4 remain pending project-owner approval.

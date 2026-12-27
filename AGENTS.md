<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## StockFlow warehouse frontend

StockFlow is a warehouse and supply chain web app. This repo is the Next.js 16 (App Router) frontend; the backend lives in the separate StockFlow API (`http://localhost:5000/api/v1` by default). No secrets or AI keys belong here — all data and rules live in the API. See `README.md` for features, roles, and routes.

### Commands

- `pnpm dev` — Next.js dev server on `http://localhost:3000` (use `localhost`, not `127.0.0.1`, so cookies are sent to the API).
- `pnpm exec tsc --noEmit`, `pnpm lint` (Biome), `pnpm test` (compiles `src/lib` to `.next/test` and runs `tests/*.test.mjs`), `pnpm build`.
- `node tests/contracts.mjs <path-to-API-checkout>` — verifies form definitions against API validators after `pnpm test`.
- Env: `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:5000/api/v1`), and `NEXT_PUBLIC_MAP_TILE_URL` (optional map tiles), set in `.env.local` before building.

### Architecture

- `src/app/layout.tsx` renders `<Workspace />` inside `Providers`; `src/app/page.tsx` and `src/app/[...path]/page.tsx` return `null` on purpose. All screens are rendered by `src/components/workspace.tsx` based on the URL, so session, realtime connection, and selected warehouse persist across navigation.
- **Most screens are generated from definitions:**
  - `src/lib/domain.ts` — roles, statuses, permissions (`allowed`, `canView`, `assigned`), `pages`/sections (columns, filters, paths, detail flags), shared row helpers.
  - `src/lib/forms.ts` — form fields, actions per section/status/role, line-item editors (`Action`, `Field`, `lineFields`).
  - `src/lib/validate.ts` — Zod-based validation and request-body building for actions.
  - To add a page or action, start in `domain.ts` and `forms.ts` rather than writing a bespoke component.
- **Shared components:** `listing.tsx` (tables/cards), `forms.tsx` (action forms/pickers), `records.tsx` (record detail pages), `dashboard.tsx`, `ai.tsx` (restock agent, anomalies), `copilot.tsx`, `dispatch.tsx`, `shared.tsx` (data hooks, common UI primitives). `components/ui` contains shadcn/ui components on Base UI (`@base-ui/react`) in the StockFlow theme — do not hand-edit generated primitives; style via Tailwind tokens.
- **3D scenes:** `src/scene/*` (three.js) and `floor.tsx`/`scene.tsx`/`flow.tsx`; loaded dynamically, pause off-screen, and fall back without WebGL. `location-map.tsx` (Leaflet) is loaded through `location-map-loader.tsx` with `ssr: false`.
- **Data layer:** `src/lib/apiClient.ts` handles cookies (`credentials: "include"`), 401 refresh/session expiry events (`stockflow:login` / `stockflow:logout`), normalized errors, and downloads. Use `api()`/`download()` instead of raw `fetch`. Query keys follow `["data", user.id, user.role, path, params]`; realtime events invalidate `["data", user.id]` (see `src/lib/realtime.ts`). `useData`/`useOptions` wrap common queries.
- **Styling:** Tailwind CSS 4 with CSS custom properties defined in `src/app/globals.css` (`--primary`, `--ink`, `--success`, etc.). Use semantic tokens/classes, not hard-coded colors. Mobile-first: tables collapse to cards, dialogs become sheets on phones, touch targets are at least 44px (see the `md:` / `max-md:` conventions in `components/ui/button.tsx`). Font is Google Sans Flex via `@fontsource-variable`.
- **Text:** wrap everything the user reads in `t(text, values)` or `count(n, one, many)` from `src/lib/i18n.ts`, with the English text as the key, and add the Bangla to `src/lib/bn.ts`. `tests/i18n.test.mjs` fails on missing entries. API messages stay in English.
- **Offline:** `src/lib/offline.ts` keeps unsent picking and delivery steps in IndexedDB and sends them in order; `public/sw.js` serves the app shell and its data. Only add an action to the queue if sending it late is safe.
- **Field work:** `picking.tsx` with `src/lib/picking.ts` (walking order, scans), `bin-floor.tsx` with `src/lib/bins.ts` and `src/scene/bins.ts` (3D bins and route), `src/lib/sharing.ts` and `driver-map.tsx` (driver location), `tasks.tsx` with `src/lib/tasks.ts`.
- `src/lib/drivers.ts` holds dispatch-specific queries; `src/providers/query.provider.tsx` configures TanStack Query.

### Conventions and constraints

- TypeScript strict mode; `@/*` maps to `src/*`. Biome is formatter and linter (2 spaces, double quotes, organiser imports on). `src/components/ui/**` has `noArrayIndexKey` and `noDangerouslySetInnerHtml` disabled.
- Client components that use React hooks must have `"use client"`; note only UI primitives and a few components carry it because most components are imported through the client `Workspace` boundary.
- The project uses React Compiler, `cacheComponents`, and `partialPrefetching` (`next.config.ts`) — read the bundled docs under `node_modules/next/dist/docs/` before using Next.js APIs.
- Access rules are enforced in the API, but the UI also filters by role, warehouse assignment, and ownership in `domain.ts` (`allowed`, `canView`, `assigned`); keep those checks aligned with the API and fail closed.
- Dates in reports use UTC days and include the end date. Money is formatted with `money()` and computed with integer cents (`balance()`).
- No sign-up flow; auth entry points live in `src/components/auth.tsx` (`/login`, `/set-password`, `/forgot-password`, `/reset-password`).
- Tests are plain `node:test` files under `tests/` importing the compiled `.next/test` output; run `pnpm test` (and `tsc --noEmit`) before finishing changes.


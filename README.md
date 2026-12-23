# StockFlow frontend

StockFlow uses the Next.js App Router, React, strict TypeScript, TanStack Query, Zod, Socket.IO and Tailwind CSS. It has no embedded business records or registration flow. An existing account or an invitation from the API is required.

## Local development

Start the existing API and its database and Redis services. The local API allows credentialed browser requests from `http://localhost:3000`. Use that hostname consistently for both applications.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [StockFlow](http://localhost:3000). The default is `NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1`. For another deployment, set it in `.env.local` before building. The Socket.IO origin is derived from this URL. Keep backend credentials out of all frontend environment variables.

## Routes

| Area | Paths |
| --- | --- |
| Access | `/login`, `/set-password?token=…`, `/forgot-password`, `/reset-password` |
| Workspace | `/`, `/dashboard`, `/notifications`, `/profile`, `/change-password` |
| Administration | `/users`, `/company`, `/warehouses`, `/locations`, `/categories`, `/units` |
| Stock | `/products`, `/inventory`, `/movements` |
| Purchasing and receiving | `/suppliers`, `/purchase-orders`, `/grns`, `/transfers` |
| Fulfillment | `/customers`, `/sales-orders`, `/shipments`, `/invoices`, `/payments` |
| Analysis | `/copilot`, `/restock`, `/anomalies`, `/forecasts`, `/reports` and `/reports/{stock,movements,dead-stock,expiry,purchases,suppliers,sales}` |

Users, products, suppliers, purchase orders, GRNs, transfers, customers, sales orders, shipments, invoices, payments, restock runs, anomalies and copilot conversations support a record ID after the list path. Other lists open record panels. Actions appear in the list header or the selected record according to role, assignment and workflow state.

## Roles

| Account | Main workflows |
| --- | --- |
| Admin | Setup, users, inventory, purchase and sales approvals, dispatch, billing, all reports |
| Purchase manager | Product catalog, supplier pricing, purchase orders, ratings, receipt tracking, restock agent, forecasts and purchasing reports |
| Warehouse manager | Assigned warehouse receiving, review, putaway, adjustments, transfers, dispatch, failed deliveries, returns, stock anomalies and stock reports |
| Warehouse staff | Assigned warehouse receiving, putaway, transfers, picking and packing |
| Sales officer | Customers, stock availability, sales, shipment tracking, invoicing and manual receipts |
| Driver | Assigned shipments, delivery progress, proof and failure reasons |
| Supplier | Own purchase orders and delivery date confirmation |
| Customer | Active products, own orders, shipment tracking, invoices, online payment, PDF downloads and payment history |

## Implementation

- `src/app` supplies the shared layout and App Router entry points. The workspace renders in the layout, so the live connection and chosen warehouse survive navigation; the page files are intentionally empty. `src/components/workspace.tsx` restores the session and chooses pages from the role-aware route catalog.
- `src/lib/domain.ts` defines roles, scopes, status values, columns, report types and filter support. `src/lib/forms.ts` defines editable fields and workflow transitions. `src/lib/validate.ts` constructs allowlisted request bodies.
- `src/lib/apiClient.ts` handles cookies, single-flight refresh, one retry, errors and downloads. The application discards token values returned by the server. `src/lib/realtime.ts` manages Socket.IO lifecycle and room subscriptions. The server joins the user room.
- `src/components` contains authentication, dashboards, list and detail screens, the AI screens (`ai.tsx`), shared components and forms. Validation errors carry the field and line they belong to and appear beside that input. Mutations await server confirmation and invalidate query data. There are no optimistic changes to stock or payments.

## API contract notes

The supplied brief and the adjacent API's `PROJECT_REQUIREMENTS.md` were checked against the implemented routes and services. The specifically named requirements PDF was absent. A differently named local project document describes another authentication design.

- Access and refresh use HTTP-only cookies. Password reset uses email, code and new password. Changing the password revokes the session. Profile updates use `PATCH /users/me/profile` and `PATCH /users/me/profile-image`.
- The backend returns an access token in login and refresh JSON as well as cookies. Development invitation responses can contain invitation secrets. The frontend never renders or persists them. Removing them from network responses would require backend changes.
- Purchase rejection sends an approved PO back to draft. Rating requires a closed PO. SKU, barcode and batch tracking can be locked by stock or documents. The API has no lock flag, so the editor explains the rule and surfaces conflicts.
- GRNs accept photo URLs and review notes. There is no GRN file upload or general receiving note. Product images use URLs. Profile images and driver proofs use multipart image files up to 5 MB. Proof submission itself marks delivery complete.
- Only assigned warehouse roles create receipts and transfers or carry out putaway and transfer dispatch. Warehouse managers review receipts and inspect returns. Warehouse staff scan and pack. A failed shipment can be rescheduled or returned.
- Customers cannot query warehouses or inventory directly. The cart uses warehouse references from selected products and prior orders, with an ID fallback. Availability is determined at confirmation. Dispatch lists drivers from `/users/drivers`, who must be active and assigned to the order’s warehouse. If the API has no such route, administrators fall back to the user list and managers enter a driver ID. Transfers outside the assigned warehouse list require the destination ID.
- Shipment details do not specify a delivery address. Roles permitted to read sales orders can see the customer’s saved addresses. Drivers see provided contact details and, when present on the dashboard, the billing address.
- Manual payments use cash, bank transfer or mobile banking. The server sets payment dates. Customers pay by card through Stripe Checkout when `/payments/stripe/config` reports it is configured, and sales can refund settled card payments. The Stripe webhook settles the payment, so an invoice may update shortly after the customer returns.
- The restock agent and copilot need an AI model configured on the API. Without one, restock still shows calculated suggestions and the copilot explains that it is unavailable. Anomaly detection never needs a model.
- Staff can pick by barcode scan or, for items without a barcode, by product.
- There is no global search API. Search, filters and sorting are endpoint-specific. The notification count uses `meta.unreadCount`. Report date filters include the end of the selected UTC day. Forecasts use the server's calculated values.

## Verification

```sh
pnpm exec tsc --noEmit
pnpm lint
pnpm build
pnpm test
pnpm start
```

The Node tests compile the relevant TypeScript modules to `.next/test`. For optional contract validation run the following after `pnpm test` and before another build. Use the installed StockFlow backend checkout as the argument.

```sh
node tests/contracts.mjs ../../wear_house_backend
```

The contract test loads the API's validation modules through its installed TypeScript loader, reads route definitions and checks form payloads without sending requests. Live workflow testing requires accounts for each role and disposable business records. Use a separate test environment for stock movements, invitations, deliveries, payments and uploads.

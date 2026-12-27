# StockFlow web app

The web app for StockFlow, a warehouse and supply chain system. Staff, drivers, suppliers and customers each get the screens their role needs, on desktop and on phones. It includes AI tools for restocking, spotting unusual stock loss and asking questions about operations.

It needs the [StockFlow API](https://github.com/Ismail-Munna/Warehouse-Supply-Chain-Management-System-), which holds all the data and rules.

![Landing page with a 3D warehouse: a truck at the dock, a forklift and stocked shelves](docs/screenshots/landing.png)

Once signed in, the overview shows the stock floor in 3D, with one bay per product filled to its current stock level.

![Admin overview with the 3D stock floor, key counts, items needing attention and notifications](docs/screenshots/dashboard.png)

- [Quick start](#quick-start)
- [AI features](#ai-features)
- [Daily work](#daily-work)
- [Roles](#roles)
- [Routes](#routes)
- [How the code is organised](#how-the-code-is-organised)
- [Checks](#checks)

## Stack

Next.js 16 (App Router), React 19, TypeScript, TanStack Query, Zod, shadcn/ui on Base UI, Tailwind CSS 4, three.js for the 3D scenes, Leaflet for maps, ZXing for camera scanning, Recharts and Socket.IO.

## Quick start

1. Start the API by following its README. It runs on `http://localhost:5000` and accepts browser requests from `http://localhost:3000`.
2. Install and run the app with Node.js 22 or later and pnpm:

   ```sh
   pnpm install --frozen-lockfile
   pnpm dev
   ```

3. Open [http://localhost:3000](http://localhost:3000) and sign in with an account from the API. Use `localhost` for both apps, not `127.0.0.1`, or the sign-in cookies won't be sent.

There is no sign-up page. An admin invites each user by email. The API's `seed:admin` and `seed:demo` scripts create accounts for local use.

### Configuration

| Variable | Default | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:5000/api/v1` | Also sets the live-update address. Put it in `.env.local` **before** building. |
| `NEXT_PUBLIC_MAP_TILE_URL` | OpenStreetMap's public tiles | Map tiles, as `https://…/{z}/{x}/{y}.png`. The public tiles are fine for light use. Set your own tile service for production. |

These values are visible in the browser. Keep every secret, including AI and Stripe keys, in the API's settings.

## AI features

| Screen | What you can do | Who sees it |
| --- | --- | --- |
| **Restock agent** (`/restock`) | See what to reorder and from whom, then draft the purchase orders | Admin, purchase manager |
| **Stock anomalies** (`/anomalies`) | Review unusual stock loss and activity | Admin, warehouse manager |
| **Ops Copilot** (`/copilot`) | Ask questions about stock, sales and orders | All staff except drivers |
| **AI usage** (`/usage`) | See how much the AI was used and its estimated cost | Admin |

The AI works inside the API. It can draft purchase orders but never approve or send them, and it only reads data the signed-in user is allowed to see.

### Restock agent

The page opens with calculated suggestions, grouped by supplier and warehouse, and the figures behind them. From there you can:

- turn one suggestion into a draft order, with the form already filled in, or
- choose **Run agent** to have the AI compare suppliers and draft the orders. Each step appears live as it happens. It usually takes one to two minutes, and you can leave the page while it works.

Each past run shows its result, its draft orders and the steps it took. A second person approves every order.

### Stock anomalies

![Stock anomalies list with severity, type and reason for each finding](docs/screenshots/anomalies.png)

A scan compares recent activity with each warehouse's own history. Every finding shows its severity, the value at stake, the reasons and a chart against the usual level. Open one to confirm it or mark it as a false alarm, with a note. Nobody can review a finding about their own activity. High-severity findings also arrive as live notifications.

### Ops Copilot

Ask in English or Bangla, for example "Which products are low in Dhaka?". Answers appear as they are written, with charts and links to the records behind them, and earlier conversations are saved. The copilot can prepare a purchase order, but nothing is saved until you check the form and submit it.

### Without an AI model

The model is set up on the API with `LLM_API_KEY`, `LLM_BASE_URL` and `LLM_MODEL`. If none is connected:

| Feature | Result |
| --- | --- |
| Restock agent | Calculated suggestions still work. Running the agent doesn't draft orders. |
| Stock anomalies | Works fully, because it uses statistics rather than a model |
| Ops Copilot | Explains that it is unavailable |

## Daily work

- **My tasks** (`/tasks`) lists what is waiting for you, most urgent first, with a button for the next step. The overview starts with the same list.
- **Picking list** puts an order's items in walking order, bin by bin, and shows the route on the floor. Scan with the phone's camera, a handheld scanner or the keyboard.
- **Warehouse floor** (`/floor`) shows every bin in 3D or as a plan, with how full it is. Search for a product to find it.
- **Live delivery map:** a driver can share their location while a delivery is under way. The office and the customer follow it on the shipment page. Sharing starts only when the driver chooses it.
- **Several records at once:** tick orders, purchase orders or transfers to take the next step for all of them.
- **Bangla:** switch the language from the landing page, sign-in page or account menu. Messages from the API stay in English.

### Working without a connection

After one visit online, warehouse staff, managers and drivers can open the app and their current work without a connection. Picking and delivery steps wait on the device and are sent when the connection returns. The top bar shows how many are waiting. Everything else needs a connection.

The camera, live location and offline work need HTTPS, or `localhost`.

## Finding things

Press **Ctrl K** (or **⌘ K**), or choose the search icon on a phone, to jump to any page, record or action your role can use.

## Mobile

Tables become cards, dialogs open from the bottom of the screen, and drivers can tap to call a customer or open an address in Maps. The app can be added to the home screen.

<p>
  <img src="docs/screenshots/mobile-dashboard.png" alt="Overview on a phone" width="260">
  <img src="docs/screenshots/mobile-scan.png" alt="Picking an order by barcode on a phone" width="260">
</p>

## Roles

| Account | Main work |
| --- | --- |
| Admin | Setup, users, approvals, dispatch, billing, AI tools and all reports |
| Purchase manager | Products, supplier prices, purchase orders, ratings, restock agent, forecasts and purchasing reports |
| Warehouse manager | Receiving, putaway, adjustments, transfers, dispatch, returns, anomalies and stock reports for assigned warehouses |
| Warehouse staff | Receiving, putaway, transfers, picking and packing in assigned warehouses |
| Sales officer | Customers, sales orders, shipment tracking, invoices, payments and refunds |
| Driver | Assigned deliveries, proof of delivery and failure reasons |
| Supplier | Own purchase orders and delivery dates |
| Customer | Products, own orders, tracking, invoices and online payment |

## Routes

| Area | Paths |
| --- | --- |
| Public | `/` shows the landing page. Signed-in users go to their overview. |
| Access | `/login`, `/set-password?token=…`, `/forgot-password`, `/reset-password` |
| Workspace | `/dashboard`, `/tasks`, `/notifications`, `/profile`, `/change-password` |
| Administration | `/users`, `/company`, `/audit`, `/usage`, `/warehouses`, `/locations`, `/categories`, `/units` |
| Stock | `/products`, `/inventory`, `/floor`, `/movements` |
| Purchasing and receiving | `/suppliers`, `/purchase-orders`, `/grns`, `/transfers` |
| Sales and delivery | `/customers`, `/sales-orders`, `/shipments`, `/invoices`, `/payments` |
| Insights | `/copilot`, `/restock`, `/anomalies`, `/forecasts`, `/reports` and `/reports/{stock,movements,dead-stock,expiry,purchases,suppliers,sales}` |

Most lists accept a record ID after the path, such as `/purchase-orders/<id>`. The others open records in a panel. The actions shown depend on the user's role, their warehouse and the record's status.

## How the code is organised

| Path | Purpose |
| --- | --- |
| `src/app` | Layout and entry points. The layout renders the workspace, so the live connection and chosen warehouse survive navigation. The page files are empty on purpose. |
| `src/components/workspace.tsx` | Session, navigation and choosing the screen |
| `src/components/ai.tsx`, `copilot.tsx` | Restock agent, anomalies and copilot |
| `src/components/landing.tsx` | Landing page |
| `src/components/ui` | shadcn/ui components in the StockFlow style |
| `src/components` | Dashboards, lists, records, forms, search and shared parts |
| `src/scene` | The 3D scenes. They load after the page and pause when off screen. Without WebGL, a drawing or a plain list takes their place. |
| `public/roles` | Phone screenshots for the landing page, taken from the demo data |
| `src/lib/domain.ts` | Pages, roles, columns and statuses |
| `src/lib/forms.ts` | Form fields and the actions available at each status |
| `src/lib/validate.ts` | Checks input and builds request bodies |
| `src/lib/apiClient.ts` | Requests, session refresh, errors and downloads |
| `src/lib/realtime.ts` | Socket.IO connection |
| `src/lib/offline.ts`, `public/sw.js` | Work saved on the device, and opening the app without a connection |
| `src/lib/i18n.ts`, `src/lib/bn.ts` | Translation and the Bangla dictionary |

To add a page or action, start in `domain.ts` and `forms.ts`. Most screens are built from those definitions.

## Checks

GitHub Actions runs these on every pull request:

```sh
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
```

Text on screen goes through `t()` from `src/lib/i18n.ts`. The tests fail if a text has no Bangla translation in `bn.ts`.

To confirm that every form still matches the API, run this straight after `pnpm test`, with the path to an API checkout that has its dependencies installed:

```sh
node tests/contracts.mjs ../Warehouse-Supply-Chain-Management-System-
```

It reads the API's validators and routes. It doesn't start a server or send requests.

## API behaviour worth knowing

- **Sessions:** sign-in uses HTTP-only cookies. The app ignores the token values the API also returns in the response body. Changing the password signs the user out.
- **Dispatch:** only active drivers assigned to the order's warehouse are listed. If the API has no driver list, admins choose from all users and managers enter a driver ID.
- **Picking:** staff can scan a barcode, or pick by product when an item has none.
- **Payments:** customers pay through Stripe Checkout when the API has Stripe set up. Stripe confirms the payment separately, so an invoice can take a moment to update. Staff record cash, bank and mobile banking payments by hand.
- **Uploads:** profile images and delivery proofs can be up to 5 MB. Product and goods receipt photos are links. Submitting proof marks the delivery as complete.
- **Purchase orders:** rejecting an approved order returns it to draft. A supplier can be rated once the order is closed.
- **Warehouse limits:** customers can't list warehouses, so their cart uses those from the products and past orders they can see. Managers enter the warehouse ID to transfer stock somewhere they aren't assigned.
- **Reports:** date filters use UTC days and include the end date. Movements, purchases, sales and supplier performance show a chart above the table, using the same filters and every matching row rather than only the current page. The API returns it as `chart: { type, labels, series }`. Excel and PDF exports still work from the same screen and filters.
- **Putaway suggestions:** a GRN with accepted stock waiting for putaway shows ranked bin suggestions from `GET /grns/:id/putaway-suggestions` in the putaway dialog. Only active bins in the GRN's warehouse with free space qualify: same product and batch, same product, empty bin, then any bin with space. Accept a suggestion or split across bins when one bin cannot hold the full quantity; staff can still choose another bin. The submitted entries must allocate the exact accepted quantity.
- **Bin space:** the locations list and detail, plus every bin selector, show capacity, used quantity (good plus damaged stock) and free space. The API adds `usedQuantity` and `freeSpace` to BIN rows, and returns `capacity` and `freeSpace` as `null` when capacity is unlimited (shown as Unlimited).
- **Delivery challan:** after dispatch a shipment stores a `challanNumber` and its detail screen offers **Challan PDF**. It downloads `GET /shipments/:id/challan` as `<challanNumber>.pdf` and is unavailable (409) before dispatch. The document shows the challan, order, date, warehouse, customer, delivery address, driver, items with batch and quantity, and signature lines, with no prices.

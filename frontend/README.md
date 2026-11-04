# SplitBite frontend

Vue 3 + Vite landing page based on the supplied `de-1.png`, `mo-1.png`, and `mo-2.png` references. The coral/off-white design includes the bill preview, responsive How It Works cards, and a CSS green split animation in the wordmark, matched to the visible/blinking circle-and-stem motif in `logo-animation.mov`. No backend files are changed.

## Run locally

Use **Node 22.18+ (22.x) or Node 24.12+** to match this project's `engines` requirement. Older Node versions may fail with Vite 8.

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). The landing page and example receipt work without the backend.

To create or join real bills, start the existing Spring Boot backend separately as described in the repository's root README. Development requests to `/api` are proxied to `http://localhost:8080`; this avoids needing backend CORS changes. Optionally copy `.env.example` to `.env.local` to change the proxy target.

## Buttons and API integration

- **Create a Bill** opens an accessible native dialog, validates the bill name, calls `POST /api/bills` with `{ "name": "…" }`, and displays the returned share code.
- **Join a Bill** and the desktop header action open the same join dialog. It accepts a six-character alphanumeric code and participant name, normalizes the code to uppercase, looks up `GET /api/bills/{code}`, and joins with `POST /api/bills/{code}/participants` using `{ "name": "…" }`.
- Dialogs support keyboard focus, Escape, outside click, submission loading, server errors, confirmation, and copying the share code. They do not fabricate a successful bill when the backend is unavailable.
- This delivery covers the landing page and create/join entry points. Receipt editing, item selection, a bill management page, and persistent participant sessions are outside this landing page implementation. Creating a bill does not automatically join its creator as a participant.

The existing frontend had no Vue Router or application routes, so this implementation keeps the existing single-page entry point without adding a routing dependency. `BillDialog.vue` owns the entry forms; `services/bills.js` keeps API calls separate so later bill views can reuse them.

The receipt is a static design example, not live account data: $18.99 + $4.50 + $1.17 GST + $4.23 tip = **$28.89**. The $4.50 is one rounded half of the $8.99 shared dish. Its displayed amounts follow the supplied design and are not a replacement for backend split calculations.

## Build and preview

```sh
npm run build
npm run preview
```

Production files are generated in `dist/`. The development API proxy is not part of these files. For a deployed frontend, configure the host to forward `/api` to the backend, or set `VITE_API_BASE_URL` before building and configure the backend to permit that origin. `npm run preview` previews the static landing page; real create/join calls need the same API forwarding arrangement.

## Design and accessibility

- Desktop: two-column hero and three equal cards; at 760px and below, actions, receipt, and cards stack in the supplied mobile order.
- The receipt has a slight rotation and coral shadow. Its text wraps at narrow widths rather than forcing horizontal scrolling.
- Reusable SVG icons require no external image or font service.
- The green wordmark motif appears and fades on a gentle loop; `prefers-reduced-motion: reduce` leaves it still. It is hidden from screen readers so the brand reads as “SplitBite”.
- Visible keyboard focus, a skip link, labelled inputs, and announced form errors are included.

## Main files

- `src/App.vue`: landing layout and dialog entry points.
- `src/components/SplitBiteLogo.vue`: wordmark and green animation.
- `src/components/BillPreview.vue`: reference receipt.
- `src/components/HowItWorks.vue`: responsive steps.
- `src/components/BillDialog.vue`: create/join forms and confirmations.
- `src/components/AppIcon.vue`: local SVG icons.
- `src/services/bills.js`: existing backend API integration.
- `src/assets/base.css`, `src/assets/main.css`: theme, responsive layout, and dialog styles.

## Verification performed

- Production build passes with Node 24.
- Browser checks at 320, 375, 390, 498, 760, 768, 1024, 1440, and 2048px confirm no horizontal overflow and the expected stacked/three-column cards.
- Create, join, code copying, Escape/focus restoration, and unknown-code errors were checked through a local mock matching the existing Spring Boot API contract. Requests confirm that lowercase codes are normalized and names are trimmed.
- Full live Spring Boot integration and later bill-management flows were not tested in this landing-page delivery.

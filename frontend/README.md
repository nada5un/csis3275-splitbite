# SplitBite frontend

Vue 3 + Vue Router implementation of the supplied landing, create, join, and bill-workspace screenshots. Includes the original `utensils-crossed.svg` logo and animated green wordmark. Backend source files are unchanged.

## Run

Use **Node 22.18+ (22.x) or Node 24.12+**.

```sh
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite. For live bills, run the existing Spring Boot backend using the root README. The development server forwards `/api` to `http://localhost:8080`. Copy `.env.example` to `.env.local` to change `API_PROXY_TARGET`; restart Vite after changing configuration or installing dependencies.

```sh
npm test
npm run build
npm run preview
```

Build output is in `dist/`. On production hosting, serve `index.html` for frontend paths and forward `/api` to Spring Boot, or supply `VITE_API_BASE_URL` when building and allow that origin on the backend.

## Screens and routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page |
| `/create` | Name and create a bill, or load the sample |
| `/join/:shareCode?` | Join using a shared link or manually entered code |
| `/bill/:shareCode/items` | Receipt items and sharing |
| `/bill/:shareCode/tax` | Tax and tip |
| `/bill/:shareCode/claim` | Claim or share food |
| `/bill/:shareCode/split` | Personal receipt |
| `/bill/:shareCode/overview` | Everyone's totals and unallocated amounts |
| `/demo/items` (and the other section names) | Editable local sample without Spring Boot |

A newly created bill goes directly to Items. A creator enters their name when first opening Claim or My split. Both landing-page Join links open the standalone Join Bill page. Share links prefill its code; `/join?code=A7K92B` also works. A successful join goes directly to Claim. Participant identity is remembered per bill in this browser and checked against the server's participant list when loading and rejoining.

## Implemented behavior

- **Items:** empty receipt, item count, Add Item / Add first item, name and unit-price validation, quantity controls, line total, Save & add another, editing, deletion confirmation, success messages, and recalculated totals. Continue is disabled until an item exists.
- **Sharing:** copy the code or a join link. Copy failures show a message instead of claiming success.
- **Join Bill:** screenshot-based desktop and mobile form, six-character code and name validation, uppercase/space normalization including pasted codes, sample-code shortcut, pending state, and inline server errors. Live joins load the bill before registering a participant. Rejoining with the same name reuses this browser's saved participant only after the server confirms its ID and name. Leaving the form cancels its pending request. Unknown codes never fall back to a demo.
- **Tax & Tip:** enter the receipt's tax amount, choose 10/15/18/20% of the pre-tax subtotal, or enter a custom amount. The live preview updates immediately. Changes save on Continue or a tab/route change; failed saves keep the draft and stop navigation.
- **Claim:** join by name if needed, select/unselect food, share an item with existing claimants, All/Mine/Unclaimed filters, assignment progress, owner avatars, and a sticky personal-subtotal/summary bar.
- **My split:** food portions, proportional tax and tip, CAD total, copyable text, and links back to selection or Everyone.
- **Overview:** participant breakdowns, unclaimed-food warning or all-claimed confirmation, assigned/unallocated totals, and cent reconciliation.
- **Refresh:** live bills refresh every 10 seconds while the tab is visible and no form is being edited. A manual Refresh bill action is also available. The current API is used without adding a websocket service.
- **Responsive and keyboard support:** stacked mobile layouts, horizontally scrollable section navigation, native modal focus/Escape, visible keyboard focus, labelled fields, announced errors, and reduced-motion support for the logo.

## Sample bill

Load a sample bill starts a fresh local “Dinner at Jinya” with Sally, Alex, John, and Tom (you). It includes six receipt lines, a $88.94 subtotal, $5.95 tax, and an 18% tip of $16.01. The first five lines already have claims; Tom can claim the $5.99 Matcha Ice Cream to produce the supplied overview:

| Person | Total |
| --- | ---: |
| Sally | $29.29 |
| Alex | $36.13 |
| John | $38.01 |
| Tom | $7.47 |
| **Grand total** | **$110.90** |

The sample code `A7K92B` is labelled as a demo. Enter it on Join Bill with any name, or use the sample-code shortcut. Joining the sample preserves its existing items and claims; an existing sample name is reused, while a new name adds a participant. Sample changes stay in this browser, survive refresh when browser storage is available, and never create or join a live backend bill. Sample share links open `/join/A7K92B`; they do not synchronize demo changes between devices. The separate Load a sample bill action on Create resets the demo.

## Existing backend integration

`src/services/workspace.js` uses the existing bill, item, participant, claim, charges, and summary endpoints. Live participant totals and rounding come from the backend summary. The demo uses a cent-based local calculation with largest-remainder allocation, including a bucket for unclaimed food.

The backend stores tax and tip **amounts**, not the chosen tip mode. The browser remembers its percentage/custom preference. Adding, editing, or deleting a receipt line reapplies this browser's percentage choice through the existing charges endpoint; a failed recalculation is shown separately from a successfully saved item.

The existing item-delete endpoint does not cascade claims. The frontend removes the item's claims through the existing unclaim endpoints before deleting the line. If the delete sequence fails, it attempts to restore removed claims and refreshes the bill. These calls are separate requests; atomic deletion would require a backend transaction, which is outside this frontend-only change.

## Verification

- Production build and 17 automated tests pass (`npm test`): five money tests, four deletion/recovery tests, and eight join tests. Join tests cover normalization, validation before network calls, bill lookup before participant creation, unknown codes, verified participant reuse, stale identities, cancellation signals, and participant-create failures. Money tests cover odd-cent item sharing, proportional unallocated charges, zero-food charges, large allocation products, and reconciliation across multiple share counts. Deletion tests cover request order, restoring claims after failure, partial unclaim failure, and reporting failed recovery.
- All five bill screens were checked at 320, 390, 768, and 1171px: no page-level horizontal overflow and no browser warnings/errors in the demo.
- Browser checks cover item quantity/line totals, Save & add another with focus reset, item edit, deletion/cancel, custom and percentage charges, save-on-navigation, filters, shared claim/unclaim, personal-summary copy, all-claimed totals, and persistence on refresh.
- An unchanged copy of the existing Spring Boot backend was compiled and run in a temporary directory for live API checks. Two separate browser origins joined the same bill as Tom and Alex, shared an item, and reconciled $7.76 + $43.94 = $51.70. Live item edit and deletion of an item shared by both people also passed. The one-person partially assigned case matches the screenshots: Tom $15.51, unallocated $36.19.
- Join-page browser checks used a separate temporary backend and browser origin: empty fields, lowercase and spaced-code paste, unknown-code errors, shared-link prefill, live participant creation, Claim/My split, refresh, and rejoining without a duplicate participant. A $12 food claim correctly produced a $13.80 personal total at 15% tip. Sample joining preserved an existing claim across rejoining. Responsive checks cover 320, 390, 768, and 1440px.

## Main implementation files

- `src/views/BillWorkspaceView.vue`: five bill sections and flow coordination.
- `src/components/ItemDialog.vue`: add/edit form.
- `src/components/ShareCodeCard.vue`, `TotalsCard.vue`: reusable sidebar cards.
- `src/services/workspace.js`: existing API adapter and local demo.
- `src/domain/money.js`: cent allocation for the demo.
- `src/domain/joinBill.js`: code normalization, validation, and verified live joining.
- `src/state/session.js`: browser participant identity and local persistence.
- `src/views/CreateBillView.vue`, `JoinBillView.vue`: entry pages.
- `src/router/index.js`: routes and page titles.
- `src/assets/main.css`: shared responsive styles.

## Typography and shared header

The Lovable reference is compared in the connected browser. Inter is bundled locally as a 48 KB WOFF2 variable font (400–800) instead of only declaring its name and relying on a fallback. Its SIL Open Font License is in `src/assets/fonts/Inter-OFL.txt`; there is no runtime Google Fonts request.

All routes use the same landing-page header: shared content width, logo size, height, and sticky behavior. Route-specific compact header overrides have been removed. Desktop Create Bill uses a 36px title, 18px body/input text, 16px labels/buttons, and a 520px form area; mobile has separate compact rules. Bill workspace text, cards, controls, and item dialogs also use larger desktop sizes from 1024px upward.

Compare the reference and local screens at the same browser zoom. On macOS, ⌘0 returns the current site's browser zoom to 100%.

# SplitBite frontend

Vue 3 + Vue Router implementation of the supplied landing, create, join, and bill-workspace screenshots. Includes the original `utensils-crossed.svg` logo and animated green wordmark. Live bills use backend-enforced host and participant keys; see [access and storage instructions](../ACCESS.md).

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

A newly created bill goes directly to Items. A creator enters their name when first opening Claim or My split. Both landing-page Join links open the standalone Join Bill page. Share links prefill its code; `/join?code=A7K92B` also works. A successful join goes directly to Claim. Participant identity is remembered per bill within each tab and checked against the server's participant list when loading and rejoining.

## Implemented behavior

- **Items:** empty receipt, item count, Add Item / Add first item, name and unit-price validation, quantity controls, line total, Save & add another, editing, deletion confirmation, success messages, and recalculated totals. Continue is disabled until an item exists.
- **Scan receipt:** choose an English receipt photo, run local OCR, review/edit the detected name, unit price, and quantity, exclude/remove rows, add missing rows, and save selected items. Photos are never automatically added to the bill.
- **Sharing:** copy the code or a join link. Copy failures show a message instead of claiming success.
- **Join Bill:** screenshot-based desktop and mobile form, six-character code and name validation, uppercase/space normalization including pasted codes, sample-code shortcut, pending state, and inline server errors. Live joins load the bill before registering a participant. Rejoining reuses this tab’s participant only after the server verifies its private key at /participants/me; public names and IDs are not identity proof. Leaving the form cancels its pending request. Unknown codes never fall back to a demo.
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

## Backend integration

`src/services/workspace.js` uses the existing bill, item, participant, claim, charges, and summary endpoints. Live participant totals and rounding come from the backend summary. The demo uses a cent-based local calculation with largest-remainder allocation, including a bucket for unclaimed food.

The backend stores tax and tip **amounts**, not the chosen tip mode. The browser remembers its percentage/custom preference. Adding, editing, or deleting a receipt line reapplies this browser's percentage choice through the existing charges endpoint; a failed recalculation is shown separately from a successfully saved item.

The host-only item-delete endpoint removes claims and the receipt row atomically. The frontend sends one authorized DELETE and never impersonates other claimants.

## Host access and recovery

Creating a bill stores its private host key in that tab. Guests can read items and charges but cannot edit them, open OCR or delete items. Copy private host link preserves editing access; Share link remains an ordinary guest join link containing only the code.

The host enters their name once on Claim/My split. The server links that participant to the bill. Reopening the private host link restores the same name, ID and selections, including the header and Overview’s (you) label. Its secret fragment is removed from the address bar. Keep this link private.

For older unlinked profiles, refresh the original host tab once while it still has both valid keys. The server verifies both before linking the existing profile, preserving selections. A public display name alone is never used for recovery. See [ACCESS.md](../ACCESS.md) for startup, persistence and API details.

## Copying your split

My split offers **Copy amount**, which copies a bare decimal such as `28.96` for pasting into a payment field, and **Copy image**, which copies the visible receipt card as a PNG (without navigation or buttons). Rendering stays in the browser. Image copying requires a supported browser and HTTPS/localhost. Unsupported environments show **Save image**; if a clipboard write is refused, the button changes to Save image for an explicit PNG download. If text copying is blocked, a selectable amount field is shown instead. No bill or claim data is changed.

## Participant identity across tabs

The host can open **Overview → Manage people** to reveal small Remove controls. The host's own card is protected. Confirmation shows the selected person's food and subtotal; cancellation leaves the bill untouched. Confirming removes that person's profile and claims together, recalculates shared portions, and leaves receipt/charge amounts intact. The removed guest sees an explanation on refresh or the next update, then may join as a new participant. This is removal, not a permanent ban.

The active participant is stored in `sessionStorage` per bill and per tab. Refreshing or navigating within that tab keeps the person. Opening a share link and joining as somebody else changes only that tab; bill contents and claims remain shared. A duplicated tab may initially inherit a browser-provided copy of the opener's session, but later joins remain independent. Closing a tab can require joining again. If storage is blocked, identity lasts only in memory until reload.

The old shared `localStorage` participant pointer is deliberately ignored because it may already have been overwritten by another person. This update cannot infer or automatically restore an identity that was already lost. Claims are not deleted or reassigned by this change. Live identities are verified using private keys and the backend enforces ownership of claim writes.

## Receipt scanning

Open **Items → Scan receipt → Choose photo → Read receipt**. Review the results alongside the original photo, then save the selected items. When a tax amount is detected, **Apply receipt tax** is selected automatically for a consistent read. Review/edit the total or turn it off before saving. Items are appended; selected receipt tax replaces the entire bill's existing tax amount. Existing items, claims, and the percentage/custom tip choice are preserved.

For a tilted receipt or a photographed payment screen, choose **Crop & straighten**, tap the four corners clockwise (top left, top right, bottom right, bottom left), and apply the adjustment before reading. Enable **Dark screen** for white text on a dark background. Corner buttons let you reposition a point; arrow keys fine-tune a placed point. Reset/cancel and Use original photo are available. All correction happens in browser memory; the original file is unchanged. Include every food price and tax amount inside the selected region.

- Supports JPG, PNG, WebP and iPhone HEIC/HEIF photos up to 12 MB and 64 megapixels. Photos are oriented and resized in the browser to at most 2,800 pixels on the long side and 3.6 megapixels before scanning. HEIC uses native decoding when available and a lazy-loaded local `heic-to` fallback otherwise. PDF must first be converted to an image. English recognition only.
- Tesseract.js 7, its WebAssembly runtime, and the English model are served from this app. No OCR account, API key, external OCR service, or backend changes are required. The photo and recognized text stay in browser memory while the dialog is open. Only confirmed menu data and selected tax amounts are sent to the existing item/charges endpoints for live bills.
- The English model is the integerized `tessdata_best` model distributed by Tesseract.js. The first pass uses automatic page layout for original photos and a text block for manually straightened photos. When the read cannot be reconciled with a printed food subtotal, or tax is missing/uncertain, a second pass balances the local paper brightness and reads it as a text block. Word coordinates also reconstruct rows whose names and prices were separated into OCR columns. The app selects an actual read; it never invents a price to force totals to match.
- Grocery reads with a subtotal mismatch or uncertain tax codes get one additional enlarged product-table read, located from recognized SKU coordinates. This retains the printed totals and only carries a merchant tax-code context already recognized in the full photo. The crop stays within 3.6 megapixels; the scan timeout and cancellation still apply. A printed subtotal corroborated by a product sum takes precedence over conflicting incomplete reads, even when the subtotal and product table are clearest in different passes. A remaining mismatch triggers a close-up of the amount physically beside SUBTOTAL; replacements require a decimal amount and at least 80% OCR confidence. Hosts can correct a misread subtotal from the photo; missing rows must still be fixed and all rates explicitly reviewed. Standard JPEG/PNG/WebP images already within the pixel limit retain their original bytes to avoid another lossy encode.
- Missing-decimal dollar tokens (for example an OCR read of `$795`) are re-read from padded, enlarged price crops. A replacement requires a readable decimal amount from that close-up; the app does not insert a decimal by arithmetic or adjust prices to make totals match. Rechecked menu prices are marked for review. Common screen modifiers such as No Cutleries are excluded from food rows.
- `predev`, `prebuild`, and `prepreview` copy the locked npm worker and LSTM engine variants to ignored `public/ocr/runtime/`. The English model and license are included under `public/ocr/`; production builds include these assets. The OCR library loads only when scanning starts. First use transfers several megabytes and may take longer on mobile.
- Candidate extraction is heuristic. It tolerates receipt-edge noise after prices and skips recognized subtotal (including `SUB-TOTAL`), tax, tip, and payment lines; unknown layouts may still produce missed or incorrect rows. Every result needs review. For detected quantities, exact divisible line totals become unit prices. Non-divisible totals stay as one item with a review note, avoiding silent rounding or double multiplication. Duplicate receipt rows are retained because they may represent separate orders. The review compares selected food with the printed subtotal when available and highlights mismatches. Matching totals are a consistency check, not proof that every name or amount was recognized correctly.
- Tax preview reads printed GST, PST, PST2, HST, QST, or Tax/Total tax amounts. Percentages are ignored; rates are never applied to the food subtotal. Component amounts are summed in cents; repeated labels and alternate OCR passes are not added twice. An explicit combined tax total takes precedence over components, with conflicts flagged for review. Missing/contradictory reads require selecting Apply receipt tax manually. No detected tax preserves the current amount; an explicitly confirmed $0.00 can replace it. The backend stores one combined tax amount; the detected line breakdown is displayed for review only.
- Cancel stops the scan UI and cleans up the worker (after initialization finishes if it was still loading). A two-minute timeout and image errors offer retry/manual entry. An empty result still allows adding missing rows; **Back to photo → Enter manually** opens the existing item form.
- Selected rows save sequentially through the existing item API. Confirmed successes disappear from the review, so a retry only resends remaining rows. Receipt tax is replaced only after all selected rows succeed. If its charges save fails, the saved menu rows remain removed from review and Apply receipt tax can retry without re-adding them. Tax is an absolute replacement, so retries do not accumulate tax. The API has no bulk transaction or item idempotency key: if a response is lost after an item write, check the bill before retrying. Existing percentage tips are recalculated once after the batch; custom tip amounts are preserved.

Browser checks include a generated English test receipt and supplied photographed sushi receipts. The supplied IMG_3923.HEIC opens and yields five items totaling $41.00 with $3.75 tax; one name contains OCR noise and needs review. Physical iPhone camera capture still needs device QA. Recognition accuracy on other crumpled, blurry, handwritten, or unusual receipts still requires review.

## Grocery receipts and item taxes

Numbered grocery receipts use product IDs as identifiers, not quantities. The two supplied Costco samples are regression fixtures: eight products / $121.87 + $0.80 tax, and nine products / $132.27 + $4.02 tax. A directly following `TPD/PANTENE 4.00-GP` discount reduces Pantene from $13.99 to $9.99. Unmatched discounts remain warnings; prices are never changed merely to force a subtotal match.

For recognizable BC Costco headers, OCR proposes No tax / G (5%) / P (7%) / GP (12%). Unknown retailer/code readings remain unreviewed. The host must confirm every product, discount and rate before import. Grocery import applies the printed receipt tax, switches to item tax allocation, and sets tip to $0. When combining receipts with existing items, review all existing item rates in Tax & Tip; imported tax replaces the bill's tax, as the scanner explains.

Tax & Tip offers **By purchase amount** (existing behavior) and **By item tax**. Item mode apportions the printed tax total to positive taxable bases (`net line amount × selected rate`) using largest remainders; it then splits each product's tax only among its claimants. Exempt products receive zero tax; unclaimed products keep their tax unallocated. This preserves receipt rounding, including the second sample's one-cent difference from rounding each row separately. It reconciles a combined printed tax amount; it does not reconstruct separate GST/PST ledgers or determine legal taxability from product names. See [BC grocery guidance](https://www2.gov.bc.ca/assets/gov/taxes/sales-taxes/publications/pst-206-grocery-drug-stores.pdf).

Adding, editing or deleting items in item mode requires host tax review again. Unknown rates or a positive tax with no taxable base keep the tax unallocated and block copying a final personal amount. Tax & Tip previews the allocation; saving confirms the receipt total and every current rate atomically. Existing bills default to proportional allocation. New nullable database columns preserve existing rows and data.

## Verification

- Production build and 89 frontend tests pass (`npm test`): calculations, authorized joins, per-tab credentials, host-link recovery, older-profile binding with both keys, single-request deletion, OCR/image processing and item/tax import. Eighteen backend tests cover API permissions, linked host recovery without duplicates, key non-disclosure, atomic deletion, concurrent duplicate claims and file-database reopen; see ACCESS.md.
- All five bill screens were checked at 320, 390, 768, and 1171px: no page-level horizontal overflow and no browser warnings/errors in the demo.
- Browser checks cover item quantity/line totals, Save & add another with focus reset, item edit, deletion/cancel, custom and percentage charges, save-on-navigation, filters, shared claim/unclaim, personal-summary copy, all-claimed totals, and persistence on refresh.
- An unchanged copy of the existing Spring Boot backend was compiled and run in a temporary directory for live API checks. Two separate browser origins joined the same bill as Tom and Alex, shared an item, and reconciled $7.76 + $43.94 = $51.70. Live item edit and deletion of an item shared by both people also passed. The one-person partially assigned case matches the screenshots: Tom $15.51, unallocated $36.19.
- Join-page browser checks used a separate temporary backend and browser origin: empty fields, lowercase and spaced-code paste, unknown-code errors, shared-link prefill, live participant creation, Claim/My split, refresh, and rejoining without a duplicate participant. A $12 food claim correctly produced a $13.80 personal total at 15% tip. Sample joining preserved an existing claim across rejoining. Responsive checks cover 320, 390, 768, and 1440px.
- OCR browser checks used a separate origin to preserve the user's current demo. A test receipt produced four correct candidates totaling $45.50, including two Gyoza at $8 each, excluding its GST, tip, and total. Editing, excluding, removing and adding rows saved exactly three selected rows for $33; the sample subtotal became $121.94 with an 18% tip of $21.95. Cancellation/retry, blank-image guidance, manual entry, and 320/390/768/1440px layouts were checked.
- The supplied Tsuki Sushi Bar photo now yields seven receipt rows totaling $78.50: $23, $15, $6, 3 × $6, $5, $6 and $5.50. None of its subtotal, GST/PST, total-due, or per-person footer lines becomes food. Changing the $15 row to $45 shows a $108.50-vs-$78.50 mismatch. Saving the seven rows to the separate demo produced a $167.44 subtotal and $30.14 tip at its existing 18% preference.
- Tax browser checks read GST $3.93, PST $0.00 and PST2 $0.00 from that photo and prefilled a $3.93 total. Saving replaced the demo's $5.95 tax with $3.93 and kept its 18% choice, producing $201.51 including existing demo items. Turning tax off preserved $5.95 and a $10 custom tip. A later tax-only save changed tax to $3.93, kept the custom tip, and left the item count unchanged.
- The supplied dark terminal photo was checked through the actual crop/straighten UI, with Dark screen enabled: four separate menu rows at $18.50, $18.50, $8.95 and $7.95 total $53.90; GST/Taxes & Other Charges applies $2.70 once. Some menu-name typos remain and need manual review. Importing those rows into an isolated demo yielded a $142.84 subtotal, $2.70 tax and $25.71 tip at its existing 18% preference. The original paper photo still yields seven rows totaling $78.50 and tax $3.93. Corner selection, adjustment, original-photo restoration and no horizontal dialog overflow were checked at 390px.
- Same-origin multi-tab QA: Sally claimed Matcha Ice Cream, opened the copied share link in a separate tab, and joined as Tom. Tom claimed a different item. After reloading both tabs, each kept its own identity and Mine filter. Sally could unclaim/reclaim her item; Tom retained his own item.

## Main implementation files

- `src/views/BillWorkspaceView.vue`: five bill sections and flow coordination.
- `src/components/ItemDialog.vue`: add/edit form.
- `src/components/ShareCodeCard.vue`, `TotalsCard.vue`: reusable sidebar cards.
- `src/services/workspace.js`: existing API adapter and local demo.
- `src/domain/money.js`: cent allocation for the demo.
- `src/domain/joinBill.js`: code normalization, validation, and verified live joining.
- `src/components/ReceiptScanDialog.vue`: photo, progress, review, and import UI.
- `src/services/receiptOcr.js`: local OCR, image sizing, timeout and cancellation.
- `src/domain/receipt.js`: candidate extraction, validation and sequential import.
- `src/domain/receiptImport.js`: menu/tax save ordering and retry behavior.
- `src/domain/receiptImage.js`: perspective correction, corner validation, screen inversion and local lighting normalization.
- `src/components/ReceiptPhotoAdjuster.vue`, `src/services/receiptPhoto.js`: local photo adjustment UI and canvas preparation.
- `src/domain/participantSession.js`: isolated per-tab participant persistence.
- `scripts/prepare-ocr.mjs`: self-hosted worker/runtime preparation.
- `src/state/session.js`: per-tab private host/participant credentials and shared demo/preferences.
- `src/domain/billAccess.js`, `workspaceIdentity.js`: host-link and verified identity recovery.
- `src/services/billCredentials.js`: endpoint-specific credential headers.
- `src/views/CreateBillView.vue`, `JoinBillView.vue`: entry pages.
- `src/router/index.js`: routes and page titles.
- `src/assets/main.css`: shared responsive styles.

## Typography and shared header

The Lovable reference is compared in the connected browser. Inter is bundled locally as a 48 KB WOFF2 variable font (400–800) instead of only declaring its name and relying on a fallback. Its SIL Open Font License is in `src/assets/fonts/Inter-OFL.txt`; there is no runtime Google Fonts request.

All routes use the same landing-page header: shared content width, logo size, height, and sticky behavior. Route-specific compact header overrides have been removed. Desktop Create Bill uses a 36px title, 18px body/input text, 16px labels/buttons, and a 520px form area; mobile has separate compact rules. Bill workspace text, cards, controls, and item dialogs also use larger desktop sizes from 1024px upward.

Compare the reference and local screens at the same browser zoom. On macOS, ⌘0 returns the current site's browser zoom to 100%.

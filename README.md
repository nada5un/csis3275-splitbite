# SplitBite

**CSIS 3275 Software Engineering — Individual Project**

SplitBite is a web-based restaurant bill-splitting application designed initially for British Columbia, Canada. A bill creator enters receipt items and shares a code; guests join by name, claim the food they ordered, split shared dishes, and view itemized amounts including tax and tip. No account, app download, or payment processing is required.

**Current progress:** The core backend APIs and Vue frontend for user stories 1–12 are connected. Receipt OCR (advanced story 13) now runs in the browser, with photo selection, editable review, and selected-item import through the existing API. See [the frontend guide](frontend/README.md) for current screens, OCR limitations, and verification. Backend source files were not changed for these frontend additions.

## Technology stack

- **Backend:** Java 25, Spring Boot, Maven, Spring Web, Spring Data JPA, Validation
- **Database:** H2 (in-memory for development)
- **Frontend:** Vue 3 + Vue Router + Vite, Tesseract.js for local receipt OCR
- **Development:** Eclipse, VS Code, Windows PowerShell

## Project structure

```text
csis3275-splitbite/
├── README.md
├── backend/
│   ├── pom.xml
│   └── src/main/
│       ├── java/com/splitbite/
│       │   ├── controller/
│       │   │   ├── HealthController.java
│       │   │   ├── BillController.java
│       │   │   ├── BillItemController.java
│       │   │   ├── ParticipantController.java
│       │   │   ├── ItemClaimController.java
│       │   │   └── BillSummaryController.java
│       │   ├── entity/               # Bill, BillItem, Participant, ItemClaim
│       │   ├── repository/           # JPA repositories
│       │   └── service/              # Business logic and summary calculations
│       └── resources/application.properties
└── frontend/                        # Vue 3 app, API integration and receipt OCR
```

## Running locally

1. Import `backend/` into Eclipse as an existing Maven / Spring Boot project.
2. Use a JDK compatible with the project's `pom.xml` (currently **Java 25**).
3. Run the application's main class (`BackendApplication.java`) as **Spring Boot App**.
4. Check `http://localhost:8080/api/health` for `{"status":"UP","application":"SplitBite"}`.
5. Using Node 22.18+ (22.x) or Node 24.12+, run `npm ci` and `npm run dev` from `frontend/`. Vite forwards `/api` to the running backend. Open its printed Local URL. `npm test` and `npm run build` run frontend checks and create the production build.

### Local database

Configured in `backend/src/main/resources/application.properties`:

```properties
spring.datasource.url=jdbc:h2:mem:splitbite
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=
spring.jpa.hibernate.ddl-auto=update
spring.jpa.show-sql=true
spring.h2.console.enabled=true
spring.h2.console.path=/h2-console
```

Visit `http://localhost:8080/h2-console`, enter JDBC URL `jdbc:h2:mem:splitbite`, username `sa`, and leave the password blank.

**Important:** The H2 database is **in memory**. Restarting the backend clears all bills, items, participants, and claims. Recreate test data after each restart.

## Data model

| Entity | Purpose | Main fields / relationships |
| --- | --- | --- |
| `Bill` | One restaurant bill | `id`, `name`, unique-looking generated `shareCode`, `tax`, `tip` |
| `BillItem` | A receipt line | `id`, `name`, `price`, `quantity`; many-to-one `Bill` |
| `Participant` | Guest joining a bill | `id`, `name`; many-to-one `Bill` |
| `ItemClaim` | Assignment of an item to a guest | `id`; many-to-one `BillItem` and `Participant` |

`ItemClaim` prevents the **same participant** claiming the **same item** twice; multiple different participants can claim an item. Each participant's portion is computed from `price × quantity` divided among claimants.

## API reference

Base URL: `http://localhost:8080/api`

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/health` | Health check |
| POST | `/bills` | Create a bill and generate a share code |
| GET | `/bills/{shareCode}` | Find a bill using its share code |
| POST | `/bills/{shareCode}/items` | Add a receipt item |
| GET | `/bills/{shareCode}/items` | List items |
| PUT | `/bills/{shareCode}/items/{itemId}` | Edit an item |
| DELETE | `/bills/{shareCode}/items/{itemId}` | Delete an item |
| POST | `/bills/{shareCode}/participants` | Join as a guest |
| GET | `/bills/{shareCode}/participants` | List participants |
| POST | `/bills/{shareCode}/items/{itemId}/claims` | Claim an item (`participantId` in body) |
| GET | `/bills/{shareCode}/items/{itemId}/claims` | List claims on an item |
| DELETE | `/bills/{shareCode}/items/{itemId}/claims/{participantId}` | Unclaim an item |
| GET | `/bills/{shareCode}/items/{itemId}/claims/split` | Get per-person split for an item |
| PUT | `/bills/{shareCode}/charges` | Set receipt tax and tip amount or percentage |
| GET | `/bills/{shareCode}/summary` | Get overall and per-participant totals |

## API testing — Windows PowerShell

> Execute in **PowerShell** (not CMD), while Spring Boot is running. Run blocks in order **in the same terminal session** so `$code`, `$sally`, and other variables are reused. Never manually type a changing share code.

### 1. Health check and create a bill

```powershell
$baseUrl = "http://localhost:8080/api"
Invoke-RestMethod -Uri "$baseUrl/health"

$bill = Invoke-RestMethod `
  -Uri "$baseUrl/bills" -Method POST `
  -ContentType "application/json" `
  -Body '{"name":"Dinner with Friends"}'
$code = $bill.shareCode
$bill | Format-List
Write-Host "Test share code: $code"
```

```powershell
# Get the same bill using the generated share code
Invoke-RestMethod -Uri "$baseUrl/bills/$code"
```

### 2. Add, list and edit receipt items

```powershell
$ramen = Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items" -Method POST `
  -ContentType "application/json" `
  -Body '{"name":"Ramen","price":30.00,"quantity":1}'

$takoyaki = Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items" -Method POST `
  -ContentType "application/json" `
  -Body '{"name":"Takoyaki","price":10.00,"quantity":1}'

Invoke-RestMethod -Uri "$baseUrl/bills/$code/items" | Format-Table

# Edit the ramen description without changing the example total
Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items/$($ramen.id)" -Method PUT `
  -ContentType "application/json" `
  -Body '{"name":"Spicy Ramen","price":30.00,"quantity":1}'
```

### 3. Join the bill as two guests

```powershell
$sally = Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/participants" -Method POST `
  -ContentType "application/json" -Body '{"name":"Sally"}'

$alex = Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/participants" -Method POST `
  -ContentType "application/json" -Body '{"name":"Alex"}'

Invoke-RestMethod -Uri "$baseUrl/bills/$code/participants" | Format-Table
```

### 4. Claim items and inspect shared splitting

```powershell
# Sally claims Ramen ($30); Alex claims Takoyaki ($10)
Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items/$($ramen.id)/claims" -Method POST `
  -ContentType "application/json" `
  -Body (@{ participantId = $sally.id } | ConvertTo-Json)

Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items/$($takoyaki.id)/claims" -Method POST `
  -ContentType "application/json" `
  -Body (@{ participantId = $alex.id } | ConvertTo-Json)

# View claims and the per-person split
Invoke-RestMethod -Uri "$baseUrl/bills/$code/items/$($ramen.id)/claims" | Format-Table
Invoke-RestMethod -Uri "$baseUrl/bills/$code/items/$($ramen.id)/claims/split" | Format-Table
```

To test **sharing a single item**, add Sally as a second claimant of Takoyaki. The expected split is **$5.00 each**:

```powershell
Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items/$($takoyaki.id)/claims" -Method POST `
  -ContentType "application/json" `
  -Body (@{ participantId = $sally.id } | ConvertTo-Json)

Invoke-RestMethod -Uri "$baseUrl/bills/$code/items/$($takoyaki.id)/claims/split" | Format-Table
```

To restore the original $30/$10 example, unclaim Sally from Takoyaki:

```powershell
Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items/$($takoyaki.id)/claims/$($sally.id)" `
  -Method DELETE
```

### 5. Set receipt tax and tip

Tax is entered as the **actual receipt amount**. You can supply **either** a custom `tip` amount **or** a `tipPercent`, but not both. Percentage tips are calculated using the pre-tax food subtotal *at the time the charges are updated*.

```powershell
# Food $40.00; tax $2.00; tip 15% = $6.00
Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/charges" -Method PUT `
  -ContentType "application/json" `
  -Body '{"tax":2.00,"tipPercent":15}'

# Alternative: custom tip amount $5.00
Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/charges" -Method PUT `
  -ContentType "application/json" `
  -Body '{"tax":2.00,"tip":5.00}'

# Restore the 15% example for the summary test
Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/charges" -Method PUT `
  -ContentType "application/json" `
  -Body '{"tax":2.00,"tipPercent":15}'
```

### 6. Individual and overall bill summary

```powershell
$summary = Invoke-RestMethod -Uri "$baseUrl/bills/$code/summary"
$summary | ConvertTo-Json -Depth 10
$summary.participants | Format-Table name, subtotal, tax, tip, total
```

With Sally's $30 Ramen and Alex's $10 Takoyaki, the expected results are:

| Participant | Food | Tax | Tip | Total |
| --- | ---: | ---: | ---: | ---: |
| Sally | $30.00 | $1.50 | $4.50 | **$36.00** |
| Alex | $10.00 | $0.50 | $1.50 | **$12.00** |
| **Overall** | **$40.00** | **$2.00** | **$6.00** | **$48.00** |

The `/summary` response also contains `fullyAssigned`, `unclaimedSubtotal`, `unallocatedTax`, `unallocatedTip`, and `unallocatedTotal`.

### 7. Unclaimed item and reconciliation test

```powershell
# Remove Alex's claim from Takoyaki ($10)
Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items/$($takoyaki.id)/claims/$($alex.id)" `
  -Method DELETE

$summary = Invoke-RestMethod -Uri "$baseUrl/bills/$code/summary"
$summary | Select-Object subtotal, grandTotal, fullyAssigned, `
  unclaimedSubtotal, unallocatedTax, unallocatedTip, unallocatedTotal

# Assigned totals + unallocated total must match the grand total
$assignedTotal = ($summary.participants | Measure-Object -Property total -Sum).Sum
$calculatedTotal = [decimal]$assignedTotal + [decimal]$summary.unallocatedTotal
Write-Host "Grand total matches: $($calculatedTotal -eq [decimal]$summary.grandTotal)"
```

Expected: `fullyAssigned = False`, `unclaimedSubtotal = 10.00`, `unallocatedTax = 0.50`, `unallocatedTip = 1.50`, `unallocatedTotal = 12.00`, and `Grand total matches: True`.

### 8. Delete a receipt item (separate test)

**Use an unclaimed item** for this test. The current implementation has not yet been hardened to cascade/remove existing claims when deleting a claimed item.

```powershell
$temporaryItem = Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items" -Method POST `
  -ContentType "application/json" `
  -Body '{"name":"Temporary Item","price":1.00,"quantity":1}'

Invoke-RestMethod `
  -Uri "$baseUrl/bills/$code/items/$($temporaryItem.id)" -Method DELETE

Invoke-RestMethod -Uri "$baseUrl/bills/$code/items" | Format-Table
```

Expected: HTTP **204 No Content**, and the temporary item is absent from the item list.

### 9. Negative tests

- Unknown share code: `GET /api/bills/DOESNOTEXIST` → **404**.
- Empty guest name → **400**.
- Negative item price or nonpositive quantity → **400**.
- A participant claiming the same item twice → **400**.
- A participant claiming an item in another bill → **400**.
- Negative tax or tip → **400**.

PowerShell may display HTTP 4xx responses as exceptions; check the status code rather than treating the exception itself as a successful test result.

## H2 inspection queries

```sql
SELECT * FROM BILL;
SELECT * FROM BILL_ITEM;
SELECT * FROM PARTICIPANT;
SELECT * FROM ITEM_CLAIM;
```

## Calculation rules

1. **Item total:** `price × quantity`.
2. **Shared items:** Equal split among claimants. Allocation works in integer cents; any remaining cents go to claimants in claim-ID order.
3. **Tax and tip:** Stored as amounts on `Bill`, then proportionally allocated based on each person's assigned food subtotal.
4. **Unclaimed items:** Their subtotal and corresponding tax/tip remain **unallocated** rather than being charged to someone else.
5. **Exact reconciliation:** The sum of participant totals **plus** unallocated total should equal `grandTotal`.
6. **No claims at all:** Tax and tip are unallocated alongside the food total.

## Known limitations / remaining work

- Receipt OCR supports English JPG/PNG/WebP photos with mandatory user review. Unusual receipt layouts may need manual corrections; see the frontend guide for limits.
- H2 is ephemeral; persistence beyond restarts requires another database or file-backed configuration.
- No authentication, session-bound participant identity, or creator-only permissions: APIs should **not** be publicly exposed yet.
- Claim deletion may be requested using another participant's ID; protect this before deployment.
- The frontend removes claims before deleting an item and attempts recovery on failure. Atomic deletion still requires backend transaction handling.
- Validation is incomplete; monetary precision, excessively large inputs, malformed JSON, and concurrent claim requests need additional hardening.
- Share-code generation currently checks for collisions in code but does not enforce a database unique constraint; consider adding it.
- Percentage-based tip is stored as a computed amount. This frontend remembers the selected mode and reapplies it after item changes; other API clients must do the same or the backend must store the mode.
- Current implementation divides a **whole receipt row** (`price × quantity`) among claimants. Per-unit assignment for items with quantity > 1 would require additional modeling.
- The frontend has 56 automated tests plus browser checks, including menu and tax recognition from the supplied photographed receipt. Backend automated integration tests and deployment remain separate work.

## Git workflow

From the **repository root**:

```powershell
git status
git add README.md
git commit -m "Document completed backend APIs and tests"
git push origin HEAD
```

# SplitBite

SplitBite is a web-based restaurant bill-splitting application for groups in British Columbia, Canada. It uses a Spring Boot REST API, H2 database, and a Vue frontend (in progress). Guests will be able to join a bill using a share code, claim items, and see their share of tax and tip.

## Tech stack

- Backend: Java 25, Spring Boot, Maven, Spring Web, Spring Data JPA
- Database: H2 (in-memory during development)
- Frontend: Vue 3 + Vite (in progress)

## Run locally

1. Open `backend/` as a Spring Boot project in Eclipse and run `BackendApplication.java` as **Spring Boot App**.
2. Confirm the backend is running at `http://localhost:8080`.
3. Optionally, open another terminal in `frontend/`, run `npm install`, then `npm run dev` to start the existing Vue development app.

> **Testing:** Commands below are for **Windows PowerShell**, not Command Prompt (CMD). Keep Spring Boot running while testing. Copy one code block at a time. The `shareCode` and `itemId` are generated values, so avoid hard-coding them.

## API testing (PowerShell)

### 1. Health check

```powershell
Invoke-RestMethod -Uri "http://localhost:8080/api/health" -Method GET
```

Expected: `status` is `UP` and `application` is `SplitBite`.

### 2. Create a bill — `POST /api/bills`

```powershell
$bill = Invoke-RestMethod `
  -Uri "http://localhost:8080/api/bills" `
  -Method POST `
  -ContentType "application/json" `
  -Body '{"name":"Dinner with Friends"}'

$bill | ConvertTo-Json
$code = $bill.shareCode
Write-Host "Share code: $code"
```

Expected: JSON containing an `id`, a `name`, a generated `shareCode`, `tax`, and `tip`.

### 3. Get bill by share code — `GET /api/bills/{shareCode}`

```powershell
Invoke-RestMethod -Uri "http://localhost:8080/api/bills/$code" -Method GET | ConvertTo-Json
```

The returned bill should match the bill created in step 2.

### 4. Add an item — `POST /api/bills/{shareCode}/items`

```powershell
$item = Invoke-RestMethod `
  -Uri "http://localhost:8080/api/bills/$code/items" `
  -Method POST `
  -ContentType "application/json" `
  -Body '{"name":"Spicy Tonkotsu Ramen","price":18.99,"quantity":2}'

$item | ConvertTo-Json
$itemId = $item.id
Write-Host "Item ID: $itemId"
```

Expected: item data with `price` = `18.99`, `quantity` = `2`, and the generated `id`.

### 5. List items — `GET /api/bills/{shareCode}/items`

```powershell
Invoke-RestMethod -Uri "http://localhost:8080/api/bills/$code/items" -Method GET | ConvertTo-Json
```

Expected: an array containing the item created in step 4.

### 6. Update an item — `PUT /api/bills/{shareCode}/items/{itemId}`

```powershell
Invoke-RestMethod `
  -Uri "http://localhost:8080/api/bills/$code/items/$itemId" `
  -Method PUT `
  -ContentType "application/json" `
  -Body '{"name":"Spicy Tonkotsu Ramen","price":19.99,"quantity":2}' | ConvertTo-Json
```

Expected: the same item ID, with the updated price `19.99`.

### 7. Delete an item — `DELETE /api/bills/{shareCode}/items/{itemId}`

```powershell
Invoke-RestMethod `
  -Uri "http://localhost:8080/api/bills/$code/items/$itemId" `
  -Method DELETE

Invoke-RestMethod -Uri "http://localhost:8080/api/bills/$code/items" -Method GET | ConvertTo-Json
```

Expected: deletion succeeds with HTTP `204 No Content`; the item no longer appears in the list. PowerShell may display no output for the delete request; this is normal.

### 8. Optional negative tests

```powershell
# Unknown share code: expected HTTP 404
Invoke-WebRequest -Uri "http://localhost:8080/api/bills/DOESNOTEXIST" -Method GET

# Invalid item price: expected HTTP 400 (replace $code with a valid code)
Invoke-WebRequest `
  -Uri "http://localhost:8080/api/bills/$code/items" `
  -Method POST `
  -ContentType "application/json" `
  -Body '{"name":"Invalid Item","price":-1,"quantity":1}'
```

PowerShell may report non-2xx responses as errors; check the HTTP status code. The invalid-price test assumes the item validation shown in the project implementation is present.

## Check H2 database

Open [H2 Console](http://localhost:8080/h2-console) while the backend is running.

| Field | Value |
| --- | --- |
| JDBC URL | `jdbc:h2:mem:splitbite` |
| User Name | `sa` |
| Password | *(leave blank)* |

Run these queries separately:

```sql
SELECT * FROM BILL;
SELECT * FROM BILL_ITEM;
```

To verify the price change, run the queries after **step 6** and before **step 7**. After deletion, the corresponding `BILL_ITEM` record should be gone.

> **Important:** H2 is currently configured as an **in-memory database**. Data is lost when Spring Boot restarts. After any restart, run step 2 again to create a new bill and update `$code`; then add a new item to obtain a fresh `$itemId`.
>
> These are development APIs; authentication and authorization are not yet implemented. Do not expose the server publicly.

## Implemented and planned features

| Feature | Status |
| --- | --- |
| Health endpoint | Implemented |
| Create bill and generate share code | Implemented |
| Get bill by share code | Implemented |
| Add and list receipt items | Implemented |
| Update and delete receipt items | Implemented in current development flow; verify with tests above |
| Guest participants and item claims | Planned |
| Shared items, tax/tip calculation, summaries | Planned |
| OCR receipt scanning | Optional advanced feature |

## Git

From the repository root:

```powershell
git add .
git commit -m "Document API test commands in README"
git push origin HEAD
```

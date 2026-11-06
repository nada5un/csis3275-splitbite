# Private access and persistent storage

## Run

Use Java 25 and the existing Maven wrapper. Start consistently from `backend/`:

```sh
cd backend
./mvnw spring-boot:run
```

The default is `jdbc:h2:file:./data/splitbite`, creating `backend/data/splitbite.mv.db` when started from that directory. Bills, participants, claims, charges and permission hashes survive restarts. Keep this working directory stable, or set `SPLITBITE_DB_URL=jdbc:h2:file:/absolute/path/splitbite-data/splitbite`. Run one backend against each local H2 file. Stop it before copying the database for backup. Database files are ignored by Git. The H2 web console is disabled by default.

An older in-memory process's data is not automatically migrated; stopping that process loses its memory data. Records created before private keys existed cannot acquire keys based only on public names. Deployment needs a persistent volume/database, rather than an ephemeral hosting filesystem.

### Inspect the local database

The optional `local` profile enables H2 Console only for local-computer requests. Stop the existing backend, then run from `backend/`:

```sh
./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

Open `http://localhost:8080/h2-console`. Use JDBC URL `jdbc:h2:file:./data/splitbite`, username `sa`, and a blank password (or the URL/credentials you explicitly configured). The default profile keeps this console disabled. Do not use `jdbc:h2:mem:splitbite`, which is a different database.

```sql
SELECT ID, NAME, SHARE_CODE, TAX, TIP FROM BILL;
SELECT ID, NAME, BILL_ID FROM PARTICIPANT;
SELECT ID, NAME, PRICE, QUANTITY, BILL_ID FROM BILL_ITEM;
SELECT * FROM ITEM_CLAIM;
```

Start the frontend with Node 22.18+ or 24.12+:

```sh
cd frontend
npm ci
npm run dev
```

Vite proxies `/api` to port 8080 by default. Set `API_PROXY_TARGET` to use another backend. Restart Vite after changing that setting. Restart the backend after these backend source changes; this code requires the new API routes.

## Access rules

| Action | Required proof |
| --- | --- |
| Create bill | None; returns a one-time `hostToken` |
| Join bill | Share code and name; returns a one-time `participantToken` |
| Read bill/items/people/claims/summary | Share code |
| Add/edit/delete items; update charges | `X-Host-Token` |
| Claim/unclaim | `X-Participant-Token`, matching the requested participant ID |

Keys contain 256 random bits. Only SHA-256 hashes are stored in the database. Public reads return neither keys nor hashes. Host access does not permit claiming/unclaiming as another participant. The host can remove a participant entirely through the separate host-only endpoint below. Deleting a receipt line removes its claims atomically in the server transaction; the client never impersonates claimants.

Additional endpoints:

- `GET /api/bills/{code}/access`: verifies the optional host key; only the verified host receives their linked participant profile.
- `GET /api/bills/{code}/participants/me`: verifies a participant key.
- `DELETE /api/bills/{code}/participants/{id}`: requires `X-Host-Token`; removes the participant and their claims in one transaction. The linked host cannot be removed (409); an absent/cross-bill participant returns 404. Old participant keys stop working.
- `POST /api/bills/{code}/host-participant`: safely links an older host profile using both the host key and that participant's key, with `participantId` in the body.

POST participants with a valid host header registers the creator's name once and links that participant to the bill. A repeated host registration with the same name reuses the same ID. A different name cannot silently replace the linked host.

## Host link and identity recovery

The frontend stores host and participant keys per bill in `sessionStorage`, separately for each tab. Refresh keeps the identity. Another tab joining as Tom does not replace Sally's identity.

**Share link** contains only the bill's share code and opens the guest join form. **Copy private host link** includes the host key in a URL fragment. Keep it private; possession grants editing access. The fragment is removed from the address bar after the key is saved in that tab.

The creator enters their display name once on Claim/My split. Afterward, reopening the private host link restores their name, original participant ID and selections, including the header, personal summary and Overview's `(you)` marker. Before the creator has registered a name, the link restores editing but still asks for that first name registration.

For bills from the earlier unlinked-host implementation, refresh the original host tab once while it still has the participant key. The server verifies both keys before linking that existing ID; selections are preserved. If the original proof is gone, the server cannot safely guess the host from a public name or the participant order. Guest tabs without host access remain independent.

Closing a guest tab can lose its private credential and require joining as a new participant. Keep the host link to restore creator access after closing its tab. Keys do not currently expire or support rotation/account recovery; removing a participant revokes that person's key. Deployed traffic must use HTTPS. Share codes grant read access, so rate limits, backup/retention policy and deployment/network QA remain separate work.

## Managing people

In Overview, the host selects **Manage people → Remove** next to a guest. The confirmation shows their current food subtotal and selections, with Cancel focused first. Removal deletes their name and all current claims, including changes made after the confirmation opened. Receipt items, tax and tip amounts stay unchanged. Shared dishes are divided among remaining claimants; dishes with no remaining claimants and their corresponding tax/tip become unallocated. The removed tab loses its profile on refresh or the next 10-second update and can join afresh. Removal cannot be undone and is not a permanent ban: the share code still allows a new participant to join.

## Minimal API check (PowerShell)

```powershell
$base = "http://localhost:8080/api"
$bill = Invoke-RestMethod "$base/bills" -Method POST -ContentType "application/json" -Body '{"name":"Dinner"}'
$code = $bill.shareCode
$hostHeaders = @{ "X-Host-Token" = $bill.hostToken }
$item = Invoke-RestMethod "$base/bills/$code/items" -Method POST -Headers $hostHeaders -ContentType "application/json" -Body '{"name":"Ramen","price":12.00,"quantity":1}'
$sally = Invoke-RestMethod "$base/bills/$code/participants" -Method POST -Headers $hostHeaders -ContentType "application/json" -Body '{"name":"Sally"}'
$personalHeaders = @{ "X-Participant-Token" = $sally.participantToken }
Invoke-RestMethod "$base/bills/$code/items/$($item.id)/claims" -Method POST -Headers $personalHeaders -ContentType "application/json" -Body (@{ participantId = $sally.id } | ConvertTo-Json)
Invoke-RestMethod "$base/bills/$code/charges" -Method PUT -Headers $hostHeaders -ContentType "application/json" -Body '{"tax":0.60,"tipPercent":15}'
Invoke-RestMethod "$base/bills/$code/summary"
```

Expected grand total: $14.40. Do not paste these private keys into ordinary guest links.

## Tests

Run `./mvnw test` from `backend/` (Windows: `.\mvnw.cmd test`). Fifteen tests cover startup; host/guest/cross-bill permissions; private-key/hash non-disclosure; host profile recovery without duplicate people; older-profile binding; claimed-item deletion; concurrent duplicate claims; item precision; real file-database close/reopen; participant removal permissions, key revocation, shared/unallocated recalculation, transaction rollback, simultaneous claim/removal, and deployment routing. Tests use isolated memory/temporary databases.

Run `npm test` from `frontend/` (72 tests), then `npm run build`. Tests cover calculations, secure rejoining, per-tab credentials, host-link recovery, legacy linking with both keys, deletion, participant removal/recalculation, revoked credential cleanup, receipt parsing, item/tax import failures, amount-only copying, and asynchronous PNG clipboard writes/failures.

Participant-removal browser QA used synthetic data on separate ports/database: host Sally saw Manage people and a protected own card; guest Tom saw no management controls. Cancel preserved both people and claims. After server removal, Tom's refreshed tab displayed the removal notice and name form; Sally's food returned from $26 to $40 and the grand total remained $51.70. The confirmation was checked at 1440, 390 and 320 pixels, including default Cancel focus and no horizontal overflow. Restart the backend after applying this endpoint update.

Browser QA used a separate backend/database and frontend origin: create a bill, add $12 food and $0.60 tax, register Sally once, claim food, then reopen a host link copied before registration. The new tab restored Sally without a name form, allowed her own unclaim/reclaim, and showed `(you)` in Overview. A guest Tom tab could share the item but had no item-edit controls and disabled charge fields. After restarting that backend, Sally and Tom still owed $7.20 each, and H2 Console queries confirmed one bill, two participant IDs and two claims. The console was verified through the opt-in local profile. Existing user servers and data were not used for these mutations.

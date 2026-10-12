# Verification report (2026-10-10)

## What was compared

| Repo | Version |
|---|---|
| App | `v2-mobile-app` `origin/main` `7c7b45a3` (route discovery), plus the live checkout `feat/cybrilla-lookups` `7e3908dc` (end-to-end run) |
| Backend | `core-server` `main` `ade2196`, unchanged |

## Endpoint numbers

| | Count |
|---|---|
| Distinct core-server method+path pairs in the app code | 109 |
| Reachable from screens on `origin/main` | 55 |
| Live-branch extras | 2 (`POST /api/consents`, `GET /users/pan/pending`) |
| Fully implemented | 50 (incl. 2 that are intentionally 404, as on core-server) |
| Implemented with limits | 7 (Google verify, KYC initiation, KYC status, mandate URL, payment URL, IFSC lookup, FAQs) |
| Reachable but unsupported | 0 |
| In app code but unreachable, not mocked | 54 (LAMF, MF portfolio, pledge, unused consents/leads/lookup) |

## Scenario numbers

| | Count |
|---|---|
| Starting scenarios | 49, in 7 groups (sign-up & profile 8, KYC 9, bank accounts 4, SIP 11, lumpsum 5, portfolio 5, withdrawals 7) |
| API scenarios | 848 across 54 APIs |
| …endpoint-specific | 536 |
| …standard (500, 429, timeout, dropped connection, two 401s) | 312 |

Per-API counts are in `api-coverage.md`; every entry is listed in `scenarios.md`.

## Automated tests

`npm test` uses the Node built-in runner: **98 passed, 0 failed** (14 suites, about 4 s). `tsc --noEmit` is clean. Last run 2026-10-10.

**Independent review:** an adversarial review found 14 defects; all are fixed and 6 regression tests were added. The most serious:
- "Withdraw all" was rejected because of a floating-point decimal check.
- A pending placement got stuck.
- An installment collected early didn't advance the next date.
- Seeded withdrawal dates were inconsistent.
- Lumpsum rows were missing from history before payment.
- A waiting AutoPay couldn't be settled.
- `queued` was fixed at verify instead of being worked out on each read.
- UPI fetch created duplicate accounts.
- Some dates used UTC instead of IST.
- The auth switch also hit public routes.

**Contracts (20)**
- framework behaviour: 405, 404 shape, envelope decrypt and reject
- exact OTP error bodies, the login response shape, user keys and masking, the shadowed support-device route
- 201 status codes
- empty-state bodies for summary, orders, holdings, folios and transactions
- DTO validation messages
- fund sheet 404
- intentional 404s for routes core-server lacks

**Journeys (16, including the 6 review regressions)**
- first monthly SIP: bank → mandate flow → details → KYC stages → consent → held → approve → placed → installment → allotment, with cross-endpoint invariants checked at each step
- lumpsum payment: success, failure with a new link, pending blocked then settled
- mandate rejection deletes the order
- withdrawal: place, OTP, verify, balances, paid out
- UPI bank fetch with the "saving account" state
- auth switch, one-shot and network faults
- scenario reset gives identical ids and values

**Offline isolation (2)**
- No non-loopback socket is opened during a full set of calls.
- No HTTP client or partner host appears in the source. The scan ignores hosts ending in `.test`, a domain reserved for testing that can never resolve. The catalogue's placeholder partner links use it.

**Starting scenarios and API scenarios (60)**
- **Every starting scenario (49 tests):**
  - loads, and the user, bank, order, summary, holdings, transaction, folio and nominee reads all return 200
  - the order values add up to the portfolio summary, within 1 paisa per order for rounding
  - every order's detail and every withdrawal's detail can be opened
- **Scenario specifics (9 tests):**
  - KYC under review moves on to the signature step; registry KYC holds orders; failed KYC is reported once, then restarts
  - missing wealth details list the compliance fields
  - bank failure codes and `NOT_INITIATED`
  - each SIP status, including the bank-cancelled source and the failed installment
  - the lumpsum payment states
  - every withdrawal phase, plus the late flag
  - locked-in units count in holdings but not in the withdrawable value
- **Catalogue integrity (2 tests):**
  - Every mocked route has API scenarios, and every catalogue entry is a mocked route.
  - Ids are unique per API. Every entry has a valid status, a label and an expected app behaviour.
  - All 848 are applied one at a time and served. Each response has exactly the catalogued status and JSON body. The timeout and dropped-connection entries are skipped here. A journey test covers the dropped-connection mode. **No test covers the timeout mode**, because it would wait 30 s.

## Checked against production logs (2026-10-12)

**Source:** CloudWatch, `core-server-prod-env-v4`, last 7 days (the retention limit).
- **What was read:** only aggregate counts and enum codes. No customer values were copied.
- **What prod runs:** prod logs show PAN action `repair`, which exists only on `main`. So the mock's source, `main`, matches what prod runs.
- **Response bodies:** the app log does not record them. Only shapes the services log themselves could be compared.

**Status codes (nginx access log):** every status prod returned for the 54 mocked APIs has a matching catalogue entry. There are two exceptions:
- `GET …/investment-order/cancellation-reasons` returned 404 six times. These are probably requests from before #236 was deployed, when the path hit `GET …/:id`.
- 502 Bad Gateway appears on most endpoints (for example 96 on `otp/verify`). It comes from nginx, when the app server is down or restarting, not from core-server. The mock's dropped-connection entry is the nearest match.

**FP pre-verification results (143):** fixed in the mock.
- **Prod:** `reason` was `null` on every PAN, name and DOB result, failures included. Codes seen: `mismatch` (name 123, DOB 64), `invalid` (6), `aadhaar_not_linked` (6).
- **Mock before:** it had made-up reason text such as "Name does not match with PAN records". It now sends `null`.
- **App:** the readiness screen chooses its copy from `code` and `error`, so the expected app behaviour for these scenarios is unchanged.

**PAN verification failures (130):** `name_mismatch` 77, `name_and_dob_mismatch` 35, `dob_mismatch` 18, all with code `mismatch`. These match the catalogue.

**Seen often in prod, already covered by the standard 500 entry:**
- `GET /referrals/referrer`: 500 in 99 of 117 calls
- `POST /users/device`: 101 times
- `POST /leads`: 32 times
- `POST /wealth/investment-order`: 32 times
- `…/mandate/url`: 9 times

## End-to-end with the real app

**Setup:** the live checkout ran as Expo web on `localhost:8081`, started with `APP_ENV=uat API_URL=http://localhost:8080 PAYLOAD_ENC_KEY=<mock key>`. It was driven in a browser at 430×900. No app files changed (`git status` clean).

| Journey | Result |
|---|---|
| Mobile login: encrypted OTP request, wrong code ("Incorrect code"), correct code → welcome story | Verified |
| New user → SIP amount screen → order created → PAN step | Verified |
| PAN verified → SIP → "Link bank using UPI" → mock page → app picked up success by polling → "Checking your bank" → "Bank account verified" | Verified |
| AutoPay: authorize → "Continue in your browser" → mock page approved → app re-checked → "UPI AutoPay active" | Verified |
| Compliance questions saved → personal details (filled by the API with fake values) → readiness → DigiLocker → signature upload → "Confirming your verification" → KYC submitted → confirm screen | Verified |
| Consent OTP → "SIP confirmed … once your KYC is approved" → Approve KYC event → Home: "Order confirmed", All set card | Verified |
| Collect installment → Home "₹151.00 of this is still getting invested" → Allot → History → transaction detail (timeline, units, NAV, folio) | Verified |
| Active investor: Home totals, withdraw sources incl. Other holdings, amount, confirm dates, OTP → "Withdrawal requested · Mon 12 Oct" | Verified |
| Lumpsum: one-time ₹2,500 → bank → consent OTP → payment page → mock checkout success → "Order placed" and rating drawer | Verified |

The app run happened **before** the review fixes. The fixed areas were re-checked through the API with the automated tests, not through the app UI:
- lumpsum history rows
- pending placement
- AutoPay settle events
- withdrawal dates and the `queued` phase
- UPI fetch de-duplication
- IST dates

Not typed into the app on purpose: PAN, Aadhaar and bank account numbers. Those steps were driven through scenarios or direct mock API calls.

## Still needs manual testing

- Native iOS and Android dev builds, including physical phones on the LAN
- Manual bank add/edit
- Nominee screens
- Stop SIP, discard setup, rating submit
- SIP details screen
- Payment failure/pending UI
- KYC failed/ineligible UI
- Session expiry mid-journey
- Timeout handling
- Every new starting scenario on a device. Their data is checked by tests; their screens are not yet.
- The "what the app should do" text of each API scenario. It was worked out from the app source and checked against core-server, but not watched on a device. **Not verified.**

The full checklist is in `qa-guide.md` §12.

## Frontend configuration change

**None to app files.** The setup uses only existing environment overrides at start time:
- `APP_ENV=uat`
- `API_URL` (existing base-URL override)
- `PAYLOAD_ENC_KEY` (existing encryption-key override)

## Findings about the app or backend (for the team, not fixed)

1. **`APP_ENV=dev` can't log in.** It fakes mobile OTP inside the app and never stores a session, so dev builds cannot sign in except by magic link.
2. **Withdraw screen date.** "Expected to be invested by" on the withdraw screen uses the order's first-ever allotment date, so an old SIP shows a past date such as "11 Jun". core-server returns the same field, so this is not a mock difference.
3. **Support-device report is a no-op.** `POST /api/v1/users/devices` has no route on core-server. It is handled as a profile update, nothing is stored, and the app reports success.
4. **Client request budget is tight.** The app's own budget of 5 requests per 60 s for `/api/v1/users/**` delays bank-verification polling by up to a minute after a burst of reads.

Found while building the API scenario catalogue, from the app and core-server source (not seen on a device):

5. **Wrong copy for Aadhaar not linked.** When pre-verification returns PAN code `aadhaar_not_linked`, the app checks whether the code contains "LINKED". It does, so the app shows "This PAN is already linked to another BlinkMoney account. Contact support to continue." instead of the Aadhaar message.
6. **Reversed SIP installment headline.** core-server sends "We’re collecting ₹500 today" as the transaction-detail headline for a reversed installment.
7. **Cancelled lumpsum headline.** For a cancelled one-time payment, core-server sends "Complete your ₹1,000 payment", although every step is skipped.
8. **Mandate URL without an investor profile returns 500.** The FP bank-account step throws a 404 "Investor profile not found…". Its own `catch` then rethrows it as a plain `Error` (`bank.service.ts`, `createBankAccountOnce`), so the app gets "Internal server error" instead.

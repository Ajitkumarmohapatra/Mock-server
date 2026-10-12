# Limitations - External pages and redirects

| Item | Real app with core-server | With the mock | Why |
|---|---|---|---|
| KYC DigiLocker and e-sign | Opens an https partner page in the in-app WebView. The backend callback redirects to `/wealth/kyc/status`. | The app gets an http `redirectUrl`, treats it as "settling" and polls `kyc/status`. The mock moves the stages on a timer. | The app only opens https KYC URLs, and the mock is plain http. The WebView, its interception and the 20 s background poll are **not exercised**. |
| AutoPay mandate | https FP page in the WebView, intercepted on return to `*.blinkmoney.in/.../verify-mandate` | http URL, so the app shows "Continue in your browser" and opens the system browser sheet. It recovers through the refocus re-check plus the 4 s status poll. | The WebView blocks http pages. The in-WebView path and UPI app hand-off are **not exercised**. |
| Lumpsum payment | https FP checkout in the WebView, intercepted on return to `/wealth/sip/payment-status` | Same as mandate: system browser, then refocus re-check and polling | Same reason |
| UPI bank fetch | Decentro page in the system browser, then polling | Same mechanism, using the mock page | Faithful |
| Return deep link | The backend 302s to an https universal link | The mock page offers a `blinkmoney://` link plus "close this page" | Universal links need the real domain |
| Expo web | n/a | "Back" from a flow page reloads the web app | Web only; phones keep the app alive |

A self-signed https mock would not help, because WebViews reject untrusted certificates unless the CA is installed on each device. Running the WebView paths needs a staging backend or a partner sandbox.

## Behaviour simplified or assumed

- **Units after a withdrawal:** reduced as soon as the OTP is verified. core-server reads live FP holdings and the repo doesn't say when FP reduces redeemable units. This avoids double-withdrawing in QA.
- **Mandate rejection reason:** `failureReason` is filled at once. In production it only appears after the FP webhook or the nightly reconciliation; the browser postback leaves it null.
- **Placement timing:** "Order placement" finishes after the background delay (default 2 s). Real FP review takes about 2–30 s or waits for a webhook.
- **Installments and allotment:** these happen only through the dashboard events, not on calendar dates.
- **Partly paid and reversed withdrawals:** only the starting scenarios `withdrawal-partly-paid` and `withdrawal-reversed` create them. The dashboard events move every part of a withdrawal together, so they cannot turn a live withdrawal into either state.
- **Refunds:** the live mock never creates refund-pending payments (`refundPendingPayments` is always empty). To see the refund screens, use the API scenarios "Failed one-time payment awaiting refund" (portfolio summary) and "One-time payment being refunded" (transaction detail).
- **Failure copy from the live mock:** only one text per failure type is produced. The other texts exist only as API scenarios on the transaction detail API.

  | Failure | Live mock text | Other texts (API scenarios only) |
  |---|---|---|
  | Withdrawal not accepted | "The fund house didn't accept this withdrawal" | folio balance too low; units in lock-in |
  | SIP installment | "Not enough balance in your bank" | an unknown bank reason |
  | Lumpsum payment | the generic "couldn't collect" copy | none |

  Units bought into the ELSS fund are fully locked, so they are never withdrawable.
- **ETag:** 304 responses happen as in core-server, because Express adds ETags.
- **Statuses never produced:** the live mock never writes `order_active`, `order_paused` or `payment_expired`, and neither does core-server. They are API scenarios on the order detail API (marked "Legacy"), so QA can check how old rows render.
- **One user:** any mobile number logs in as the scenario's user. There are no multiple accounts or second-device session kicks; use the auth-failure switch instead.
- **Throttling:** core-server's limits are not enforced. These are 60 requests/min per route, 30 for UPI status and 5 for Google verify. To test throttling, use the standard "429 Too Many Requests" API scenario, or a route override with status 429. Both send `Retry-After: 30`.
- **`users/pan/verify` without a PAN:** the live mock falls back to the PAN stored by `pan/details`. core-server does not fall back; it returns 400 "PAN number is required to verify the account". The app always sends the PAN, so this does not show in the app. The exact core-server error is available as an API scenario.
- **Lookups and copy:** FAQ text is placeholder, IFSC lookup knows 14 bank prefixes, and pincode lookup knows 3 pincodes.
- **Fund data:** 3 synthetic funds. NAVs move only with the market events.

## API scenarios (forced responses)

- **State:** a forced response does not change mock data. For example, forcing "SIP order_placed, active with units" on the order detail API does not place the order. When the override ends, the next request shows the real mock state again.
- **Fixed ids and data:** the bodies are written out in full. Their ids, amounts and dates are synthetic and do not match the loaded scenario. Screens that combine several APIs (for example the order list and the order detail) can show mismatched data while a response is forced.
- **Request ignored:** the same body is sent whatever the request asks for: query string, path id or POST body.
- **Paging:** for multi-page history, apply "First page of a long history" (Only next request), let History load, then apply "Last page of a long history" before scrolling.
- **Partner details are invented:** examples are KYC, payment and RPD links on `*.example-partner.test` hosts, FP-style order and mandate ids, and bank names. They follow core-server's formats, not real partner values.
- **App-side behaviour:** each scenario's "what the app should do" text was worked out from the app source on `origin/main`. Not every one has been checked on a device; see the verification report.

## Not covered

- **Loan against mutual funds:** not reachable in the V2 app on `origin/main`. Its client calls answer 404, and 20 of 27 of them 404 on core-server too.
- **Partner-only routes** (callbacks and webhooks) are not mocked; the flow pages update state directly.
- **Real Google Sign-In:** the native Google sheet still talks to Google. Only the backend verification step is mocked.
- **Services that aren't core-server:**
  - Firebase (Remote Config, push, Crashlytics, App Check)
  - the asset CDN (welcome video, images)
  - PostHog, CleverTap and Meta (prod only)
  - Expo updates
  - store update checks

## Environment constraints

- **Node.js:** needs 22.18 or newer, which provides TypeScript type stripping.
- **Build:** a dev client build is needed. `APP_ENV=dev` fakes the mobile OTP inside the app and never gets a session, so use `APP_ENV=uat` with `API_URL`, or the dashboard magic link.
- **PAYLOAD_ENC_KEY:** must be set to the mock key, otherwise every POST fails with 400 "Invalid hybrid encrypted request body". The dashboard log then shows a hint.
- **iOS:** dev builds allow http to local addresses (`NSAllowsLocalNetworking` was checked in the local `ios/` Info.plist). Whether release-type iOS builds allow it is unverified.
- **Android:** dev and uat builds allow cleartext http (`app.config.ts`). Prod builds block it, as intended.
- **Physical phones:** need the same network as the computer and port 8080 open in the firewall.

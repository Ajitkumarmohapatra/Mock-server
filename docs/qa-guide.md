# QA guide

## 1. Start the mock

1. Double-click `start.command` (Mac) or `start.bat` (Windows). The first run installs once and needs internet.
2. The QA dashboard opens at <http://localhost:8080/__mock/>. Keep the terminal window open; closing it stops the mock.

## 2. Start the app against the mock

Ask a developer for a **dev client build** of the app, the same one used with `npx expo start`.

In the `v2-mobile-app` folder, run the command shown on the dashboard under **Connect the app**. It looks like:

```bash
APP_ENV=uat API_URL=http://192.168.1.20:8080 PAYLOAD_ENC_KEY=MIIBIjAN... npx expo start --dev-client
```

| Device | Use this `API_URL` |
|---|---|
| iOS Simulator | `http://localhost:8080` |
| Android Emulator | `http://10.0.2.2:8080`, or run `adb reverse tcp:8080 tcp:8080` and use `http://localhost:8080` |
| Physical phone | `http://<computer LAN IP>:8080`. The phone must be on the same Wi-Fi, and the computer firewall must allow port 8080. |

Check it worked: the dashboard header changes from **App not seen yet** to **App seen · ios · APP_ENV=uat**.

> **Warning:** If the header says `APP_ENV=prod`, or the app shows real data, stop and fix the command. With `APP_ENV=uat`, a missing `API_URL` sends the app to production.

## 3. Log in

| Code | Result |
|---|---|
| `123456` | Correct. This works for login, SIP consent and withdrawal OTPs. |
| `000000` | "OTP expired" |
| anything else | "Incorrect code". After 5 wrong tries: "Too many attempts". |

- **Any mobile number** logs in as the scenario's user.
- **Magic link** (also works with `APP_ENV=dev`): on the dashboard, copy the iOS or Android command under **Connect the app** and run it. It opens `blinkmoney://app-login?...` on the simulator or emulator and signs in directly.

## 4. Which tool to use

| You want to… | Use | Changes mock data? |
|---|---|---|
| Start from a particular user state (new user, KYC pending, active investor…) | **Scenario** (section 5) | Replaces everything |
| Decide how the next step of a journey ends (payment fails, KYC rejected, bank name mismatch…) | **Outcomes** (section 6) | Yes, as the real backend would |
| Make something happen that takes days in real life (KYC approved, installment debited, units allotted…) | **Trigger events** (section 8) | Yes |
| Show one specific backend response on one screen (a particular error text, an edge-case body) | **API scenarios** (section 9) | No, the response is forced |
| Break the network (slow, timeout, dropped, any status) for any path | **Failure simulation** (section 10) | No |

## 5. Starting scenarios

Pick one on the dashboard (grouped by area) and press **Load**. **Reset** restores its starting data. Both also clear failure overrides and API scenarios.

There are 49. Each one's full description, as shown on the dashboard, is in [scenarios.md](scenarios.md).

**Sign-up & profile**
- New user, empty profile
- New user, details auto-filled at signup
- Returning user, only mobile verified
- SIP started, PAN not verified
- PAN verified but name missing
- PAN done, email not verified
- Profile done, no bank account
- PAN verified, KYC and details needed

**KYC**
- Wealth details missing
- Under eligibility review
- Signature needed
- DigiLocker pending
- e-sign pending
- Submitted with the order held
- Already with the registry
- Failed
- Cannot be started

**Bank accounts**
- Name mismatch plus a pending account
- Bank rejected
- Attempts exceeded
- Verification never started

**SIP**
- Bank not linked
- AutoPay not started
- AutoPay waiting, with a lumpsum unpaid
- AutoPay approved, consent pending
- Order still being placed
- Live, first debit not due
- Placement failed
- Stopped by the user
- Stopped because AutoPay was cancelled
- Daily SIP with investments
- Latest installment failed

**Lumpsum**
- Waiting for payment
- Payment in progress
- Payment failed
- Order failed
- Paid, units not yet allotted

**Portfolio**
- Nothing invested
- Active investor (gains)
- Active investor (losses)
- Tax-saver units under lock-in
- Three nominees

**Withdrawals**
- In progress and paid out
- Queued for the next business day
- Processing
- Late
- Partly paid out
- Not accepted
- Reversed

## 6. Choose outcomes

The **Outcomes** panel decides what happens next. Change it any time before the step.

| Outcome | Choices | What it affects |
|---|---|---|
| Login OTP request | sent, rate limited, delivery failed | "Send OTP" |
| PAN lookup / PAN verification | found, identity required, PAN in use, attempts exhausted / verified, name or DOB mismatch, invalid, Aadhaar not linked, provider down | PAN step |
| Wealth pre-verification | verified, name mismatch, PAN not found, PAN linked, pending, downtime | Readiness check before KYC or consent |
| KYC | submitted, approved, failed, pending | DigiLocker/e-sign. With pending, the app gives up after about 2 minutes. |
| Bank account verification | verified, name mismatch, bank rejected, attempts exceeded, pending | Every new or edited bank |
| Bank fetch via ₹1 UPI | success, failure, expired, pending | "Link bank using UPI" |
| AutoPay mandate | approved, rejected, cancelled, pending, no return | AutoPay page. Rejected/cancelled deletes the SIP, as the real backend does. |
| Order placement | placed, failed, pending | What happens after the consent OTP |
| Lumpsum payment | success, failed, pending, cancelled, no return | Payment page |
| Google email verify | verified, invalid token, email mismatch, email in use, unavailable | Google button (needs real Google sign-in on the device) |

**Background processing delay** (default 2 s) is how long KYC stages, bank verification and order placement take.

## 7. External pages (bank, AutoPay, payment)

The mock serves its own pages instead of partner websites. Each has a yellow tag reading "BlinkMoney mock · not a real partner page".

1. Tap the button in the app ("Link bank using UPI", "Open bank page", "Open payment page").
2. A browser sheet opens, shows "Processing…" for about 1.5 s, then applies the chosen outcome.
3. Tap **Return to BlinkMoney** or close the sheet. The app re-checks and moves on by itself.

KYC never opens a page. The app shows "Confirming your verification" while the mock finishes the DigiLocker and e-sign steps in the background.

## 8. Trigger events

These are things that happen later in real life. Use the **Trigger events** buttons:

- **Approve KYC**: the registry approves; held orders get placed.
- **Collect SIP installment** (success or bank fails): today's debit.
- **Allot units**: money "getting invested" becomes invested.
- **Bank confirms in-progress payments**: a pending lumpsum payment succeeds.
- **Bank approves / rejects waiting AutoPay**: settles an AutoPay that was left pending.
- **Withdrawals** sent to fund house, paid out, or not accepted.
- **Market up or down 5%.**

## 9. API scenarios (force one response)

Use this to check how a screen handles one specific backend answer, without building the state that would produce it.

1. Under **API scenarios**, pick the **API**. They are grouped by area; the list shows the title, method and path.
2. Pick the **Response**. The panel shows what the app should do and the exact HTTP status and body that will be sent.
3. Leave **Only next request** ticked for a one-off, or untick it to keep forcing the response until you remove it. Active ones are listed under **Failure simulation**.
4. Press **Apply**, then trigger that call in the app.

**What's available**
- **848 responses across all 54 APIs.** Every documented success and error from core-server is there, with the exact status and message text. For example:
  - each OTP error
  - each PAN failure reason
  - each KYC step and error code
  - each bank failure code
  - each investment-order status
  - each payment-link error the app recognises
  - each withdrawal phase and error
- **Standard responses on every API:**
  - `500 Internal server error`
  - `429 Too Many Requests` with `Retry-After: 30`
  - a timeout (no response, so the app gives up at 30 s)
  - a dropped connection
  - on login-protected APIs, `401 Unauthorized` and `401 Session expired`

Forced responses don't change mock data. When you remove the override, the next request shows the real mock state again.

The full list, with what the app should do for each, is in [scenarios.md](scenarios.md).

## 10. Simulate failures

- **Authentication:** `401 Unauthorized` or `401 Session expired` on every login-protected call. The app logs out on its next call. Login, leads, referral and FAQ calls are not affected, as on core-server.
- **Extra latency:** every API call becomes slower. Use this to see loaders.
- **Override a route:** pick a path (suggestions are listed) and a mode:
  - HTTP error, with an optional custom JSON body
  - Timeout: no response; the app gives up after 30 s
  - Network error
  - Slow response

  Tick **Only next request** for a one-shot failure.

## 11. Report a bug

1. Note the time and screen.
2. In **Requests**, tick **Errors only** to find the failing call. Click a row to see the request and response. Tokens, OTPs, PAN, mobile and account numbers are masked. Forced responses show their API scenario name in the Note column.
3. Press **Download debug report** and attach the file to the ticket. Mention the scenario and any API scenario you applied.

## 12. Manual checklist

These still need a person on a real device. Scenario ids are in brackets.

**Login and onboarding**
- [ ] Login on iOS Simulator, Android Emulator and one physical phone, with wrong, expired and correct OTP (`new-user`)
- [ ] Each onboarding resume point:
  - prefilled profile (`new-user-prefilled`)
  - returning user (`returning-no-pan`)
  - PAN step (`order-pan-pending`)
  - complete-name mode (`pan-verified-no-name`)
  - email step (`email-not-verified`)
  - bank step (`no-bank`)
- [ ] OTP request failures: rate limited, delivery failed (Outcomes), plus each OTP verify error (API scenarios)
- [ ] PAN lookup and verify: every outcome and each PAN API scenario (`order-pan-pending`)

**KYC**
- [ ] Every KYC state:
  - details missing (`kyc-missing-details`)
  - under review (`kyc-under-review`)
  - signature needed (`kyc-signature-needed`)
  - DigiLocker pending (`kyc-digilocker-pending`)
  - e-sign pending (`kyc-esign-pending`)
  - with the registry (`kyc-registry`)
  - failed (`kyc-failed`)
  - ineligible (`kyc-ineligible`)
  - held order (`kyc-submitted-order-held`)

**Bank**
- [ ] Bank add through UPI fetch with each fetch outcome, and manual add with each verification outcome; bank edit
- [ ] Bank failure screens:
  - name mismatch and pending (`bank-issues`)
  - rejected (`bank-rejected`)
  - attempts exceeded (`bank-attempts-exceeded`)
  - verification not started (`bank-not-initiated`)

**SIP**
- [ ] First SIP from `pan-verified-needs-kyc`: UPI bank fetch → AutoPay (approved; then rejected on a reset) → details → KYC → consent → held → Approve KYC → Home
- [ ] Each SIP stage screen, using every `sip-*` scenario
- [ ] Stop SIP with each reason, and discard a pending setup
- [ ] Rate an order
- [ ] Monthly start date, and the daily SIP "first payment tomorrow" copy

**Lumpsum**
- [ ] Each payment outcome: success, failed then retry, pending then "Bank confirms", cancelled, no return
- [ ] Each `lumpsum-*` scenario

**Portfolio and withdrawals**
- [ ] Gains (`active-investor`), losses (`investor-in-loss`) and lock-in (`locked-in-units`)
- [ ] History filters, month cards and transaction details
- [ ] Withdraw: partial, all, "Other holdings", amount above available, OTP errors, the paid out / not accepted events
- [ ] Each `withdrawal-*` scenario's home strip and status screen

**Nominees**
- [ ] Add, edit and remove, including under-18, shares not adding up to 100, and a fourth nominee (`nominees-three`)

**Failures and navigation**
- [ ] Session expired (auth switch) during each journey
- [ ] Timeout and network error on `investment-order/:id` while the order outcome is being watched
- [ ] The standard 500 and 429 API scenarios on each screen's main read
- [ ] Android hardware back and iOS swipe back through every external page

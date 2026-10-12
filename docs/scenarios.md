# Scenario reference

Everything QA can select in the dashboard. Generated from `src/scenarios/` and `src/variants/` by `npm run docs:scenarios`; do not edit by hand.

- **49 starting scenarios** (dashboard → Scenario). Loading one resets all data and clears overrides.
- **848 API scenarios across 54 APIs** (dashboard → API scenarios): 536 endpoint-specific responses, plus the standard 500, 429, timeout and dropped-connection responses on every API and the two 401 responses on every login-protected API.

## 1. Starting scenarios

### Sign-up & profile

| Scenario | Id | What it sets up |
|---|---|---|
| New user, empty profile | `new-user` | Any mobile number logs in as a brand-new user (status initiated, no name, no PAN). Welcome story, then SIP amount, then PAN. |
| New user, details auto-filled at signup | `new-user-prefilled` | Name, date of birth and PAN were filled in automatically after signup; email is present but not verified. No welcome story; after SIP amount the app asks for email. |
| Returning user, only mobile verified | `returning-no-pan` | Existing user with a name but no verified PAN and no orders. Opens on SIP amount, then the PAN step. |
| SIP started, PAN not verified | `order-pan-pending` | A SIP was created but PAN was never verified. The app resumes at the PAN step. |
| PAN verified but name missing | `pan-verified-no-name` | PAN is verified but the profile has no first name. The PAN screen opens in complete-name mode. |
| PAN done, email not verified | `email-not-verified` | PAN and name are done, email is missing. The app resumes at the email step (email OTP or Google). |
| Profile done, no bank account | `no-bank` | PAN and email verified, a SIP exists, no bank account. The app resumes at bank add (UPI fetch or manual). |
| PAN verified, KYC and details needed | `pan-verified-needs-kyc` | Name, PAN and email verified. No bank, no orders, KYC not started and wealth details missing. Full first-SIP journey. |

### KYC

| Scenario | Id | What it sets up |
|---|---|---|
| Wealth details missing | `kyc-missing-details` | PAN verified with gender and DOB only; marital status, income, occupation, source of wealth, PEP, address and father name missing. Readiness goes to the compliance and personal-details screens. |
| KYC form under eligibility review | `kyc-under-review` | KYC status is KYC_UNDER_REVIEW (processing screen). After the background delay it moves to signature upload. |
| KYC needs a signature | `kyc-signature-needed` | KYC form exists; next step SIGNATURE_UPLOAD. The DigiLocker screen pushes the signature screen. |
| DigiLocker pending | `kyc-digilocker-pending` | Signature done; next step DIGILOCKER_REDIRECT. The app polls while the mock completes DigiLocker after the delay (set KYC outcome to pending to hold it here). |
| e-sign pending | `kyc-esign-pending` | DigiLocker done; next step ESIGN_REDIRECT. The mock finishes e-sign after the delay using the KYC outcome. |
| KYC submitted, order held | `kyc-submitted-order-held` | KYC e-signed and waiting for the registry. A consented SIP is held until KYC is approved (use the "Approve KYC" event). |
| KYC already with the registry | `kyc-registry` | KYC is under process at the registry (alreadyDone, not verified). The app goes to consent; the order is held until "Approve KYC". |
| KYC failed | `kyc-failed` | The next KYC read returns KYC_FAILED ("Retry KYC"); after that it returns START_KYC, as core-server does. |
| KYC cannot be started | `kyc-ineligible` | Complete profile but the KYC registry blocks this PAN (KYC_INELIGIBLE). The app shows the contact-support state. |

### Bank accounts

| Scenario | Id | What it sets up |
|---|---|---|
| Name mismatch and a pending account | `bank-issues` | One UPI-fetched account failed name match (shows the name at bank, add-only) and one is still verifying. A new SIP is waiting for a bank. |
| Bank rejected the account | `bank-rejected` | The only account failed with BANK_REJECTED (closed or wrong details). Edit and add are both offered. |
| Verification attempts exceeded | `bank-attempts-exceeded` | The only account failed with ATTEMPTS_EXCEEDED. Only "add a different account" is offered. |
| Verification never started | `bank-not-initiated` | An account exists but verification never started (NOT_INITIATED). Bank select shows it as not started. |

### SIP

| Scenario | Id | What it sets up |
|---|---|---|
| SIP created, bank not linked | `sip-needs-bank` | A SIP at amount_selected with a verified bank available. Opens on bank select ("Add a bank account" stage). |
| Bank linked, AutoPay not started | `sip-bank-linked` | SIP at bank_linked with no mandate yet (mandate status 404). Shows "Set up AutoPay". |
| AutoPay waiting and lumpsum unpaid | `setup-in-progress` | A SIP waiting for AutoPay approval (mandate CREATED) and a lumpsum waiting for payment. |
| AutoPay approved, consent pending | `sip-autopay-approved` | Mandate APPROVED and the SIP is at consent_pending. The next step is the consent OTP. |
| Consent given, order still being placed | `sip-placing` | Consent verified and the order placement outcome is set to pending, so the success screen keeps polling and ends at "Still setting up". Change "Order placement" to placed to release it. |
| SIP live, first debit not yet due | `sip-live-first-debit` | Order placed with nothing debited yet. Home shows the "You're all set" card with the first payment date. |
| SIP placement failed | `sip-failed` | The fund house rejected the SIP after consent (order_failed, orderState under_review). The app shows the failure screen and "Start a new SIP". |
| SIP stopped by the user | `sip-cancelled-by-user` | A SIP with two allotted installments that the user stopped (cancellation source user). It stays listed because it holds money. |
| SIP stopped because AutoPay was cancelled | `sip-cancelled-by-bank` | The bank cancelled the mandate of a live SIP (cancellation source bank). Home shows "Not collecting". |
| Daily SIP with investments | `daily-sip-live` | A ₹251 daily SIP with five allotted debits and today's debit still getting invested. |
| Latest SIP installment failed | `sip-installment-failed` | A live SIP whose latest debit failed for low balance. History shows a failed row with "Not enough balance in your bank". |

### Lumpsum

| Scenario | Id | What it sets up |
|---|---|---|
| Lumpsum waiting for payment | `lumpsum-payment-pending` | Consent done, order at payment_pending, payment PENDING. The payment screen offers "Open payment page". |
| Lumpsum payment in progress | `lumpsum-payment-in-progress` | Payment INITIATED at the bank. The payment screen waits; new payment links are refused until "Bank confirms in-progress payments". |
| Lumpsum payment failed | `lumpsum-payment-failed` | The last payment FAILED and the order is still payable. The payment screen offers a retry with a new link; history shows a failed row. |
| Lumpsum order failed | `lumpsum-order-failed` | The fund house rejected the lumpsum (order_failed). The order can be discarded. |
| Lumpsum paid, units not yet allotted | `lumpsum-getting-invested` | Payment SUCCESS today and the order is placed; the money is getting invested until "Allot units". |

### Portfolio

| Scenario | Id | What it sets up |
|---|---|---|
| KYC verified, nothing invested | `ready-to-invest` | Complete profile, KYC verified, one verified bank, no investments. Empty dashboard; fast path to SIP or lumpsum. |
| Active investor (gains) | `active-investor` | Monthly SIP with 4 allotted installments and 1 getting invested, a lumpsum, other holdings and one nominee. |
| Active investor (losses) | `investor-in-loss` | Same as the active investor, but fund NAVs are 12% lower so returns are negative. |
| Tax saver units under lock-in | `locked-in-units` | An ELSS SIP whose units are all locked plus a liquid lumpsum. Holdings show the full value, while the summary and withdrawable amounts exclude locked units. |
| Three nominees | `nominees-three` | Active investor with the maximum three nominees (50/30/20). Adding a fourth gives the "up to 3 nominees" error. |

### Withdrawals

| Scenario | Id | What it sets up |
|---|---|---|
| One in progress, one paid out | `withdrawal-in-progress` | A ₹1,000 withdrawal placed an hour ago and a ₹1,500 one paid out recently. |
| Withdrawal queued for the next business day | `withdrawal-queued` | Placed after the 15:00 cut-off, so it goes to the fund house on the next business day ("Goes to the fund house on …"). |
| Withdrawal processing at the fund house | `withdrawal-processing` | Sent to the fund house and processing (status Processing, "You will get money by …"). |
| Withdrawal taking longer than usual | `withdrawal-late` | Still processing past the usual payout day (isLate), so the headline and timeline switch to the latest expected date. |
| Withdrawal partly paid out | `withdrawal-partly-paid` | Two folios: one part paid out, the other not accepted ("₹1,000 paid out, ₹500 not accepted"). |
| Withdrawal not accepted | `withdrawal-not-accepted` | The fund house did not accept the withdrawal; nothing was sold and the money stays invested. |
| Withdrawal reversed | `withdrawal-reversed` | A withdrawal that was reversed by the fund house (status Reversed). |

## 2. API scenarios

Pick the API, then the response. **Only next request** forces it once; untick it to keep it until removed under Failure simulation. Forced responses do not change mock data, so the next normal request reflects the real mock state again.

### Auth & profile

#### Request login or email OTP — `POST /api/v1/auth/otp/request`

| Response | HTTP | What the app should do |
|---|---|---|
| OTP sent | 200 | Mobile: the OTP screen opens with a 30 s resend timer; email: the code input appears under the address. |
| Too many OTP requests (200, success false) | 200 | Stays on the input step and shows the fallback 'Could not send OTP. Try again.' (email: 'Failed to send OTP. Please try again.'; resend: 'Could not resend OTP. Retry.'). |
| SMS / email delivery failed (200, success false) | 200 | Stays on the input step and shows 'Could not send OTP. Try again.' (email: 'Failed to send OTP. Please try again.'). |
| Invalid mobile number (200, success false) | 200 | Stays on the mobile step and shows 'Could not send OTP. Try again.'; the raw error is only logged. |
| Validation: bad channel (422) | 422 | Shows the raw validation text as the error, because otp/request is allowed to surface backend messages. |
| Validation: identifier missing (422) | 422 | Shows 'identifier must be a string' under the input; no OTP step. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |

#### Verify login or email OTP — `POST /api/v1/auth/otp/verify`

| Response | HTTP | What the app should do |
|---|---|---|
| Login: brand-new user | 200 | Signs in; with no wealth orders and an unverified PAN the welcome story (/signup/welcome) plays, then the amount step opens. |
| Login: existing user with name and masked email | 200 | Signs in without the welcome story; the onboarding gate (GET /users/:id) routes to the next pending step or Home. |
| Login: existing user, no name, short email masked as *@domain | 200 | Signs in and skips the welcome story because the login user already has an email; the gate picks the step. |
| Login: legacy user, non-initiated status, no referral code | 200 | Signs in and skips the welcome story because status is not 'initiated'; the gate picks the step. |
| Email OTP verified (generateAuth false) | 200 | Email screen marks the email verified, shows the success state and continues to bank add. |
| Wrong code (400 INVALID_OTP) | 400 | Shows 'Incorrect code: Double-check the SMS and re-enter.' (email: '...the email...') and counts a failure; the 5th failure locks the number for 15 min. |
| Code already used (400 OTP_ALREADY_USED) | 400 | Shows 'This code was already used. Request a fresh one.'; the email screen enables resend immediately. |
| Too many wrong tries (400 OTP_MAX_ATTEMPTS_EXCEEDED) | 400 | Shows 'Too many wrong tries. Request a new code.' and locks the number locally at once. |
| Code expired or superseded by resend (400 OTP_EXPIRED) | 400 | Shows 'Code expired. Tap resend below to get a fresh one.' (email: 'Code expired. Request a fresh one below.' with resend enabled). |
| Mobile not 10 digits starting 6-9 (422) | 422 | Shows the generic 'Something went wrong. Please try again.' on the OTP screen. |
| Mobile with all digits the same (422) | 422 | Shows the generic 'Something went wrong. Please try again.' on the OTP screen. |
| Validation: requestId not a UUID (422) | 422 | Shows the generic 'Something went wrong. Please try again.'; no attempt is counted. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |

#### Verify email with Google — `POST /api/v1/auth/email/google/verify`

| Response | HTTP | What the app should do |
|---|---|---|
| Email verified with Google | 200 | Email screen patches the profile to the Google address as verified and shows the success state. |
| Same email was already verified | 200 | Same success state as a fresh verification; the app ignores alreadyVerified. |
| Google not configured (503 GOOGLE_AUTH_CONFIGURATION_ERROR) | 503 | Shows "Google verification isn't available right now. Please verify with an OTP." |
| Google token rejected (422 INVALID_GOOGLE_TOKEN) | 422 | Shows "We couldn't confirm that Google account. Try again, or verify with an OTP." |
| Google email unverified (422 GOOGLE_EMAIL_NOT_VERIFIED) | 422 | Shows "Google hasn't verified that address. Verify with an OTP instead." |
| Different email already verified (422 GOOGLE_EMAIL_MISMATCH) | 422 | Shows 'Your account already has a different verified email. Verify with an OTP instead.' |
| Email linked to another account (422 EMAIL_ALREADY_IN_USE) | 422 | Shows 'This email is already linked to another BlinkMoney account.' |
| User missing (404 USER_NOT_FOUND) | 404 | Shows the fallback "We couldn't verify with Google. Try again, or verify with an OTP." |
| Validation: idToken empty (422) | 422 | Shows the fallback "We couldn't verify with Google. Try again, or verify with an OTP." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Log out — `POST /api/v1/auth/logout`

| Response | HTTP | What the app should do |
|---|---|---|
| Logged out | 200 | App clears every local store and returns to /signup/verify/mobile; the old token now gets 401. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Report device attribution — `POST /api/v1/users/device`

| Response | HTTP | What the app should do |
|---|---|---|
| Device info stored | 200 | No UI change; prod iOS/Android builds treat the report as delivered. |
| Validation: platform not ios/android (422) | 422 | No UI change; the app logs 'device attribution reporting failed' and drops this report. |
| Validation: unknown attStatus (422) | 422 | No UI change; the app logs 'device attribution reporting failed' and drops this report. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### SKAdNetwork conversion value — `GET /api/v1/users/device/conversion-value`

| Response | HTTP | What the app should do |
|---|---|---|
| Order activated in window (3, high) | 200 | iOS prod build applies SKAN fine value 3 / coarse high on-device if it is above the last applied value. |
| Order created in window (2, medium) | 200 | iOS prod build applies SKAN fine value 2 / coarse medium if it is above the last applied value. |
| Signed up in window (1, low) | 200 | iOS prod build applies SKAN fine value 1 / coarse low if nothing higher was applied. |
| Nothing in window (0, low) | 200 | Nothing changes on-device unless no value was ever applied, in which case 0 / low is applied. |
| Validation: measurementStartedAt in the future (422) | 422 | No UI change; the app logs 'skan conversion value sync failed' and applies nothing. |
| Validation: measurementStartedAt not ISO 8601 (422) | 422 | No UI change; the app logs 'skan conversion value sync failed' and applies nothing. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Look up PAN identity — `POST /api/v1/users/pan/details`

| Response | HTTP | What the app should do |
|---|---|---|
| Identity found | 200 | Identity confirmation sheet shows RIYA SHARMA and the date of birth for the user to confirm. |
| Identity found with middle name | 200 | Confirmation sheet shows the full name; confirming saves first RIYA, middle KUMARI, last SHARMA before verify. |
| Identity found but name under 2 characters | 200 | Opens the manual form with "We couldn't fetch your full details. Please enter your name and date of birth." |
| Details unavailable, 2 PAN tries left (400 identity_required) | 400 | Opens the manual name + DOB form with the callout "We couldn't fetch your PAN details". |
| Details unavailable, 1 PAN try left (400 identity_required) | 400 | Opens the manual name + DOB form with the same callout; attemptsRemaining does not change the screen. |
| Details unavailable, 0 PAN tries left (400 identity_required) | 400 | Still opens the manual name + DOB form; identity_required never stops the flow. |
| Fourth distinct PAN (400 attempts_exhausted) | 400 | Stops on the failed screen: "We couldn't verify your PAN. Our support team will reach out to you." |
| PAN verified on another account (400 PAN_ALREADY_IN_USE) | 400 | Popup 'Already linked to the BlinkMoney account on +91 ••••• 0002' and the same text under the PAN field. |
| PAN already verified for this user (400) | 400 | Treated as already verified: the screen returns to its loading step instead of showing an error. |
| Validation: bad PAN format (422) | 422 | Opens the manual form with 'Please enter your name and date of birth to continue.' |
| Validation: empty PAN (422) | 422 | Opens the manual form with 'Please enter your name and date of birth to continue.' |
| User missing (404) | 404 | Opens the manual form with 'Please enter your name and date of birth to continue.' |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Verify PAN — `POST /api/v1/users/pan/verify`

| Response | HTTP | What the app should do |
|---|---|---|
| PAN verified (201, also when already verified) | 201 | App re-reads GET /users/:id; with isPanVerified, panNumber, firstName and DOB set it shows PAN verified and moves on. |
| Name mismatch (400 name_mismatch) | 400 | Stops on the failed screen: "The name on your PAN doesn't match our records. Our support team will reach out to you." |
| DOB mismatch (400 dob_mismatch) | 400 | Stops on the failed screen: "The date of birth on your PAN doesn't match our records..." |
| Name and DOB mismatch (400 name_and_dob_mismatch) | 400 | Stops on the failed screen: "The name and date of birth on your PAN don't match our records..." |
| PAN not linked to Aadhaar (400 aadhaar_not_linked) | 400 | Stops on the failed screen: 'Your PAN is not linked to your Aadhaar. Please link them on the income tax portal...' |
| PAN not found, 2 tries left (400 pan_invalid) | 400 | Returns to the PAN-only field with "We couldn't find this PAN. Please check the number and try again." |
| PAN not found, 1 try left (400 pan_invalid) | 400 | Returns to the PAN-only field with the same message so the user can try one more PAN. |
| PAN not found, no tries left (400 pan_invalid) | 400 | Stops on the failed screen with "We couldn't verify your PAN. Our support team will reach out to you." |
| PAN provider down (400 upstream_error) | 400 | Shows the PAN verification downtime screen; the server retries once in the background after 30 s. |
| Unclassified failure (400 unknown) | 400 | Stops on the failed screen: "We couldn't verify your PAN. Our support team will reach out to you." |
| No name/DOB on file (400 identity_required) | 400 | Opens the manual name + DOB form with the callout "We couldn't fetch your PAN details". |
| PAN verified on another account (400 PAN_ALREADY_IN_USE) | 400 | Popup 'Already linked to the BlinkMoney account on +91 ••••• 0002' and the PAN field is marked. |
| Date of birth under 18 (400) | 400 | Shows the generic callout "We couldn't verify your PAN right now. Please try again." |
| Date of birth in the future (400) | 400 | Marks the DOB field: "The PAN records didn't confirm this date of birth. Check it against your PAN card." |
| Date of birth not valid or over 120 years (400) | 400 | Marks the DOB field: "The PAN records didn't confirm this date of birth. Check it against your PAN card." |
| No PAN sent and none stored (400) | 400 | Marks the PAN field: 'Enter your PAN to run the KYC check.' |
| Stored PAN has a bad format (400) | 400 | Marks the PAN field: 'Invalid PAN. Five letters, four digits, then one letter — eg. ABCDE1234F.' |
| Validation: bad PAN format (422) | 422 | Marks the PAN field: 'Invalid PAN. Five letters, four digits, then one letter — eg. ABCDE1234F.' |
| User missing (404) | 404 | Shows the generic callout "We couldn't verify your PAN right now. Please try again." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Get profile (onboarding gate) — `GET /api/v1/users/:id`

| Response | HTTP | What the app should do |
|---|---|---|
| New user: only mobile verified | 200 | Welcome story for a fresh login; then the gate opens the amount step (or the PAN step once an order exists). |
| New user auto-filled from PAN lookup (PAN verified, email unverified) | 200 | No welcome story; the gate opens the amount step, or the email step once an order exists. |
| Mobile not verified | 200 | Gate sends the user to /signup/verify/mobile. |
| Name and DOB saved, PAN not verified | 200 | With an order, the gate opens the PAN step with name and DOB prefilled, and verify skips the identity save. |
| PAN verified but first name missing | 200 | With an order, the PAN step opens in complete-name mode (name only, no PAN input). |
| PAN done, no email | 200 | With an order, the gate opens the email step (then bank add). |
| PAN done, email saved but not verified | 200 | With an order, the gate opens the email step with riya.sharma@example.com prefilled. |
| Mobile, PAN and email verified | 200 | Gate shows Home if a bank account exists, else the bank step (or the amount step when no order exists). |
| Fully onboarded with wealth details | 200 | Home when a bank account exists; profile details show the email, DOB and gender, and the stored income slab feeds the SIP suggestion. |
| Different user id (magic-link mismatch) | 200 | App-login link shows "This login link isn't valid" because the id differs from the link userId. |
| User deleted or missing (404) | 404 | Gate shows the "Couldn't check your account" recovery screen when no cached profile exists. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Update profile (also shadows /users/devices) — `POST /api/v1/users/:id`

| Response | HTTP | What the app should do |
|---|---|---|
| Email saved as unverified | 200 | Typing riya.sharma@example.com, the email screen requests the email OTP and shows the code input. |
| PAN step name and DOB saved | 200 | PAN screen continues straight to /users/pan/verify. |
| Wealth additional details saved | 200 | Details screen saves and moves to the next pending wealth step. |
| No-op update (support device sync to /users/devices) | 200 | Support device sync treats the 200 as delivered; no UI change. |
| Email linked to another account (422) | 422 | Email screen shows "We couldn't save your email. Please try again." |
| Mobile linked to another account (422) | 422 | The calling screen shows its generic save-failure copy; the app never sends mobile on main. |
| User missing (404) | 404 | Email screen shows "We couldn't save your email. Please try again."; the PAN screen shows its generic callout. |
| Validation: first name has digits or symbols (422) | 422 | PAN screen shows the generic callout "We couldn't verify your PAN right now. Please try again." |
| Validation: last name has digits or symbols (422) | 422 | PAN screen shows the generic callout "We couldn't verify your PAN right now. Please try again." |
| Validation: email format (422) | 422 | Email screen shows "We couldn't save your email. Please try again." |
| Validation: dateOfBirth not YYYY-MM-DD (422) | 422 | PAN screen shows the generic callout "We couldn't verify your PAN right now. Please try again." |
| Validation: incomeSlab not allowed (422) | 422 | Additional details screen shows "We couldn't save these details. Please retry." |
| Validation: occupationType not allowed (422) | 422 | Additional details screen shows "We couldn't save these details. Please retry." |
| Validation: sourceOfWealth not allowed (422) | 422 | Additional details screen shows "We couldn't save these details. Please retry." |
| Validation: pepDetails not allowed (422) | 422 | Additional details screen shows "We couldn't save these details. Please retry." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

### Leads & referrals

#### Capture signup lead — `POST /api/v1/leads`

| Response | HTTP | What the app should do |
|---|---|---|
| New lead, no UTM | 201 | No UI change; the OTP request proceeds in parallel. |
| New lead with app UTM and referral code | 201 | No UI change; the app UTM is stored verbatim. |
| Existing lead returned | 201 | No UI change; the echoed mobile matches so nothing is logged. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |

#### Capture install referrer — `POST /api/v1/leads/install-referrer`

| Response | HTTP | What the app should do |
|---|---|---|
| Play Store organic install | 200 | No UI change; the outbox marks the install referrer as synced. |
| Meta ad install (enrichment pending) | 200 | No UI change; the outbox marks the install referrer as synced. |
| Google Ads click (enrichment pending) | 200 | No UI change; the outbox marks the install referrer as synced. |
| Affiliate / creator link | 200 | No UI change; the outbox marks the install referrer as synced. |
| Apple Search Ads token (enrichment pending) | 200 | No UI change; the outbox marks the install referrer as synced. |
| No attribution evidence (stored lead UTM returned) | 200 | No UI change; the outbox marks the install referrer as synced. |
| Attribution already settled (stored record returned) | 200 | No UI change; the outbox marks the install referrer as synced. |
| Mobile not a valid Indian number (422) | 422 | No UI change; the outbox misreads 4xx as transient and retries on later drains up to 6 attempts. |
| Validation: platform not ios/android/web (422) | 422 | No UI change; the outbox misreads 4xx as transient and retries on later drains up to 6 attempts. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |

#### Resolve referral code — `GET /api/v1/referrals/referrer`

| Response | HTTP | What the app should do |
|---|---|---|
| Code belongs to a user | 200 | Code field turns green and an invite card shows 'Arjun Mehta'; the code is sent with the OTP request. |
| Code belongs to a user with no name | 200 | Code is accepted and sent with the OTP request, but no invite card or name is shown. |
| Code belongs to an active affiliate | 200 | Invite card shows 'Money Matters Studio' (auto-applied links name it in the social proof line instead). |
| Code not found | 200 | Referral field shows "This referral code isn't valid." |
| Empty code (400 INVALID_REFERRAL_CODE) | 400 | Shows "Couldn't check this code. Retry"; the OTP request can still proceed without a code. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |

### Help & lookups

#### FAQs for a screen set — `GET /api/v1/faqs`

| Response | HTTP | What the app should do |
|---|---|---|
| Active FAQs, some marked top | 200 | FAQ sheet's top list shows the two isTop items; View all shows all three. |
| Active FAQs, none marked top | 200 | With no isTop item, every FAQ is shown in the top list. |
| No active FAQs for the set (400) | 400 | App treats the 400 as an empty list and shows its bundled FAQ copy (the real message names the requested set). |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |

#### IFSC lookup — `GET /api/v1/lookup/ifsc`

| Response | HTTP | What the app should do |
|---|---|---|
| IFSC found (HDFC) | 200 | Bank add screen shows HDFC Bank, MG ROAD with its bank logo and the IFSC field is accepted. |
| IFSC found (SBI) | 200 | Bank add screen shows State Bank of India, INDIRANAGAR with its bank logo. |
| IFSC found without MICR | 200 | Bank is resolved and shown normally; micrCode is not used by the screen. |
| IFSC not found (404) | 404 | IFSC field shows 'IFSC not found' and the account cannot be submitted. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

### Consents

#### Save signup consents — `POST /api/consents`

| Response | HTTP | What the app should do |
|---|---|---|
| Consents updated | 200 | feat/cybrilla-lookups build finishes the mobile OTP step and routes on; the main build never calls this. |
| Validation: userId missing (422) | 422 | Branch build shows 'Could not save your consent. Tap Retry consent.' and the button becomes Retry consent. |
| Validation: consents not an object (422) | 422 | Branch build shows 'Could not save your consent. Tap Retry consent.' and the button becomes Retry consent. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

### Wealth onboarding

#### Wealth pre-verification — `POST /api/v1/wealth/pre-verification`

| Response | HTTP | What the app should do |
|---|---|---|
| Identity verified (fresh FP check) | 200 | The readiness gate caches the result for 10 minutes and moves on to the additional-details and KYC checks; from the bank list nothing visible happens. |
| Identity already verified earlier (no reason/code keys) | 200 | Same as a fresh verified result: the readiness gate continues to the additional-details and KYC checks. |
| Identity and bank already verified | 200 | The readiness gate continues to the additional-details and KYC checks; the bank field is only logged. |
| Name mismatch (code mismatch) | 200 | Readiness shows the "Couldn't verify your details" card with "Name does not match our records. Please check and try again." and a retry. |
| Date of birth mismatch (code mismatch) | 200 | Readiness shows the "Couldn't verify your details" card with "Date of birth does not match our records. Please check and try again." |
| Name and date of birth both mismatch | 200 | Readiness shows the "Couldn't verify your details" card with the name message only (the backend reports the first failing field). |
| PAN invalid (code invalid) | 200 | Readiness error card shows "This PAN number isn't showing up in the NSDL records. Double-check the number for a typo and try again." |
| PAN not found (code not_found) | 200 | Readiness error card shows "This PAN number isn't showing up in the NSDL records. Double-check the number for a typo and try again." |
| PAN not linked to Aadhaar (code aadhaar_not_linked) | 200 | Because the code contains "LINKED", the error card wrongly shows "This PAN is already linked to another BlinkMoney account. Contact support to continue." |
| FP still pending on PAN, name and DOB | 200 | Readiness shows the "Couldn't verify your details" card with "PAN verification failed" (pan.reason is null). |
| FP returned no status (did not complete) | 200 | Readiness shows the "Couldn't verify your details" card with "Pre-verification did not complete". |
| PAN and DOB verified, name still pending | 200 | Readiness shows the "Couldn't verify your details" card with "Name verification is taking longer than expected. Please try again in a moment." |
| Registry unreachable (code upstream_error) | 200 | Readiness shows the downtime screen "PAN verification is temporarily unavailable" with a retry. |
| FP submit failed (success false) | 200 | Readiness shows the downtime screen "PAN verification is temporarily unavailable" with a retry. |
| No PAN on profile (400) | 400 | Readiness shows "Setup check failed" with "We couldn't finish setting up your investment account. Please retry."; on the bank list it shows "We couldn't start verification for this account…". |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### KYC evaluation — `GET /api/v1/wealth/kyc/evaluation`

| Response | HTTP | What the app should do |
|---|---|---|
| KYC needed | 200 | Readiness routes to /wealth/kyc/digilocker once additional details are complete; the consent screen sends the user back to KYC. |
| KYC not needed (verified, with registry or submitted) | 200 | Readiness routes to /wealth/sip/consent; the DigiLocker screen treats KYC as complete and moves to consent after 1.2 s. |
| No PAN on profile (404) | 404 | Readiness shows "Couldn't load the next step" with "We couldn't check what's left to complete for this SIP. Please retry."; the DigiLocker screen shows "We couldn't check your KYC requirements. Please retry." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Additional details evaluation — `GET /api/v1/wealth/additional-details/evaluation`

| Response | HTTP | What the app should do |
|---|---|---|
| All details on file | 200 | Readiness continues to the KYC check (DigiLocker or consent); the AutoPay success screen goes to /wealth/sip/readiness. |
| All compliance questions missing | 200 | Routes to /wealth/additional-details/compliance showing every compliance question. |
| Only income slab missing | 200 | Routes to /wealth/additional-details/compliance showing only the income question. |
| Only address missing | 200 | Routes to /wealth/additional-details (personal details) asking for the address and pincode. |
| Father and spouse name missing | 200 | Routes to /wealth/additional-details (personal details) asking for the father's or spouse's name. |
| Only Aadhaar last 4 missing (KYC needed) | 200 | Routes to /wealth/additional-details (personal details) asking for the Aadhaar last four digits. |
| All personal details missing | 200 | Routes to /wealth/additional-details (personal details) with Aadhaar, address and parent/spouse name fields. |
| Compliance and personal details missing (new user) | 200 | Routes to /wealth/additional-details/compliance first; after saving it moves on to personal details. |
| Date of birth missing (blocked) | 200 | Compliance screen shows "Some required identity details need support before you can continue." with a "Contact support" button. |
| Date of birth plus compliance fields missing (blocked) | 200 | Compliance screen is blocked with "Some required identity details need support before you can continue." and "Contact support". |
| No PAN on profile (404) | 404 | Readiness shows "Couldn't load the next step"; the compliance screen shows "We couldn't load your required details." with Retry. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### KYC initiation / resume — `POST /api/v1/wealth/kyc/initiation`

| Response | HTTP | What the app should do |
|---|---|---|
| KYC verified (registry) | 200 | DigiLocker screen shows KYC approved and moves to consent after 1.2 s. |
| KYC already with the registry (under process) | 200 | DigiLocker screen shows the submitted (not yet approved) state and moves to consent after 1.2 s. |
| KYC form submitted after e-sign | 200 | DigiLocker screen shows the submitted (not yet approved) state and moves to consent after 1.2 s. |
| KYC eligibility under review | 200 | Processing screen in the reviewing stage; the app polls KYC status every 4 s. |
| Signature upload required | 200 | The app pushes the signature screen (/wealth/kyc/signature). |
| DigiLocker redirect (https URL) | 200 | The app will try to open the redirectUrl in its in-app WebView titled "DigiLocker"; this .test host does not resolve, so it shows "Couldn't connect. Check your internet and try again." |
| DigiLocker step without a URL | 200 | No WebView opens; the processing screen polls KYC status every 4 s and after 30 polls shows "Your KYC is taking longer than expected. Retry to check again." |
| e-sign redirect (https URL) | 200 | The app will try to open the redirectUrl in its in-app WebView titled "Complete e-sign"; this .test host does not resolve, so it shows "Couldn't connect…". |
| e-sign step without a URL | 200 | No WebView opens; the processing screen (verifying stage) polls KYC status every 4 s. |
| In progress, DigiLocker done (settling) | 200 | Processing screen (verifying stage) polls KYC status every 4 s; after 30 polls it shows "Your KYC is taking longer than expected. Retry to check again." |
| In progress, DigiLocker not done | 200 | The processing screen polls status once; a matching reply drops back to the Authorize screen with "Continue to DigiLocker". |
| MISSING_REQUIRED_FIELDS: maritalStatus, incomeSlab (compliance) | 200 | The app replaces to /wealth/additional-details/compliance. |
| MISSING_REQUIRED_FIELDS: pepDetails only (compliance) | 200 | The app replaces to /wealth/additional-details/compliance, which adds the PEP question from the KYC session. |
| MISSING_REQUIRED_FIELDS: fatherName, spouseName (personal) | 200 | The app replaces to /wealth/additional-details (personal details). |
| MISSING_REQUIRED_FIELDS: aadhaarLastFour (personal) | 200 | The app replaces to /wealth/additional-details (personal details) for the Aadhaar last four digits. |
| MISSING_REQUIRED_FIELDS: dateOfBirth (blocked) | 200 | DigiLocker screen shows "Some identity details need support before KYC can continue. Contact us for help." |
| MISSING_REQUIRED_FIELDS: email (blocked) | 200 | DigiLocker screen shows "Some identity details need support before KYC can continue. Contact us for help." |
| MISSING_REQUIRED_FIELDS: FP form needs geolocation (blocked) | 200 | DigiLocker screen shows "Some identity details need support before KYC can continue. Contact us for help." |
| KYC_FAILED (FP form failed with a reason) | 200 | DigiLocker screen shows "Your KYC could not be completed. Start again, or contact support if it happens again." with a "Retry KYC" button. |
| KYC_FAILED (form expired) | 200 | Same "Your KYC could not be completed…" copy with "Retry KYC" (reasonCode is never sent, so the expired copy never shows). |
| KYC_INELIGIBLE (kyc_deactivated) | 200 | DigiLocker screen shows "We couldn't start KYC for this PAN. Contact support and we'll help you finish it." with a "Contact support" button. |
| KYC_INELIGIBLE (upstream_error) | 200 | DigiLocker screen shows "We couldn't start KYC for this PAN…" with a "Contact support" button. |
| KYC_INELIGIBLE (no readiness record) | 200 | DigiLocker screen shows "We couldn't start KYC for this PAN…" with a "Contact support" button. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### KYC status — `GET /api/v1/wealth/kyc/status`

| Response | HTTP | What the app should do |
|---|---|---|
| KYC verified (registry) | 200 | Polling stops (an open WebView closes itself); the DigiLocker screen shows approved and moves to consent after 1.2 s. |
| KYC already with the registry (under process) | 200 | Polling stops; the DigiLocker screen shows the submitted (not yet approved) state and moves to consent after 1.2 s. |
| KYC form submitted after e-sign | 200 | Polling stops (an open WebView closes itself); the DigiLocker screen shows the submitted state and moves to consent after 1.2 s. |
| KYC required, not started (also after KRA rejection) | 200 | Polling stops and the Authorize screen shows "Continue to DigiLocker", which calls KYC initiation. |
| KYC eligibility under review | 200 | Processing screen (reviewing stage) keeps polling every 4 s; after 30 polls it shows "Your KYC is taking longer than expected. Retry to check again." |
| Signature upload required | 200 | Polling stops and the app pushes the signature screen. |
| DigiLocker redirect (https URL) | 200 | Polling stops and the screen auto-resumes through KYC initiation, after which the app will try to open the URL in its "DigiLocker" WebView (this .test host will not load). |
| DigiLocker step without a URL | 200 | Treated as settling: the processing screen keeps polling every 4 s and gives up with the "taking longer than expected" copy after 30 polls. |
| e-sign redirect (https URL) | 200 | Polling stops and the screen auto-resumes through KYC initiation, after which the app will try to open the URL in its "Complete e-sign" WebView (this .test host will not load). |
| e-sign step without a URL | 200 | Treated as settling: the processing screen (verifying stage) keeps polling every 4 s. |
| In progress, DigiLocker done (settling) | 200 | Processing screen (verifying stage) keeps polling every 4 s; after 30 polls it shows "Your KYC is taking longer than expected. Retry to check again." |
| In progress, DigiLocker not done | 200 | Polling stops and the Authorize screen shows "Continue to DigiLocker" because DigiLocker is not in completedSteps. |
| MISSING_REQUIRED_FIELDS: maritalStatus, incomeSlab (compliance) | 200 | Polling stops and the app replaces to /wealth/additional-details/compliance. |
| MISSING_REQUIRED_FIELDS: fatherName, spouseName (personal) | 200 | Polling stops and the app replaces to /wealth/additional-details (personal details). |
| MISSING_REQUIRED_FIELDS: geolocation (blocked) | 200 | Polling stops with "Some identity details need support before KYC can continue. Contact us for help." |
| KYC_FAILED (FP form failed with a reason) | 200 | Polling stops (an open WebView closes itself) and the screen shows "Your KYC could not be completed. Start again, or contact support if it happens again." with "Retry KYC". |
| KYC_FAILED (form expired) | 200 | Polling stops and the screen shows the same "Your KYC could not be completed…" copy with "Retry KYC". |
| KYC_INELIGIBLE (kyc_deactivated) | 200 | Polling stops and the screen shows "We couldn't start KYC for this PAN. Contact support and we'll help you finish it." with "Contact support". |
| KYC_INELIGIBLE (upstream_error) | 200 | Polling stops and the screen shows "We couldn't start KYC for this PAN…" with "Contact support". |
| KYC_INELIGIBLE (no readiness record) | 200 | Polling stops and the screen shows "We couldn't start KYC for this PAN…" with "Contact support". |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Signature upload — `POST /api/v1/wealth/kyc/signature`

| Response | HTTP | What the app should do |
|---|---|---|
| Signature uploaded | 200 | The app replaces back to /wealth/kyc/digilocker with signatureJustUploaded, which re-calls KYC initiation to resume. |
| No active KYC form (404) | 404 | Signature screen shows "We couldn't upload your signature. Retry with this photo, or use Help if it keeps failing." |
| Image is not PNG or JPEG (400) | 400 | Signature screen shows "We couldn't upload your signature. Retry with this photo, or use Help if it keeps failing." |
| Empty signature (400) | 400 | Signature screen shows "We couldn't upload your signature. Retry with this photo, or use Help if it keeps failing." |
| Malformed base64 (422) | 422 | Signature screen shows "The signature image was rejected. Retake a clear photo on white paper, or use Help if this continues." |
| Decodes to more than 5 MB (422) | 422 | Signature screen shows "The signature image was rejected. Retake a clear photo on white paper, or use Help if this continues." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### List nominees — `GET /api/v1/wealth/nominees`

| Response | HTTP | What the app should do |
|---|---|---|
| No nominees | 200 | Nominee screen shows "No nominee added" ("Nobody is nominated on your investment account yet.") with Add nominee. |
| One nominee (100%) | 200 | Nominee screen shows "One nominee, inheriting your whole holding." with one card. |
| Two nominees (60/40) | 200 | Nominee screen shows "2 nominees, sharing your holding between them." with two cards. |
| Three nominees (maximum) | 200 | Nominee screen shows three cards and "You have the maximum of 3 nominees. Remove one to add somebody else." |
| Legacy nominee without DOB or relationship | 200 | Nominee screen shows one card with no DOB or relationship; editing it requires both before it can be saved. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Save nominees — `POST /api/v1/wealth/nominees`

| Response | HTTP | What the app should do |
|---|---|---|
| Saved one nominee | 200 | The app writes the returned list into the nominee cache, refreshes the KYC gates and shows one nominee card. |
| Saved two nominees (60/40) | 200 | The app caches the returned list (the edited nominee comes back with a new id) and shows two cards. |
| Saved three nominees (40/30/30) | 200 | The app caches the list and shows three cards with the maximum-nominees note. |
| Removed every nominee (empty list) | 200 | The nominee screen returns to the "No nominee added" empty state. |
| Shares do not add up to 100% (400) | 400 | The form shows "Nominee shares must add up to 100%" verbatim. |
| Same PAN on two nominees (400) | 400 | The form shows "The same person can't be a nominee twice" verbatim. |
| Nominee younger than 18 (400) | 400 | The form shows "Every nominee must be 18 or older" verbatim. |
| No investment account yet (404) | 404 | The form shows "Start investing first — a nominee is added to your investment account, and yours is not open yet." |
| Same nominee id sent twice (400) | 400 | The form shows "A nominee cannot appear twice" verbatim. |
| Nominee id not found (400) | 400 | The form shows "Nominee not found" verbatim. |
| Unchanged nominee has no FP record (400) | 400 | The form shows "Nominee provider record not found" verbatim. |
| New/changed nominee missing DOB, relationship or pincode (400) | 400 | The form shows the "New or changed nominees require date of birth, relationship, and a pincode…" message verbatim. |
| FP rejected the nominee (400 with code) | 400 | The form shows "A related party with this PAN already exists" verbatim. |
| FP registrar rejected the details (422) | 422 | The form shows "The registrar couldn't accept these details: The nominee date of birth is not valid". |
| Field error on this nominee: pincode (422) | 422 | When editing the first nominee, the pincode field shows "pincode must be 6 digits" under "Check the highlighted details." |
| Field errors on this nominee: DOB and PAN (422) | 422 | When editing the first nominee, the date of birth and PAN fields show inline errors under "Check the highlighted details." |
| Error on another saved nominee (422 at index 1) | 422 | While editing the first nominee, the form shows "<second nominee>'s saved details need updating before you can save. Edit <second nominee> first." |
| More than 3 nominees (422) | 422 | The form shows "You can have up to 3 nominees." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

### Bank accounts

#### List bank accounts — `GET /api/v1/users/:userId/bank-accounts`

| Response | HTTP | What the app should do |
|---|---|---|
| No bank accounts | 200 | Bank select shows the empty state with "Add bank account"; the onboarding gate sends the user to /wealth/bank-account/add. |
| One verified account | 200 | The card shows Verified, is selected by default and Continue is enabled. |
| One account being verified (PENDING) | 200 | The card shows Verifying and the app polls its verification-status every 15 s. |
| Failed: NAME_MATCH_FAILED with nameAtBank (UPI-fetched account) | 200 | The card shows Not verified with the name-mismatch message, three reasons and Name on PAN / Name at bank rows; only adding another account is offered (no Edit). |
| Failed: NAME_MATCH_FAILED (manual account, no nameAtBank) | 200 | The card shows Not verified with the name-mismatch message and reasons but no name rows; only adding another account is offered (no Edit). |
| Failed: BANK_REJECTED | 200 | The card shows Not verified with "Your bank did not confirm this account…" and two reasons; both Edit and add-another are offered. |
| Failed: ATTEMPTS_EXCEEDED | 200 | The card shows Not verified with "This bank account has been checked too many times…" and no reasons; only adding another account is offered. |
| UPI-fetched account being verified (lowercase savings) | 200 | The fetched account card shows Verifying and the app polls its verification-status every 15 s. |
| Two accounts: newest pending, older verified | 200 | The newest (Verifying) account is selected and polled; the user can pick the older Verified account to continue. |
| Three accounts: failed, verified, pending | 200 | Three cards (Not verified, Verified, Verifying); the newest failed account is selected with an Edit option, and only the Verified one enables Continue. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Add bank account — `POST /api/v1/users/:userId/bank-accounts`

| Response | HTTP | What the app should do |
|---|---|---|
| Account created, verification pending (201) | 201 | The app goes to bank select with verifyBankAccountId=BNK_DET10000002 (Home outside the SIP flow) and polls its verification-status. |
| Same account and IFSC already added and verified (201) | 201 | The app goes to bank select with verifyBankAccountId=BNK_DET10000001, where the existing account shows Verified. |
| Same account and IFSC already added, previously rejected (201) | 201 | The app goes to bank select with verifyBankAccountId=BNK_DET10000001, which still shows Not verified (no new verification is started). |
| Account number already added with another IFSC (400) | 400 | The add form shows "We couldn't add this bank account. Please check the details and retry." (the backend text is not matched). |
| Account number not 9-18 digits (422) | 422 | The add form shows "We couldn't add this bank account. Please check the details and retry." |
| IFSC malformed and wrong length (422) | 422 | The add form shows "We couldn't add this bank account. Please check the details and retry." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Edit bank account — `POST /api/v1/users/bank-accounts/:bankAccountId`

| Response | HTTP | What the app should do |
|---|---|---|
| Edited (201), still shows the previous FAILED verdict | 201 | The app goes to bank select with verifyBankAccountId=BNK_DET10000001 and polls verification-status, which moves to PENDING once the new check starts. |
| Edited (201), verification pending | 201 | The app goes to bank select with verifyBankAccountId=BNK_DET10000001, which shows Verifying and polls every 15 s. |
| Account already verified (400) | 400 | The edit form shows "This bank account is already verified, so its details can no longer be edited." |
| Another account has these details (400) | 400 | The edit form shows "You have already added this bank account." |
| Account number used by another account (400) | 400 | The edit form shows "We couldn't update this bank account. Please check the details and retry." |
| Bank account not found (404) | 404 | The edit form shows "We couldn't update this bank account. Please check the details and retry." |
| New IFSC could not be looked up (404) | 404 | The edit form shows "We couldn't update this bank account. Please check the details and retry." |
| Account number not 9-18 digits (422) | 422 | The edit form shows "We couldn't update this bank account. Please check the details and retry." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Bank verification status — `GET /api/v1/users/bank-accounts/:bankAccountId/verification-status`

| Response | HTTP | What the app should do |
|---|---|---|
| NOT_INITIATED (no verification log) | 200 | The card shows Verifying; for the newest account the app calls pre-verification once, for any other it shows "We couldn't start verification for this account. Select your most recently added account, or add a new one." |
| PENDING (submitted) | 200 | The card shows Verifying and the app re-polls every 15 s; after 60 s it shows "Verification is taking longer than usual. Tap check again, or select another bank account." |
| PENDING (timed out, awaiting FP) | 200 | Same as pending: the card shows Verifying, polling every 15 s with the "taking longer than usual" copy after 60 s. |
| VERIFIED | 200 | Polling stops, the card shows Verified and Continue is enabled. |
| FAILED (name match low confidence) | 200 | Polling stops and the card shows Not verified with the list row's message; if the row is still PENDING it shows "We couldn't verify this bank account. Getting the details from your bank…" and refetches the list once. |
| FAILED (account closed) | 200 | Polling stops and the card shows Not verified with the list row's failure message (Edit is offered for BANK_REJECTED). |
| FAILED (verification attempts exceeded) | 200 | Polling stops and the card shows Not verified with the list row's failure message (add-only for ATTEMPTS_EXCEEDED). |
| FAILED (no FP reason) | 200 | Polling stops and the card shows Not verified with the list row's failure message (this remark maps to BANK_REJECTED). |
| Bank account not found (404) | 404 | The card shows "We couldn't check this account's verification status. Tap the account to try again." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### UPI bank fetch: initiate — `POST /api/v1/bank/verification/initiate`

| Response | HTTP | What the app should do |
|---|---|---|
| Payment link created (CREATED) | 200 | The app stores the session, opens verificationLink in the in-app system browser (this .test host will not load) and polls the status every 3 s for up to 4 minutes. |
| UPI bank fetch disabled (503) | 503 | The bank-add screen shows "We couldn’t open bank verification. Please try again." |
| Provider returned no link (502) | 502 | The bank-add screen shows "We couldn’t open bank verification. Please try again." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### UPI bank fetch: status — `GET /api/v1/bank/verification/status`

| Response | HTTP | What the app should do |
|---|---|---|
| Waiting for the ₹1 payment (CREATED) | 200 | The bank-add screen keeps polling every 3 s (up to 4 minutes); a manual re-check says "Your bank hasn't confirmed the ₹1 request yet…". |
| SUCCESS, bank account not saved yet | 200 | Shows "Your ₹1 request succeeded. We're saving the bank account…" and keeps polling; when the 4-minute window ends it shows the "couldn't confirm the saved account in time" copy. |
| SUCCESS without payer account details (bankAccount null) | 200 | Treated like a row still being saved: "Your ₹1 request succeeded. We're saving the bank account…" until the 4-minute window ends. |
| SUCCESS, account saved, verification pending | 200 | The app refreshes the bank list and goes to bank select with verifyBankAccountId=BNK_DET10000004, which then polls verification-status. |
| SUCCESS, account saved and already verified | 200 | The app refreshes the bank list and goes to bank select with verifyBankAccountId=BNK_DET10000004. |
| SUCCESS, account saved, NAME_MATCH_FAILED | 200 | The fetch still counts as saved: the app goes to bank select with verifyBankAccountId=BNK_DET10000004, where the account shows the name-mismatch failure. |
| Payment failed (FAILURE) | 200 | Polling stops with "We couldn't fetch your bank account. Any amount deducted will be refunded… Try again or enter your bank details manually." |
| Link expired (EXPIRED) | 200 | Polling stops with "We couldn't confirm your bank account before the verification window ended…". |
| Link creation had failed (ERROR) | 200 | Polling stops with "We couldn't fetch your bank account… Try again or enter your bank details manually." |
| No UPI fetch attempt yet (404) | 404 | One 404 keeps polling; two in a row end the attempt with "We couldn't fetch your bank account…". |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

### Investing

#### Fund list — `GET /api/v1/wealth/funds`

| Response | HTTP | What the app should do |
|---|---|---|
| Three active funds (200) | 200 | Create screen lists the three funds and preselects the first; daily SIP is offered only for Smart Basket and amounts follow each fund's limits and chips. |
| One fund without daily SIP, no max amount (200) | 200 | Create screen shows only Sample Liquid Fund; daily mode shows "This fund does not support this investment option" and monthly/one-time have no upper limit (maxAmount 0). |
| Monthly SIP with empty allowedDates (200) | 200 | Monthly mode is unsupported and shows "Monthly SIP is unavailable for this fund — it has no investment dates."; daily and one-time still work. |
| No active funds (200 []) | 200 | Create screen shows "No funds yet" / "No funds are available right now." with a Refresh button. |
| Fund scheme plan not found at partner (404) | 404 | Create screen shows "Couldn't load funds" with "Check your connection and try again." and a Retry button. |
| isin query not a configured fund (400) | 400 | The app never sends isin; if forced, the create screen shows "Couldn't load funds" with a Retry button. |
| isin query fund not active (400) | 400 | The app never sends isin; if forced, the create screen shows "Couldn't load funds" with a Retry button. |
| forceSync not a boolean (400) | 400 | The app never sends forceSync; if forced, the create screen shows "Couldn't load funds" with a Retry button. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Fund fact sheet (bodies are for INF000TEST01) — `GET /api/v1/wealth/funds/:isin/details`

| Response | HTTP | What the app should do |
|---|---|---|
| Full fact sheet with NAV (200) | 200 | Fund sheet shows summary, about, manager, stats with NAV ₹24.56, allocation, holdings and a "NAV as on 9 Oct 2026" detail row. |
| Fact sheet before NAV sync, nav null (200) | 200 | Fund sheet renders fully but without any NAV stat or "NAV as on" row. |
| Only required fields plus NAV rows (200) | 200 | Fund sheet shows the summary, about text and NAV rows only; manager and holdings sections are not shown. |
| summary.returns not a percentage (200) | 200 | Fund sheet renders; the return projection cannot read "Market-linked" and falls back to the "3 yr return" detail row (15.2%). |
| FUND_NOT_FOUND (404) | 404 | Fund screen shows "Fund unavailable" / "This fund is no longer offered, or has no details published." with no retry. |
| Curated sheet missing about (200) | 200 | Fund screen shows "Couldn't load fund details" / "This fund’s details are incomplete. Try again shortly." with Retry. |
| Curated sheet missing riskProfile and returns (200) | 200 | Fund screen shows "Couldn't load fund details" / "This fund’s details are incomplete. Try again shortly." with Retry. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Create or update investment order — `POST /api/v1/wealth/investment-order`

| Response | HTTP | What the app should do |
|---|---|---|
| Monthly SIP created (200) | 200 | Create screen saves the draft and moves on to bank selection (or the next onboarding gate step). |
| Daily SIP created, startDate null (200) | 200 | Create screen saves the daily SIP and moves on to bank selection (or the next onboarding gate step). |
| One-time order created (200) | 200 | Create screen saves the one-time order and moves on to bank selection (or the next onboarding gate step). |
| Amount edited, amount as number (200) | 200 | The edit flow saves the new ₹3,000 amount and continues to bank selection. |
| Edited to daily SIP, startDate cleared (200) | 200 | The edit flow saves the order as a daily SIP with no start date and continues to bank selection. |
| Bank linked to SIP, amount as "2500.00" (200) | 200 | Bank select accepts the account (amount parsed from the decimal string) and the SIP moves on to AutoPay setup. |
| Bank linked to one-time order, amount as "5000.00" (200) | 200 | Bank select accepts the account and the one-time order skips AutoPay and goes to the compliance/readiness checks. |
| Goal edited, amount as "2500.00" (200) | 200 | SIP details closes the goal editor and shows the new goal; the unchanged amount comes back as the string "2500.00". |
| bankId sent without investmentOrderId (400) | 400 | The app always sends investmentOrderId with bankId; if forced on bank select, it is treated as a rejected bank change. Bank select shows "This SIP's AutoPay request is still with the bank, so the account can't be moved yet. Continue with the linked account to finish AutoPay, or start a new SIP to use a different one." |
| Order not found for user on update (404) | 404 | Bank select shows "We couldn't select this account. Please retry."; the amount edit shows the save-failed copy and the goal editor its save-failed copy. |
| Fund not active or missing (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| amount missing on create (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| frequency/startDate sent for one-time order (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| SIP without frequency (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| Monthly SIP without startDate (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| Daily SIP with startDate (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| startDate not a real date, e.g. 2026-02-30 (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| startDate before today IST (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| goalTargetDate not a real date (400) | 400 | The SIP details goal editor stays open with "We couldn't save your goal just now. Your SIP is unaffected; check your connection and try again." |
| goalTargetDate before today IST (400) | 400 | The SIP details goal editor stays open with "We couldn't save your goal just now. Your SIP is unaffected; check your connection and try again." |
| Fund does not support daily SIP (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| Fund does not support monthly SIP (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| Fund does not support one-time orders (400) | 400 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| Amount below fund minimum (400) | 400 | The app normally blocks this client-side; if reached, the create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| Amount above fund maximum (400) | 400 | The app normally blocks this client-side; if reached, the create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| Bank change after mandate created (400) | 400 | Bank select shows "This SIP's AutoPay request is still with the bank, so the account can't be moved yet. Continue with the linked account to finish AutoPay, or start a new SIP to use a different one." |
| Bank account not found for user (400) | 400 | Bank select shows "This SIP's AutoPay request is still with the bank, so the account can't be moved yet. Continue with the linked account to finish AutoPay, or start a new SIP to use a different one." |
| BANK_ACCOUNT_NOT_VERIFIED, still verifying (400) | 400 | Bank select refetches the accounts and shows "We are still verifying this bank account with your bank. This usually takes under a minute, please try again shortly." |
| BANK_ACCOUNT_NOT_VERIFIED, NAME_MATCH_FAILED (400) | 400 | Bank select refetches the accounts and shows "We could not confirm this bank account is in your name. Please add a bank account that is in your own name, or ask your bank to update the name on this account." |
| BANK_ACCOUNT_NOT_VERIFIED, BANK_REJECTED (400) | 400 | Bank select refetches the accounts and shows "Your bank did not confirm this account. Please check the account details or add a different bank account." |
| BANK_ACCOUNT_NOT_VERIFIED, ATTEMPTS_EXCEEDED (400) | 400 | Bank select refetches the accounts and shows "This bank account has been checked too many times and can no longer be verified. Please add a different bank account." |
| fundId missing (422) | 422 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| frequency not monthly/daily (422) | 422 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| amount not a number (422) | 422 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| startDate not YYYY-MM-DD (422) | 422 | Create screen shows "Couldn't save your investment details. Tap Continue to retry." |
| goalTargetDate not YYYY-MM-DD (422) | 422 | The SIP details goal editor stays open with "We couldn't save your goal just now. Your SIP is unaffected; check your connection and try again." |
| goalTargetAmount below 1 (422) | 422 | The SIP details goal editor stays open with "We couldn't save your goal just now. Your SIP is unaffected; check your connection and try again." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Investment order list — `GET /api/v1/wealth/investment-order`

| Response | HTTP | What the app should do |
|---|---|---|
| No orders (200) | 200 | Home and Grow show no investments (no dashboard-eligible SIP) and the create screen finds no same-day duplicate. |
| One SIP still in setup, bank_linked (200) | 200 | Home shows one SIP still being set up (processing, "Bank linked") with no value; a new SIP on the same IST day as createdAt triggers the duplicate-order warning. |
| SIP placed, no money in yet (200) | 200 | Home shows the SIP as live ("Active") with no invested value yet and the next installment on 15 Oct. |
| Live SIP with units and an installment in transit (200) | 200 | Home shows the live SIP with invested ₹7,500 and current ₹7,682.40; the ₹2,500 in transit is already included and not added twice. |
| Cancelled SIP kept because it holds units (200) | 200 | The stopped SIP still shows its value but is not dashboard-eligible, so Home behaves as if there is no running SIP. |
| Live SIP plus unattributed folio value (200) | 200 | The SIP renders as usual; the unattributed "other" value is parsed but no order card shows it. |
| SIP in setup, one-time getting invested, live SIP (200) | 200 | Home lists three orders newest first: a SIP in setup, a one-time order getting invested (₹5,000 in transit) and a live SIP with value. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### SIP cancellation reasons — `GET /api/v1/wealth/investment-order/cancellation-reasons`

| Response | HTTP | What the app should do |
|---|---|---|
| Five reasons, 255-char custom text (200) | 200 | Cancel reason screen lists the five reasons; "Other" opens an optional free-text box capped at 255 characters. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Investment order details (polled) — `GET /api/v1/wealth/investment-order/:id`

| Response | HTTP | What the app should do |
|---|---|---|
| SIP amount_selected, no bank (200) | 200 | SIP details shows step 1 "Add a bank account" with an Add bank account CTA to bank selection. |
| SIP bank_linked (200) | 200 | SIP details reads the mandate: with none (404) it shows "Approve auto-debit", with CREATED/SUBMITTED "Waiting for bank approval". |
| One-time order bank_linked (200) | 200 | One-time order details skips AutoPay and shows the verification step ("Finish verification" or "Resolving next step"). |
| SIP mandate_pending (200) | 200 | SIP details shows "Waiting for bank approval" with a Check mandate CTA. |
| SIP consent_pending after AutoPay approval (200) | 200 | SIP details shows "Finish verification" (Finish setup) and the consent screen can send the OTP. |
| SIP consent_verified, placement pending (200) | 200 | The post-consent watch keeps polling; after ~120 s it shows "Still setting up" with Check again, and details shows "Activating". |
| One-time consent_verified (200) | 200 | Details shows "Getting payment ready" with Continue to payment, and the payment screen treats the order as payable. |
| SIP awaiting_kyc_approval, getting_invested (200) | 200 | Success screen shows "SIP confirmed" with "We'll start this SIP once your KYC is approved."; details shows "Waiting for KYC approval". |
| One-time awaiting_kyc_approval (200) | 200 | Success screen shows "Investment confirmed" with "Once your KYC is approved, return to this order from Home to complete payment." |
| One-time payment_pending (200) | 200 | Consent/success screen routes to the payment screen ("Complete your payment"); details shows a Complete payment CTA. |
| SIP order_placed, getting_invested, nothing debited (200) | 200 | Success screen shows the SIP summary and timeline (order placed, units expected) and opens the rating drawer after 2 s. |
| Daily SIP order_placed, first debit tomorrow (200) | 200 | Success screen shows a daily SIP whose first payment date is 11 Oct (tomorrow) and opens the rating drawer. |
| SIP placed, first installment in transit (200) | 200 | Details shows ₹2,500 getting invested with units expected 13 Oct; the timeline marks the first investment done. |
| SIP order_placed, active with units (200) | 200 | Details shows the SIP live with invested ₹5,000 and current ₹5,182.40, and the timeline is complete. |
| SIP order_placed, already rated 4 (200) | 200 | Same as a freshly placed SIP but the rating drawer never opens. |
| One-time paid, order_placed, units expected (200) | 200 | Payment screen resolves to paid and replaces to order-live, which shows "Order placed" with units expected 13 Oct. |
| One-time order_placed, units allotted (200) | 200 | One-time order shows "Order placed" with units allotted on 16 Sep and current value ₹5,182.40. |
| SIP order_failed, under_review (200) | 200 | Outcome is failed: the app shows "Oops! Order failed" with Start a new SIP; details shows "SIP failed". |
| One-time order_failed, needs_you (200) | 200 | Payment screen leaves for order-failed ("Oops! Order failed"), or shows "Payment taken, order not placed" if payment-status is SUCCESS. |
| One-time order_failed after debit, refund pending (200) | 200 | With payment-status SUCCESS the payment screen shows "Payment taken, order not placed"; the refund-pending row is parsed but not shown. |
| SIP order_cancelled by user (200) | 200 | The app shows "Order cancelled" on order-failed and "SIP cancelled" with Start a new SIP on details. |
| SIP order_cancelled, mandate died at bank (200) | 200 | Shown as cancelled ("SIP cancelled"); nextInstallmentDate can still be set because this route does not gate it on the dead mandate. |
| SIP order_cancelled by partner plan (200) | 200 | Shown as cancelled ("SIP cancelled") on details and "Order cancelled" on order-failed. |
| Legacy one-time payment_expired (200) | 200 | Payment screen shows "This order is no longer open"; details shows "Payment window closed" with Start a new investment. |
| Legacy SIP order_active, orderState null (200) | 200 | Treated as live (label "Active", Cancel offered) although the details stage card falls back to "In progress". |
| Legacy SIP order_paused, orderState null (200) | 200 | Treated as live with the label "Paused"; no Cancel CTA is offered. |
| Not found, discarded or mandate-rejected (404) | 404 | Payment screen shows "We couldn't find this order", AutoPay screens treat the order as closed (order-failed), and the post-consent watch shows "Couldn't confirm your investment". |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Cancel SIP — `POST /api/v1/wealth/investment-order/:id/cancel`

| Response | HTTP | What the app should do |
|---|---|---|
| SIP cancelled (200) | 200 | Cancel screen shows the SIP-cancelled confirmation with Go home and the order is refetched as order_cancelled. |
| Order not found for user (404) | 404 | Cancel screen shows "We couldn't find this plan. Open it again from your dashboard." |
| One-time order cannot be cancelled (400) | 400 | Cancel screen shows "This plan can no longer be stopped. Open it again to see where it stands." |
| Not order_placed, e.g. consent_verified (400) | 400 | Cancel screen shows "This plan can no longer be stopped. Open it again to see where it stands." |
| Already order_cancelled (400) | 400 | Cancel screen shows "This plan can no longer be stopped. Open it again to see where it stands." |
| No running purchase plan (404) | 404 | Cancel screen shows "We couldn't find this plan. Open it again from your dashboard." |
| Unknown cancellationCode (422) | 422 | Cancel screen shows "We couldn't stop this plan. Please try again." |
| customReason has no letter or number (422) | 422 | Cancel screen shows "We couldn't stop this plan. Please try again." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Discard pending order (Cancel setup) — `POST /api/v1/wealth/investment-order/:id/discard`

| Response | HTTP | What the app should do |
|---|---|---|
| Order discarded (200) | 200 | SIP details closes the sheet, clears the draft and returns Home; the order disappears from the list. |
| Order not found (404) | 404 | SIP details shows "Could not cancel setup. Please try again." in the sheet. |
| Not a pending order (400) | 400 | SIP details shows "Could not cancel setup. Please try again." in the sheet. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Rate order flow — `POST /api/v1/wealth/investment-order/:id/rating`

| Response | HTTP | What the app should do |
|---|---|---|
| Rating 4 with comment saved (200) | 200 | Rating drawer closes with a success haptic and the cached order is marked rated. |
| Rating 5 without comment saved (200) | 200 | Rating drawer closes with a success haptic and the cached order is marked rated. |
| Already rated (400) | 400 | Rating drawer stays open and shows "Something went wrong. Please try again." |
| Order not found for user (404) | 404 | Rating drawer stays open and shows "Something went wrong. Please try again." |
| Rating above 5 (422) | 422 | Rating drawer stays open and shows "Something went wrong. Please try again." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Send consent OTP — `POST /api/v1/wealth/investment-order/:id/consent/otp-trigger`

| Response | HTTP | What the app should do |
|---|---|---|
| OTP sent with requestId (200) | 200 | Consent screen shows the 6-digit OTP input with a 30 s resend timer. |
| Order not found for user (404) | 404 | Consent screen shows "We couldn't send the OTP. Please retry." |
| Consent already verified (400) | 400 | Consent screen treats consent as done and moves on to the order-outcome watch. |
| Order is not awaiting consent (400) | 400 | Consent screen shows "Your mandate approval is still being confirmed. We'll be able to send the code once it completes — please try again shortly." |
| OTP_RATE_LIMIT_EXCEEDED, 5 OTPs in 10 min (400) | 400 | Consent screen shows "Too many requests. Please wait a moment and try again." |
| OTP_DELIVERY_FAILED, SMS not sent (400) | 400 | Consent screen shows "Could not send the code. Please try again." |
| investmentOrderId missing from body (422) | 422 | Consent screen shows "We couldn't send the OTP. Please retry." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Verify consent OTP — `POST /api/v1/wealth/investment-order/:id/consent/verify`

| Response | HTTP | What the app should do |
|---|---|---|
| Consent verified (200) | 200 | Consent completes and the app polls the order (consent_verified, then placed, held or payment_pending). |
| Wrong code, INVALID_OTP (400) | 400 | OTP is cleared and "Incorrect code: Double-check the SMS and re-enter." shows; the 5th wrong try locks with "Too many wrong tries. Request a new code." |
| OTP_ALREADY_USED (400) | 400 | OTP is cleared and "This code was already used. Request a fresh one." shows. |
| OTP_MAX_ATTEMPTS_EXCEEDED, 5 wrong tries (400) | 400 | OTP input locks with "Too many wrong tries. Request a new code." |
| OTP_EXPIRED, over 10 min or superseded (400) | 400 | OTP is cleared and "Code expired. Tap resend below to get a fresh one." shows. |
| Consent already verified (400) | 400 | Treated as success: the app moves on to the order-outcome watch. |
| Order not found for user (404) | 404 | OTP is cleared and "Something went wrong. Please try again." shows under the input. |
| requestId not a UUID (422) | 422 | OTP is cleared and "Something went wrong. Please try again." shows under the input. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### One-time payment checkout link — `GET /api/v1/wealth/investment-order/:id/payment-url`

| Response | HTTP | What the app should do |
|---|---|---|
| https checkoutUrl (200) | 200 | Pay opens the checkout in the in-app WebView; completion is caught on the blinkmoney.in /wealth/sip/payment-status redirect. |
| http checkoutUrl (200) | 200 | Checkout opens in the system browser; completion relies on returning to the app and polling. |
| checkoutUrl null (200) | 200 | Payment screen shows "We couldn't get a payment link. Please try again." with a retry. |
| Payment already in progress (400) | 400 | Payment screen shows "A payment is already in progress for this order. We're checking where it stands — please don't pay again." and keeps polling. |
| Monthly SIP cannot be paid by link (400) | 400 | Payment screen shows "This is a recurring SIP — it doesn't take a one-time payment." with View my investments. |
| No bank on the order (400) | 400 | Payment screen shows "No bank account is attached to this order. Add one from the order before paying." with Choose bank account. |
| Placement refused, status consent_verified (400) | 400 | Payment screen shows "We're placing your order" and turns into "Your order is still being placed" after 90 s. |
| Status consent_pending (400) | 400 | Payment screen shows "This order isn't ready for payment right now. We're refreshing its status." while it re-reads the order. |
| Status awaiting_kyc_approval (400) | 400 | Payment screen shows "This order isn't ready for payment right now. We're refreshing its status." while it re-reads the order. |
| Status order_placed, already paid (400) | 400 | Payment screen shows "This order isn't ready for payment right now. We're refreshing its status." while it re-reads the order. |
| Status order_failed (400) | 400 | Payment screen shows "This order isn't ready for payment right now. We're refreshing its status." while it re-reads the order. |
| Status payment_expired (400) | 400 | Payment screen shows "This order isn't ready for payment right now. We're refreshing its status." while it re-reads the order. |
| Purchase not ready, state under_review (400) | 400 | Payment screen shows "Our payment partner couldn't start this payment. Please try again." with a retry. |
| Purchase not payable, state failed (400) | 400 | Payment screen shows "Our payment partner couldn't start this payment. Please try again." with a retry. |
| Payment partner rejected creation (400) | 400 | Payment screen shows "Our payment partner couldn't start this payment. Please try again." with a retry. |
| Investment order not found (404) | 404 | Payment screen shows "This order is no longer available. Start a new investment to invest." with View my investments. |
| Purchase not found (404) | 404 | Payment screen shows "This order isn't complete on our side yet. Contact us before paying for it." with Contact support. |
| No AMC order id, payment can not be created (404) | 404 | Payment screen shows "This fund can't take a payment for this order right now. Contact us and we'll sort it out." with Contact support. |
| Partner bank account missing (404) | 404 | Payment screen shows "We couldn't start the payment with the linked bank. Check the bank account on this order before retrying." with Choose bank account. |
| Daily SIP has no valid purchase plan (404) | 404 | Payment screen shows "Our payment partner couldn't start this payment. Please try again." with a retry. |
| Daily SIP first installment missing (404) | 404 | Payment screen shows "Our payment partner couldn't start this payment. Please try again." with a retry. |
| Investment account not found (404) | 404 | Payment screen shows "Our payment partner couldn't start this payment. Please try again." with a retry. |
| User record missing (404) | 404 | Payment screen shows "Our payment partner couldn't start this payment. Please try again." with a retry. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### One-time payment status — `GET /api/v1/wealth/investment-order/:id/payment-status`

| Response | HTTP | What the app should do |
|---|---|---|
| Payment CREATED (200) | 200 | Payment screen is ready ("Pay to complete your investment") and prefetches the checkout link. |
| Payment PENDING (200) | 200 | Payment screen is ready to pay; right after a UPI app handoff it shows "Check your UPI app" for up to 30 min. |
| Payment INITIATED (200) | 200 | Payment screen shows "Your bank is processing this" with "Don't pay again", then "Still with your bank" after 90 s. |
| Payment APPROVED (200) | 200 | Payment screen shows "Your bank is processing this" with "Don't pay again", then "Still with your bank" after 90 s. |
| Payment SUCCESS (200) | 200 | Payment screen shows "Payment received" while the order is payment_pending, then replaces to order-live once the order is placed. |
| Payment FAILED, order stays payment_pending (200) | 200 | Payment screen shows "This payment didn't complete" with a retry that fetches a new checkout link. |
| Investment order not found (404) | 404 | If the order read has not landed yet the screen shows "We couldn't find this order"; otherwise this 404 is ignored. |
| No Payment exist yet (404) | 404 | Treated as no attempt yet: the payment screen is ready to pay and prefetches the checkout link. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### AutoPay mandate authorisation link — `GET /api/v1/wealth/investment-order/:id/mandate/url`

| Response | HTTP | What the app should do |
|---|---|---|
| https mandate url (200) | 200 | AutoPay authorise opens the bank page in the in-app WebView; completion is caught on the blinkmoney.in verify-mandate redirect. |
| http mandate url (200) | 200 | AutoPay page is handed to the system browser through the external-link screen. |
| url null (200) | 200 | AutoPay authorise shows "Your bank's authorisation page couldn't be opened. Please try again — we'll request a fresh link." with Get a new link. |
| Mandate not required for one-time order (400) | 400 | AutoPay authorise screen shows "We couldn't start AutoPay. Please try again." |
| Order not found for user (404) | 404 | AutoPay authorise screen shows "We couldn't start AutoPay with the linked bank. Return to the SIP and check the bank account before retrying." |
| No bank on the order (404) | 404 | AutoPay authorise screen shows "We couldn't start AutoPay with the linked bank. Return to the SIP and check the bank account before retrying." |
| Bank account not found for user (400) | 400 | AutoPay authorise screen shows "We couldn't start AutoPay. Please try again." |
| BANK_ACCOUNT_NOT_VERIFIED, still verifying (400) | 400 | AutoPay authorise shows "We are still verifying this bank account with your bank. This usually takes under a minute, please try again shortly." |
| BANK_ACCOUNT_NOT_VERIFIED, NAME_MATCH_FAILED (400) | 400 | AutoPay authorise shows "We could not confirm this bank account is in your name. Please add a bank account that is in your own name, or ask your bank to update the name on this account." |
| BANK_ACCOUNT_NOT_VERIFIED, BANK_REJECTED (400) | 400 | AutoPay authorise shows "Your bank did not confirm this account. Please check the account details or add a different bank account." |
| BANK_ACCOUNT_NOT_VERIFIED, ATTEMPTS_EXCEEDED (400) | 400 | AutoPay authorise shows "This bank account has been checked too many times and can no longer be verified. Please add a different bank account." |
| Partner bank old id missing (404) | 404 | AutoPay authorise screen shows "We couldn't start AutoPay with the linked bank. Return to the SIP and check the bank account before retrying." |
| Mandate already approved (409) | 409 | AutoPay authorise shows "AutoPay is already in progress for this SIP. Continue the existing bank authorisation." |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### AutoPay mandate status — `GET /api/v1/wealth/investment-order/:id/mandate/status`

| Response | HTTP | What the app should do |
|---|---|---|
| No mandate yet (404) | 404 | AutoPay screen is idle with the Set up AutoPay CTA; SIP details shows "Approve auto-debit". |
| Mandate CREATED (200) | 200 | AutoPay screen waits ("Waiting for bank approval") and polls every 4 s; it shows the stalled state after 10 minutes. |
| Mandate SUBMITTED (200) | 200 | AutoPay screen waits ("Waiting for bank approval") and polls every 4 s; it shows the stalled state after 10 minutes. |
| Mandate APPROVED (200) | 200 | App replaces to the AutoPay success screen, which routes to readiness or compliance; the timeline shows "AutoPay confirmed: NA" (no createdAt). |
| Mandate REJECTED with failureReason (200) | 200 | If pending was seen in this visit the app opens AutoPay failed showing the reason; if the order is gone (details 404) it goes to order-failed instead. |
| Mandate REJECTED, failureReason null (200) | 200 | Same failed path as REJECTED, with no specific reason on the AutoPay failed screen. |
| Mandate CANCELLED (200) | 200 | Same failed path as REJECTED ("AutoPay was not approved" / Retry AutoPay); a live SIP shows as cancelled by the bank. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

### Portfolio & withdrawals

#### Portfolio summary — `GET /api/v1/wealth/portfolio/summary`

| Response | HTTP | What the app should do |
|---|---|---|
| New user, nothing invested | 200 | Invest tab shows ₹0.00 total value with no strips (or the All set card when a collecting SIP has a next debit date) and withdraw shows ₹0 available. |
| First SIP payment getting invested | 200 | Total value and invested both ₹500.00 with +₹0.00 returns, plus the strip “₹500.00 of this is still getting invested · 1 payment · first one invested by 14 Oct”. |
| SIP and one-time payment getting invested | 200 | Strip reads “₹5,500 of this is still getting invested · 2 payments · first one invested by 14 Oct” and its drawer lists a daily SIP and a one-time payment. |
| Invested portfolio in profit | 200 | Total value ₹10,850 against ₹10,000 invested with +₹850.25 returns in the positive tone; the SIP list overview tone is up. |
| In profit with a payment getting invested | 200 | Total value ₹11,350 and invested ₹10,500 with +₹850.25 returns, plus the “₹500.00 of this is still getting invested · 1 payment · first one invested by 14 Oct” strip. |
| Invested portfolio in loss | 200 | Returns show -₹579.60 in the negative tone and the SIP list overview shows 5.80% with a down tone. |
| ELSS units still in lock-in | 200 | Total value ₹12,146 counts only redeemable ELSS units, so it is lower than the ₹14,090.25 that holdings report for the same funds. |
| Failed one-time payment awaiting refund | 200 | Looks the same as the profit state: refundPendingAmount and refundPendingPayments are parsed but not shown anywhere. |
| Withdrawal waiting for next trading day | 200 | Home shows the strip “₹2,000 withdrawal requested · Goes to the fund house on 13 Oct 2026”. |
| Withdrawal placed today | 200 | Home shows the strip “₹1,500 withdrawal in progress · Expected by 15 Oct 2026”. |
| Withdrawal with the fund house | 200 | Home shows the strip “₹1,500 withdrawal in progress · Expected by 14 Oct 2026”. |
| Withdrawal past its usual payout day | 200 | Strip reads “₹3,000 withdrawal in progress · Expected by 13 Oct 2026”, using the latest date because isLate is true. |
| Withdrawal past its latest payout day | 200 | Strip reads “₹2,500 withdrawal delayed · Taking longer than expected” because latestBy (9 Oct) has passed. |
| Withdrawal paid out | 200 | Strip reads “Withdrawal paid out · ₹1,500 requested · Paid out to your bank” and total value drops to ₹9,350. |
| Withdrawal partly paid out | 200 | Strip reads “Withdrawal partly paid out · ₹1,500 requested · Part of it was not paid out”. |
| Withdrawal not accepted | 200 | Strip reads “₹1,500 withdrawal not accepted · Nothing was sold” and total value is unchanged. |
| Withdrawal reversed | 200 | Strip reads “₹1,500 withdrawal reversed” with no subtitle. |
| Three withdrawals in progress | 200 | Open withdrawals collapse into one strip “₹5,000 withdrawal in progress · View withdrawal orders”. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Holdings by fund — `GET /api/v1/wealth/holdings`

| Response | HTTP | What the app should do |
|---|---|---|
| No investment account yet | 200 | SIP detail screen finds no holding row and relies on the order’s own invested and current values. |
| Money getting invested, no units yet | 200 | No holding rows yet, so the SIP detail screen keeps the order values that include the ₹500 still getting invested. |
| One fund with units | 200 | Smart Basket SIP detail can fall back to ₹10,000 invested and ₹10,850.25 current when the order itself has no invested value. |
| Two funds, one with other holdings merged | 200 | Each SIP detail screen finds its own ISIN row; the liquid fund row merges its SIP folio with the other-holdings folio. |
| ELSS units in lock-in included | 200 | Tax Saver row shows the full ₹3,240 including locked-in units, more than the ₹1,296 the withdraw flow offers. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Transaction history — `GET /api/v1/wealth/transactions`

| Response | HTTP | What the app should do |
|---|---|---|
| No transactions | 200 | History shows its empty state with the start-SIP prompt; the same body comes back when history cannot be loaded. |
| Every row status in one page | 200 | History lists 15 October rows with every chip: Scheduled (SIP and one-time), Payment received, Invested, Processing, Failed with reason, Cancelled, Reversed and Processed withdrawals. |
| First page of a long history | 200 | History renders 100 invested rows and requests page=2 because meta.hasMore is true. |
| Last page of a long history | 200 | Page 2 adds the last 4 rows and History stops paging because meta.hasMore is false. |
| October month card | 200 | The October month card loads all 15 rows from ?month=2026-10 in one page (meta.month is echoed). |
| September month card, first page | 200 | The September month card shows 20 of its 21 rows and fetches page 2 for the rest. |
| Bad month parameter | 400 | The month card shows “Couldn’t load this month’s transactions.” with Try again. |
| Page below 1 | 422 | History shows “Could not load transactions” with Retry, or “Couldn’t load older transactions.” when paging. |
| Page size above 100 | 422 | History shows “Could not load transactions” with Retry, or “Couldn’t load older transactions.” when paging. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Transaction detail — `GET /api/v1/wealth/transactions/:transactionId`

| Response | HTTP | What the app should do |
|---|---|---|
| SIP installment due today | 200 | Scheduled chip, headline “We’re collecting ₹2,000 today” and an “Awaiting confirmation from your bank” first step. |
| One-time payment awaiting approval | 200 | Scheduled chip, headline “Complete your ₹5,000 payment” and a first step asking to approve the request in the bank app. |
| SIP payment received | 200 | Payment received chip, headline “Received ₹500”, first step done and “Your ₹500 is getting invested” pending by 13 Oct. |
| SIP installment invested | 200 | Invested chip, all three steps done, and details show 20.851 units, NAV 23.9789 dated 06 Oct 2026 and folio 91234567/01. |
| SIP failed, not enough bank balance | 200 | Failed chip, headline “Not enough balance in your bank”, failed first step and a What to do next card about keeping enough balance. |
| SIP failed with an unknown bank reason | 200 | Failed chip with the generic headline “We couldn’t collect the money — your bank didn’t complete the payment” and “Try again in a little while, or talk to us.” |
| One-time payment debited, order failed | 200 | Failed chip, headline “The fund house did not receive the payment” and a What to do next card saying the debit will be refunded. |
| One-time payment being refunded | 200 | Failed chip, headline “We’re returning your ₹2,000” and a card saying the money reaches the bank in 3–5 working days. |
| One-time payment cancelled | 200 | Cancelled chip with every step skipped; core-server still sends the headline “Complete your ₹1,000 payment”. |
| SIP installment reversed | 200 | Reversed red chip with steps 2 and 3 skipped; core-server sends the headline “We’re collecting ₹500 today” for reversed installments. |
| Purchase not found | 404 | Detail shows “Transaction unavailable · This transaction is no longer available on your account.” with no Retry. |
| Purchase lookup without investment account | 404 | Detail shows “Transaction unavailable” with no Retry. |
| Withdrawal waiting for next trading day | 200 | Status “Withdrawal requested · Awaiting fund house” with “Goes to the fund house on” 13 Oct and usual payout by 16 Oct 2026. |
| Withdrawal placed today | 200 | Status “Withdrawal placed · Sent to the fund house” (Today on 12 Oct) with usual payout by 15 Oct 2026. |
| Withdrawal with the fund house | 200 | Status “Withdrawal in progress · Processing”, the processing step is current and payout is expected by 14 Oct 2026. |
| Withdrawal on its usual payout day | 200 | Withdrawal in progress with five timeline steps; the credited step is current because 12 Oct is the usual payout day. |
| Withdrawal past usual payout day | 200 | Badge “Taking longer than usual”, payout row “Payout expected by 13 Oct 2026” and the latest-expected step current. |
| Withdrawal past latest payout day | 200 | Badge “Taking longer than usual” with “Payout expected by 9 Oct 2026”, a date that has already passed. |
| Withdrawal paid out | 200 | Status “Paid out to your bank · Paid out” with 61.067 units sold, sale NAV, ₹1,499.99 proceeds and the paid-out time. |
| Withdrawal paid after usual day | 200 | Paid out screen whose last timeline step is “Credited to your account” in the latest-expected slot. |
| Withdrawal partly paid out | 200 | Status “Partly paid out · Some folios were not paid out” with two folio cards: ₹1,000 paid out and ₹500 not accepted. |
| Not accepted, folio balance too low | 200 | Status “Fund house didn't accept it · Nothing was sold” with “Not enough balance in your folio to withdraw” and “Check your holdings and withdraw a smaller amount.” |
| Not accepted, units in lock-in | 200 | Not-accepted screen with “These units are still under lock-in” and “Withdraw after the lock-in period ends.” |
| Not accepted, other fund house reason | 200 | Not-accepted screen with the fallback copy saying nothing was sold, the amount is back in Total value and they can try again. |
| Withdrawal reversed | 200 | Status “Withdrawal reversed · Needs your attention” with the credited step marked failed. |
| Withdrawal from Other holdings | 200 | Withdrawal placed from Other holdings; the To row shows “Registered payout bank” because no bank is linked. |
| Older redemption without withdrawal id | 200 | Paid-out withdrawal from Other holdings with withdrawalId null and no bank shown. |
| Withdrawal not found or awaiting OTP | 404 | Detail shows “Transaction unavailable” with no Retry; an unverified withdrawal returns this too. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Withdrawable folios — `GET /api/v1/wealth/folios`

| Response | HTTP | What the app should do |
|---|---|---|
| Nothing to withdraw | 200 | Withdraw overview shows ₹0 available and the start-SIP empty state (or the investments still getting invested as non-selectable sources). |
| One folio in one SIP | 200 | Withdraw overview shows ₹10,850.25 available from one source labelled “₹500 daily SIP · Emergency fund”. |
| Two folios in the same SIP | 200 | One source with ₹11,370.25 available; amounts above ₹10,850.25 are split across both folios, largest first. |
| Two SIPs and other holdings | 200 | Three sources (daily SIP, monthly SIP and Other holdings) totalling ₹18,175.65 available to withdraw. |
| Only other holdings | 200 | One “Other holdings” source with ₹1,200 available; the preview is then requested without investmentOrderId. |
| ELSS with lock-in units | 200 | The ELSS source offers only ₹1,296 of redeemable units next to the ₹10,850.25 Smart Basket source. |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Withdrawal preview — `GET /api/v1/wealth/withdrawals/preview`

| Response | HTTP | What the app should do |
|---|---|---|
| Sells at today’s price | 200 | Confirm screen shows Sold at “Today's price”, usually paid out by 15 Oct 2026, latest 19 Oct 2026 and Credited to Sample Bank xxxx4321. |
| After 3 pm, sells next trading day | 200 | Sold at “Price of 13 Oct 2026”, usually paid out by 16 Oct 2026 and latest 21 Oct 2026 (Dussehra skipped). |
| Placed on a weekend | 200 | Placed on Saturday 10 Oct: Sold at “Price of 12 Oct 2026”, usually paid out by 15 Oct 2026 and latest 19 Oct 2026. |
| No linked payout bank | 200 | Same dates as a same-day trade but no Credited to row (Other holdings or an order without a bank). |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Place withdrawal — `POST /api/v1/wealth/withdrawals`

| Response | HTTP | What the app should do |
|---|---|---|
| Withdrawal created, OTP sent | 200 | Confirm screen stores the withdrawal and request ids and opens the OTP screen. |
| Validation error on folio amount | 422 | Confirm screen shows “Couldn't start this withdrawal. Please try again.” |
| No mobile number on profile | 400 | Confirm screen shows “Couldn't start this withdrawal. Please try again.” |
| Investment order not found | 404 | Confirm screen shows “Couldn't start this withdrawal. Please try again.” |
| Same folio sent twice | 400 | Confirm screen shows “Couldn't start this withdrawal. Please try again.” |
| No FP account to read holdings | 404 | Confirm screen shows “Couldn't start this withdrawal. Please try again.” |
| Folio does not belong to this investment | 400 | Shows “The amount you can withdraw just changed. Check it and try again.” and refetches folios. |
| Amount above live withdrawable | 400 | Shows “The amount you can withdraw just changed. Check it and try again.” and refetches folios. |
| Folios from two funds | 400 | Shows “A withdrawal can come from one fund only. Try a smaller amount.” |
| Fund missing for folio ISIN | 404 | Confirm screen shows “Couldn't start this withdrawal. Please try again.” |
| No FP investment account | 404 | Confirm screen shows “Couldn't start this withdrawal. Please try again.” (an invisible unverified withdrawal is left behind). |
| Too many OTPs requested | 400 | Shows “We couldn't confirm this withdrawal. Please wait 10 minutes before trying again.” |
| OTP SMS could not be sent | 400 | Shows “We couldn't confirm this withdrawal. Please wait 10 minutes before trying again.” |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Resend withdrawal OTP — `POST /api/v1/wealth/withdrawals/:withdrawalId/otp`

| Response | HTTP | What the app should do |
|---|---|---|
| New OTP sent | 200 | OTP screen stores the new requestId, clears the code, resets attempts and restarts the resend timer. |
| Withdrawal not found | 404 | OTP screen shows “Couldn't resend the code. Please try again.” |
| Withdrawal already verified | 409 | OTP screen opens the withdrawal status screen instead of resending. |
| No mobile number on profile | 400 | OTP screen shows “Couldn't resend the code. Please try again.” |
| Too many OTPs requested | 400 | OTP screen shows “Too many requests. Please wait a moment and try again.” |
| OTP SMS could not be sent | 400 | OTP screen shows “Could not send the code. Please try again.” |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

#### Verify withdrawal OTP — `POST /api/v1/wealth/withdrawals/:withdrawalId/verify`

| Response | HTTP | What the app should do |
|---|---|---|
| Verified, sells today | 200 | App caches this detail, refreshes money data and opens WDR10000001 showing “Withdrawal placed · Sent to the fund house”. |
| Verified, sells next trading day | 200 | App opens WDR10000001 showing “Withdrawal requested · Awaiting fund house” for 13 Oct. |
| Withdrawal not found | 404 | OTP screen shows “Couldn't verify this code. Please try again.” and clears the code. |
| Withdrawal already verified | 409 | OTP screen opens the withdrawal status screen as if the code had just been accepted. |
| Email or mobile missing on profile | 400 | OTP screen shows “Couldn't verify this code. Please try again.” |
| Request id is not a withdrawal OTP | 400 | OTP screen shows “Couldn't verify this code. Please try again.” |
| Wrong code | 400 | OTP screen shows “Incorrect code: Double-check the SMS and re-enter.” and counts one failed attempt. |
| Code already used | 400 | OTP screen shows “This code was already used. Request a fresh one.” and locks the input. |
| Too many wrong codes | 400 | OTP screen shows “Too many wrong tries. Request a new code.” and locks the input. |
| Code expired or replaced by resend | 400 | OTP screen shows “Code expired. Tap resend below to get a fresh one.” and locks the input. |
| Request id is not a UUID | 422 | OTP screen shows “Couldn't verify this code. Please try again.” |
| Server error (500) | 500 | The screen shows its generic error or retry state. |
| Too many requests (429, Retry-After 30) | 429 | The app waits for the Retry-After period and shows its "too many requests" copy where it has one. |
| No response (timeout after 30 s) | none | The request hangs; after the app timeout (30 s) it shows its timeout or offline state. |
| Connection dropped (network error) | none | The app treats it as offline / network unavailable. |
| Not logged in (401) | 401 | The app logs out and shows the login drawer (background calls like device reports just drop). |
| Session expired or logged in elsewhere (401) | 401 | The app logs out and shows the login drawer. |

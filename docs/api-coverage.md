# API coverage

What the V2 app calls on `core-server`, what the real backend returns, and how the mock covers it.

- **Sources:**
  - App: `v2-mobile-app` `origin/main` at `7c7b45a3`, plus the live branch `feat/cybrilla-lookups`.
  - Backend: `core-server` `main` at `ade2196`.
- **How it was traced:** every row was traced from the app's service function through the controller, guards, DTO, service and serializer to the final HTTP response.
- **Detailed notes:** full request/response notes per endpoint (example bodies, every error, the screen each value drives) were produced during discovery. The behaviour is encoded in `src/` and asserted in `tests/`.
- **API scenarios:** every mocked API also has a catalogue of forced responses (848 in total) that QA can pick in the dashboard. The count per API is in [API scenarios per endpoint](#api-scenarios-per-endpoint); the full list is in [scenarios.md](scenarios.md).

## Rules that apply to every route

| Topic | core-server behaviour, reproduced by the mock |
|---|---|
| Paths | `/api/v1/...`. Consents are unversioned (`/api/consents`). |
| Methods | GET and POST only. Anything else gets 405 `{statusCode, error:"Method Not Allowed", message}` |
| Request bodies | The app sends `{encryptedKey, iv, encrypted}` (RSA-OAEP + AES-CBC). Plain JSON is also accepted. A bad envelope gets 400 `{"message":"Invalid hybrid encrypted request body"}` |
| Validation | 422 `{"status":422,"errors":{"field":"message"}}` |
| Exceptions | String: `{message, error:"<Reason>", statusCode}`. Object: sent as-is with no `statusCode` (OTP, PAN and bank-not-verified errors). Unhandled: 500 `{"statusCode":500,"message":"Internal server error"}` |
| Unknown route | 404 `{"message":"Cannot GET <url>","error":"Not Found","statusCode":404}`. The mock adds a `mock` hint field and never forwards. |
| Status codes | Wealth POSTs return 200. `pan/verify`, `leads` and bank create/edit return 201. |
| Auth | The bearer JWT is never verified by the mock. 401 bodies come only from the dashboard auth-failure switch or a forced API scenario. |
| Key order | Error bodies are `{message, error, statusCode}` in that order (NestJS 11). Bank `verification` objects list `reasons` before `message`; the UPI-fetch `bankAccount` object lists `message` first. The catalogue follows these orders. |
| ETag | Express ETag/304 is on, as in core-server (Nest on Express) |

## Legend

- **Mock:**
  - **Full**: same contract and stateful behaviour.
  - **Limited**: works, but part of the real behaviour cannot be reproduced locally; see the note.
  - **Not mocked**: falls through to the 404 above.
- **Evidence:**
  - **Code**: traced in core-server and app source.
  - **Test**: covered by `tests/`.
  - **E2E**: exercised by the real app (Expo web build) against the mock.

## Authentication and user (17 endpoints)

| Method | Path | App usage | Backend | Request → success | Errors reproduced | State change | Mock | Evidence |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/auth/otp/request | Mobile and email OTP (`useRequestOtp`) | auth.controller.ts:44 | `{channel, identifier, referralCode?, appHash?}` → 200 `{requestId, success:true, error:null}` | 422 channel; **200** `success:false` for an invalid mobile, rate limit (5 per 10 min) or delivery failure | Issues an OTP; a resend expires the old one | Full | Code, Test, E2E |
| POST | /api/v1/auth/otp/verify | OTP screens (`useVerifyOtp`) | auth.controller.ts:55 | `{requestId, otpCode, identifier, channel, generateAuth}` → 200 `{refreshToken, token, tokenExpires, user, loggedInAt}`, or `{user}` when `generateAuth:false` | 400 `INVALID_OTP`, `OTP_EXPIRED`, `OTP_ALREADY_USED`, `OTP_MAX_ATTEMPTS_EXCEEDED`; 422 | Mobile or email marked verified | Full | Code, Test, E2E |
| POST | /api/v1/auth/email/google/verify | "Continue with Google" | auth.controller.ts:88 | `{idToken}` → `{success, email, alreadyVerified}` | 422 `INVALID_GOOGLE_TOKEN` / `GOOGLE_EMAIL_MISMATCH` / `EMAIL_ALREADY_IN_USE`; 503 | Email verified | Limited: the token is decoded, not verified, and the outcome comes from the dashboard. The native Google sheet still needs real Google. | Code |
| POST | /api/v1/auth/logout | Profile, log out | auth.controller.ts:110 | → 200 `{"message":"Logged out"}` | — | none | Full | Code |
| GET | /api/v1/users/:id | Everywhere, onboarding gate, magic link | users.controller.ts:76 | → full User (mobile/PAN masked, no `createdAt`/`updatedAt`) | 401 switch | — | Full | Code, Test, E2E |
| POST | /api/v1/users/:id | PAN name/DOB, email, wealth details | users.controller.ts:128 | UpdateUserDto subset → User | 422 per field | Profile fields, status inference | Full | Code, Test, E2E |
| POST | /api/v1/users/devices | Support device report | none (shadowed by `POST /users/:id`) | → 200 User, nothing stored | — | none | Full | Code, Test |
| POST | /api/v1/users/device | Ad attribution (prod builds only) | users.controller.ts:108 | `{platform,…}` → `{success:true}` | 422 platform | none | Full | Code |
| GET | /api/v1/users/device/conversion-value | SKAN (iOS prod only) | users.controller.ts:91 | → `{fineValue, coarseValue}` from orders | 422 | — | Full | Code |
| POST | /api/v1/users/pan/details | PAN lookup | users.controller.ts:148 | `{panNumber}` → `{fullName, dateOfBirth}` | 400 `identity_required`, `PAN_ALREADY_IN_USE`, `attempts_exhausted`, already verified; 422 | Pending PAN stored | Full | Code |
| POST | /api/v1/users/pan/verify | PAN verify | users.controller.ts:161 | `{panNumber?}` → **201** `{success:true}` | 400 `name_mismatch`, `dob_mismatch`, `pan_invalid`, `aadhaar_not_linked`, `upstream_error`, `PAN_ALREADY_IN_USE`, under 18 | PAN verified, investor profile created | Full | Code, Test |
| GET | /api/v1/users/:userId/bank-accounts | Bank select, gate, profile | users.controller.ts:244 | → `[BankAccount]`, newest first, number masked to the last 5 digits | — | — | Full | Code, Test, E2E |
| POST | /api/v1/users/:userId/bank-accounts | Manual bank add | users.controller.ts:280 | → **201** BankAccount (PENDING) | 400 duplicate number; 422 | Background verification starts | Full | Code, Test |
| POST | /api/v1/users/bank-accounts/:id | Bank edit | users.controller.ts:294 | → **201** BankAccount | 404; 400 already verified or duplicate; 404 IFSC | Re-verification | Full | Code |
| GET | /api/v1/users/bank-accounts/:id/verification-status | Polled every 15 s | users.controller.ts:221 | → `{bankAccountId, status, remarks, updatedAt}` | 404 | — | Full | Code, Test, E2E |
| POST | /api/v1/bank/verification/initiate | "Link bank using UPI" | bank.controller.ts:39 | → `{transactionId, status:"CREATED", verificationLink, expiresAt}` | (503 when disabled is not mocked) | Creates a UPI fetch attempt | Full (link opens the mock flow page) | Code, Test, E2E |
| GET | /api/v1/bank/verification/status | Polled every 3 s | bank.controller.ts:52 | → `{transactionId, status, bankAccount}`. `bankAccountId` is null while the account is being saved | 404 | Creates the account after success | Full | Code, Test, E2E |

## Leads, lookup, referrals, FAQ (5) and live-branch extras (2)

| Method | Path | App usage | Backend | Success | Errors | Mock | Evidence |
|---|---|---|---|---|---|---|---|
| POST | /api/v1/leads | At "Send OTP" | leads.controller.ts:52 | **201** Lead | — | Full | Code, E2E |
| POST | /api/v1/leads/install-referrer | Attribution outbox | leads.controller.ts:41 | 200 LeadUtm | 422 platform | Full | Code, E2E |
| GET | /api/v1/lookup/ifsc | Manual bank add | lookup.controller.ts:40 | `{bankName, branchName, micrCode}` | 404 `{statusCode, message:"Unable to find IFSC details"}` | Limited: 14 bank prefixes, branch is `MOCK BRANCH` | Code, Test |
| GET | /api/v1/referrals/referrer | Referral code field | referrals.controller.ts:51 | `{referrerName, valid}`. `FRIEND` and the user's own code are valid | 400 `INVALID_REFERRAL_CODE` | Full | Code, Test, E2E |
| GET | /api/v1/faqs?set= | Every FAQ sheet | faq.controller.ts:22 | `{faqs:[…]}` | 400 for an unknown set | Limited: placeholder text (real FAQs live in the DB) | Code, Test, E2E |
| POST | /api/consents | Live branch only, after mobile OTP | consents.controller.ts:110 | `{success:true, message}` | 422 | Full | Code, E2E |
| GET | /api/v1/users/pan/pending | Live branch only | **Not on core-server main** | 404, as core-server main returns | — | Full (faithful 404) | Code, E2E |

## Wealth onboarding (8)

| Method | Path | App usage | Backend | Success | Errors | State change | Mock | Evidence |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/wealth/pre-verification | Readiness gate | wealth.controller.ts:148 | `{success, panVerified, pan, name, dob, bank, error?}` (HTTP 200 even for rejections) | 400 no PAN; 422 | Investor account ready | Full (outcome from dashboard) | Code, E2E |
| GET | /api/v1/wealth/kyc/evaluation | KYC gate | wealth.controller.ts:170 | `{kycNeeded}` | 404 Pan number not found | — | Full | Code, Test, E2E |
| GET | /api/v1/wealth/additional-details/evaluation | Details screens, gate | wealth.controller.ts:180 | `{complete, missingFields}` | 404 | — | Full | Code, Test, E2E |
| POST | /api/v1/wealth/kyc/initiation | DigiLocker screen | wealth.controller.ts:163 | KYC snapshot `{alreadyDone, kycVerified, nextStep, completedSteps, redirectUrl, missingFields, errorCode, message}` | `MISSING_REQUIRED_FIELDS`, `KYC_FAILED`, `KYC_INELIGIBLE` | Starts the KYC form | Limited: `redirectUrl` is http, so the app polls instead of opening its WebView | Code, Test, E2E |
| GET | /api/v1/wealth/kyc/status | Polled every 4 s and 20 s | wealth.controller.ts:237 | Same snapshot. Signature → DigiLocker → e-sign → submitted/verified | as above | Timer-driven stages | Limited (as above) | Code, Test, E2E |
| POST | /api/v1/wealth/kyc/signature | Signature screen | wealth.controller.ts:244 | `{message:"Signature uploaded successfully"}` | 400 image checks; 404 no form; 422 | Moves to DigiLocker | Full | Code, Test, E2E |
| GET | /api/v1/wealth/nominees | Profile → Nominee | wealth.controller.ts:533 | `[Nominee]` | — | — | Full | Code |
| POST | /api/v1/wealth/nominees | Save nominees | wealth.controller.ts:540 | Saved list (changed nominees get new ids) | 400 share/age/duplicate/new-field rules; 404 no investment account; 422 nested | Replaces the list | Full | Code |

## Investing: funds, orders, consent, mandate, payment (15)

| Method | Path | App usage | Backend | Success | Errors | State change | Mock | Evidence |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/wealth/funds | Create, home, details | wealth.controller.ts:191 | Array of funds with `investmentLimits` and `allocation` | 400 isin/forceSync | — | Full (3 synthetic funds) | Code, Test, E2E |
| GET | /api/v1/wealth/funds/:isin/details | Fact sheet | wealth.controller.ts:222 | Curated sheet + `nav`/`navDate` | 404 `{"error":"FUND_NOT_FOUND"}` (the liquid fund has none on purpose) | — | Full | Code, Test, E2E |
| POST | /api/v1/wealth/investment-order | Create, edit, link bank, goal | wealth.controller.ts:335 | `{investmentOrderId, amount, frequency, systematic, startDate, bankId, goal, goalTargetDate, goalTargetAmount, resumedFromInvestmentOrderId}`. `amount` is the string `"2500.00"` when unchanged. | All create/update 400 messages, `BANK_ACCOUNT_NOT_VERIFIED` object, 404, 422 | `amount_selected` → `bank_linked` | Full | Code, Test, E2E |
| GET | /api/v1/wealth/investment-order | Home, withdraw, gate | wealth.controller.ts:493 | `{data, total, other, totalWithdrawableAmount}` | — | — | Full | Code, Test, E2E |
| GET | /api/v1/wealth/investment-order/cancellation-reasons | Cancel reasons | wealth.controller.ts:501 | Static reasons | — | — | Full | Code, Test |
| GET | /api/v1/wealth/investment-order/:id | Polling for every order screen | wealth.controller.ts:512 | Details with `sipId`, `orderState`, `pendingInvestments` | 404 (also for discarded orders) | Placement applied on read | Full | Code, Test, E2E |
| POST | …/:id/consent/otp-trigger | Consent screen | wealth.controller.ts:412 | `{success, requestId}` | 400 not awaiting / already verified / rate limit; 404; 422 | → `consent_pending` | Full | Code, Test, E2E |
| POST | …/:id/consent/verify | Consent OTP | wealth.controller.ts:427 | `{success:true}` | OTP errors; 400; 404; 422 | → `consent_verified`, then placement after the delay (`awaiting_kyc_approval`, `order_placed`, `payment_pending` or `order_failed`) | Full | Code, Test, E2E |
| GET | …/:id/mandate/url | AutoPay authorize | wealth.controller.ts:346 | `{url}` | 400 lumpsum / bank not verified; 404 bank or profile; 409 already approved | Mandate CREATED, order `mandate_pending` | Limited: http URL, so the app uses its system-browser path | Code, Test, E2E |
| GET | …/:id/mandate/status | Polled every 4 s | wealth.controller.ts:363 | `{status, failureReason}` (no `createdAt`, as in core-server) | 404 mandate not found | — | Full | Code, Test, E2E |
| GET | …/:id/payment-url | Lumpsum payment | wealth.controller.ts:442 | `{checkoutUrl}` (reused for 15 min, new after a failure) | Exact 400/404 messages the app matches | Payment PENDING | Limited: http URL, system-browser path | Code, Test, E2E |
| GET | …/:id/payment-status | Polled 4 s / 20 s | wealth.controller.ts:480 | `{status}` | 404 No Payment exist / order missing | — | Full | Code, Test, E2E |
| POST | …/:id/cancel | Stop SIP | wealth.controller.ts:726 | `{success, message}` | 400 lumpsum/status; 404; 422 | → `order_cancelled` (source user) | Full | Code |
| POST | …/:id/rating | Rating drawer | wealth.controller.ts:765 | `{investmentOrderId, rating, ratingComment, ratedAt}` | 400 already rated; 404; 422 | Rating saved | Full | Code |
| POST | …/:id/discard | "Cancel setup" | wealth.controller.ts:747 | `{success, message}` | 400 not pending; 404 | Order soft-deleted | Full | Code |

## Portfolio, transactions, withdrawals (10)

| Method | Path | App usage | Backend | Success | Errors | State change | Mock | Evidence |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/wealth/portfolio/summary | Home, borrow tab, withdraw | wealth.controller.ts:705 | 12 keys incl. `pendingInvestments`, `withdrawals` | — | — | Full | Code, Test, E2E |
| GET | /api/v1/wealth/holdings | SIP detail | wealth.controller.ts:715 | `{holdings, totals, pendingInvestmentAmount}` | — | — | Full | Code, Test |
| GET | /api/v1/wealth/transactions | History, month cards | wealth.controller.ts:554 | `{data, total, meta{page,pageSize,totalPages,hasMore,months[,month]}}` | 400 month; 422 page/pageSize | — | Full | Code, Test, E2E |
| GET | /api/v1/wealth/transactions/:id | Detail, withdrawal drawer | wealth.controller.ts:572 | `mfp_` purchase detail or `WDR` withdrawal detail with timeline | 404 Transaction not found | — | Full | Code, Test, E2E |
| GET | /api/v1/wealth/investment-order/:id/transactions | SIP confirm summary | **Not on core-server** | 404, which the app expects | — | — | Full (faithful 404) | Code, Test |
| GET | /api/v1/wealth/folios | Withdraw sources | wealth.controller.ts:624 | `{folios}` (redeemable value only) | — | — | Full | Code, Test, E2E |
| GET | /api/v1/wealth/withdrawals/preview | Withdraw amount/confirm | wealth.controller.ts:635 | `{payoutBank, tradeDate, tradesToday, usuallyPaidOutBy, latestBy}` (NSE holidays and the 15:00 cut-off) | — | — | Full | Code, Test, E2E |
| POST | /api/v1/wealth/withdrawals | Place | wealth.controller.ts:652 | `{withdrawalId, requestId}` | 400 "can't be withdrawn", "has ₹X to withdraw", one fund, duplicate folio; 404; 422 nested | Withdrawal created (invisible until verified) | Full | Code, Test, E2E |
| POST | /api/v1/wealth/withdrawals/:id/otp | Resend | wealth.controller.ts:667 | `{requestId}` | 404; 409 already placed | New OTP | Full | Code |
| POST | /api/v1/wealth/withdrawals/:id/verify | OTP | wealth.controller.ts:685 | Withdrawal detail (`placed` or `queued`) | OTP errors; 400 not a withdrawal OTP; 404; 409 | Units reduced, withdrawal visible | Full | Code, Test, E2E |

## API scenarios per endpoint

**Specific** counts the responses this endpoint itself can produce: each success variant that changes the UI, each business error with core-server's exact text, and each validation error. **Total** adds the standard responses (500, 429, timeout, dropped connection, and the two 401s on login-protected APIs).

**How the bodies were checked:**
- **Text and status:** messages and status codes come from core-server's controllers and services.
- **Validation errors:** produced by running core-server's own validation pipe against its DTOs.
- **Key order:** follows the order in which core-server builds each object.
- **Tests:** every one of the 848 is served once by `npm test` and compared with the catalogue.

| Area | Method | Path | Specific | Total |
|---|---|---|---|---|
| Auth & profile | POST | /api/v1/auth/otp/request | 5 | 9 |
| Auth & profile | POST | /api/v1/auth/otp/verify | 12 | 16 |
| Auth & profile | POST | /api/v1/auth/email/google/verify | 9 | 15 |
| Auth & profile | POST | /api/v1/auth/logout | 1 | 7 |
| Auth & profile | POST | /api/v1/users/device | 3 | 9 |
| Auth & profile | GET | /api/v1/users/device/conversion-value | 6 | 12 |
| Auth & profile | POST | /api/v1/users/pan/details | 12 | 18 |
| Auth & profile | POST | /api/v1/users/pan/verify | 19 | 25 |
| Auth & profile | GET | /api/v1/users/:id | 11 | 17 |
| Auth & profile | POST | /api/v1/users/:id | 15 | 21 |
| Leads & referrals | POST | /api/v1/leads | 3 | 7 |
| Leads & referrals | POST | /api/v1/leads/install-referrer | 9 | 13 |
| Leads & referrals | GET | /api/v1/referrals/referrer | 5 | 9 |
| Help & lookups | GET | /api/v1/faqs | 3 | 7 |
| Help & lookups | GET | /api/v1/lookup/ifsc | 4 | 10 |
| Consents | POST | /api/consents | 3 | 9 |
| Wealth onboarding | POST | /api/v1/wealth/pre-verification | 15 | 21 |
| Wealth onboarding | GET | /api/v1/wealth/kyc/evaluation | 3 | 9 |
| Wealth onboarding | GET | /api/v1/wealth/additional-details/evaluation | 11 | 17 |
| Wealth onboarding | POST | /api/v1/wealth/kyc/initiation | 23 | 29 |
| Wealth onboarding | GET | /api/v1/wealth/kyc/status | 20 | 26 |
| Wealth onboarding | POST | /api/v1/wealth/kyc/signature | 6 | 12 |
| Wealth onboarding | GET | /api/v1/wealth/nominees | 5 | 11 |
| Wealth onboarding | POST | /api/v1/wealth/nominees | 18 | 24 |
| Bank accounts | GET | /api/v1/users/:userId/bank-accounts | 10 | 16 |
| Bank accounts | POST | /api/v1/users/:userId/bank-accounts | 6 | 12 |
| Bank accounts | POST | /api/v1/users/bank-accounts/:bankAccountId | 8 | 14 |
| Bank accounts | GET | /api/v1/users/bank-accounts/:bankAccountId/verification-status | 9 | 15 |
| Bank accounts | POST | /api/v1/bank/verification/initiate | 3 | 9 |
| Bank accounts | GET | /api/v1/bank/verification/status | 10 | 16 |
| Investing | GET | /api/v1/wealth/funds | 8 | 14 |
| Investing | GET | /api/v1/wealth/funds/:isin/details | 7 | 13 |
| Investing | POST | /api/v1/wealth/investment-order | 37 | 43 |
| Investing | GET | /api/v1/wealth/investment-order | 7 | 13 |
| Investing | GET | /api/v1/wealth/investment-order/cancellation-reasons | 1 | 7 |
| Investing | GET | /api/v1/wealth/investment-order/:id | 27 | 33 |
| Investing | POST | /api/v1/wealth/investment-order/:id/cancel | 8 | 14 |
| Investing | POST | /api/v1/wealth/investment-order/:id/discard | 3 | 9 |
| Investing | POST | /api/v1/wealth/investment-order/:id/rating | 5 | 11 |
| Investing | POST | /api/v1/wealth/investment-order/:id/consent/otp-trigger | 7 | 13 |
| Investing | POST | /api/v1/wealth/investment-order/:id/consent/verify | 8 | 14 |
| Investing | GET | /api/v1/wealth/investment-order/:id/payment-url | 23 | 29 |
| Investing | GET | /api/v1/wealth/investment-order/:id/payment-status | 8 | 14 |
| Investing | GET | /api/v1/wealth/investment-order/:id/mandate/url | 13 | 19 |
| Investing | GET | /api/v1/wealth/investment-order/:id/mandate/status | 7 | 13 |
| Portfolio & withdrawals | GET | /api/v1/wealth/portfolio/summary | 18 | 24 |
| Portfolio & withdrawals | GET | /api/v1/wealth/holdings | 5 | 11 |
| Portfolio & withdrawals | GET | /api/v1/wealth/transactions | 9 | 15 |
| Portfolio & withdrawals | GET | /api/v1/wealth/transactions/:transactionId | 28 | 34 |
| Portfolio & withdrawals | GET | /api/v1/wealth/folios | 6 | 12 |
| Portfolio & withdrawals | GET | /api/v1/wealth/withdrawals/preview | 4 | 10 |
| Portfolio & withdrawals | POST | /api/v1/wealth/withdrawals | 13 | 19 |
| Portfolio & withdrawals | POST | /api/v1/wealth/withdrawals/:withdrawalId/otp | 6 | 12 |
| Portfolio & withdrawals | POST | /api/v1/wealth/withdrawals/:withdrawalId/verify | 11 | 17 |
| **Total** | | **54 APIs** | **536** | **848** |

The tables above list 57 rows but the catalogue has 54 APIs:
- `POST /users/devices` is answered by `POST /users/:id`, so its scenarios are under that API (including "No-op update").
- `GET /users/pan/pending` and `GET …/investment-order/:id/transactions` do not exist on core-server `main`. They always answer the standard 404, so there is nothing to force.

### Backend facts confirmed while building the catalogue

These come from reading core-server code, and some contradict the earlier discovery notes. The catalogue follows the code.
- **`BANK_ACCOUNT_NOT_VERIFIED`:** its `verification` object is the same one the bank APIs build (`describeBankAccountVerification`), so its status is uppercase (`PENDING`, `FAILED`). Pre-verification's `pan`/`name`/`dob`/`bank` statuses are lowercase.
- **Mandate URL without an investor profile:** the 404 thrown inside `createBankAccountOnce` is caught and rethrown as a plain `Error`, so core-server returns **500**. The catalogue covers this with the standard 500 entry.
- **Payment link:** the user lookup throws `User with ID USR… not found` (404), not `user not found`.
- **`users/pan/verify` with no PAN:** it uses the body PAN, then the pending PAN saved by `pan/details`, then the profile PAN. With none of these it returns 400 "PAN number is required to verify the account". The mock does the same.
- **Pre-verification failure `reason`:** core-server copies FP's `reason` as-is. In 7 days of prod logs (143 FP readiness results) FP sent `reason: null` for every PAN, name and DOB result, failures included; only `code` carries the cause (`mismatch`, `invalid`, `aadhaar_not_linked`). The mock sends `null` too. The only non-null reason is core-server's own "Pre-verification did not complete".
- **Bank account edit:** the 201 response still shows the account's previous verdict, because re-verification starts after the response is built.
- **Stored attribution JSON** (`jsonb`) comes back with keys sorted by length, then alphabetically.

## Not mocked: in the app code but unreachable from any V2 screen

No screen, hook or component reaches these on `origin/main`. They answer with the 404 above, which is also what core-server returns for most of them.

| Area | Count | Paths (summary) | Why |
|---|---|---|---|
| Loan against mutual funds | 27 | `/api/lamf/loan/*`, `/api/lamf/offer`, `/api/v1/lamf/{kyc,post-loan,transactions,serviceability}*`, `/api/v1/lender/users/*` | `app/lamf` is only a redirect. 20 of these paths don't exist on core-server either. |
| MF portfolio / pledge | 17 | `/api/v2/portfolio/*` (no v2 routes exist), `/api/v1/portfolio*`, `/api/v1/portfolio/pledge/*`, `/api/v1/lamf/eligibility*` | No consumers |
| Consents (main) | 3 | `GET /api/consents/:userId`, `/revoke`, `/:type/history` | No consumers |
| Users/leads/lookup | 6 | `users/populate-details`, `users/basic-details` (both shadowed by `POST /users/:id` anyway), `leads/:id`, `lookup/pincode`, `lookup/pan-from-mobile` | No consumers |

Backend routes that only partners call are not mocked, because the mock's flow pages update state directly:
- `POST /api/v1/wealth/payment/callback`
- `POST /api/v1/wealth/mandate/payment/callback`
- `GET /api/v1/wealth/kyc/{identity,esign}/callback`
- `POST /api/v1/decentro/rpd/callback`
- `POST /api/v1/fp/webhook/events`

## Not core-server

The app also talks to these, and the mock does not replace them:
- the `assets.blinkmoney.in` CDN (video manifest, images)
- Firebase (Remote Config, Analytics, Crashlytics, Messaging, App Check)
- PostHog, CleverTap and Meta (prod only)
- Google Sign-In
- Expo updates
- the app-store update check

Prod Remote Config has no `api_url_override`, so it cannot redirect a build away from the mock. This was checked on 2026-10-10.

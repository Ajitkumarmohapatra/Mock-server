# QA guide: partner mock

## 1. Start everything

1. Start the mock: double-click `start.command` (Mac) or `start.bat` (Windows). The dashboard opens at <http://localhost:8090/__mock/>.
2. In **core-server's** `.env` set the four lines from the README, then start core-server as usual (`npm run start:dev`).
3. Start the app: `npx expo start --dev-client --clear`, press `w` for web (<http://localhost:8081>).
4. On the dashboard header check the badge says **SAFE**. If it says UNSAFE, fix each red line; core-server could otherwise reach a real partner.

Use a test PAN like `ABCPE1234F` and any test name. Data you type goes to your local core-server and this mock only.

## 2. Quickest way: Scenarios

Open the **Scenarios** tab and press **Apply** on the journey you want to demonstrate (for example "PAN: name mismatch", "Lumpsum: payment fails", "SIP: AutoPay mandate rejected"). Each card says what to do in the app and what it should show, and lists exactly which partner answers it sets. Applying a scenario first resets every API and partner page to its default, so scenarios never mix. Then fine-tune anything in the APIs tab if needed.

Built-in scenarios cover PAN verification, KYC, bank account, SIP, lumpsum, withdrawal, onboarding, portfolio and partner outages. Use the search box to find one.

### Your own scenarios

- **+ New scenario**: give it a title and group, then add the APIs whose answer should change (pick the API and the response it gives on every call) and any mock partner page outcomes. Everything you leave out stays on its default. **Save and apply** saves and switches it on in one go.
- **Save current setup as a scenario**: set things up by hand in the APIs and Hosted pages tabs first, then press this to turn that setup into a scenario. Hand-written custom responses cannot be stored in a scenario and are left out (you are told which).
- **Edit / Duplicate / Delete** on any card. Editing a built-in scenario saves your copy in its place and shows an *Edited* tag; **Restore original** brings back the shipped version. Deleting a built-in only hides it; restore it from the list at the bottom of the tab. Deleting your own scenario is permanent.
- Your scenarios are saved in `data/scenarios.json` inside the mock folder (or in `MOCK_DATA_DIR` if set) and survive restarts and **Reset everything**. Copy that file to share scenarios with another tester.

PAN demos need a **new mobile number and a new PAN** each time: core-server caches Decentro answers per mobile and PAN, and keeps a verified PAN.

## 2b. Pick what the partner answers yourself

Open **APIs**, choose a flow on the left (Pre-verification, KYC forms, Mandates, Lumpsum purchase, Payments, SIP plans, Redemptions, ...), then an API.

| You want | Do this |
|---|---|
| Every call returns a given result | Pick the response type, **Use for every call** |
| Only the next call fails, then normal | **Use once** |
| Pending, pending, then success | **Add to sequence** three times (the last step repeats). Keep "per object" on so other orders are not affected |
| Only one order / payment / mandate behaves differently | **Pin** it to an object id (ids are listed under Resources) |
| Change any field, status code or header | **Edit**, change the JSON, **Save changes**. **Restore original** undoes it |
| A completely custom answer | Edit, then **Use this custom response for every call** or **Send once** |
| Slow partner / partner down | Network & timing: delay, timeout (no answer), drop connection, or rate limit 429 every N calls |

Each response type shows its evidence: **prod** (seen in production), **sandbox**, **docs**, **code** (only implied by core-server), **unverified**. Prefer prod and sandbox for realistic runs; the rest are for edge cases.

Templates: `{{res.amount}}` is the stored value, `{{now}}` the current time, and `"...": "{{res}}"` means "the stored object, with these fields changed". In the editor, **Expand to full JSON** lists every field of the response; replace any `"{{res.x}}"` with a value to change that field.

## 3. Partner pages (KYC, mandate, payment)

When the app opens DigiLocker, eSign, AutoPay mandate or payment, you see a **FAKE PARTNER PAGE** with a 5-second countdown and an outcome list. When it reaches zero (or you press **Finish now**) the mock:

1. updates the fake partner's record (for example payment FAILED with `insufficient_funds`),
2. sends core-server the same callback the real partner sends,
3. follows core-server's redirect back into the app,
4. if enabled, sends the follow-up webhooks (for example `payment.failed`; after a successful payment, `mf_purchase.successful` a few seconds later).

Set the default outcome, seconds and auto webhooks per page in the **Hosted pages** tab. Browser tip: allow pop-ups for `localhost:8081`; mandate and payment pages open in a new tab on web.

### Decentro (PAN details, mobile data pull, bank verification by Rs 1 UPI)

core-server calls Decentro and Razorpay IFSC on fixed https addresses, so they reach the mock only when core-server's `.env` also has `HTTPS_PROXY=http://localhost:8090` and `NO_PROXY=localhost,127.0.0.1`. Turn the features on with `DECENTRO_PAN_DETAILS_ENABLED=true`, `DECENTRO_PAN_PREFILL_ENABLED=true`, `DECENTRO_RPD_ENABLED=true`.

- Bank verification gives the app a link to a **FAKE PARTNER PAGE** "Rs 1 UPI payment". Its outcome (paid from savings / wallet, failed, expired) is what core-server's status poll and Decentro's callback report. The callback follows the page's auto-webhook setting, so switch it off to test polling only.
- core-server caches PAN-details and data-pull answers per PAN / mobile number. Use a new PAN or mobile to see a different response type.
- Choosing the `FAILED` status preset leaves the attempt pending until expiry: core-server checks for `FAILURE`. That is a real core-server bug the mock lets you reproduce.

## 4. Webhooks by hand

**Webhooks** tab: choose an event (for example `mf_purchase.failed`), choose the object, **Preview**, edit if needed, **Send**. By default the object in the webhook is also stored, so core-server's follow-up GET sees the same data. The delivery result shows core-server's response.

Events marked prod were seen in production. `kyc_form.*` events are documented but production only sends `kyc_request.*`.

## 5. Check what happened

- **Logs**: every partner call core-server made, which response type answered, and the request/response bodies. Red rows are calls the mock does not know (a 501): report them.
- **Resources**: every object the fake partner remembers (purchases, payments, mandates, KYC forms...). You can edit or delete them.
- Verify the app screen, core-server's API response, and core-server's database (`fp_*` tables, `investment_orders`).

## 6. Resetting

- **Reset this API** returns one API to its default.
- **Reset everything** clears all choices, edits, objects and logs in the mock. It does **not** touch core-server's database; reset that yourself if needed (use a separate QA database).

## 7. Things to know

- Cron jobs in core-server (2 AM mandate reconciliation, purchase ledger sweep, hourly KYC re-check) also call the mock.
- Other partners (Decentro, DSP, mfapi.in NAV) are not mocked yet and still go to their real services.
- core-server caches partner tokens for 25 minutes in `fp_tokens`. The dashboard warns when core-server sends a token the mock did not issue.

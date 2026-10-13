# BlinkMoney partner mock (Fintech Primitives, Cybrilla POA, Decentro, Razorpay IFSC)

A local fake of the partner APIs that BlinkMoney's **real** core-server calls. core-server, its database, its business logic and the app all run for real; only the partner answers are simulated, and QA chooses what they are.

```
App (Expo web / dev client) -> real core-server (localhost:8080) -> this mock (localhost:8090)
```

- 11 flows, 49 partner APIs, about 900 response types, each labelled with its evidence (prod data, FP sandbox, docs, core-server code). See `docs/api-inventory.md`.
- Never forwards anything to a real partner. Unknown routes get a local `501`.
- Hosted pages for DigiLocker, eSign, mandate authorization and payment checkout: shown for 5 seconds, then the mock sends the same callback the partner would and returns the browser to the app.
- Sends FP webhooks to core-server (automatically after a page outcome, or by hand from the dashboard).
- Everything is in memory. No database.

## Start

| Platform | How |
|---|---|
| macOS | Double-click `start.command` (first time: right-click, Open) |
| Windows | Double-click `start.bat` |
| Terminal | `npm install` once, then `npm start` |

Needs Node.js 22.18 or newer. The dashboard opens at <http://localhost:8090/__mock/>.

## Point core-server at the mock

Edit **core-server's** `.env` only (no core-server code changes), then restart core-server:

```bash
FP_BASE_URL=http://localhost:8090
FP_PRE_VER_BASE_URL=http://localhost:8090
BACKEND_DOMAIN=http://localhost
FRONTEND_DOMAIN=http://localhost:8081
HTTPS_PROXY=http://localhost:8090
NO_PROXY=localhost,127.0.0.1
```

core-server hardcodes Decentro (`https://in.decentro.tech`, `https://api.decentro.tech`) and Razorpay IFSC (`https://ifsc.razorpay.com`). `HTTPS_PROXY` makes core-server's HTTP client send those requests to the mock as plain HTTP; any other external https call also lands on the mock and gets a local 501 (fail closed). `NO_PROXY` keeps calls to localhost direct.

All of these must be in the local `.env`: core-server fills missing keys from AWS SSM, which would point at the real partner and the UAT backend. The mock reads core-server's `.env` at start and on the dashboard header and shows **SAFE** or exactly what to fix.

When switching core-server between the real partner and the mock, clear its cached partner tokens (they are kept 25 minutes):

```sql
DELETE FROM fp_tokens;
```

## Using it

See `docs/qa-guide.md`.

## Development

```bash
npm test             # engine, catalogue, hosted pages, isolation
npm run typecheck
npm run docs:apis    # regenerate docs/api-inventory.md
```

- `src/catalogue/<flow>.ts` declares each partner API and its response types (presets). Add a response type by adding a preset; add a partner by adding flow files.
- `src/engine/` matches requests, picks the response (active preset, QA edits, one-time, sequence, per-object pin, faults) and renders templates.
- `src/pages/hosted.ts` and `src/webhooks.ts` are the only code that sends HTTP, and only to a local core-server.

# BlinkMoney mock server

A local, offline stand-in for `core-server` so QA can test the BlinkMoney V2 app without the real backend, database, or any partner (Fintech Primitives, Decentro, DigiLocker, banks). It runs as one Node.js process and includes a browser QA dashboard.

- It never forwards requests anywhere. Unknown routes return a 404 that says so.
- All data is synthetic and in memory. Restarting or resetting a scenario restores the starting data.
- Responses copy the shapes, status codes, and error bodies of `core-server` `main`. See `docs/api-coverage.md`.
- **49 starting scenarios** set up a whole user state (onboarding step, KYC stage, bank, SIP, lumpsum, portfolio, withdrawal).
- **848 API scenarios** force any single core-server response for any of the 54 APIs. These are 536 endpoint-specific successes and errors, plus standard 500, 429, 401, timeout and dropped-connection responses.
- Both are listed in `docs/scenarios.md`.

## Start it

| Platform | How |
|---|---|
| macOS | Double-click `start.command` (first time: right-click → Open) |
| Windows | Double-click `start.bat` |
| Terminal | `npm install` once, then `npm start` |

Needs Node.js 22.18 or newer (the current LTS works). The first start installs one dependency (Express) and needs internet. After that it works offline.

The QA dashboard opens at <http://localhost:8080/__mock/>. The terminal prints the addresses for simulators and phones.

## Point the app at it

Run this in the `v2-mobile-app` folder. The dashboard shows it with your LAN address filled in, ready to copy:

```bash
APP_ENV=uat API_URL=http://<your-computer-ip>:8080 PAYLOAD_ENC_KEY=<contents of keys/mock-public.txt> npx expo start --dev-client
```

- `API_URL` is the app's existing base-URL override. **Never leave it out with `APP_ENV=uat`**, because uat otherwise talks to production.
- `PAYLOAD_ENC_KEY` makes the app encrypt request bodies with the mock's test key, so the mock can read them. The key in `keys/` is a throwaway test key that protects nothing.
- `APP_ENV=uat` is used because `APP_ENV=dev` fakes the mobile OTP inside the app and never gets a session. With `APP_ENV=dev` you can still sign in with the magic link on the dashboard.
- No app code changes are needed.

| Device | API_URL |
|---|---|
| iOS Simulator | `http://localhost:8080` |
| Android Emulator | `http://10.0.2.2:8080`, or run `adb reverse tcp:8080 tcp:8080` and use `http://localhost:8080` |
| Physical phone | `http://<your-computer-ip>:8080` (same Wi-Fi, firewall must allow port 8080) |

## Docs

| File | What it covers |
|---|---|
| `docs/qa-guide.md` | Step-by-step QA instructions: connect the app, log in, pick scenarios, force API responses, report bugs |
| `docs/scenarios.md` | Every starting scenario and every API scenario, with the HTTP response and what the app should do (generated) |
| `docs/api-coverage.md` | Every API the app calls, the core-server source behind it, and how the mock covers it |
| `docs/limitations.md` | What the mock cannot reproduce, and assumptions it makes |
| `docs/verification-report.md` | What was tested and how, results, findings about the app and backend |

## Settings

Copy `.env.example` to `.env` to change them.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | Port (the app's dev default is 8080) |
| `MOCK_SCENARIO` | `new-user` | Scenario loaded at start |
| `MOCK_NO_OPEN` | `0` | `1` stops the dashboard opening automatically |

## For developers

```text
src/server.ts          start, banner, open dashboard
src/app.ts             request pipeline (decrypt, log, timed transitions, faults, routes, 404)
src/routes/            one file per area: auth, onboarding, invest, portfolio, flows (fake partner pages)
src/state/             in-memory state, derived portfolio numbers, transaction bodies, timed transitions, OTP
src/scenarios/         starting scenarios: helpers, onboarding (sign-up, KYC, bank), investing (SIP, lumpsum), portfolio (holdings, withdrawals)
src/variants/          API scenario catalogue, one file per area (auth, onboarding, invest, portfolio); index adds the standard errors
src/fixtures/funds.ts  fund catalogue and IFSC lookup data
src/mock/              dashboard API, request log, fault injection, payload decryption
src/dashboard/         the QA dashboard (one HTML file)
scripts/               generator for docs/scenarios.md
tests/                 contract, journey, scenario/catalogue and offline-isolation tests
```

- `npm test` runs the tests. `npm run typecheck` needs `npm install` with dev dependencies.
- TypeScript runs directly through Node's type stripping, with no build step. Import local files with the `.ts` extension.
- To change a response, find its route in `src/routes/`. Shared bodies (orders, summary, transactions) live in `src/state/`.
- To add a starting scenario, add it to the right group file in `src/scenarios/`.
- To add an API scenario, add a variant to the endpoint in `src/variants/<area>.ts`. Each variant has an `id`, a `label`, the exact `status` and `body` core-server sends, and an `expect` line saying what the app should do.
- After changing either, run `npm run docs:scenarios` to refresh `docs/scenarios.md`. `npm test` checks that every variant is served exactly as written and that every scenario loads with consistent data.
- Every response must match `core-server`. Check the controller, DTO and service there before changing a shape.

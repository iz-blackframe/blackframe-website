# Xero integration

Direct, server-to-server access to the Black Frame Xero organisation using a
Xero **Custom Connection** (OAuth 2.0 client-credentials grant).

This is independent of the Claude/Cowork Xero connector — it lets our own code
(website / backend) read and write Xero data directly.

## One-time setup

1. **Xero Developer portal** → <https://developer.xero.com> → *My Apps* →
   **Claude MCP Direct** (the Custom Connection).
2. Make sure its status is **Connected** (not *Pending connection*):
   - The **Authorised email** must be a Xero login with access to *Black Frame*
     (use `iz@blackframe.com`).
   - Activate the required **developer subscription** for the custom connection
     (see *Manage Plan* — this is separate from the Black Frame business
     subscription and from the "Claude MCP" app plan).
3. On the **Configuration** tab:
   - Copy the **Client id**.
   - Click **Generate a secret** and copy the secret (shown only once).
   - Confirm the enabled **scopes** cover what you need
     (e.g. `accounting.reports.read`, `accounting.transactions`,
     `accounting.contacts`).

## Local configuration

```bash
cp .env.example .env
# edit .env and set XERO_CLIENT_ID and XERO_CLIENT_SECRET
```

`.env` is git-ignored — never commit real credentials.

## Test the connection

```bash
npm run xero:test
```

Expected output ends with `✅ Xero custom connection is working.` and prints the
organisation name/country/currency.

## Using the client in code

```js
import { getProfitAndLoss, getContacts, getOrganisation } from "./xero/client.mjs";

const org = await getOrganisation();
const pnl = await getProfitAndLoss({ fromDate: "2026-01-01", toDate: "2026-06-30" });
const contacts = await getContacts();
```

The client caches the access token in memory and refreshes it automatically
(tokens live ~30 minutes; the client-credentials grant has no refresh token, so
a fresh token is requested on demand).

## Files

- `client.mjs` — token handling + thin Accounting API wrapper and helpers.
- `test-connection.mjs` — standalone smoke test (`npm run xero:test`).

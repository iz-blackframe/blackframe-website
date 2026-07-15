// Smoke test for the Xero custom connection.
//
// Usage:
//   1. Copy .env.example to .env and fill in XERO_CLIENT_ID / XERO_CLIENT_SECRET
//   2. Run:  npm run xero:test
//
// It loads .env (if present), requests an access token, resolves the connected
// organisation, and reads a few basic details to confirm the connection works.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// Tiny .env loader (no dependency). Only sets vars that aren't already set.
function loadDotEnv() {
  const envPath = join(dirname(fileURLToPath(import.meta.url)), "..", ".env");
  let contents;
  try {
    contents = readFileSync(envPath, "utf8");
  } catch {
    return; // no .env file — rely on the process environment
  }
  for (const rawLine of contents.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadDotEnv();

const { getAccessToken, getTenantId, getOrganisation } = await import(
  "./client.mjs"
);

async function main() {
  console.log("→ Requesting access token…");
  const token = await getAccessToken();
  console.log("  ✓ Token received");

  console.log("→ Resolving connected organisation…");
  const tenantId = await getTenantId(token);
  console.log(`  ✓ Tenant id: ${tenantId}`);

  console.log("→ Reading organisation details…");
  const org = await getOrganisation({ token, tenantId });
  console.log("  ✓ Connected to Xero organisation:\n");
  console.log(`    Name:       ${org?.Name}`);
  console.log(`    Legal name: ${org?.LegalName ?? "—"}`);
  console.log(`    Country:    ${org?.CountryCode ?? "—"}`);
  console.log(`    Currency:   ${org?.BaseCurrency ?? "—"}`);
  console.log("\n✅ Xero custom connection is working.");
}

main().catch((err) => {
  console.error("\n❌ Xero connection test failed:\n");
  console.error(`   ${err.message}`);
  console.error(
    "\nChecklist:\n" +
      "  • Is the custom connection status 'Connected' (not 'Pending')?\n" +
      "  • Did you activate the required developer subscription for it?\n" +
      "  • Are XERO_CLIENT_ID / XERO_CLIENT_SECRET set correctly in .env?\n" +
      "  • Do the requested XERO_SCOPES match the scopes enabled on the connection?"
  );
  process.exitCode = 1;
});

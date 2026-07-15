// Minimal Xero API client for a Custom Connection (machine-to-machine).
//
// A Custom Connection uses the OAuth 2.0 client-credentials grant: there is no
// user consent step at call time and no refresh token. You exchange the
// client id/secret for a short-lived access token (~30 min) and re-request a
// fresh token whenever it expires.
//
// Docs: https://developer.xero.com/documentation/guides/oauth2/custom-connections/

const IDENTITY_TOKEN_URL = "https://identity.xero.com/connect/token";
const CONNECTIONS_URL = "https://api.xero.com/connections";
const API_BASE = "https://api.xero.com/api.xro/2.0";

const DEFAULT_SCOPES =
  "accounting.settings.read accounting.reports.read accounting.transactions accounting.contacts";

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env and fill it in.`
    );
  }
  return value;
}

// Simple in-memory token cache so repeated calls in one process reuse the token
// until shortly before it expires.
let cachedToken = null; // { accessToken, expiresAt }

/**
 * Fetch an access token via the client-credentials grant.
 * Returns the raw access token string.
 */
export async function getAccessToken({ force = false } = {}) {
  if (!force && cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.accessToken;
  }

  const clientId = requireEnv("XERO_CLIENT_ID");
  const clientSecret = requireEnv("XERO_CLIENT_SECRET");
  const scopes = process.env.XERO_SCOPES?.trim() || DEFAULT_SCOPES;

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

  const res = await fetch(IDENTITY_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: scopes,
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(
      `Token request failed (${res.status} ${res.statusText}): ${detail}`
    );
  }

  const data = await res.json();
  // Refresh a minute early to avoid using a token that expires mid-request.
  const expiresInMs = (Number(data.expires_in) || 1800) * 1000;
  cachedToken = {
    accessToken: data.access_token,
    expiresAt: Date.now() + expiresInMs - 60_000,
  };
  return cachedToken.accessToken;
}

/**
 * Resolve the tenant (organisation) id for this connection.
 * A custom connection is bound to exactly one organisation, so we return the
 * first tenant. Pass an access token, or one will be fetched.
 */
export async function getTenantId(accessToken) {
  const token = accessToken || (await getAccessToken());
  const res = await fetch(CONNECTIONS_URL, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(
      `Connections lookup failed (${res.status} ${res.statusText}): ${detail}`
    );
  }
  const connections = await res.json();
  if (!Array.isArray(connections) || connections.length === 0) {
    throw new Error(
      "No connected organisation found. Is the custom connection authorised and subscribed?"
    );
  }
  return connections[0].tenantId;
}

/**
 * Perform a GET against the Xero Accounting API.
 * @param {string} path e.g. "Organisation", "Contacts", "Reports/ProfitAndLoss"
 * @param {object} [opts]
 * @param {Record<string,string>} [opts.query] query-string params
 * @param {string} [opts.token] pre-fetched access token
 * @param {string} [opts.tenantId] pre-resolved tenant id
 */
export async function xeroGet(path, { query, token, tenantId } = {}) {
  const accessToken = token || (await getAccessToken());
  const tenant = tenantId || (await getTenantId(accessToken));

  const url = new URL(`${API_BASE}/${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, value);
    }
  }

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Xero-Tenant-Id": tenant,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(
      `GET ${path} failed (${res.status} ${res.statusText}): ${detail}`
    );
  }
  return res.json();
}

// Convenience helpers ---------------------------------------------------------

export async function getOrganisation(opts = {}) {
  const data = await xeroGet("Organisation", opts);
  return data.Organisations?.[0] ?? null;
}

export async function getProfitAndLoss({ fromDate, toDate, ...opts } = {}) {
  const query = {};
  if (fromDate) query.fromDate = fromDate; // YYYY-MM-DD
  if (toDate) query.toDate = toDate;
  return xeroGet("Reports/ProfitAndLoss", { query, ...opts });
}

export async function getContacts(opts = {}) {
  const data = await xeroGet("Contacts", opts);
  return data.Contacts ?? [];
}

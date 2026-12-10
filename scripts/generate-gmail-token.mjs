#!/usr/bin/env node
/**
 * One-time Gmail OAuth refresh-token generator for AlphaTech welcome emails.
 *
 * Run locally (server-side, never in the browser) to obtain a refresh token
 * with the gmail.send scope for the account createwithalphatech@gmail.com.
 *
 *   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... node scripts/generate-gmail-token.mjs
 *
 * The script:
 *  1. Starts a local loopback HTTP callback server on PORT (default 3000).
 *  2. Prints a Google consent URL — open it in your browser and approve.
 *  3. Exchanges the returned authorization code for tokens.
 *  4. Prints the refresh token ONCE, then exits.
 *
 * Requires googleapis (sibling of this script's node_modules).
 *
 * IMPORTANT: pass GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET via the environment
 * so the client secret never appears in the script file, logs, or history.
 * After capturing the refresh token, set GOOGLE_REFRESH_TOKEN in your staging
 * environment and delete or disable this script.
 */
import http from "node:http";
import { google } from "googleapis";

const SCOPES = ["https://www.googleapis.com/auth/gmail.send"];
const PORT = parseInt(process.env.PORT ?? "3000", 10) || 3000;
const CALLBACK_PATH = "/token";

const clientId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();

if (!clientId) {
  console.error("GOOGLE_CLIENT_ID is not set. Pass it via the environment.");
  process.exit(1);
}
if (!clientSecret) {
  console.error("GOOGLE_CLIENT_SECRET is not set. Pass it via the environment.");
  process.exit(1);
}

const oauth2 = new google.auth.OAuth2(clientId, clientSecret, `http://127.0.0.1:${PORT}${CALLBACK_PATH}`);

const consentUrl = oauth2.generateAuthUrl({
  access_type: "offline",
  scope: SCOPES,
  prompt: "consent",
});

console.log("=== AlphaTech Gmail refresh-token generator ===");
console.log("Step 1: Open this URL in your browser and approve the consent request:");
console.log("");
console.log(consentUrl);
console.log("");
console.log(`Step 2: After approval, this script will exchange the code and print the refresh token.`);
console.log(`        Listening on http://127.0.0.1:${PORT}${CALLBACK_PATH}`);
console.log("");
console.log("Note: the redirect URI registered in Google Cloud Console must exactly match");
console.log(`        http://127.0.0.1:${PORT}/token (including the trailing /token path).");
console.log("");

let server: ReturnType<typeof http.createServer>;
let started = false;

function startServer() {
  server = http.createServer((req, res) => {
    if (req.url !== CALLBACK_PATH || req.method !== "GET") {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const code = new URL(req.url, `http://127.0.0.1:${PORT}`).searchParams.get("code");
    const error = new URL(req.url, `http://127.0.0.1:${PORT}`).searchParams.get("error");

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      error
        ? `<html><body><h1>Consent denied</h1><p>Error: ${error}</p></body></html>`
        : `<html><body><h1>Done</h1><p>You may close this tab.</p></body></html>`,
    );

    if (code) {
      exchangeCode(code);
    } else if (error) {
      console.error("Consent was denied or failed. Error from Google:", error);
      shutdown();
    }
  });

  server.listen(PORT, "127.0.0.1", () => {
    started = true;
    console.log(`Callback server listening on http://127.0.0.1:${PORT}${CALLBACK_PATH}`);
  });
}

async function exchangeCode(code: string) {
  console.log("Exchanging authorization code for tokens...");
  try {
    const { tokens } = await oauth2.getToken(code);
    const refreshToken = (tokens.refresh_token ?? "").trim();

    console.log("");
    console.log("=== REFRESH_TOKEN (copy this once) ===");
    console.log(refreshToken);
    console.log("=== END REFRESH_TOKEN ===");
    console.log("");
    console.log("Next steps:");
    console.log("  1. Set GOOGLE_REFRESH_TOKEN in your staging environment (e.g. Vercel staging env or the staging .env).");
    console.log("  2. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the same environment.");
    console.log("  3. Remove the redirect URI from the Google Cloud OAuth client, or disable/delete the client, if you used a long-lived callback.");
    console.log("  4. Run this script once more if you need to regenerate the token later.");
    console.log("");
  } catch (err) {
    console.error("Token exchange failed:", err instanceof Error ? err.message : String(err));
    console.error("\nDid you approve the consent request? If the error mentions 'redirect_uri_mismatch' or 'invalid_grant', check that the redirect URI in Google Cloud Console matches http://127.0.0.1:" + PORT + "/token exactly.");
  } finally {
    shutdown();
  }
}

function shutdown() {
  if (server && started) {
    server.close(() => {
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
}

startServer();

// Safety: exit if the callback server does not start within 15 seconds.
setTimeout(() => {
  if (!started) {
    console.error("Callback server failed to start within 15 seconds. Check that port " + PORT + " is free.");
    process.exit(1);
  }
}, 15_000);

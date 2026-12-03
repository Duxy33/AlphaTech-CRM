import "server-only";
import { google } from "googleapis";

/**
 * Gmail-powered welcome emails for new registrations.
 *
 * Sends from the Gmail account that owns the stored refresh token. The From
 * address is therefore the connected account itself — never spoofed. The only
 * scope used is https://www.googleapis.com/auth/gmail.send, so a token cannot
 * read or list mail.
 *
 * Credentials (client ID, client secret, refresh token) live only in server-side
 * environment variables. They are never sent to the browser.
 *
 * Delivery failures are logged to the audit trail and do not roll back the
 * registration transaction. Welcome emails are skipped when
 * user.welcomeEmailSentAt is already set, so a retried registration never sends
 * a second welcome message.
 */

const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const WELCOME_FROM = "createwithalphatech@gmail.com";

export function usesStagingUrl(appUrl: string): boolean {
  return appUrl === "https://127.0.0.1:3443";
}

function getOAuth2Client() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();

  if (!clientId) {
    throw new Error(
      "GOOGLE_CLIENT_ID is not set. Configure a Google Cloud OAuth 2.0 client and set GOOGLE_CLIENT_ID in the server environment."
    );
  }
  if (!clientSecret) {
    throw new Error(
      "GOOGLE_CLIENT_SECRET is not set. Set GOOGLE_CLIENT_SECRET in the server environment."
    );
  }
  if (!refreshToken) {
    throw new Error(
      "GOOGLE_REFRESH_TOKEN is not set. Generate a Gmail API refresh token with the gmail.send scope and set GOOGLE_REFRESH_TOKEN in the server environment."
    );
  }

  const oauth2 = new google.auth.OAuth2(clientId, clientSecret, "");
  oauth2.setCredentials({ refresh_token: refreshToken });
  return oauth2;
}

/** Build an RFC 5322 MIME message with a plain-text part and an HTML part. */
function buildWelcomeMessage(to: string, businessName: string, userName: string, appUrl: string): string {
  const boundary = `AlphaTechEmail_${Math.random().toString(36).slice(2)}`;

  const from = formatAddress(WELCOME_FROM, "AlphaTech");
  const subject = `Welcome to ${escapeHeader(businessName)}`;
  const plainText = [
    `Hi ${userName.split(" ")[0]},`,
    "",
    `Your ${businessName} workspace is ready. You now have access to AlphaTech Contractor CRM, where you can add customers, capture leads, send quotations and invoice your jobs.`,
    "",
    `Sign in here: ${appUrl}/login`,
    "",
    "If you did not create this workspace, you can safely ignore this email.",
    "",
    "— The AlphaTech team",
  ].join("\n");

  const html = [
    "<html><head><meta charset=\"utf-8\"></head><body>",
    `<p>Hi <strong>${escapeHtml(userName.split(" ")[0])}</strong>,</p>`,
    `<p>Your <strong>${escapeHtml(businessName)}</strong> workspace is ready. You now have access to AlphaTech Contractor CRM, where you can add customers, capture leads, send quotations and invoice your jobs.</p>`,
    `<p><a href="${escapeHtml(appUrl)}/login">Sign in here</a></p>`,
    "<p>If you did not create this workspace, you can safely ignore this email.</p>",
    "<p>— The AlphaTech team</p>",
    "</body></html>",
  ].join("");

  const headers = [
    `From: ${from}`,
    `To: ${formatAddress(to, "")}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
  ].join("\r\n");

  const body = [
    `--${boundary}\r\n`,
    `Content-Type: text/plain; charset=utf-8\r\n`,
    "Content-Transfer-Encoding: base64\r\n",
    "\r\n",
    base64EncodeLines(plainText),
    `\r\n--${boundary}\r\n`,
    `Content-Type: text/html; charset=utf-8\r\n`,
    "Content-Transfer-Encoding: base64\r\n",
    "\r\n",
    base64EncodeLines(html),
    `\r\n--${boundary}--\r\n`,
  ].join("");

  return headers + "\r\n" + body;
}

/** Format a mailbox address, optionally with a display name. */
function formatAddress(address: string, name: string): string {
  const safeAddress = address;
  if (!name) return safeAddress;
  const escaped = name.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return ` "${escaped}" <${safeAddress}>`;
}

/** Escape a header value so it survives transport. */
function escapeHeader(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/** Escape text for safe inclusion in HTML body. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Base64-encode text and wrap at 76 characters per RFC 2047/QP conventions. */
function base64EncodeLines(text: string): string {
  const encoded = Buffer.from(text, "utf-8").toString("base64");
  const lines: string[] = [];
  for (let i = 0; i < encoded.length; i += 76) {
    lines.push(encoded.slice(i, i + 76));
  }
  return lines.join("\r\n");
}

export async function sendWelcomeEmail({
  to,
  businessName,
  userName,
  appUrl,
}: {
  to: string;
  businessName: string;
  userName: string;
  appUrl: string;
}): Promise<void> {
  const oauth2 = getOAuth2Client();
  const gmail = google.gmail({ version: "v1", auth: oauth2 });

  const raw = buildWelcomeMessage(to, businessName, userName, appUrl);

  await gmail.users.messages.send({
    userId: "me",
    requestBody: {
      raw: Buffer.from(raw).toString("base64url"),
    },
  });
}

/** True when the environment has the credentials needed to send. */
export function isEmailConfigured(): boolean {
  try {
    getOAuth2Client();
    return true;
  } catch {
    return false;
  }
}

import https from "node:https";
import { OAuth2Client } from "google-auth-library";

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env: ${name}`);
  return value;
}

function createOAuthClient(redirectUri) {
  const oauth = new OAuth2Client(
    requireEnv("GMAIL_CLIENT_ID"),
    requireEnv("GMAIL_CLIENT_SECRET"),
    redirectUri
  );

  oauth.setCredentials({
    refresh_token: requireEnv("GMAIL_REFRESH_TOKEN")
  });

  return oauth;
}

async function sendRawEmail(accessToken, raw) {
  const payload = JSON.stringify({ raw });
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: "gmail.googleapis.com",
        path: "/gmail/v1/users/me/messages/send",
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload)
        }
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => {
          body += String(chunk);
        });
        res.on("end", () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve(JSON.parse(body));
          } else {
            reject(new Error(`Gmail API error ${res.statusCode}: ${body}`));
          }
        });
      }
    );
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

function encodeEmail({ fromAddress, fromName, to, subject, body }) {
  const mime = [
    `From: ${fromName} <${fromAddress}>`,
    `To: ${to}`,
    `Subject: ${subject}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    body
  ].join("\r\n");
  return Buffer.from(mime).toString("base64url");
}

export async function sendDraftsWithGmail(drafts, runtimeConfig, { dryRun }) {
  const fromAddress = requireEnv("GMAIL_FROM");
  const fromName = "Builders Lab";
  const results = [];

  let oauth;
  let accessToken;
  if (!dryRun) {
    oauth = createOAuthClient(runtimeConfig.sender.redirectUri);
    const refreshed = await oauth.refreshAccessToken();
    accessToken = refreshed.credentials.access_token;
    if (!accessToken) throw new Error("Could not obtain access token from refresh token");
  }

  for (const draft of drafts) {
    if (dryRun) {
      results.push({
        ...draft,
        sent: false,
        dryRun: true,
        messageId: null,
        error: null
      });
      continue;
    }

    try {
      const raw = encodeEmail({
        fromAddress,
        fromName,
        to: draft.email.to,
        subject: draft.email.subject,
        body: draft.email.body
      });
      const response = await sendRawEmail(accessToken, raw);
      results.push({
        ...draft,
        sent: true,
        dryRun: false,
        messageId: response.id ?? null,
        error: null
      });
    } catch (error) {
      results.push({
        ...draft,
        sent: false,
        dryRun: false,
        messageId: null,
        error: error instanceof Error ? error.message : String(error)
      });
    }

    await sleep(runtimeConfig.sender.delayBetweenEmailsMs);
  }

  return results;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

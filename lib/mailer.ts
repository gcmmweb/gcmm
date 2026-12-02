import nodemailer from "nodemailer"

// ─────────────────────────────────────────────────────────────────────────────
// Shared email sending for GCMM website forms.
// If the three MS_* settings exist in Vercel, emails are sent through Microsoft
// 365 (Microsoft Graph) as the EMAIL_FROM mailbox (default info@gcmm.ca), and a
// copy is saved in that mailbox's Sent Items.
// If they are not set, the old SMTP settings are used, exactly as before.
// ─────────────────────────────────────────────────────────────────────────────

export interface MailMessage {
  from: string
  to: string | string[]
  subject: string
  html: string
}

export const ORG_NAME = "Great Commission Media Ministries"

// "Great Commission Media Ministries" <info@gcmm.ca>
export function defaultFrom(): string {
  const address = process.env.EMAIL_FROM || process.env.SMTP_USER || "info@gcmm.ca"
  return `"${ORG_NAME}" <${address}>`
}

// Makes text safe to place inside email HTML (stops visitors injecting HTML or links)
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

// Removes line breaks so text can safely go into an email subject
export function oneLine(value: unknown): string {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim()
}

let graphTokenCache: { token: string; expiresAt: number } | null = null

async function getGraphToken(): Promise<string> {
  if (graphTokenCache && Date.now() < graphTokenCache.expiresAt - 60_000) {
    return graphTokenCache.token
  }
  const tenant = process.env.MS_TENANT_ID as string
  const body = new URLSearchParams({
    client_id: process.env.MS_CLIENT_ID as string,
    client_secret: process.env.MS_CLIENT_SECRET as string,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials",
  })
  const res = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    }
  )
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    throw new Error(`Microsoft sign-in failed (${res.status}): ${detail.slice(0, 300)}`)
  }
  const json = await res.json()
  graphTokenCache = {
    token: json.access_token,
    expiresAt: Date.now() + Number(json.expires_in || 3600) * 1000,
  }
  return json.access_token
}

function parseAddressList(value: string | string[]): string[] {
  const list = Array.isArray(value) ? value : String(value).split(/[;,]/)
  return list.map((a) => a.trim()).filter(Boolean)
}

// Pulls "Great Commission Media Ministries" out of: "Great Commission Media Ministries" <info@gcmm.ca>
function parseDisplayName(from: string): string | undefined {
  const match = from.match(/^\s*"?([^"<]+?)"?\s*</)
  return match?.[1]?.trim() || undefined
}

async function sendViaGraph(mail: MailMessage): Promise<void> {
  const sender = process.env.EMAIL_FROM || "info@gcmm.ca"
  const token = await getGraphToken()
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          subject: mail.subject,
          body: { contentType: "HTML", content: mail.html },
          from: { emailAddress: { address: sender, name: parseDisplayName(mail.from) } },
          toRecipients: parseAddressList(mail.to).map((address) => ({
            emailAddress: { address },
          })),
        },
        saveToSentItems: true,
      }),
    }
  )
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    throw new Error(`Microsoft sendMail failed (${res.status}): ${detail.slice(0, 500)}`)
  }
}

// Returns an object with sendMail(), same shape as before, so the calling code barely changes
export function createMailer(): { sendMail: (mail: MailMessage) => Promise<unknown> } {
  if (process.env.MS_TENANT_ID && process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET) {
    return { sendMail: (mail: MailMessage) => sendViaGraph(mail) }
  }
  const smtp = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "mail.gcmm.ca",
    port: Number.parseInt(process.env.SMTP_PORT || "587"),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  })
  return { sendMail: (mail: MailMessage) => smtp.sendMail(mail) }
}

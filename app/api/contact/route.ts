import { type NextRequest, NextResponse } from "next/server"
import { createMailer, defaultFrom, escapeHtml, oneLine } from "@/lib/mailer"

const EMAIL_PATTERN = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const name = String(body?.name ?? "").trim()
    const email = String(body?.email ?? "").trim()
    const message = String(body?.message ?? "").trim()

    if (!name || !email || !message) {
      return NextResponse.json({ error: "Name, email and message are required" }, { status: 400 })
    }
    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 })
    }
    if (name.length > 200 || message.length > 5000) {
      return NextResponse.json({ error: "Your message is too long" }, { status: 400 })
    }

    const safeName = escapeHtml(name)
    const safeEmail = escapeHtml(email)
    const safeMessage = escapeHtml(message)

    const mailer = createMailer()
    const from = defaultFrom()

    await mailer.sendMail({
      from,
      to: process.env.CONTACT_EMAIL || "info@gcmm.ca",
      subject: `New Contact Form Message from ${oneLine(name)}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc; border-radius: 12px;">
          <div style="background-color: white; padding: 30px; border-radius: 8px;">
            <h2 style="color: #1e293b; margin-bottom: 20px;">New Contact Form Message</h2>
            <p style="color: #475569; margin: 0 0 6px 0;"><strong>Name:</strong> ${safeName}</p>
            <p style="color: #475569; margin: 0 0 6px 0;"><strong>Email:</strong> <a href="mailto:${safeEmail}" style="color: #3b82f6;">${safeEmail}</a></p>
            <p style="color: #475569; margin: 16px 0 6px 0;"><strong>Message:</strong></p>
            <p style="color: #64748b; line-height: 1.6; white-space: pre-wrap;">${safeMessage}</p>
            <p style="color: #94a3b8; font-size: 14px; margin-top: 30px;">Sent from the GCM Ministries contact form on ${new Date().toLocaleString()}.</p>
          </div>
        </div>`,
    })

    await mailer.sendMail({
      from,
      to: email,
      subject: "Thank you for contacting GCM Ministries",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc; border-radius: 12px;">
          <div style="background-color: white; padding: 30px; border-radius: 8px;">
            <h2 style="color: #1e293b; margin-bottom: 20px;">Thank You for Contacting Us</h2>
            <p style="color: #64748b; line-height: 1.6;">Dear ${safeName},</p>
            <p style="color: #64748b; line-height: 1.6;">Thank you for reaching out to Great Commission Media Ministries. We have received your message and will respond as soon as possible. If your inquiry is urgent, please call us at 1 (877) 674-5630.</p>
            <p style="color: #64748b; line-height: 1.6;">Blessings,<br>The GCM Ministries Team</p>
            <p style="color: #94a3b8; font-size: 14px; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0;">
              Great Commission Media Ministries<br>PO Box 14006, Abbotsford, BC V2T 0B4<br>Phone: 1 (877) 674-5630<br>Email: info@gcmm.ca
            </p>
          </div>
        </div>`,
    })

    return NextResponse.json({ message: "Email sent successfully" }, { status: 200 })
  } catch (error) {
    console.error("Contact form email error:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Failed to send email" }, { status: 500 })
  }
}

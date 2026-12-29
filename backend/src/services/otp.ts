import crypto from "crypto";
import nodemailer from "nodemailer";

interface OtpRecord {
  email: string;
  otpHash: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const OTP_SECRET =
  process.env.AUTH_SECRET || "finguard-local-dev-secret-change-in-production";
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const MAX_ATTEMPTS = 5;
const VERIFY_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes

function hashOtp(email: string, otp: string): string {
  return crypto
    .createHmac("sha256", OTP_SECRET)
    .update(`${email.toLowerCase()}:${otp}`)
    .digest("hex");
}

function buildOtpHtml(otp: string): string {
  return `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:28px;background:#071122;color:#f8fafc;border-radius:16px;border:1px solid #1e3558;">
    <h2 style="margin:0 0 8px;color:#2dd4bf;font-size:20px;">FinGuard Email Verification</h2>
    <p style="color:#cbd5e1;font-size:14px;line-height:1.5;margin:0 0 18px;">
      Use this one-time verification code to complete your FinGuard account signup. It expires in <strong>5 minutes</strong>.
    </p>
    <div style="font-size:32px;letter-spacing:10px;font-weight:800;text-align:center;padding:16px;background:#0b1a33;border-radius:12px;border:1px solid #2b4a78;color:#ffffff;font-family:monospace;">
      ${otp}
    </div>
    <p style="color:#94a3b8;font-size:12px;margin:18px 0 0;">
      Never share this code with anyone. If you did not request this, you can safely ignore this email.
    </p>
  </div>`;
}

class OtpService {
  private records = new Map<string, OtpRecord>();

  async sendOtp(emailInput: string): Promise<{
    sent: true;
    expiresInSec: number;
    deliveryMode: "email_provider" | "demo_preview";
    demoOtp?: string;
    provider?: "gmail_smtp" | "resend" | "demo";
  }> {
    const email = emailInput.trim().toLowerCase();
    const existing = this.records.get(email);
    const now = Date.now();

    if (existing && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
      const err = new Error("COOLDOWN") as Error & { retryAfterSec?: number };
      err.retryAfterSec = waitSec;
      throw err;
    }

    const otp = String(crypto.randomInt(100000, 1_000_000));
    // Opportunistic sweep of expired OTP records to keep memory bounded
    for (const [k, v] of this.records) {
      if (now > v.expiresAt) this.records.delete(k);
    }
    this.records.set(email, {
      email,
      otpHash: hashOtp(email, otp),
      expiresAt: now + OTP_TTL_MS,
      lastSentAt: now,
      attempts: 0,
    });

    const mailFrom =
      process.env.MAIL_FROM?.trim() ||
      (process.env.SMTP_USER ? `FinGuard <${process.env.SMTP_USER.trim()}>` : "FinGuard <onboarding@resend.dev>");

    // 1. Primary: Gmail SMTP / Custom SMTP (works to ANY Gmail inbox with a free Google App Password)
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, "").trim();
    if (smtpUser && smtpPass) {
      const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
      const port = Number(process.env.SMTP_PORT ?? 465);
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        connectionTimeout: 8_000,
        greetingTimeout: 8_000,
        socketTimeout: 10_000,
        auth: { user: smtpUser, pass: smtpPass },
      });

      await transporter.sendMail({
        from: mailFrom,
        to: email,
        subject: `FinGuard Verification Code: ${otp}`,
        text: `Your FinGuard verification code is ${otp}. It expires in 5 minutes.`,
        html: buildOtpHtml(otp),
      });

      return {
        sent: true,
        expiresInSec: OTP_TTL_MS / 1000,
        deliveryMode: "email_provider",
        provider: "gmail_smtp",
      };
    }

    // 2. Secondary: Resend API (when RESEND_API_KEY is configured)
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(8_000),
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: mailFrom,
          to: [email],
          subject: `FinGuard Verification Code: ${otp}`,
          html: buildOtpHtml(otp),
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        throw new Error(`EMAIL_SEND_FAILED:${errBody || resp.status}`);
      }
      return {
        sent: true,
        expiresInSec: OTP_TTL_MS / 1000,
        deliveryMode: "email_provider",
        provider: "resend",
      };
    }

    // 3. Demo preview fallback: ONLY in non-production or when explicitly opted in via ALLOW_DEMO_OTP=true
    const allowDemoOtp =
      process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_OTP === "true";
    if (!allowDemoOtp) {
      this.records.delete(email);
      throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
    }
    return {
      sent: true,
      expiresInSec: OTP_TTL_MS / 1000,
      deliveryMode: "demo_preview",
      provider: "demo",
      demoOtp: otp,
    };
  }

  verifyOtp(emailInput: string, otpInput: string): {
    verificationToken: string;
    email: string;
  } {
    const email = emailInput.trim().toLowerCase();
    const otp = otpInput.trim();
    const record = this.records.get(email);

    if (!record) throw new Error("OTP_NOT_FOUND");
    if (Date.now() > record.expiresAt) {
      this.records.delete(email);
      throw new Error("OTP_EXPIRED");
    }
    if (record.attempts >= MAX_ATTEMPTS) {
      this.records.delete(email);
      throw new Error("TOO_MANY_ATTEMPTS");
    }

    record.attempts += 1;
    const candidate = Buffer.from(hashOtp(email, otp), "hex");
    const expected = Buffer.from(record.otpHash, "hex");
    if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
      throw new Error("INVALID_OTP");
    }

    this.records.delete(email);
    const verificationToken = this.signVerificationToken(email);
    return { verificationToken, email };
  }

  private signVerificationToken(email: string): string {
    const payload = Buffer.from(
      JSON.stringify({
        purpose: "email_otp_verified",
        email,
        exp: Date.now() + VERIFY_TOKEN_TTL_MS,
      })
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", OTP_SECRET)
      .update(payload)
      .digest("base64url");
    return `${payload}.${sig}`;
  }

  verifyEmailToken(token: string, expectedEmail: string): boolean {
    try {
      const [payload, sig] = token.split(".");
      if (!payload || !sig) return false;
      const expected = crypto
        .createHmac("sha256", OTP_SECRET)
        .update(payload)
        .digest("base64url");
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
      const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as {
        purpose: string;
        email: string;
        exp: number;
      };
      return (
        decoded.purpose === "email_otp_verified" &&
        decoded.email.toLowerCase() === expectedEmail.trim().toLowerCase() &&
        Date.now() <= decoded.exp
      );
    } catch {
      return false;
    }
  }
}

export const otpService = new OtpService();

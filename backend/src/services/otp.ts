import crypto from "crypto";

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

class OtpService {
  private records = new Map<string, OtpRecord>();

  async sendOtp(emailInput: string): Promise<{
    sent: true;
    expiresInSec: number;
    deliveryMode: "email_provider" | "demo_preview";
    demoOtp?: string;
    cooldownRemainingSec?: number;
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

    const otp = String(crypto.randomInt(100000, 999999));
    this.records.set(email, {
      email,
      otpHash: hashOtp(email, otp),
      expiresAt: now + OTP_TTL_MS,
      lastSentAt: now,
      attempts: 0,
    });

    // Optional real email delivery via Resend API (no extra npm dependency)
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const mailFrom = process.env.MAIL_FROM?.trim() || "FinGuard <onboarding@resend.dev>";

    if (resendKey) {
      try {
        const resp = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: mailFrom,
            to: [email],
            subject: `FinGuard Verification Code: ${otp}`,
            html: `<div style="font-family:Inter,Arial,sans-serif;padding:24px;background:#071122;color:#f8fafc;border-radius:12px;">
              <h2 style="margin:0 0 8px;color:#2dd4bf;">FinGuard Email Verification</h2>
              <p style="color:#cbd5e1;font-size:14px;">Use this one-time code to verify your account. It expires in 5 minutes.</p>
              <div style="font-size:32px;letter-spacing:8px;font-weight:700;margin:20px 0;color:#ffffff;font-family:monospace;">${otp}</div>
              <p style="color:#94a3b8;font-size:12px;">If you did not request this code, ignore this email.</p>
            </div>`,
          }),
        });
        if (resp.ok) {
          return {
            sent: true,
            expiresInSec: OTP_TTL_MS / 1000,
            deliveryMode: "email_provider",
          };
        }
      } catch {
        // Fall back to demo_preview if provider request fails
      }
    }

    return {
      sent: true,
      expiresInSec: OTP_TTL_MS / 1000,
      deliveryMode: "demo_preview",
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

    if (!record) {
      throw new Error("OTP_NOT_FOUND");
    }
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

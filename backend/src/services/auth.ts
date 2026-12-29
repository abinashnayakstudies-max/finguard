import crypto from "crypto";
import fs from "fs";
import path from "path";

export type UserRole = "FRAUD_ANALYST" | "PRINCIPAL_OFFICER";

export interface PublicUser {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified?: boolean;
  createdAt: string;
}

interface StoredUser extends PublicUser {
  passwordHash: string;
  salt: string;
}

const USERS_FILE = process.env.FINGUARD_USERS_FILE
  ? path.resolve(process.env.FINGUARD_USERS_FILE)
  : path.resolve(__dirname, "../../data/users.json");
const TOKEN_SECRET =
  process.env.AUTH_SECRET || "finguard-local-dev-secret-change-in-production";
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const STREAM_TICKET_TTL_MS = 60 * 1000; // 60 seconds

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function toPublic(u: StoredUser): PublicUser {
  return {
    userId: u.userId,
    name: u.name,
    email: u.email,
    role: u.role,
    emailVerified: Boolean(u.emailVerified),
    createdAt: u.createdAt,
  };
}

class AuthService {
  private users: StoredUser[] = [];

  constructor() {
    this.load();
    this.seedDefaults();
  }

  private load(): void {
    try {
      if (fs.existsSync(USERS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(USERS_FILE, "utf-8"));
        this.users = Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      this.users = [];
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(USERS_FILE), { recursive: true });
      const tmp = `${USERS_FILE}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.users, null, 2), "utf-8");
      fs.renameSync(tmp, USERS_FILE);
    } catch {
      // Non-fatal in read-only environments
    }
  }

  private seedDefaults(): void {
    const defaults: Array<{ name: string; email: string; role: UserRole; password: string }> = [
      {
        name: "Abinash Nayak",
        email: "analyst@finguard.ai",
        role: "FRAUD_ANALYST",
        password: "Demo@1234",
      },
      {
        name: "Meera Krishnan",
        email: "officer@finguard.ai",
        role: "PRINCIPAL_OFFICER",
        password: "Demo@1234",
      },
    ];
    let changed = false;
    for (const d of defaults) {
      if (!this.users.some((u) => u.email.toLowerCase() === d.email.toLowerCase())) {
        const salt = crypto.randomBytes(16).toString("hex");
        this.users.push({
          userId: `USR-${crypto.createHash("sha256").update(d.email).digest("hex").slice(0, 8).toUpperCase()}`,
          name: d.name,
          email: d.email,
          role: d.role,
          salt,
          passwordHash: hashPassword(d.password, salt),
          createdAt: new Date().toISOString(),
        });
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  register(params: {
    name: string;
    email: string;
    password: string;
    emailVerified: boolean;
  }): {
    user: PublicUser;
    token: string;
  } {
    const email = params.email.trim().toLowerCase();
    if (this.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error("EMAIL_EXISTS");
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const newUser: StoredUser = {
      userId: `USR-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      name: params.name.trim(),
      email,
      // Roles are strictly server-assigned; self-registered users always start as FRAUD_ANALYST
      role: "FRAUD_ANALYST",
      emailVerified: params.emailVerified,
      salt,
      passwordHash: hashPassword(params.password, salt),
      createdAt: new Date().toISOString(),
    };
    this.users.push(newUser);
    this.persist();
    const pub = toPublic(newUser);
    return { user: pub, token: this.signToken(pub) };
  }

  login(emailInput: string, password: string): { user: PublicUser; token: string } | null {
    const email = emailInput.trim().toLowerCase();
    const found = this.users.find((u) => u.email.toLowerCase() === email);
    if (!found) return null;
    const candidate = hashPassword(password, found.salt);
    const a = Buffer.from(candidate, "hex");
    const b = Buffer.from(found.passwordHash, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const pub = toPublic(found);
    return { user: pub, token: this.signToken(pub) };
  }

  private signToken(user: PublicUser): string {
    const payload = Buffer.from(
      JSON.stringify({
        sub: user.userId,
        email: user.email,
        name: user.name,
        role: user.role,
        exp: Date.now() + TOKEN_TTL_MS,
      })
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", TOKEN_SECRET)
      .update(payload)
      .digest("base64url");
    return `${payload}.${sig}`;
  }

  verifyToken(token: string): PublicUser | null {
    try {
      const [payload, sig] = token.split(".");
      if (!payload || !sig) return null;
      const expected = crypto
        .createHmac("sha256", TOKEN_SECRET)
        .update(payload)
        .digest("base64url");
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
      const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as {
        purpose?: string;
        sub: string;
        exp: number;
      };
      // Reject single-purpose tokens (e.g. sse_stream tickets) from acting as Bearer sessions
      if (decoded.purpose && decoded.purpose !== "access") return null;
      if (typeof decoded.sub !== "string" || typeof decoded.exp !== "number" || Date.now() > decoded.exp) return null;
      const user = this.users.find((u) => u.userId === decoded.sub);
      return user ? toPublic(user) : null;
    } catch {
      return null;
    }
  }

  /**
   * Short-lived single-purpose ticket so EventSource SSE never puts the 7-day
   * Bearer token in query strings / server access logs.
   */
  issueStreamTicket(user: PublicUser): string {
    const payload = Buffer.from(
      JSON.stringify({
        purpose: "sse_stream",
        sub: user.userId,
        exp: Date.now() + STREAM_TICKET_TTL_MS,
      })
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", TOKEN_SECRET)
      .update(payload)
      .digest("base64url");
    return `${payload}.${sig}`;
  }

  verifyStreamTicket(ticket: string): PublicUser | null {
    try {
      const [payload, sig] = ticket.split(".");
      if (!payload || !sig) return null;
      const expected = crypto
        .createHmac("sha256", TOKEN_SECRET)
        .update(payload)
        .digest("base64url");
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
      const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as {
        purpose?: string;
        sub?: string;
        exp?: number;
      };
      if (decoded.purpose !== "sse_stream") return null;
      if (typeof decoded.exp !== "number" || Date.now() > decoded.exp) return null;
      const user = this.users.find((u) => u.userId === decoded.sub);
      return user ? toPublic(user) : null;
    } catch {
      return null;
    }
  }
}

export const authService = new AuthService();

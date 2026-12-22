import { NextFunction, Request, Response } from "express";
import { authService, PublicUser, UserRole } from "../services/auth";

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

/**
 * Verifies the Bearer token and attaches the canonical PublicUser to `req.user`.
 * Returns HTTP 401 when missing, malformed, or expired.
 */
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const user = token ? authService.verifyToken(token) : null;
  if (!user) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  req.user = user;
  next();
}

/**
 * Ensures the authenticated user holds one of the permitted roles.
 * Must run after `requireAuth`.
 */
export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden: requires role ${roles.join(" or ")}. Your role is ${req.user.role}.`,
      });
      return;
    }
    next();
  };
}

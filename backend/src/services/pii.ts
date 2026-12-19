import crypto from "crypto";
import { PiiMaskResult } from "../types";

interface MaskRule {
  category: string;
  regex: RegExp;
  prefix: string;
}

const RULES: MaskRule[] = [
  { category: "AADHAAR", regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, prefix: "AADHAAR" },
  { category: "PAN", regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g, prefix: "PAN" },
  { category: "EMAIL", regex: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, prefix: "EMAIL" },
  { category: "UPI_VPA", regex: /\b[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}\b/g, prefix: "VPA" },
  { category: "PHONE", regex: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g, prefix: "PHONE" },
  { category: "ACCOUNT", regex: /\b\d{9,18}\b/g, prefix: "ACCT" },
];

/**
 * Deterministic DPDP Act 2023 PII redaction gateway.
 * Replaces direct identifiers with pseudonymous tokens ([VPA_01], [PHONE_01],
 * [ACCT_01], [AADHAAR_01], [PAN_01], [NAME_01]) before any prompt leaves the
 * bank boundary to an external LLM API.
 */
export function redactPii(
  rawText: string,
  knownNames: string[] = []
): PiiMaskResult {
  const tokenMap: Record<string, string> = {};
  const reverseMap = new Map<string, string>();
  const categories = new Set<string>();
  const counters: Record<string, number> = {};

  const getToken = (value: string, prefix: string, category: string): string => {
    const key = `${prefix}:${value.toLowerCase()}`;
    if (reverseMap.has(key)) {
      return reverseMap.get(key)!;
    }
    counters[prefix] = (counters[prefix] ?? 0) + 1;
    const token = `[${prefix}_${String(counters[prefix]).padStart(2, "0")}]`;
    reverseMap.set(key, token);
    tokenMap[token] = value;
    categories.add(category);
    return token;
  };

  let masked = rawText;

  // Mask known customer / payee names first so they never leak into LLM context
  for (const name of knownNames) {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length < 3) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const nameRegex = new RegExp(`\\b${escaped}\\b`, "gi");
    if (nameRegex.test(masked)) {
      masked = masked.replace(nameRegex, (m) => getToken(m, "NAME", "FULL_NAME"));
    }
  }

  for (const rule of RULES) {
    masked = masked.replace(rule.regex, (match) => {
      // Avoid double-masking already created token placeholders
      if (match.startsWith("[") && match.endsWith("]")) return match;
      return getToken(match, rule.prefix, rule.category);
    });
  }

  return {
    maskedText: masked,
    originalPreview: rawText.slice(0, 260),
    tokenCount: Object.keys(tokenMap).length,
    categoriesMasked: Array.from(categories),
    tokenMap,
  };
}

export function stableHash(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, 12);
}

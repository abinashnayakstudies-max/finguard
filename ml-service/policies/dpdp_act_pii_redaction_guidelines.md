# DPDP Act 2023 & Internal PII Redaction Policy for AI/LLM Calls
**Circular ID:** DPDP-2023/SEC-08 · FinGuard Data Minimization Standard

## Section 6 & 8 — Purpose Limitation and Data Minimization
Personal data processed for fraud triage may be shared with external inference APIs (such as large language models) only after irreversible or vault-tokenized redaction of direct identifiers including full names, UPI VPAs, mobile numbers, bank account numbers, Aadhaar numbers, PAN numbers, and email addresses.

## Section 8(5) — Tokenized Redaction & Audit Verification
Before any prompt exits the bank boundary to an LLM provider, the PII redaction gateway must replace sensitive entities with deterministic pseudonyms (e.g., `[VPA_01]`, `[PHONE_01]`, `[ACCT_01]`, `[AADHAAR_01]`, `[PAN_01]`, `[NAME_01]`), log the count and categories of masked tokens, and ensure raw PII never enters prompt traces or exported analytical summaries.

## Section 9 — Retention of Redacted Agent Traces
Redacted reasoning traces, tool call inputs/outputs, and citation verification scores shall be retained in append-only audit storage for regulatory inspection without exposing unmasked customer personal data to unauthorized reviewers.

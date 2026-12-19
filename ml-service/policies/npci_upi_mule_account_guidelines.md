# NPCI UPI Procedural Guidelines on Mule Accounts & Cyber Fraud Mitigation
**Circular ID:** NPCI/UPI/OC-189/2024-25 · Risk & Compliance Advisory

## Section 2.1 — Mule-Ring Identification & 2-Hop Network Analysis
PSP banks and TPAPs shall monitor beneficiary VPAs for mule-account typologies including high inbound sender fan-in within short rolling windows, rapid onward dispersal (pass-through ratio > 0.85 within 30 minutes), shared device fingerprints across distinct KYC identities, and 2-hop fund-layering graphs linking flagged accounts.

## Section 2.4 — Structuring & Threshold Evasion Detection
Repeated UPI transfers clustered just below ₹10,000, ₹25,000, or ₹50,000 thresholds within 10–60 minutes from the same sender or device constitute structuring risk signals and must be aggregated across linked VPAs rather than scored in isolation.

## Section 3.1 — Graduated 3-Tier Friction (Allow / Nudge / Hold)
To balance fraud prevention against genuine payment convenience and avoid excessive false positives, PSPs are encouraged to implement tiered interventions: (a) Allow for low-risk flows, (b) 30-second contextual bilingual warning nudges for medium-risk social-engineering patterns, and (c) temporary hold with analyst triage for high-risk mule or account-takeover events.

## Section 3.3 — Dynamic QR & Phishing / Social-Engineering Alerts
First-time collect requests, spoofed merchant handles, screen-share active sessions, and high-urgency phishing QR scans require prominent customer-facing warnings in English and vernacular languages (including Hindi) prior to UPI PIN authorization.

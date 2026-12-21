"""Generate FinGuard presentation visuals:
1. docs/images/architecture.png  (cascaded ML-to-Agent architecture diagram)
2. docs/images/demo.gif          (animated walkthrough GIF from real screenshots & plots)
"""

from __future__ import annotations

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
OUT_DIR = REPO_ROOT / "docs" / "images"
SHOT_DIR = REPO_ROOT / "docs" / "screenshots"
MPL_CFG = REPO_ROOT / "ml-service" / "artifacts" / ".mplconfig"
MPL_CFG.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("MPLCONFIGDIR", str(MPL_CFG))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
from PIL import Image, ImageDraw, ImageFont

BG = "#060e1c"
PANEL = "#0c192d"
BORDER = "#1e3a5f"
TEAL = "#2dd4bf"
BLUE = "#3b82f6"
AMBER = "#f59e0b"
ROSE = "#fb7185"
GREEN = "#34d399"
TEXT = "#f1f5f9"
MUTED = "#94a3b8"


def _box(ax, x, y, w, h, title, body, edge=BORDER, face=PANEL, title_color=TEXT, lw=1.6, title_size=10.5, compact=False):
    patch = FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.012,rounding_size=0.018",
        linewidth=lw, edgecolor=edge, facecolor=face,
    )
    ax.add_patch(patch)
    if compact:
        ax.text(x + w / 2, y + h * 0.68, title, ha="center", va="center",
                fontsize=title_size, fontweight="bold", color=title_color)
        ax.text(x + w / 2, y + h * 0.27, body, ha="center", va="center",
                fontsize=7.9, color=MUTED, linespacing=1.2)
    else:
        ax.text(x + w / 2, y + h - 0.032, title, ha="center", va="top",
                fontsize=title_size, fontweight="bold", color=title_color)
        ax.text(x + w / 2, y + h / 2 - 0.016, body, ha="center", va="center",
                fontsize=8.2, color=MUTED, linespacing=1.35)


def _arrow(ax, x1, y1, x2, y2, color=TEAL, lw=1.8, rad=0.0):
    arr = FancyArrowPatch(
        (x1, y1), (x2, y2),
        arrowstyle="-|>,head_length=6,head_width=3.6",
        color=color, linewidth=lw,
        connectionstyle=f"arc3,rad={rad}",
        mutation_scale=1.1,
    )
    ax.add_patch(arr)


def make_architecture() -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(14, 7.6), dpi=170)
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    # Header
    ax.text(0.03, 0.945, "FinGuard — Cascaded ML-to-Agent Architecture",
            fontsize=17, fontweight="bold", color=TEXT)
    ax.text(0.03, 0.905,
            "100% pre-settlement ML scoring  ·  Top ~4.8% escalated to PII-masked LangGraph.js agent  ·  Mandatory human approval gate",
            fontsize=9.8, color=MUTED)

    # Lane containers
    rt_lane = FancyBboxPatch((0.025, 0.56), 0.95, 0.30,
                             boxstyle="round,pad=0.01,rounding_size=0.02",
                             linewidth=1.1, edgecolor="#163252", facecolor="#081426")
    ax.add_patch(rt_lane)
    ax.text(0.04, 0.835, "REAL-TIME PRE-SETTLEMENT PATH  (100% of UPI Events)",
            fontsize=9.2, fontweight="bold", color=BLUE)

    esc_lane = FancyBboxPatch((0.025, 0.22), 0.95, 0.29,
                              boxstyle="round,pad=0.01,rounding_size=0.02",
                              linewidth=1.1, edgecolor="#3d2f18", facecolor="#0d1726")
    ax.add_patch(esc_lane)
    ax.text(0.04, 0.485, "ESCALATED INVESTIGATION PATH  (HOLD Tier Only · ~4.8% of Traffic)",
            fontsize=9.2, fontweight="bold", color=AMBER)

    # Ops / Monitoring strip
    ops_lane = FancyBboxPatch((0.025, 0.042), 0.95, 0.142,
                              boxstyle="round,pad=0.01,rounding_size=0.02",
                              linewidth=1.1, edgecolor="#183c3b", facecolor="#071a1f")
    ax.add_patch(ops_lane)
    ax.text(0.04, 0.165, "CLOSED-LOOP OPS, SECURITY & OBSERVABILITY",
            fontsize=8.6, fontweight="bold", color=TEAL)

    # Real-time boxes
    _box(ax, 0.045, 0.60, 0.18, 0.19, "1. UPI Payment Event",
         "Client / POST /api/check\nExpress + Rate Limiter\nX-Request-Id + JSON Logs",
         edge=BLUE, title_color=TEXT)
    _box(ax, 0.275, 0.60, 0.21, 0.19, "2. ML Scoring + SHAP",
         "FastAPI · HistGradientBoosting\n16 point-in-time signals\nScore p95: 7.5–21.8 ms\nw/ SHAP+CF p95: 63–98 ms",
         edge=TEAL, title_color=TEAL)
    _box(ax, 0.535, 0.60, 0.19, 0.19, "3. 3-Tier Risk Router",
         "Val-tuned thresholds:\nALLOW  < 0.55\nNUDGE  0.55 – 0.70\nHOLD   ≥ 0.70",
         edge=AMBER, title_color=TEXT)
    _box(ax, 0.775, 0.71, 0.175, 0.095, "ALLOW  (95.1%)",
         "Zero friction · No LLM call",
         edge=GREEN, face="#0a201d", title_color=GREEN, title_size=9.5)
    _box(ax, 0.775, 0.585, 0.175, 0.095, "30s NUDGE  (0.1%)",
         "Hindi/EN warning + dispute",
         edge=AMBER, face="#22190c", title_color=AMBER, title_size=9.5)

    _arrow(ax, 0.228, 0.695, 0.272, 0.695, color=BLUE)
    _arrow(ax, 0.488, 0.695, 0.532, 0.695, color=TEAL)
    _arrow(ax, 0.728, 0.735, 0.772, 0.755, color=GREEN)
    _arrow(ax, 0.728, 0.655, 0.772, 0.633, color=AMBER)

    # Escalation path: clean stepped elbow strictly inside the gap between lanes
    ax.plot([0.63, 0.63, 0.142], [0.585, 0.533, 0.533], color=ROSE, lw=2.0, solid_capstyle="round")
    _arrow(ax, 0.142, 0.535, 0.142, 0.460, color=ROSE, lw=2.0)
    ax.text(0.41, 0.533, "HOLD ≥ 0.70  (4.82% escalation)", fontsize=8.3,
            fontweight="bold", color=ROSE, ha="center", va="center",
            bbox=dict(boxstyle="round,pad=0.24", facecolor=BG, edgecolor=ROSE, lw=1.0))

    # Escalated boxes
    _box(ax, 0.045, 0.255, 0.195, 0.19, "4a. DPDP PII Gateway",
         "Masks Name, VPA, Email,\nPhone, Account, Aadhaar, PAN\nDPDP-2023/SEC-08\nZero raw PII to LLM",
         edge=AMBER, title_color=TEXT)
    _box(ax, 0.275, 0.255, 0.195, 0.19, "4b. 2-Hop Mule Graph",
         "LangGraph.js fan-in &\nlayering detector\nSurfaces root mule nodes\n+ edge amounts (masked)",
         edge=AMBER, title_color=TEXT)
    _box(ax, 0.505, 0.255, 0.20, 0.19, "4c. Hybrid Policy RAG",
         "BM25 + TF-IDF cosine\n5 RBI/NPCI/FIU/DPDP docs\nDev-tuned abstention t=0.52\nLexical faithfulness: 92.9%",
         edge=AMBER, title_color=TEXT)
    _box(ax, 0.74, 0.255, 0.21, 0.19, "5. Human Approval Gate",
         "RBI Clause 4.3 sign-off\nApprove Freeze + FIU-IND\nSTR JSON Export  OR\nRelease False Positive",
         edge=TEAL, face="#0c2627", title_color=TEAL, lw=2.2)

    _arrow(ax, 0.243, 0.35, 0.272, 0.35, color=AMBER)
    _arrow(ax, 0.473, 0.35, 0.502, 0.35, color=AMBER)
    _arrow(ax, 0.708, 0.35, 0.737, 0.35, color=TEAL)

    # Ops boxes
    _box(ax, 0.045, 0.060, 0.28, 0.082, "Retraining Feedback Loop (JSONL)",
         "Officer decisions -> /api/feedback/stats & /export",
         edge=TEAL, title_size=9.2, compact=True)
    _box(ax, 0.355, 0.060, 0.29, 0.082, "PSI / KS Feature Drift Monitor",
         "Healthy maxPSI 0.10  ->  Shifted alert PSI 5.13",
         edge=TEAL, title_size=9.2, compact=True)
    _box(ax, 0.675, 0.060, 0.275, 0.082, "Auth, Fallback & Hardening",
         "scrypt + OTP · AUTH_SECRET guard · Parity fallback",
         edge=TEAL, title_size=9.2, compact=True)

    # Feedback return path cleanly in the gap between escalated & ops lanes
    ax.plot([0.845, 0.845, 0.185], [0.240, 0.198, 0.198], color=TEAL, lw=1.6, linestyle="--")
    _arrow(ax, 0.185, 0.198, 0.185, 0.155, color=TEAL, lw=1.6)
    ax.text(0.515, 0.198, "Analyst decisions feed retraining labels", fontsize=7.6,
            color=TEAL, ha="center", va="center",
            bbox=dict(boxstyle="round,pad=0.16", facecolor=BG, edgecolor=TEAL, lw=0.7))

    # Footer
    ax.text(0.5, 0.014,
            "Prototype on PaySim-schema + synthetic UPI behavioral signals · Metrics & model card: MODEL_CARD.md · React 19 + Node/TS + FastAPI",
            ha="center", fontsize=8.0, color=MUTED)

    out_path = OUT_DIR / "architecture.png"
    plt.tight_layout(pad=0.25)
    plt.savefig(out_path, dpi=170, facecolor=BG)
    plt.close(fig)
    return out_path


def _load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in (
        "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/DejaVuSans.ttf",
    ):
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def _make_slide(img_path: Path, step_label: str, caption: str, size=(1200, 740)) -> Image.Image:
    w, h = size
    bar_h = 84
    canvas = Image.new("RGB", (w, h), (6, 14, 28))
    src = Image.open(img_path).convert("RGB")

    # Fit image preserving aspect ratio inside top area
    max_w, max_h = w - 32, h - bar_h - 24
    scale = min(max_w / src.width, max_h / src.height)
    nw, nh = int(src.width * scale), int(src.height * scale)
    resized = src.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (w - nw) // 2
    oy = 14 + (max_h - nh) // 2
    canvas.paste(resized, (ox, oy))

    draw = ImageDraw.Draw(canvas)
    # Border around image
    draw.rectangle((ox - 1, oy - 1, ox + nw, oy + nh), outline=(30, 58, 95), width=2)
    # Bottom caption bar
    draw.rectangle((0, h - bar_h, w, h), fill=(10, 22, 42))
    draw.line((0, h - bar_h, w, h - bar_h), fill=(45, 212, 191), width=2)

    title_font = _load_font(22)
    cap_font = _load_font(17)
    draw.text((28, h - bar_h + 14), step_label, fill=(45, 212, 191), font=title_font)
    draw.text((28, h - bar_h + 46), caption, fill=(226, 232, 240), font=cap_font)
    return canvas


def make_demo_gif() -> Path:
    slides_spec = [
        (OUT_DIR / "architecture.png", "1 / 6  ·  Cascaded ML-to-Agent Architecture",
         "100% pre-settlement scoring in milliseconds; top ~4.8% HOLD cases escalate to PII-masked LangGraph.js + human sign-off."),
        (SHOT_DIR / "signin.png", "2 / 6  ·  Split-Panel Sign-in & 2-Step Email OTP",
         "scrypt-hashed auth + optional Gmail SMTP / Resend OTP signup + live Render cold-start status pill."),
        (SHOT_DIR / "dashboard.png", "3 / 6  ·  Analyst Console: Held Payments First",
         "Work-first triage queue with amount, receiver, risk score, SHAP reason, and semantic color (red = Hold, amber = Nudge)."),
        (SHOT_DIR / "model-performance.png", "4 / 6  ·  Model Performance: Real Kaggle PaySim & Stress Test",
         "6.36M PaySim rows (2.77M TRANSFER/CASH_OUT, 0.8656 pre-settlement vs 0.9193 leaky), 5-seed hard drop & cost curve."),
        (SHOT_DIR / "policy-rag.png", "5 / 6  ·  Hybrid RBI / NPCI Policy RAG Assistant",
         "BM25 + TF-IDF retrieval over 5 regulatory circulars with dev-tuned abstention (t=0.52) and citation faithfulness."),
        (OUT_DIR / "pr_curves.png", "6 / 6  ·  Honest Evaluation: Clean vs Hard / Noisy Split",
         "Label noise (1.2%), overlap, and new fraud typologies drop PR-AUC from 0.992 → 0.772 ± 0.038 (5-seed mean)."),
    ]
    frames = [_make_slide(p, title, cap) for p, title, cap in slides_spec]
    # Convert with adaptive palette for crisp dark-mode GIF quality
    p_frames = [f.convert("P", palette=Image.Palette.ADAPTIVE, colors=256) for f in frames]
    out_path = OUT_DIR / "demo.gif"
    p_frames[0].save(
        out_path,
        save_all=True,
        append_images=p_frames[1:],
        duration=2800,
        loop=0,
        optimize=True,
    )
    return out_path


def main() -> None:
    arch = make_architecture()
    gif = make_demo_gif()
    print(f"Created {arch} ({arch.stat().st_size // 1024} KB)")
    print(f"Created {gif} ({gif.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()

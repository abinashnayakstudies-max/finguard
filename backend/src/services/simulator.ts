import { ScenarioType, UpiEvent } from "../types";

const NAMES = [
  "Aarav Sharma",
  "Priya Nair",
  "Rohan Verma",
  "Ananya Iyer",
  "Vikram Deshmukh",
  "Sneha Kulkarni",
  "Kabir Mehta",
  "Divya Menon",
  "Arjun Reddy",
  "Neha Joshi",
];

const PAYEES = [
  { name: "Blinkit Grocery", vpa: "blinkit@icici", bank: "ICICI" },
  { name: "Swiggy Instamart", vpa: "swiggy@axisbank", bank: "Axis" },
  { name: "BSES Electricity", vpa: "bsesbill@hdfcbank", bank: "HDFC" },
  { name: "Apollo Pharmacy", vpa: "apollo@sbi", bank: "SBI" },
];

const MULE_HUBS = [
  { name: "QuickCash Traders", vpa: "quickcash.hub@ybl", bank: "Yes Bank" },
  { name: "Apex Digital Solutions", vpa: "apex.relay99@paytm", bank: "Paytm PB" },
  { name: "FastRefund Desk", vpa: "kyc.refund.help@okaxis", bank: "Axis" },
  { name: "Nova Services", vpa: "nova.express@ibl", bank: "ICICI" },
];

const CITIES = ["Bengaluru", "Mumbai", "Hyderabad", "Pune", "Delhi NCR", "Chennai", "Jaipur", "Kolkata"];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randFloat(min: number, max: number): number {
  return Number((Math.random() * (max - min) + min).toFixed(2));
}

function randomDigits(len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) out += String(randInt(0, 9));
  return out;
}

let seq = 1000;

export function generateUpiEvent(forcedScenario?: ScenarioType): UpiEvent {
  seq += 1;
  const roll = Math.random();
  const scenario: ScenarioType =
    forcedScenario ??
    (roll < 0.68
      ? "normal"
      : roll < 0.78
      ? "social_engineering"
      : roll < 0.86
      ? "mule_ring"
      : roll < 0.92
      ? "structuring"
      : roll < 0.96
      ? "sim_swap"
      : "phishing_qr");

  const senderName = pick(NAMES);
  const slug = senderName.toLowerCase().replace(/\s+/g, ".");
  const senderPhone = `+91 ${randInt(7, 9)}${randomDigits(9)}`;
  const senderAccount = `50100${randomDigits(9)}`;
  const senderAadhaar = `${randInt(2000, 9999)} ${randInt(1000, 9999)} ${randInt(1000, 9999)}`;
  const senderPan = `ABCDE${randInt(1000, 9999)}K`;
  const senderVpa = `${slug}@okhdfcbank`;
  const city = pick(CITIES);

  const base: UpiEvent = {
    txId: `UPI${Date.now().toString().slice(-6)}${seq}`,
    timestamp: new Date().toISOString(),
    scenario,
    senderName,
    senderVpa,
    senderPhone,
    senderAccount,
    senderAadhaar,
    senderPan,
    payeeName: pick(PAYEES).name,
    payeeVpa: pick(PAYEES).vpa,
    payeeBank: "HDFC",
    amount: randInt(180, 3200),
    senderAvgAmount30d: randInt(900, 3200),
    oldBalanceOrig: randInt(18_000, 140_000),
    hourOfDay: randInt(9, 21),
    txVelocity10m: randInt(1, 2),
    txVelocity1h: randInt(1, 4),
    isNewPayee: Math.random() < 0.2,
    payeeFanIn1h: randInt(1, 3),
    payeePassThroughRatio: randFloat(0.08, 0.34),
    deviceId: `dev-${randomDigits(8)}`,
    deviceAccountCount: 1,
    simSwapHoursAgo: randInt(180, 720),
    screenShareActive: false,
    isCollectRequest: false,
    nearThresholdStructuring: 0,
    payeeRiskPrior: randFloat(0.02, 0.14),
    geoVelocityKmh: randFloat(5, 45),
    city,
    narration: "Everyday UPI payment",
  };

  if (scenario === "normal") {
    const p = pick(PAYEES);
    base.payeeName = p.name;
    base.payeeVpa = p.vpa;
    base.payeeBank = p.bank;
    base.narration = `Payment to ${p.name}`;
    return base;
  }

  const hub = pick(MULE_HUBS);
  base.payeeName = hub.name;
  base.payeeVpa = hub.vpa;
  base.payeeBank = hub.bank;
  base.isNewPayee = true;

  if (scenario === "mule_ring") {
    base.amount = randInt(14_500, 44_000);
    base.senderAvgAmount30d = randInt(800, 2_100);
    base.oldBalanceOrig = base.amount + randInt(1200, 6500);
    base.hourOfDay = randInt(1, 4);
    base.txVelocity10m = randInt(4, 8);
    base.txVelocity1h = randInt(8, 16);
    base.payeeFanIn1h = randInt(12, 24);
    base.payeePassThroughRatio = randFloat(0.84, 0.98);
    base.deviceId = "dev-MULE9941";
    base.deviceAccountCount = randInt(4, 6);
    base.payeeRiskPrior = randFloat(0.68, 0.93);
    base.geoVelocityKmh = randFloat(120, 480);
    base.narration = "Urgent vendor settlement";
  } else if (scenario === "structuring") {
    const ceiling = pick([10_000, 25_000, 50_000]);
    base.amount = ceiling - randInt(80, 750);
    base.senderAvgAmount30d = randInt(1_500, 4_000);
    base.oldBalanceOrig = base.amount + randInt(12_000, 45_000);
    base.txVelocity10m = randInt(3, 6);
    base.txVelocity1h = randInt(6, 12);
    base.payeeFanIn1h = randInt(6, 13);
    base.payeePassThroughRatio = randFloat(0.64, 0.88);
    base.nearThresholdStructuring = 1;
    base.deviceAccountCount = randInt(2, 4);
    base.payeeRiskPrior = randFloat(0.45, 0.78);
    base.narration = `Split transfer #${randInt(2, 5)}`;
  } else if (scenario === "sim_swap") {
    base.amount = randInt(28_000, 78_000);
    base.senderAvgAmount30d = randInt(1_000, 2_800);
    base.oldBalanceOrig = base.amount + randInt(500, 2_800);
    base.hourOfDay = randInt(0, 4);
    base.txVelocity10m = randInt(3, 5);
    base.txVelocity1h = randInt(4, 8);
    base.payeeFanIn1h = randInt(5, 11);
    base.payeePassThroughRatio = randFloat(0.72, 0.95);
    base.simSwapHoursAgo = randFloat(1.5, 14.0);
    base.deviceAccountCount = randInt(3, 5);
    base.geoVelocityKmh = randFloat(680, 1850);
    base.payeeRiskPrior = randFloat(0.55, 0.86);
    base.narration = "IMPS/UPI emergency transfer";
  } else if (scenario === "social_engineering") {
    base.amount = randInt(4_200, 19_500);
    base.senderAvgAmount30d = randInt(900, 2_600);
    base.oldBalanceOrig = base.amount + randInt(4_000, 26_000);
    base.isCollectRequest = true;
    base.screenShareActive = true;
    base.payeeFanIn1h = randInt(4, 9);
    base.payeePassThroughRatio = randFloat(0.55, 0.82);
    base.payeeRiskPrior = randFloat(0.32, 0.62);
    base.narration = "KYC cashback verification collect";
  } else {
    // phishing_qr
    base.amount = randInt(3_500, 15_000);
    base.senderAvgAmount30d = randInt(850, 2_400);
    base.isCollectRequest = true;
    base.screenShareActive = Math.random() < 0.55;
    base.payeeFanIn1h = randInt(4, 8);
    base.payeePassThroughRatio = randFloat(0.42, 0.72);
    base.payeeRiskPrior = randFloat(0.28, 0.58);
    base.narration = "Scan QR to receive OLX refund";
  }

  return base;
}

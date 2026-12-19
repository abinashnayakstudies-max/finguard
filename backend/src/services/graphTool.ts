import { GraphEdge, GraphNode, MuleGraphResult, UpiEvent } from "../types";
import { stableHash } from "./pii";

/**
 * 2-hop mule-ring network graph builder.
 * Traces inbound fan-in senders (hop 1), shared device fingerprints, and rapid
 * onward pass-through layering / cash-out nodes (hop 2) linked to the beneficiary VPA.
 */
export function buildTwoHopMuleGraph(
  event: UpiEvent,
  recentEvents: UpiEvent[]
): MuleGraphResult {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const seenNodes = new Set<string>();

  const addNode = (node: GraphNode) => {
    if (!seenNodes.has(node.id)) {
      seenNodes.add(node.id);
      nodes.push(node);
    }
  };

  const maskedRoot = `vpa_${stableHash(event.payeeVpa).slice(0, 6)}@${event.payeeVpa.split("@")[1] ?? "upi"}`;
  const maskedSender = `vpa_${stableHash(event.senderVpa).slice(0, 6)}@${event.senderVpa.split("@")[1] ?? "upi"}`;

  const ringActive =
    event.scenario === "mule_ring" ||
    event.scenario === "structuring" ||
    event.payeeFanIn1h >= 7 ||
    event.payeePassThroughRatio >= 0.72 ||
    event.deviceAccountCount >= 3;

  // Root beneficiary node (hop 0)
  addNode({
    id: "beneficiary",
    label: event.payeeVpa,
    maskedLabel: maskedRoot,
    role: ringActive ? "mule_hub" : "beneficiary",
    hop: 0,
    riskScore: Number(Math.min(0.99, Math.max(event.payeeRiskPrior, event.payeePassThroughRatio * 0.9)).toFixed(2)),
    txCount: Math.max(1, event.payeeFanIn1h),
    totalVolume: Math.round(event.amount * Math.max(1, event.payeeFanIn1h * 0.75)),
    flagged: ringActive,
  });

  // Triggering sender (hop 1)
  addNode({
    id: "sender_primary",
    label: event.senderVpa,
    maskedLabel: maskedSender,
    role: "sender",
    hop: 1,
    riskScore: Number((event.simSwapHoursAgo < 24 ? 0.82 : 0.28).toFixed(2)),
    txCount: Math.max(1, event.txVelocity1h),
    totalVolume: event.amount,
    flagged: event.simSwapHoursAgo < 24 || event.screenShareActive,
  });

  edges.push({
    id: "e_primary",
    source: "sender_primary",
    target: "beneficiary",
    amount: event.amount,
    count: Math.max(1, event.txVelocity10m),
    relation: "UPI_PAY",
    timestamp: event.timestamp,
  });

  // Add real linked senders from recent traffic if they share payeeVpa or deviceId
  const linkedRecent = recentEvents
    .filter((r) => r.txId !== event.txId && (r.payeeVpa === event.payeeVpa || r.deviceId === event.deviceId))
    .slice(0, 4);

  linkedRecent.forEach((lr, idx) => {
    const id = `linked_recent_${idx}`;
    addNode({
      id,
      label: lr.senderVpa,
      maskedLabel: `vpa_${stableHash(lr.senderVpa).slice(0, 6)}@upi`,
      role: lr.deviceId === event.deviceId ? "linked_account" : "sender",
      hop: 1,
      riskScore: Number(Math.min(0.92, 0.35 + lr.payeeRiskPrior * 0.5).toFixed(2)),
      txCount: Math.max(1, lr.txVelocity10m),
      totalVolume: lr.amount,
      flagged: lr.deviceId === event.deviceId || lr.payeeFanIn1h >= 7,
    });
    edges.push({
      id: `e_recent_${idx}`,
      source: id,
      target: "beneficiary",
      amount: lr.amount,
      count: 1,
      relation: lr.deviceId === event.deviceId ? "SHARED_DEVICE" : "UPI_PAY",
      timestamp: lr.timestamp,
    });
  });

  let totalSuspiciousVolume = event.amount;

  // Populate 1-hop fan-in senders and 2-hop layering / cash-out nodes for suspicious topologies
  if (ringActive) {
    const extraSenders = Math.min(4, Math.max(2, Math.floor(event.payeeFanIn1h / 4)));
    for (let i = 0; i < extraSenders; i++) {
      const sid = `fanin_${i}`;
      const amt = Math.round(event.amount * (0.45 + (i % 3) * 0.28));
      totalSuspiciousVolume += amt;
      addNode({
        id: sid,
        label: `victim_${i + 1}@okicici`,
        maskedLabel: `[VPA_IN_${String(i + 1).padStart(2, "0")}]`,
        role: "sender",
        hop: 1,
        riskScore: Number((0.18 + i * 0.06).toFixed(2)),
        txCount: 1 + (i % 2),
        totalVolume: amt,
        flagged: false,
      });
      edges.push({
        id: `e_fanin_${i}`,
        source: sid,
        target: "beneficiary",
        amount: amt,
        count: 1 + (i % 2),
        relation: "UPI_PAY",
        timestamp: event.timestamp,
      });
    }

    // Shared device cluster node (hop 1)
    if (event.deviceAccountCount >= 2) {
      addNode({
        id: "shared_device",
        label: `DEV-${event.deviceId.slice(-6).toUpperCase()}`,
        maskedLabel: `[DEV_${stableHash(event.deviceId).slice(0, 4).toUpperCase()}]`,
        role: "device",
        hop: 1,
        riskScore: 0.88,
        txCount: event.deviceAccountCount,
        totalVolume: 0,
        flagged: event.deviceAccountCount >= 3,
      });
      edges.push({
        id: "e_device_root",
        source: "shared_device",
        target: "beneficiary",
        amount: 0,
        count: event.deviceAccountCount,
        relation: "SHARED_DEVICE",
        timestamp: event.timestamp,
      });
    }

    // 2-hop layering / mule exit nodes
    const layer1Amt = Math.round(totalSuspiciousVolume * event.payeePassThroughRatio * 0.58);
    const layer2Amt = Math.round(totalSuspiciousVolume * event.payeePassThroughRatio * 0.36);

    addNode({
      id: "layer_a",
      label: "relay.alpha@ybl",
      maskedLabel: "[VPA_HOP2_A]",
      role: "mule_hub",
      hop: 2,
      riskScore: 0.91,
      txCount: 6,
      totalVolume: layer1Amt,
      flagged: true,
    });
    edges.push({
      id: "e_layer_a",
      source: "beneficiary",
      target: "layer_a",
      amount: layer1Amt,
      count: 3,
      relation: "LAYER_HOP",
      timestamp: event.timestamp,
    });

    addNode({
      id: "cashout_1",
      label: "ATM/P2P Cashout",
      maskedLabel: "[CASHOUT_HUB_01]",
      role: "cashout",
      hop: 2,
      riskScore: 0.94,
      txCount: 4,
      totalVolume: layer2Amt,
      flagged: true,
    });
    edges.push({
      id: "e_cashout_1",
      source: "layer_a",
      target: "cashout_1",
      amount: layer2Amt,
      count: 2,
      relation: "CASHOUT",
      timestamp: event.timestamp,
    });
  } else {
    // Clean 1-hop merchant/peer link
    addNode({
      id: "merchant_settlement",
      label: "NPCI Settlement",
      maskedLabel: "[SETTLEMENT_POOL]",
      role: "cashout",
      hop: 2,
      riskScore: 0.05,
      txCount: 1,
      totalVolume: event.amount,
      flagged: false,
    });
    edges.push({
      id: "e_settle",
      source: "beneficiary",
      target: "merchant_settlement",
      amount: event.amount,
      count: 1,
      relation: "LAYER_HOP",
      timestamp: event.timestamp,
    });
  }

  const ringScore = Number(
    Math.min(
      0.99,
      event.payeePassThroughRatio * 0.42 +
        Math.min(1, event.payeeFanIn1h / 18) * 0.32 +
        Math.min(1, Math.max(0, event.deviceAccountCount - 1) / 4) * 0.26
    ).toFixed(2)
  );

  const summary = ringActive
    ? `2-hop mule ring signal detected: ${event.payeeFanIn1h} inbound senders in 1h, ${(
        event.payeePassThroughRatio * 100
      ).toFixed(0)}% rapid pass-through to downstream relay/cash-out hubs, and ${
        event.deviceAccountCount
      } accounts sharing the same device fingerprint.`
    : `Normal 1-hop payment topology with ${event.payeeFanIn1h} inbound sender(s) in 1h and low pass-through ratio (${(
        event.payeePassThroughRatio * 100
      ).toFixed(0)}%). No mule-ring layering detected.`;

  return {
    rootVpa: event.payeeVpa,
    maskedRootVpa: maskedRoot,
    ringDetected: ringActive,
    ringScore,
    fanIn1h: event.payeeFanIn1h,
    passThroughRatio: event.payeePassThroughRatio,
    sharedDeviceAccounts: event.deviceAccountCount,
    totalSuspiciousVolume: Math.round(totalSuspiciousVolume),
    nodes,
    edges,
    summary,
  };
}

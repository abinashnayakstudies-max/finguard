import { useState } from "react";
import { Eye, EyeOff, Network, ShieldAlert } from "lucide-react";
import { GraphNode, MuleGraphResult } from "../types";

interface Props {
  graph?: MuleGraphResult;
}

export function MuleGraphView({ graph }: Props) {
  const [masked, setMasked] = useState(true);
  const [activeNode, setActiveNode] = useState<GraphNode | null>(null);

  if (!graph) {
    return (
      <div className="p-8 text-center text-sm text-slate-400">
        No 2-hop graph data available for this event.
      </div>
    );
  }

  // Dynamic layered layout across hops 1 -> 0 -> 2 so many fan-in nodes never overlap
  const width = 760;
  const hop1 = graph.nodes.filter((n) => n.hop === 1);
  const hop0 = graph.nodes.filter((n) => n.hop === 0);
  const hop2 = graph.nodes.filter((n) => n.hop === 2);
  const maxRows = Math.max(hop1.length, hop0.length, hop2.length, 3);
  const height = Math.max(360, maxRows * 68 + 40);
  const pos = new Map<string, { x: number; y: number }>();

  hop1.forEach((n, i) => {
    const gap = (height - 40) / (hop1.length + 1);
    pos.set(n.id, { x: 118, y: 20 + gap * (i + 1) });
  });
  hop0.forEach((n, i) => {
    const gap = (height - 40) / (hop0.length + 1);
    pos.set(n.id, { x: 375, y: 20 + gap * (i + 1) });
  });
  hop2.forEach((n, i) => {
    const x = i === 0 ? 565 : 675;
    const y = hop2.length === 1 ? height / 2 : height / 2 + (i - (hop2.length - 1) / 2) * 120;
    pos.set(n.id, { x, y });
  });

  const nodeColor = (n: GraphNode) => {
    if (n.role === "mule_hub") return { fill: "#2a1220", stroke: "#f43f5e", text: "#fda4af" };
    if (n.role === "cashout") return { fill: "#2b161b", stroke: "#ef4444", text: "#fca5a5" };
    if (n.role === "device") return { fill: "#2b200d", stroke: "#f59e0b", text: "#fcd34d" };
    if (n.role === "linked_account") return { fill: "#261b12", stroke: "#fb923c", text: "#fdba74" };
    if (n.flagged) return { fill: "#26151f", stroke: "#fb7185", text: "#fecdd3" };
    return { fill: "#0e2234", stroke: "#2dd4bf", text: "#99f6e4" };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-teal-300" />
          <span className="text-sm font-semibold text-white">Interactive 2-Hop Mule Network</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ${
              graph.ringDetected
                ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                : "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
            }`}
          >
            {graph.ringDetected
              ? `Ring Detected · ${(graph.ringScore * 100).toFixed(0)}%`
              : "Clean Topology"}
          </span>
        </div>

        <button
          onClick={() => setMasked((m) => !m)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#081220] border border-[#1b2c46] text-slate-300 hover:text-white cursor-pointer"
        >
          {masked ? <Eye className="w-3.5 h-3.5 text-teal-300" /> : <EyeOff className="w-3.5 h-3.5 text-amber-300" />}
          {masked ? "Showing PII-Masked" : "Showing Raw VPAs"}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          { k: "Inbound Fan-In (1h)", v: String(graph.fanIn1h) },
          { k: "Pass-Through Ratio", v: `${(graph.passThroughRatio * 100).toFixed(0)}%` },
          { k: "Shared Device Accts", v: String(graph.sharedDeviceAccounts) },
          { k: "Suspicious Volume", v: `₹${graph.totalSuspiciousVolume.toLocaleString("en-IN")}` },
        ].map((stat) => (
          <div
            key={stat.k}
            className="bg-[#081220] border border-[#192a43] rounded-xl px-3 py-2"
          >
            <div className="text-[10px] uppercase tracking-wider text-slate-400">{stat.k}</div>
            <div className="text-sm font-mono font-bold text-white mt-0.5">{stat.v}</div>
          </div>
        ))}
      </div>

      {/* Interactive SVG Graph */}
      <div className="bg-[#07101d] border border-[#1b2c46] rounded-2xl overflow-hidden">
        <div className="grid grid-cols-3 text-center px-3 py-2 border-b border-[#15243b] bg-[#0a1526] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <span>Hop 1 · Senders / Device</span>
          <span>Hop 0 · Beneficiary</span>
          <span>Hop 2 · Relay / Cashout</span>
        </div>

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto max-h-[520px] select-none block">
          <defs>
            <marker id="arrowMint" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
              <path d="M0,0 L0,6 L7,3 z" fill="#2dd4bf" />
            </marker>
            <marker id="arrowRose" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
              <path d="M0,0 L0,6 L7,3 z" fill="#fb7185" />
            </marker>
            <marker id="arrowAmber" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
              <path d="M0,0 L0,6 L7,3 z" fill="#fbbf24" />
            </marker>
          </defs>

          {/* Subtle lane dividers */}
          <line x1="252" y1="12" x2="252" y2={height - 12} stroke="#16253b" strokeDasharray="4 4" />
          <line x1="492" y1="12" x2="492" y2={height - 12} stroke="#16253b" strokeDasharray="4 4" />

          {/* Edges */}
          {graph.edges.map((e) => {
            const s = pos.get(e.source);
            const t = pos.get(e.target);
            if (!s || !t) return null;
            const isLayer = e.relation === "LAYER_HOP" || e.relation === "CASHOUT";
            const isDevice = e.relation === "SHARED_DEVICE";
            const stroke = isLayer ? "#fb7185" : isDevice ? "#fbbf24" : "#2dd4bf";
            const marker = isLayer ? "url(#arrowRose)" : isDevice ? "url(#arrowAmber)" : "url(#arrowMint)";
            const lx = s.x + (t.x - s.x) * 0.56;
            const ly = s.y + (t.y - s.y) * 0.56;
            const amtLabel = `₹${Math.round(e.amount).toLocaleString("en-IN")}`;

            return (
              <g key={e.id}>
                <line
                  x1={s.x + (s.x < t.x ? 25 : -25)}
                  y1={s.y}
                  x2={t.x - (s.x < t.x ? 30 : -30)}
                  y2={t.y}
                  stroke={stroke}
                  strokeOpacity={0.72}
                  strokeWidth={isLayer ? 2.4 : 1.6}
                  strokeDasharray={isLayer || isDevice ? "6 4" : undefined}
                  className={isLayer ? "edge-flow" : undefined}
                  markerEnd={marker}
                />
                {e.amount > 0 && (
                  <g transform={`translate(${lx}, ${ly})`}>
                    <rect
                      x={-34}
                      y={-8}
                      width={68}
                      height={15}
                      rx={4}
                      fill="#07101d"
                      fillOpacity={0.92}
                      stroke="#1b2c46"
                      strokeWidth={0.8}
                    />
                    <text
                      textAnchor="middle"
                      dy="3.5"
                      className="fill-slate-300 text-[9px] font-mono"
                    >
                      {amtLabel}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {graph.nodes.map((n) => {
            const p = pos.get(n.id);
            if (!p) return null;
            const c = nodeColor(n);
            const isSelected = activeNode?.id === n.id;
            const r = n.hop === 0 ? 28 : 20;

            return (
              <g
                key={n.id}
                transform={`translate(${p.x}, ${p.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${n.role.replace("_", " ")} node ${n.maskedLabel}`}
                onClick={() => setActiveNode(n)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveNode(n);
                  }
                }}
                className="cursor-pointer"
              >
                {n.flagged && (
                  <circle
                    r={r + 5}
                    fill="none"
                    stroke={c.stroke}
                    strokeOpacity={0.28}
                    strokeWidth={2}
                  />
                )}
                <circle
                  r={r}
                  fill={c.fill}
                  stroke={isSelected ? "#ffffff" : c.stroke}
                  strokeWidth={isSelected ? 2.6 : 2}
                />
                <text
                  textAnchor="middle"
                  dy="4"
                  fill={c.text}
                  className="text-[10px] font-mono font-bold"
                >
                  {Math.round(n.riskScore * 100)}%
                </text>
                <text
                  textAnchor="middle"
                  dy={r + 14}
                  className="fill-slate-200 text-[10px] font-medium"
                >
                  {(masked ? n.maskedLabel : n.label).slice(0, 18)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Summary & Clicked Node Inspector */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-[#081220] border border-[#192a43] rounded-xl p-3 text-xs text-slate-300 leading-relaxed flex gap-2">
          <ShieldAlert className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
          <div>{graph.summary}</div>
        </div>

        <div className="bg-[#081220] border border-[#192a43] rounded-xl p-3 text-xs text-slate-300">
          {activeNode ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-white">
                  {masked ? activeNode.maskedLabel : activeNode.label}
                </span>
                <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-teal-300">
                  {activeNode.role.replace("_", " ")} · hop {activeNode.hop}
                </span>
              </div>
              <div className="text-slate-400 font-mono">
                Risk: {(activeNode.riskScore * 100).toFixed(0)}% · Txns: {activeNode.txCount} · Vol: ₹
                {activeNode.totalVolume.toLocaleString("en-IN")}
              </div>
            </div>
          ) : (
            <div className="text-slate-500">Click any node in the graph to inspect risk metadata.</div>
          )}
        </div>
      </div>
    </div>
  );
}

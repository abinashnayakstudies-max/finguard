import { config } from "../config";
import { POLICY_CORPUS } from "../data/policies";
import { PolicyCitation } from "../types";

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "not", "but", "can", "will", "all", "any", "into", "under",
  "must", "shall", "may", "than", "their", "such", "when", "where", "which",
  "who", "what", "how", "why", "its", "also", "per", "via", "about", "does",
]);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
    (t) => t.length > 1 && !STOP_WORDS.has(t)
  );
}

function localHybridSearch(query: string, topK = 3): {
  backend: string;
  results: PolicyCitation[];
  faithfulness: number;
} {
  const qTokens = tokenize(query);
  const qSet = new Set(qTokens);
  const docTokens = POLICY_CORPUS.map((c) => tokenize(`${c.document} ${c.circularId} ${c.clause} ${c.text}`));
  const avgDl = docTokens.reduce((a, b) => a + b.length, 0) / Math.max(1, docTokens.length);
  const df = new Map<string, number>();
  for (const toks of docTokens) {
    for (const t of new Set(toks)) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }

  const nDocs = docTokens.length;
  const bm25Scores = docTokens.map((toks) => {
    const tf = new Map<string, number>();
    toks.forEach((t) => tf.set(t, (tf.get(t) ?? 0) + 1));
    let score = 0;
    for (const qt of qTokens) {
      const freq = tf.get(qt) ?? 0;
      if (!freq) continue;
      const docFreq = df.get(qt) ?? 0;
      const idf = Math.log(1 + (nDocs - docFreq + 0.5) / (docFreq + 0.5));
      const denom = freq + 1.5 * (1 - 0.75 + (0.75 * toks.length) / Math.max(1, avgDl));
      score += (idf * freq * 2.5) / denom;
    }
    return score;
  });

  // TF-IDF cosine proxy for dense semantic branch
  const tfidfVec = (toks: string[]) => {
    const m = new Map<string, number>();
    toks.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1));
    let norm = 0;
    const out = new Map<string, number>();
    for (const [t, f] of m.entries()) {
      const idf = Math.log(1 + nDocs / (1 + (df.get(t) ?? 0)));
      const w = (1 + Math.log(f)) * idf;
      out.set(t, w);
      norm += w * w;
    }
    return { out, norm: Math.sqrt(norm) || 1 };
  };

  const qVec = tfidfVec(qTokens);
  const vecScores = docTokens.map((toks) => {
    const dVec = tfidfVec(toks);
    let dot = 0;
    for (const [t, qw] of qVec.out.entries()) {
      const dw = dVec.out.get(t);
      if (dw) dot += qw * dw;
    }
    return dot / (qVec.norm * dVec.norm);
  });

  const rankOf = (arr: number[]) => {
    const order = arr.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
    const ranks = new Array<number>(arr.length).fill(arr.length);
    order.forEach((o, r) => {
      ranks[o.i] = r + 1;
    });
    return ranks;
  };
  const bm25Ranks = rankOf(bm25Scores);
  const vecRanks = rankOf(vecScores);

  const reranked: PolicyCitation[] = POLICY_CORPUS.map((chunk, idx) => {
    const dSet = new Set(docTokens[idx]);
    const overlap = [...qSet].filter((t) => dSet.has(t)).length / Math.max(1, qSet.size);
    const rrf = 1 / (60 + bm25Ranks[idx]) + 1 / (60 + vecRanks[idx]);
    const rerankScore = 0.45 * (rrf * 30) + 0.35 * vecScores[idx] + 0.2 * overlap;
    return {
      ...chunk,
      bm25Score: Number(bm25Scores[idx].toFixed(4)),
      vectorScore: Number(vecScores[idx].toFixed(4)),
      rerankScore: Number(rerankScore.toFixed(4)),
    };
  })
    .sort((a, b) => b.rerankScore - a.rerankScore)
    .slice(0, topK);

  const faithfulness = verifyFaithfulness(query, reranked);
  return { backend: "local_hybrid_bm25_tfidf", results: reranked, faithfulness };
}

export function verifyFaithfulness(claim: string, citations: PolicyCitation[]): number {
  const claimTokens = new Set(tokenize(claim));
  if (!claimTokens.size || !citations.length) return 0;
  const citeTokens = new Set<string>();
  for (const c of citations) {
    tokenize(`${c.document} ${c.circularId} ${c.clause} ${c.text}`).forEach((t) => citeTokens.add(t));
  }
  const hit = [...claimTokens].filter((t) => citeTokens.has(t)).length;
  return Number(Math.min(0.99, Math.max(0.0, hit / claimTokens.size)).toFixed(4));
}

export async function queryPolicyRag(query: string, topK = 3): Promise<{
  backend: string;
  results: PolicyCitation[];
  faithfulness: number;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 900);
  try {
    const resp = await fetch(`${config.mlServiceUrl}/rag/query`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.mlInternalToken ? { "X-Internal-Token": config.mlInternalToken } : {}),
      },
      signal: controller.signal,
      body: JSON.stringify({ query, topK }),
    });
    if (!resp.ok) return localHybridSearch(query, topK);
    const data = (await resp.json()) as {
      backend: string;
      results: PolicyCitation[];
      faithfulness: number;
    };
    return data;
  } catch {
    return localHybridSearch(query, topK);
  } finally {
    clearTimeout(timeout);
  }
}

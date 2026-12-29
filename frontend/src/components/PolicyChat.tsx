import { useEffect, useState } from "react";
import { BookOpen, Send, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { askPolicyChat } from "../api";
import { PolicyCitation } from "../types";

const STORAGE_KEY = "finguard_policy_chat_v1";

interface Message {
  role: "user" | "assistant";
  text: string;
  faithfulness?: number;
  ragBackend?: string;
  source?: string;
  citations?: PolicyCitation[];
}

const WELCOME_MSG: Message = {
  role: "assistant",
  text: "Ask me anything about FinGuard's indexed RBI, NPCI UPI, FIU-IND PMLA, and DPDP Act 2023 compliance circulars. Every answer uses hybrid BM25 + TF-IDF vector retrieval, reranking, and faithfulness verification.",
  faithfulness: 1,
  ragBackend: "hybrid_bm25_tfidf",
};

const SAMPLE_QUESTIONS = [
  "Can an AI agent permanently freeze an account without human approval?",
  "What are the 2-hop mule network signals under NPCI OC-189?",
  "How many working days to file an FIU-IND STR?",
  "What PII must be redacted under DPDP Act before calling an LLM?",
  "What is the tipping-off rule for customer warnings?",
];

export function PolicyChat() {
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Message[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [WELCOME_MSG];
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  const clearChat = () => {
    setMessages([WELCOME_MSG]);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const send = async (q: string) => {
    const question = q.trim();
    if (!question || loading) return;
    setMessages((prev) => [...prev, { role: "user", text: question }]);
    setInput("");
    setLoading(true);
    try {
      const res = await askPolicyChat(question);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          faithfulness: res.faithfulness,
          ragBackend: res.ragBackend,
          source: res.source,
          citations: res.citations,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Could not reach policy RAG endpoint. Check backend server." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-4 bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-4 space-y-3 h-fit">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <BookOpen className="w-4 h-4 text-teal-300" />
          <span>Indexed Policy Corpus</span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Hybrid BM25 + semantic vector retrieval with Reciprocal Rank Fusion and lexical reranking
          over 5 curated Indian BFSI regulatory documents (Qdrant-ready in Docker).
        </p>

        <div className="space-y-1.5 text-[11px]">
          {[
            "RBI/2020-21/74 · Digital Payment Security",
            "RBI/DOS/2024-25/118 · Fraud Risk Mgmt",
            "NPCI/UPI/OC-189 · Mule Guidelines",
            "FIU-IND/PMLA/STR-UPI-2024 · STR Rules",
            "DPDP-2023/SEC-08 · PII Redaction",
          ].map((doc) => (
            <div
              key={doc}
              className="px-2.5 py-1.5 rounded-lg bg-[#081220] border border-[#182940] text-slate-300 font-mono"
            >
              {doc}
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-[#1b2c46] space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-300">Try a question</div>
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => send(q)}
              className="w-full text-left px-2.5 py-2 rounded-lg bg-[#081220] hover:bg-[#102037] border border-[#182940] text-[11px] text-slate-300 hover:text-teal-200 transition cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl flex flex-col h-[640px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1b2c46] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-300" />
            <h2 className="text-sm font-semibold text-white">RBI &amp; NPCI Policy Grounded Chat</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-teal-300 bg-teal-400/10 border border-teal-400/30 px-2 py-0.5 rounded-full">
              Citation Faithfulness Checked
            </span>
            {messages.length > 1 && (
              <button
                type="button"
                onClick={clearChat}
                title="Clear chat history"
                aria-label="Clear chat history"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  m.role === "user"
                    ? "bg-teal-400 text-[#06101b] font-medium"
                    : "bg-[#081220] border border-[#1b2c46] text-slate-200 space-y-2.5"
                }`}
              >
                <div>{m.text}</div>

                {m.role === "assistant" && m.citations && m.citations.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[#172842]">
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span className="flex items-center gap-1 text-teal-300">
                        <ShieldCheck className="w-3 h-3" />
                        Faithfulness: {((m.faithfulness ?? 0) * 100).toFixed(0)}%
                      </span>
                      <span>backend: {m.ragBackend}</span>
                    </div>
                    {m.citations.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg bg-[#0c1728] border border-[#1f3452] p-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="font-mono font-semibold text-cyan-300">
                            {c.circularId}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap shrink-0">
                            BM25 {c.bm25Score.toFixed(2)} · Vec {c.vectorScore.toFixed(2)} · R{"\u00A0"}
                            {c.rerankScore.toFixed(2)}
                          </span>
                        </div>
                        <div className="text-white font-medium">{c.clause}</div>
                        <div className="text-slate-400 mt-0.5 line-clamp-2">{c.text}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-slate-400 animate-pulse">
              Retrieving &amp; reranking regulatory clauses...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="p-4 border-t border-[#1b2c46] flex gap-2 bg-[#081220]"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Ask a compliance policy question"
            placeholder="Ask about RBI freeze rules, mule signals, STR window, or PII masking..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#0c1728] border border-[#1f3452] text-xs text-white focus:outline-none focus:border-teal-400"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#06101b] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}

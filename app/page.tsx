"use client";
import { useState } from "react";

interface Claim { label: string; value: string; source: string }
interface Memo { title: string; verdict: string; riskScore: number; claims: Claim[]; flags: string[]; steps: string[]; generatedAt: string }

const EXAMPLES = ["SOL", "BONK", "JUP", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"];

export default function Home() {
  const [query, setQuery] = useState("");
  const [memo, setMemo] = useState<Memo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(q: string) {
    if (!q.trim() || busy) return;
    setBusy(true); setError(""); setMemo(null);
    try {
      const res = await fetch("/api/agent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: q }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Agent failed");
      setMemo(data);
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  }

  return (
    <main className="wrap">
      <h1>Ask the agent about any token.</h1>
      <p className="sub">TailAgent gathers live CoinGecko market data + Solana onchain pools, holders and trust score, then writes a due-diligence memo — <b>every number cites the endpoint it came from</b>. Nothing is invented.</p>
      <div className="askbar">
        <input value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ask(query)}
          placeholder="Ticker, name, or Solana mint address — e.g. BONK" />
        <button onClick={() => ask(query)} disabled={busy}>{busy ? "Researching…" : "Run agent"}</button>
      </div>
      <div className="examples">
        {EXAMPLES.map((x) => <button key={x} onClick={() => { setQuery(x); ask(x); }}>{x.length > 12 ? x.slice(0, 6) + "… (BONK mint)" : x}</button>)}
      </div>
      {busy && <p className="steps">Agent is fetching live data from CoinGecko…</p>}
      {error && <p className="error">{error}</p>}
      {memo && (
        <section className="memo">
          <h2>{memo.title}</h2>
          <div className="verdict">
            <span className={`risk risk-${memo.riskScore >= 50 ? "high" : memo.riskScore >= 25 ? "mid" : "low"}`}>Risk {memo.riskScore}/100</span>
            <span>{memo.verdict}</span>
          </div>
          <ol className="steps">{memo.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <table>
            <tbody>
              {memo.claims.map((c, i) => (
                <tr key={i}><td>{c.label}</td><td className="val">{c.value}</td><td className="src">{c.source}</td></tr>
              ))}
            </tbody>
          </table>
          {memo.flags.length > 0 && <>
            <h3>Agent flags</h3>
            <ul className="flags">{memo.flags.map((f, i) => <li key={i}>⚠ {f}</li>)}</ul>
          </>}
          <p className="src">Generated {new Date(memo.generatedAt).toUTCString()} · Data by CoinGecko API · Not financial advice.</p>
        </section>
      )}
    </main>
  );
}

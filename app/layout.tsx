import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "TailAgent — Grounded Solana Token Research Agent",
  description: "Ask about any token. TailAgent gathers live CoinGecko market + Solana onchain data and writes a due-diligence memo where every number cites its source. Data by CoinGecko API.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en"><body>
      <header className="site-header">
        <span className="logo">Tail<span>Agent</span></span>
        <span className="attribution">Data by CoinGecko API</span>
      </header>
      {children}
      <footer className="site-footer">
        <span>Data by CoinGecko API</span>
        <span>TailAgent — Long Tail Hackathon (CoinGecko API × Superteam), AI Agents track. Not financial advice.</span>
      </footer>
    </body></html>
  );
}

import { NextRequest, NextResponse } from "next/server";
import { runAgent } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { query } = await req.json().catch(() => ({ query: "" }));
  if (!query || typeof query !== "string" || query.length > 100) {
    return NextResponse.json({ error: "Give the agent a ticker, name, or Solana mint address." }, { status: 400 });
  }
  try {
    const memo = await runAgent(query);
    return NextResponse.json(memo);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "Agent failed" }, { status: 502 });
  }
}

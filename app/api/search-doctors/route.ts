import { NextRequest, NextResponse } from "next/server";
import { searchDoctors } from "@/lib/cms";

export const runtime = "edge";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  const state = (searchParams.get("state") ?? "").trim().toUpperCase() || undefined;

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const parts = q.split(/\s+/);
  let firstName: string | undefined;
  let lastName: string | undefined;

  if (parts.length === 1) {
    lastName = parts[0];
  } else {
    firstName = parts[0];
    lastName = parts.slice(1).join(" ");
  }

  try {
    const results = await searchDoctors({ firstName, lastName, state });
    return NextResponse.json(
      { results },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
    );
  } catch {
    return NextResponse.json({ results: [], error: "search_failed" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// import the original status handler (must export GET)
import * as orig from "./route.orig";

export async function GET(req: NextRequest) {
  const origRes = await (orig as any).GET(req);
  const origJson = await origRes.json();

  const file = path.join(process.cwd(), "data", "workers.json");
  let workers:any[]=[]; try { workers = JSON.parse(await fs.readFile(file,"utf8")); } catch {}
  return NextResponse.json({ ...origJson, workers });
}

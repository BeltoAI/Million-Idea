import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { usingS3, readJson } from "../../../_lib/s3json";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getWorkers() {
  const s3Key = "app/workers.json";
  if (usingS3) return await readJson(s3Key, []);
  try { 
    const p = path.join(process.cwd(), "data", "workers.json");
    return JSON.parse(await fs.readFile(p,"utf8"));
  } catch { return []; }
}

export async function POST(req: NextRequest) {
  const workers = await getWorkers();
  const targetId = new URL(req.url).searchParams.get("worker");
  const candidate = targetId 
    ? workers.find((w:any)=>w.id===targetId)
    : workers.find((w:any)=>w.status==="online") || workers[0];

  if (!candidate?.base_url) {
    return NextResponse.json({ error: "no workers online" }, { status: 503 });
  }

  const body = await req.text();
  const upstream = await fetch(`${candidate.base_url}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body
  });

  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "content-type": "application/json" }
  });
}

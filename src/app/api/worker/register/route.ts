import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  if (req.headers.get("x-worker-key") !== process.env.WORKER_API_KEY) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await req.json();
  const { device_id, specs } = body || {};
  if (!device_id) return NextResponse.json({ error: "device_id required" }, { status: 400 });
  const db = await getDb();
  const now = Date.now();
  await db.collection("workers").updateOne(
    { device_id },
    { $setOnInsert: { credits: 0 }, $set: { specs, last_seen: now } },
    { upsert: true }
  );
  return NextResponse.json({ ok: true, device_id });
}

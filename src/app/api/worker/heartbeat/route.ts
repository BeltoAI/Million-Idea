import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { capacityPm } from "@/lib/dwp";

export async function POST(req: NextRequest) {
  if (req.headers.get("x-worker-key") !== process.env.WORKER_API_KEY) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await req.json();
  const { device_id, health } = body || {};
  if (!device_id || !health) return NextResponse.json({ error: "device_id and health required" }, { status: 400 });
  const db = await getDb();
  const pm = capacityPm(health);
  await db.collection("workers").updateOne(
    { device_id },
    { $set: { health, capacity_pm: pm, last_seen: Date.now() } },
    { upsert: false }
  );
  return NextResponse.json({ ok: true, pm });
}

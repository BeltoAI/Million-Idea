import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { splitPrefillDecode, proportionalSlices } from "@/lib/dwp";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const { model_id, prompt, max_tokens = 128, allowed_devices } = await req.json();
  if (!model_id || !prompt) return NextResponse.json({ error: "model_id and prompt required" }, { status: 400 });

  const db = await getDb();
  const { ObjectId } = require("mongodb");
  const model = await db.collection("models").findOne({ _id: new ObjectId(model_id) });
  if (!model) return NextResponse.json({ error: "model not found" }, { status: 404 });

  const query:any = { capacity_pm: { $gt: 0 } };
  if (Array.isArray(allowed_devices) && allowed_devices.length) {
    query.device_id = { $in: allowed_devices };
  }

  const workers = await db.collection("workers").find(query).sort({ capacity_pm: -1 }).limit(16).toArray();
  if (workers.length === 0) return NextResponse.json({ error: "no workers online" }, { status: 503 });

  const { prefill, decode } = splitPrefillDecode(max_tokens);
  const caps = workers.map((w:any) => w.capacity_pm || 0.01);

  const job = { model_id: model._id, prompt, max_tokens, status: "queued", created_at: Date.now(), allowed_devices: allowed_devices || [] };
  const ins = await db.collection("jobs").insertOne(job);

  await db.collection("tasks").insertOne({
    job_id: ins.insertedId, phase: "prefill", status: "queued",
    assigned_device: null, token_start: 0, token_end: prefill, created_at: Date.now(),
    allowed_devices: allowed_devices || []
  });

  const slices = proportionalSlices(caps, decode);
  let cursor = prefill;
  for (let i=0;i<workers.length;i++) {
    const end = cursor + slices[i];
    await db.collection("tasks").insertOne({
      job_id: ins.insertedId, phase: "decode", status: "queued",
      assigned_device: null, token_start: cursor, token_end: end, created_at: Date.now(),
      allowed_devices: allowed_devices || []
    });
    cursor = end;
  }

  await db.collection("jobs").updateOne({ _id: ins.insertedId }, { $set: { status: "running" }});
  return NextResponse.json({ job_id: ins.insertedId.toString() });
}

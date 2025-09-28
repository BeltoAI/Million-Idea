import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { splitPrefillDecode, proportionalSlices } from "@/lib/dwp";
export const runtime = "nodejs";

export async function POST(req: NextRequest, ctx: { params: Promise<{ alias: string }> }) {
  const { alias } = await ctx.params;
  const body = await req.json();
  const { prompt, max_tokens = 128, allowed_devices } = body || {};
  if (!prompt) return NextResponse.json({ error: "prompt required" }, { status: 400 });

  const db = await getDb();
  const dep = await db.collection("deployments").findOne({ alias: alias.toLowerCase() });
  if (!dep) return NextResponse.json({ error: "deployment not found" }, { status: 404 });

  const whitelist: string[] = Array.isArray(allowed_devices) && allowed_devices.length
    ? allowed_devices
    : (Array.isArray(dep.default_devices) ? dep.default_devices : []);

  const q:any = { capacity_pm: { $gt: 0 } };
  if (whitelist.length) q.device_id = { $in: whitelist };

  const workers = await db.collection("workers").find(q).sort({ capacity_pm: -1 }).limit(16).toArray();
  if (workers.length === 0) return NextResponse.json({ error: "no workers online" }, { status: 503 });

  const { prefill, decode } = splitPrefillDecode(max_tokens);
  const caps = workers.map((w:any)=>w.capacity_pm || 0.01);

  const job = { model_id: dep.model_id, prompt, max_tokens, status: "queued", created_at: Date.now(), allowed_devices: whitelist };
  const ins = await db.collection("jobs").insertOne(job);

  await db.collection("tasks").insertOne({
    job_id: ins.insertedId, phase: "prefill", status: "queued",
    assigned_device: null, token_start: 0, token_end: prefill, created_at: Date.now(),
    allowed_devices: whitelist
  });

  const slices = proportionalSlices(caps, decode);
  let cursor = prefill;
  for (let i=0;i<workers.length;i++) {
    const end = cursor + Math.max(1, slices[i] || 0);
    await db.collection("tasks").insertOne({
      job_id: ins.insertedId, phase: "decode", status: "queued",
      assigned_device: null, target_device: workers[i].device_id,
      token_start: cursor, token_end: end, created_at: Date.now(),
      allowed_devices: whitelist
    });
    cursor = end;
    if (cursor >= prefill + decode) break;
  }

  await db.collection("jobs").updateOne({ _id: ins.insertedId }, { $set: { status: "running" }});
  return NextResponse.json({ job_id: ins.insertedId.toString() });
}

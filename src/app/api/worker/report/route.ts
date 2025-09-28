import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  if (req.headers.get("x-worker-key") !== process.env.WORKER_API_KEY) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await req.json();
  const { device_id, task_id, status, tokens_generated = 0, result_delta = "", error_msg } = body || {};
  if (!device_id || !task_id || !status) {
    return NextResponse.json({ error: "device_id, task_id, status required" }, { status: 400 });
  }

  const db = await getDb();
  const { ObjectId } = require("mongodb");
  const _id = /^[a-fA-F0-9]{24}$/.test(task_id) ? new ObjectId(task_id) : task_id;

  const task = await db.collection("tasks").findOne({ _id });
  if (!task) return NextResponse.json({ error: "task not found" }, { status: 404 });

  // Enforce device whitelist if present
  if (Array.isArray(task.allowed_devices) && task.allowed_devices.length > 0 && !task.allowed_devices.includes(device_id)) {
    return NextResponse.json({ error: "not allowed for this task" }, { status: 403 });
  }

  await db.collection("tasks").updateOne(
    { _id },
    { $set: {
        status,
        assigned_device: device_id,
        tokens_generated,
        result_delta: typeof result_delta === "string" ? result_delta : JSON.stringify(result_delta),
        error_msg: status === "error" ? (error_msg || "task error") : null
      }}
  );

  // Credits: 0.1 per 100k tokens
  const earned = Math.max(0, (tokens_generated || 0) / 100000 * 0.1);
  await db.collection("workers").updateOne(
    { device_id },
    { $set: { last_seen: Date.now() }, $inc: { credits: earned } },
    { upsert: true }
  );

  // Recompute job status
  const job_id = task.job_id;
  const all = await db.collection("tasks").find({ job_id }).toArray();
  const anyError = all.some(t => t.status === "error");
  const allDone = all.length > 0 && all.every(t => t.status === "done");

  if (anyError) {
    await db.collection("jobs").updateOne({ _id: job_id }, { $set: { status: "error", error_msg: "one or more tasks failed" } });
  } else if (allDone) {
    const text = all
      .filter(t => typeof t.result_delta === "string")
      .sort((a,b) => (a.token_start ?? a.created_at) - (b.token_start ?? b.created_at))
      .map(t => t.result_delta)
      .join("");
    await db.collection("jobs").updateOne({ _id: job_id }, { $set: { status: "done", result_text: text } });
  } else {
    await db.collection("jobs").updateOne({ _id: job_id }, { $set: { status: "running" } });
  }

  return NextResponse.json({ ok: true, creditsEarned: +earned.toFixed(6) });
}

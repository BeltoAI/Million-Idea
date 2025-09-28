import { NextResponse } from "next/server";
export const runtime = "nodejs";

const BASE = process.env.API_BASE_INTERNAL || "http://127.0.0.1:3000";
const WK = process.env.WORKER_API_KEY!;
const headers = { "Content-Type": "application/json", "x-worker-key": WK };
const devs = ["pixel_7a_001", "galaxy_s22_001", "huawei_p50_001"];

export async function POST() {
  if (!WK) return NextResponse.json({ error: "WORKER_API_KEY missing" }, { status: 500 });
  let claimed = 0;

  for (const id of devs) {
    // keep device "online"
    await fetch(`${BASE}/api/worker/heartbeat`, {
      method: "POST", headers,
      body: JSON.stringify({ device_id: id, health: { ram_gb: 3.2, cpu_load: 0.35, latency_ms: 75 } }),
    }).catch(() => {});

    const c = await fetch(`${BASE}/api/worker/claim`, {
      method: "POST", headers, body: JSON.stringify({ device_id: id }),
    }).then(r => r.json()).catch(() => ({} as any));

    const task = c?.task;
    if (!task || !task._id) continue;

    claimed++;
    await fetch(`${BASE}/api/worker/report`, {
      method: "POST", headers,
      body: JSON.stringify({
        device_id: id,
        task_id: task._id,
        status: "done",
        tokens_generated: Math.floor(Math.random() * 50) + 10,
        result_delta: `[${id}] chunk`
      }),
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true, claimed });
}

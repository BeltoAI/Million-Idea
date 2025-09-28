import { NextResponse } from "next/server";
export const runtime = "nodejs";

const BASE = process.env.API_BASE_INTERNAL || "http://127.0.0.1:3000";
const WK = process.env.WORKER_API_KEY!;
const headers = { "Content-Type": "application/json", "x-worker-key": WK };
const devs = [
  { id: "pixel_7a_001", cpu: "ARMv9", ram: 6, os: "Android 14" },
  { id: "galaxy_s22_001", cpu: "Snapdragon 8 Gen1", ram: 8, os: "Android 14" },
  { id: "huawei_p50_001", cpu: "Kirin 9000", ram: 8, os: "HarmonyOS 3" },
];

export async function POST() {
  if (!WK) return NextResponse.json({ error: "WORKER_API_KEY missing" }, { status: 500 });
  for (const d of devs) {
    await fetch(`${BASE}/api/worker/register`, {
      method: "POST", headers,
      body: JSON.stringify({ device_id: d.id, specs: { cpu: d.cpu, ram_gb: d.ram, os: d.os } }),
    });
    await fetch(`${BASE}/api/worker/heartbeat`, {
      method: "POST", headers,
      body: JSON.stringify({ device_id: d.id, health: { ram_gb: d.ram - 2, cpu_load: 0.3, latency_ms: 80 } }),
    });
  }
  return NextResponse.json({ ok: true, devices: devs.map(d => d.id) });
}

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (req.headers.get("x-worker-key") !== process.env.WORKER_API_KEY) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { device_id } = await req.json();
  if (!device_id) return NextResponse.json({ error: "device_id required" }, { status: 400 });

  const db = await getDb();
  const query:any = {
    status: "queued",
    $and: [
      {
        $or: [
          { allowed_devices: { $exists: false } },
          { allowed_devices: [] },
          { allowed_devices: { $in: [device_id] } }
        ]
      },
      { $or: [ { target_device: { $exists: false } }, { target_device: device_id } ] }
    ]
  };

  const res:any = await db.collection("tasks").findOneAndUpdate(
    query,
    { $set: { status: "assigned", assigned_device: device_id } },
    { sort: { created_at: 1 }, returnDocument: "after" }
  );

  const doc = res?.value ?? res ?? null;
  if (!doc) return NextResponse.json({ task: null });
  return NextResponse.json({ task: doc });
}

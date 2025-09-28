import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const { alias, default_devices, status } = await req.json();
  if (!alias) return NextResponse.json({ error: "alias required" }, { status: 400 });
  const set:any = {};
  if (Array.isArray(default_devices)) set.default_devices = default_devices;
  if (status) set.status = status;
  if (!Object.keys(set).length) return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  const db = await getDb();
  const res = await db.collection("deployments").updateOne({ alias: alias.toLowerCase() }, { $set: set });
  if (!res.matchedCount) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true, alias, updated: set });
}

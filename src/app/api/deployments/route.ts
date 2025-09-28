import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET() {
  const db = await getDb();
  const deps = await db.collection("deployments").find({}).sort({ created_at: -1 }).limit(100).toArray();
  const out = deps.map((d:any)=>({ ...d, _id: d._id?.toString?.() ?? d._id, model_id: d.model_id?.toString?.() ?? d.model_id }));
  return NextResponse.json({ deployments: out });
}

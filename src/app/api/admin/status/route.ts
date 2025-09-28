import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    const [workers, models, deployments] = await Promise.all([
      db.collection("workers").find({}).sort({ last_seen: -1 }).limit(100).toArray(),
      db.collection("models").find({}).sort({ created_at: -1 }).limit(100).toArray(),
      db.collection("deployments").find({}).sort({ created_at: -1 }).limit(100).toArray(),
    ]);
    const cast = (arr:any[]) => arr.map((o:any)=>({ ...o, _id: o._id?.toString?.() ?? o._id }));
    return NextResponse.json({ workers: cast(workers), models: cast(models), deployments: cast(deployments) });
  } catch (e:any) {
    return NextResponse.json({ workers:[], models:[], deployments:[], error: String(e?.message||e) });
  }
}

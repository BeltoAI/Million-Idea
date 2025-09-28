import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
export const runtime = "nodejs";

function normalizeAlias(input: string | null | undefined): string {
  const raw = String(input ?? "").toLowerCase();
  // replace illegal chars with '-'
  let a = raw.replace(/[^a-z0-9-]+/g, "-")
             .replace(/-+/g, "-")
             .replace(/^-+|-+$/g, "")
             .slice(0, 63);
  if (!a) a = `dep-${Date.now().toString(36).slice(-6)}`;
  return a;
}

export async function POST(req: NextRequest) {
  try {
    const { alias: aliasIn, model_id, default_devices = [] } = await req.json();
    if (!model_id) return NextResponse.json({ error: "model_id required" }, { status: 400 });

    const alias = normalizeAlias(aliasIn);
    // allow 1..63 length
    if (!/^[a-z0-9](?:[a-z0-9-]{0,62})$/.test(alias)) {
      return NextResponse.json({ error: "bad alias after normalization" }, { status: 400 });
    }

    const db = await getDb();
    const { ObjectId } = require("mongodb");
    const model = await db.collection("models").findOne({ _id: new ObjectId(model_id) });
    if (!model) return NextResponse.json({ error: "model not found" }, { status: 404 });

    const exists = await db.collection("deployments").findOne({ alias });
    if (exists) return NextResponse.json({ error: "alias exists", alias }, { status: 400 });

    const ins = await db.collection("deployments").insertOne({
      alias, model_id: model._id, default_devices, status: "ready", created_at: Date.now()
    });
    return NextResponse.json({ ok:true, alias, deployment_id: ins.insertedId.toString() });
  } catch (e:any) {
    return NextResponse.json({ error: String(e?.message||e) }, { status: 500 });
  }
}

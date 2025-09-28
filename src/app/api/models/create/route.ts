import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { name, url, size_bytes } = body || {};
  if (!name || !url) return NextResponse.json({ error: "name and url required" }, { status: 400 });
  const db = await getDb();
  const doc = { name, url, size_bytes, created_at: Date.now() };
  const res = await db.collection("models").insertOne(doc);
  return NextResponse.json({ ok: true, model_id: res.insertedId.toString() });
}

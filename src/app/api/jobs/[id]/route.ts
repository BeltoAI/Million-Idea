import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(_: NextRequest, ctx: { params: Promise<{ id: string }>}) {
  const { id } = await ctx.params;
  const db = await getDb();
  const { ObjectId } = require("mongodb");
  if (!/^[a-fA-F0-9]{24}$/.test(id)) {
    return NextResponse.json({ error: "bad id" }, { status: 400 });
  }
  const _id = new ObjectId(id);
  const job = await db.collection("jobs").findOne({ _id });
  if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
  const tasks = await db.collection("tasks").find({ job_id: _id }).toArray();
  return NextResponse.json({ job, tasks });
}

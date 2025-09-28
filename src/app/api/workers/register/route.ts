import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { usingS3, readJson, writeJson } from "../../../_lib/s3json";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const file = path.join(process.cwd(), "data", "workers.json");
const s3Key = "app/workers.json";

export async function POST(req: NextRequest) {
  const { id, kind, base_url } = await req.json();
  if (!id || !base_url) return NextResponse.json({ error: "id, base_url required" }, { status: 400 });

  let list:any[]=[];
  if (usingS3) list = await readJson(s3Key, []);
  else { try { list = JSON.parse(await fs.readFile(file,"utf8")); } catch {} }

  const now = Date.now();
  const idx = list.findIndex(w=>w.id===id);
  const rec = { id, kind: kind||"llama.cpp", base_url, status:"online", last_seen:now };
  if (idx>=0) list[idx] = { ...list[idx], ...rec }; else list.push(rec);

  if (usingS3) await writeJson(s3Key, list);
  else { await fs.mkdir(path.dirname(file), {recursive:true}); await fs.writeFile(file, JSON.stringify(list,null,2)); }

  return NextResponse.json({ ok:true, worker:rec });
}

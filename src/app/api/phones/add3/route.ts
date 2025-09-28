import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { usingS3, readJson, writeJson } from "../../../_lib/s3json";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const file = path.join(process.cwd(), "data", "phones.json");
const s3Key = "app/phones.json";

export async function POST() {
  const now = Date.now(), base = now;
  const make = (i:number)=>({ id:`ph-${base}-${i}`, name:`Phone ${i}`, number:`+1555${String(i).padStart(7,"0")}`, type:"phone", status:"online", created_at: now });

  let list:any[]=[];
  if (usingS3) list = await readJson(s3Key, []);
  else { try { list = JSON.parse(await fs.readFile(file,"utf8")); } catch {} }

  const newOnes = [make(1), make(2), make(3)];
  const ids = new Set(list.map(p=>p.id));
  for (const p of newOnes) if (!ids.has(p.id)) list.push(p);

  if (usingS3) await writeJson(s3Key, list);
  else { await fs.mkdir(path.dirname(file), {recursive:true}); await fs.writeFile(file, JSON.stringify(list,null,2)); }

  return NextResponse.json({ ok:true, added:newOnes.length, total:list.length, phones:newOnes });
}

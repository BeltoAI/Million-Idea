import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { usingS3, readJson } from "../../../_lib/s3json";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const file = path.join(process.cwd(), "data", "workers.json");
const s3Key = "app/workers.json";
export async function GET() {
  try {
    const data = usingS3 ? await readJson(s3Key, []) : JSON.parse(await (await fs.readFile(file,"utf8")));
    return NextResponse.json(data);
  } catch { return NextResponse.json([]); }
}

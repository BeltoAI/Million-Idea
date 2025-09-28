import { NextRequest, NextResponse } from "next/server";
import { S3Client, CompleteMultipartUploadCommand } from "@aws-sdk/client-s3";
import { getDb } from "@/lib/db";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  const { key, uploadId, parts, model_name } = await req.json();
  if (!key || !uploadId || !Array.isArray(parts) || parts.length === 0) {
    return NextResponse.json({ error: "key, uploadId, parts required" }, { status: 400 });
  }
  const s3 = new S3Client({
    region: process.env.S3_REGION,
    endpoint: process.env.S3_ENDPOINT,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
    forcePathStyle: true,
  });
  const norm = parts.map((p:any)=>({ ETag: p.etag, PartNumber: Number(p.partNumber) }))
                    .sort((a,b)=>a.PartNumber-b.PartNumber);
  await s3.send(new CompleteMultipartUploadCommand({
    Bucket: process.env.S3_BUCKET!, Key: key, UploadId: uploadId, MultipartUpload: { Parts: norm }
  }));
  const db = await getDb();
  const ins = await db.collection("models").insertOne({
    name: model_name || key.split("/").pop(), storage: "s3", bucket: process.env.S3_BUCKET, key, created_at: Date.now()
  });
  return NextResponse.json({ ok:true, model_id: ins.insertedId.toString(), key });
}

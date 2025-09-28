import { NextRequest, NextResponse } from "next/server";
import { S3Client, CreateMultipartUploadCommand, HeadBucketCommand, CreateBucketCommand } from "@aws-sdk/client-s3";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  const { filename } = await req.json();
  if (!filename) return NextResponse.json({ error: "filename required" }, { status: 400 });
  const bucket = process.env.S3_BUCKET!;
  const key = `gguf/${Date.now()}-${filename}`;
  const s3 = new S3Client({
    region: process.env.S3_REGION,
    endpoint: process.env.S3_ENDPOINT,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
    forcePathStyle: true,
  });
  try { await s3.send(new HeadBucketCommand({ Bucket: bucket })); }
  catch { await s3.send(new CreateBucketCommand({ Bucket: bucket })); }
  const res = await s3.send(new CreateMultipartUploadCommand({ Bucket: bucket, Key: key, ContentType: "application/octet-stream" }));
  return NextResponse.json({ key, uploadId: res.UploadId, partSize: 16 * 1024 * 1024 });
}

import { NextRequest, NextResponse } from "next/server";
import {
  S3Client, HeadBucketCommand, CreateMultipartUploadCommand
} from "@aws-sdk/client-s3";

export const runtime = "nodejs";

function s3() {
  const endpoint = process.env.S3_ENDPOINT!;
  const region = process.env.S3_REGION || "us-east-1";
  const forcePathStyle = String(process.env.S3_FORCE_PATH_STYLE).toLowerCase() !== "false";
  return new S3Client({
    endpoint, region, forcePathStyle,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const { filename } = await req.json();
    if (!filename) return NextResponse.json({ error: "filename required" }, { status: 400 });

    const bucket = process.env.S3_BUCKET!;
    const key = `gguf/${Date.now()}-${filename}`;
    const client = s3();

    // Only check existence; DO NOT attempt to create (app user lacks that right)
    try { await client.send(new HeadBucketCommand({ Bucket: bucket })); }
    catch { /* ignore AccessDenied/NotFound — assume bucket already created by admin */ }

    const res = await client.send(new CreateMultipartUploadCommand({
      Bucket: bucket, Key: key, ContentType: "application/octet-stream"
    }));

    return NextResponse.json({ key, uploadId: res.UploadId, partSize: 16 * 1024 * 1024 });
  } catch (e: any) {
    return NextResponse.json({ error: "init failed", detail: String(e).slice(0,300) }, { status: 500 });
  }
}

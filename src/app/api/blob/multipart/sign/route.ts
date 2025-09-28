import { NextRequest, NextResponse } from "next/server";
import { S3Client, UploadPartCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  const { key, uploadId, partNumber } = await req.json();
  if (!key || !uploadId || !partNumber) return NextResponse.json({ error: "key, uploadId, partNumber required" }, { status: 400 });
  const s3 = new S3Client({
    region: process.env.S3_REGION,
    endpoint: process.env.S3_ENDPOINT,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
    forcePathStyle: true,
  });
  const cmd = new UploadPartCommand({ Bucket: process.env.S3_BUCKET!, Key: key, UploadId: uploadId, PartNumber: Number(partNumber) });
  const url = await getSignedUrl(s3, cmd, { expiresIn: 60 * 60 });
  return NextResponse.json({ url });
}

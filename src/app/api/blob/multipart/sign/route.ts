import { NextRequest, NextResponse } from "next/server";
import { S3Client, UploadPartCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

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
    const { key, uploadId, partNumber } = await req.json();
    if (!key || !uploadId || !partNumber)
      return NextResponse.json({ error: "key, uploadId, partNumber required" }, { status: 400 });

    const client = s3();
    const url = await getSignedUrl(
      client,
      new UploadPartCommand({ Bucket: process.env.S3_BUCKET!, Key: key, UploadId: uploadId, PartNumber: Number(partNumber) }),
      { expiresIn: 3600 }
    );

    const proxied = `/api/blob/multipart/proxy?url=${encodeURIComponent(url)}`;
    return NextResponse.json({ url: proxied });
  } catch (e:any) {
    return NextResponse.json({ error: "sign failed", detail: String(e).slice(0,300) }, { status: 500 });
  }
}

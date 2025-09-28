import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { Readable } from "stream";

export const usingS3 = process.env.USE_S3_JSON === "1" || process.env.VERCEL === "1";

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

async function streamToString(stream: any): Promise<string> {
  if (typeof stream?.transformToString === "function") return stream.transformToString();
  return await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    (stream as Readable).on("data", (c)=>chunks.push(Buffer.isBuffer(c)?c:Buffer.from(c)));
    (stream as Readable).on("end", ()=>resolve(Buffer.concat(chunks).toString("utf8")));
    (stream as Readable).on("error", reject);
  });
}

export async function readJson(key: string, fallback: any = []) {
  if (!usingS3) throw new Error("readJson called without USE_S3_JSON=1");
  const Bucket = process.env.S3_BUCKET!;
  const cli = s3();
  try {
    const out = await cli.send(new GetObjectCommand({ Bucket, Key: key }));
    const text = await streamToString(out.Body as any);
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

export async function writeJson(key: string, data: any) {
  if (!usingS3) throw new Error("writeJson called without USE_S3_JSON=1");
  const Bucket = process.env.S3_BUCKET!;
  const cli = s3();
  await cli.send(new PutObjectCommand({
    Bucket, Key: key,
    Body: JSON.stringify(data, null, 2),
    ContentType: "application/json",
  }));
}

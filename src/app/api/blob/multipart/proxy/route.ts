import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

function sameEndpoint(target: URL, allowed: URL) {
  const tPort = target.port || (target.protocol === "https:" ? "443" : "80");
  const aPort = allowed.port || (allowed.protocol === "https:" ? "443" : "80");
  return target.hostname === allowed.hostname &&
         tPort === aPort &&
         target.protocol === allowed.protocol;
}

async function forwardToMinio(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("url");
  if (!raw) return { ok:false, status:400, etag:"", err:"url required" };

  const endpointEnv = process.env.S3_ENDPOINT;
  if (!endpointEnv) return { ok:false, status:500, etag:"", err:"S3_ENDPOINT missing" };

  const target = new URL(raw);
  const allowed = new URL(endpointEnv);
  if (!sameEndpoint(target, allowed)) {
    return { ok:false, status:403, etag:"", err:"forbidden host" };
  }

  if (!req.body) return { ok:false, status:400, etag:"", err:"no body" };

  const headers = new Headers();
  const len = req.headers.get("content-length");
  const type = req.headers.get("content-type") || "application/octet-stream";
  if (len) headers.set("content-length", len);
  headers.set("content-type", type);

  let upstream: Response;
  try {
    // @ts-ignore - duplex required for streaming body in Node fetch
    upstream = await fetch(target, { method: "PUT", body: req.body, headers, duplex: "half" });
  } catch (e: any) {
    return { ok:false, status:502, etag:"", err: "proxy fetch failed: " + String(e) };
  }

  await upstream.arrayBuffer().catch(() => {}); // drain
  const etag = upstream.headers.get("etag")?.replace(/"/g, "") || "";
  return { ok: upstream.ok, status: upstream.status, etag, err: upstream.statusText || "" };
}

export async function PUT(req: NextRequest) {
  const r = await forwardToMinio(req);
  if (!r.ok) return new NextResponse(null, { status: 502 });
  const res = new NextResponse(null, { status: 200 });
  if (r.etag) res.headers.set("ETag", `"${r.etag}"`);
  return res;
}

// keep POST for CLI testing
export async function POST(req: NextRequest) {
  const r = await forwardToMinio(req);
  if (!r.ok) return NextResponse.json({ error: "upstream " + r.status, detail: r.err }, { status: 502 });
  return NextResponse.json({ ok: true, etag: r.etag });
}

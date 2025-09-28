"use client";
import React, { useEffect, useRef, useState } from "react";

type Worker = { device_id: string };
type AdminStatus = { workers?: Worker[] };

export default function Page() {
  const VERSION = "DASH-UI v3.1";

  const [workers, setWorkers] = useState<Worker[]>([]);
  const [alias, setAlias] = useState("");
  const [runAlias, setRunAlias] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [prompt, setPrompt] = useState("yo whats up");
  const [busy, setBusy] = useState(false);
  const [inferText, setInferText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [simOn, setSimOn] = useState(false);
  const simRunning = useRef(false);

  // Poll admin status
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch("/api/admin/status");
        if (!r.ok) return;
        const j: AdminStatus = await r.json();
        if (!stop) setWorkers(j.workers || []);
      } catch {}
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => { stop = true; clearInterval(id); };
  }, []);

  async function addDemoPhones() {
    setErrorMsg("");
    try { await fetch("/api/dev/register-demo", { method: "POST" }); }
    catch (e:any) { setErrorMsg(e?.message || String(e)); }
  }

  async function startSim() {
    if (simOn) return;
    setSimOn(true);
    simRunning.current = true;
    (async function loop() {
      while (simRunning.current) {
        try { await fetch("/api/dev/step", { method: "POST" }); } catch {}
        await new Promise(r => setTimeout(r, 300));
      }
    })();
  }
  function stopSim() { setSimOn(false); simRunning.current = false; }

  async function uploadAndDeploy() {
    setErrorMsg("");
    if (!file) return alert("Pick a .gguf file");
    if (!alias.trim()) return alert("Pick an alias (e.g. llama-8b-q4)");
    try {
      setUploadPct(0);
      // INIT
      const initRes = await fetch("/api/blob/multipart/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name }),
      });
      if (!initRes.ok) throw new Error(`init failed: ${await initRes.text()}`);
      const init = await initRes.json();
      const upload_id = init.upload_id ?? init.uploadId ?? init.UploadId ?? init.id;
      const key = init.key ?? init.object_key ?? init.Key;
      const part_size = init.part_size ?? init.partSize ?? 5 * 1024 * 1024;
      if (!upload_id || !key) throw new Error("init: missing upload_id/key");

      // SIGN + PUT
      const parts: Array<{ partNumber: number; etag: string }> = [];
      let pn = 1;
      for (let off = 0; off < file.size; off += part_size, pn++) {
        const blob = file.slice(off, Math.min(off + part_size, file.size));
        const signRes = await fetch("/api/blob/multipart/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // send BOTH naming styles so any server impl accepts it
          body: JSON.stringify({
            key,
            upload_id,
            uploadId: upload_id,
            part_number: pn,
            partNumber: pn,
          }),
        });
        if (!signRes.ok) throw new Error(`sign failed: ${await signRes.text()}`);
        const sign = await signRes.json();
        const signed_url = sign.signed_url ?? sign.url ?? sign.signedUrl ?? sign.presigned_url;
        if (!signed_url) throw new Error("sign: no signed_url");

        const put = await fetch(signed_url, {
          method: "PUT",
          body: blob,
          headers: { "Content-Type": "application/octet-stream" },
        });
        if (!put.ok) throw new Error(`PUT failed (part ${pn}): ${put.status}`);
        const etag = (put.headers.get("ETag") || "").replaceAll('"', "") || `${pn}`;
        parts.push({ partNumber: pn, etag });
        setUploadPct(Math.min(100, Math.round(((off + blob.size) / file.size) * 100)));
      }

      // COMPLETE (send both shapes)
      const compRes = await fetch("/api/blob/multipart/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key,
          upload_id,
          uploadId: upload_id,
          parts,
          Parts: parts.map(p => ({ PartNumber: p.partNumber, ETag: p.etag })),
        }),
      });
      if (!compRes.ok) throw new Error(`complete failed: ${await compRes.text()}`);
      const comp = await compRes.json();
      const model_id = comp.model_id ?? comp.modelId ?? comp.id;
      if (!model_id) throw new Error("complete: no model_id");

      // Deploy
      const depRes = await fetch("/api/deployments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model_id,
          alias: alias.trim(),
          default_devices: workers.map(w => w.device_id),
        }),
      });
      if (!depRes.ok) throw new Error(`deployments/create failed: ${await depRes.text()}`);
      setUploadPct(100);
      setRunAlias(alias.trim());
      alert("Upload + deployment complete!");
    } catch (e:any) {
      setErrorMsg(e?.message || String(e));
    }
  }

  async function sendPrompt() {
    setErrorMsg(""); setInferText("");
    const a = (runAlias || alias).trim();
    if (!a) return alert("Set an alias to send to");
    setBusy(true);
    try {
      const start = await fetch(`/api/infer/${encodeURIComponent(a)}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, max_tokens: 128 }),
      });
      if (!start.ok) throw new Error(`infer start failed: ${await start.text()}`);
      const body = await start.json();
      const jobId = body.job_id ?? body.id ?? body?.job?.id;
      if (!jobId) throw new Error("no job_id in /api/infer response");

      const t0 = Date.now();
      while (true) {
        try { await fetch("/api/dev/step", { method: "POST" }); } catch {}
        const jr = await fetch(`/api/jobs/${jobId}`);
        if (!jr.ok) throw new Error(`job poll failed: ${await jr.text()}`);
        const jj = await jr.json();
        const st = jj?.job?.status;
        if (jj?.job?.result_text) setInferText(jj.job.result_text);
        if (st === "done") break;
        if (st === "error") throw new Error(jj?.job?.error_msg || "job error");
        if (Date.now() - t0 > 60_000) throw new Error("timeout waiting for result");
        await new Promise(r => setTimeout(r, 400));
      }
    } catch (e:any) {
      setErrorMsg(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-black to-zinc-900 text-zinc-100 p-6 space-y-6">
      <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight flex items-center gap-3">
        SlyOS Coordinator
        <span className="text-xs font-mono px-2 py-1 rounded-lg bg-zinc-800 border border-white/10">{VERSION}</span>
      </h1>

      {/* 1) Upload */}
      <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
        <div className="text-lg font-bold">1. Upload .gguf &amp; Deploy</div>
        <div className="text-xs text-zinc-400">Pick phones first; they become the deployment’s default devices.</div>
        <div className="mt-3 flex flex-col gap-2">
          <input type="file" accept=".gguf" onChange={(e) => setFile(e.target.files?.[0] || null)}
                 className="bg-black/40 px-3 py-2 rounded-xl border border-white/10" />
          <div className="flex items-center gap-2">
            <input className="bg-black/40 px-3 py-2 rounded-xl border border-white/10"
                   placeholder="alias (e.g. llama-8b-q4)" value={alias}
                   onChange={(e) => { setAlias(e.target.value); if (!runAlias) setRunAlias(e.target.value); }} />
            <button onClick={uploadAndDeploy}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500">Upload &amp; Deploy</button>
            {uploadPct > 0 && (
              <>
                <div className="w-48 h-2 bg-zinc-800 rounded overflow-hidden">
                  <div className="h-full bg-blue-500" style={{ width: `${uploadPct}%` }} />
                </div>
                <span className="text-xs text-zinc-400">{uploadPct}%</span>
              </>
            )}
          </div>
        </div>
        {errorMsg && <div className="text-xs text-rose-400 mt-2">Error: {errorMsg}</div>}
      </div>

      {/* 2) Phones */}
      <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
        <div className="text-lg font-bold">2. Phones</div>
        <div className="text-xs text-zinc-400">Online: {workers.length}</div>
        <div className="mt-2 flex items-center gap-2 text-xs">
          <button onClick={addDemoPhones}
                  className="px-2 py-1 rounded-lg bg-zinc-700/50 border border-white/10 hover:bg-zinc-700">Add demo phones</button>
          {!simOn ? (
            <button onClick={startSim}
                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500">Start demo runner</button>
          ) : (
            <button onClick={stopSim}
                    className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500">Stop demo runner</button>
          )}
        </div>
        <div className="mt-3 grid md:grid-cols-3 gap-2 text-sm">
          {workers.map(w => (
            <div key={w.device_id} className="p-2 rounded-xl bg-black/40 border border-white/10">{w.device_id}</div>
          ))}
        </div>
      </div>

      {/* 3) Test */}
      <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
        <div className="text-lg font-bold">3. Test the endpoint</div>
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex gap-2">
            <input className="bg-black/40 px-3 py-2 rounded-xl border border-white/10 flex-1"
                   placeholder="alias to use (or reuse above)"
                   value={runAlias} onChange={(e) => setRunAlias(e.target.value)} />
            <button onClick={sendPrompt} disabled={busy}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50">
              {busy ? "Sending…" : "Send"}
            </button>
          </div>
          <input className="bg-black/40 px-3 py-2 rounded-xl border border-white/10 flex-1"
                 value={prompt} onChange={(e) => setPrompt(e.target.value)} />
          <div className="mt-3 p-3 rounded-xl bg-black/40 border border-white/10 h-48 overflow-auto text-sm whitespace-pre-wrap">
            {inferText}
          </div>
        </div>
      </div>
    </div>
  );
}

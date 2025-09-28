export type Health = {
  ram_gb: number;
  cpu_load: number;    // 0..1
  latency_ms: number;  // ms
};

export type Worker = {
  device_id: string;
  specs?: { cpu?: string; ram_gb?: number; os?: string };
  capacity_pm?: number;
  health?: Health;
  last_seen: number;
  credits: number;
};

export type ModelMeta = {
  _id?: any;
  name: string;
  size_bytes?: number;
  url?: string;
  blob_key?: string;
  created_at: number;
};

export type Job = {
  _id?: any;
  model_id: string;
  prompt: string;
  max_tokens: number;
  status: "queued" | "running" | "done" | "error";
  created_at: number;
  result_text?: string;
  error_msg?: string;
};

export type Task = {
  _id?: any;
  job_id: any;
  phase: "prefill" | "decode";
  token_start?: number;
  token_end?: number;
  status: "queued" | "assigned" | "done" | "error";
  assigned_device?: string | null;
  tokens_generated?: number;
  result_delta?: string;
  created_at: number;
};

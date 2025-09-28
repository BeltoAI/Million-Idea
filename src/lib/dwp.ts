import type { Health } from "./types";

export function capacityPm(h: Health): number {
  const ramScore = Math.max(0, Math.min(1, (h.ram_gb || 0) / 8));
  const cpuScore = 1 - Math.max(0, Math.min(1, h.cpu_load || 0));
  const latScore = 1 / Math.max(1, (h.latency_ms || 200) / 200);
  return +(0.4 * ramScore + 0.35 * cpuScore + 0.25 * latScore).toFixed(4);
}

export function splitPrefillDecode(maxTokens: number) {
  const prefill = Math.max(1, Math.floor(maxTokens * 0.3));
  const decode  = Math.max(1, maxTokens - prefill);
  return { prefill, decode };
}

export function proportionalSlices(capacities: number[], total: number) {
  const sum = capacities.reduce((a,b)=>a+b,0) || 1;
  return capacities.map(c => Math.max(1, Math.floor(total * (c/sum))));
}

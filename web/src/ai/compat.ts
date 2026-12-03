/** Device compatibility report for local inference (real browser checks, no downloads). */
import { MODELS, type ModelId } from './models';

export interface DeviceReport {
  webgpu: boolean;
  webgpuDetail: string;
  shaderF16: boolean;
  /** navigator.deviceMemory in GB (Chromium only, coarse). */
  deviceMemoryGb?: number;
  /** Free storage quota in bytes, if the browser reports it. */
  storageFreeBytes?: number;
  cacheApi: boolean;
  worker: boolean;
}

interface GpuLike {
  requestAdapter: () => Promise<{ features?: { has(name: string): boolean } } | null>;
}

export async function checkDevice(nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator): Promise<DeviceReport> {
  const report: DeviceReport = {
    webgpu: false,
    webgpuDetail: 'WebGPU is not available in this browser.',
    shaderF16: false,
    cacheApi: typeof caches !== 'undefined',
    worker: typeof Worker !== 'undefined',
  };
  const gpu = (nav as (Navigator & { gpu?: GpuLike }) | undefined)?.gpu;
  if (gpu) {
    try {
      const adapter = await gpu.requestAdapter();
      if (adapter) {
        report.webgpu = true;
        report.shaderF16 = Boolean(adapter.features?.has('shader-f16'));
        report.webgpuDetail = report.shaderF16 ? 'WebGPU available (with 16-bit shader support).' : 'WebGPU available (no 16-bit shader support).';
      } else {
        report.webgpuDetail = 'WebGPU is present but no GPU adapter is available (disabled, blocklisted driver or no GPU).';
      }
    } catch {
      report.webgpuDetail = 'WebGPU adapter request failed.';
    }
  }
  const mem = (nav as (Navigator & { deviceMemory?: number }) | undefined)?.deviceMemory;
  if (typeof mem === 'number') report.deviceMemoryGb = mem;
  try {
    const est = await nav?.storage?.estimate?.();
    if (est?.quota !== undefined) report.storageFreeBytes = Math.max(0, est.quota - (est.usage ?? 0));
  } catch {
    /* storage estimate is optional */
  }
  return report;
}

export function deviceFor(modelId: ModelId, report: DeviceReport): 'webgpu' | 'wasm' | null {
  const model = MODELS[modelId];
  if (model.requiresWebGpu) return report.webgpu ? 'webgpu' : null;
  return report.webgpu && report.shaderF16 ? 'webgpu' : 'wasm';
}

/** Human-readable blockers for a model on this device (empty = can run). */
export function blockersFor(modelId: ModelId, report: DeviceReport): string[] {
  const out: string[] = [];
  const model = MODELS[modelId];
  const device = deviceFor(modelId, report);
  if (!device) out.push(`${model.label} needs WebGPU, which this browser or device does not provide.`);
  if (!report.cacheApi) out.push('This browser does not provide the Cache API needed to store the model.');
  if (model.engine === 'transformers' && !report.worker) out.push('Web Workers are required.');
  const bytes = device ? model.downloadBytes[device] ?? 0 : 0;
  if (report.storageFreeBytes !== undefined && bytes > report.storageFreeBytes) out.push('Not enough free browser storage for the model.');
  return out;
}

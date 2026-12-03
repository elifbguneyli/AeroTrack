/**
 * Real WebGPU capability check (no model is downloaded or run). Reports whether this browser could host a
 * local in-browser language model in a future version (docs/local-ai-architecture.md). No React imports.
 */
export interface WebGpuStatus {
  supported: boolean;
  /** Human-readable explanation shown in the Agent Console. */
  detail: string;
  /** Largest storage buffer the adapter allows, in bytes, if known (a rough indicator of model headroom). */
  maxBufferBytes?: number;
}

interface MinimalAdapter {
  limits?: { maxBufferSize?: number; maxStorageBufferBindingSize?: number };
}
interface MinimalGpu {
  requestAdapter: () => Promise<MinimalAdapter | null>;
}

export async function detectWebGpu(nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator): Promise<WebGpuStatus> {
  const gpu = (nav as (Navigator & { gpu?: MinimalGpu }) | undefined)?.gpu;
  if (!gpu) {
    return { supported: false, detail: 'WebGPU is not available in this browser, so a local model could not run here.' };
  }
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) {
      return { supported: false, detail: 'WebGPU is present but no GPU adapter is available (disabled, blocklisted driver or no GPU).' };
    }
    const maxBufferBytes = adapter.limits?.maxBufferSize;
    return { supported: true, detail: 'WebGPU is available. This browser meets the basic requirement for local in-browser AI.', maxBufferBytes };
  } catch {
    return { supported: false, detail: 'WebGPU adapter request failed in this browser.' };
  }
}

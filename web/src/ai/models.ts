/**
 * Local model catalogue. All weights are public, ungated, Apache-2.0 files on Hugging Face, pinned to a commit so
 * the bytes never change silently. Sizes are the exact file sizes reported by the Hugging Face API on 2026-12-03.
 * See docs/local-ai-architecture.md for the evaluation.
 */

export type ModelId = 'gemma-4-e2b' | 'qwen2.5-0.5b';
export type EngineKind = 'litert' | 'transformers';

export interface ModelInfo {
  id: ModelId;
  label: string;
  family: string;
  engine: EngineKind;
  licence: string;
  sourceUrl: string;
  /** Approximate download in bytes for each supported device. */
  downloadBytes: { webgpu?: number; wasm?: number };
  requiresWebGpu: boolean;
  /** Rough memory requirement shown to the user. */
  memoryNote: string;
  description: string;
}

/** LiteRT-LM web model for Gemma 4 E2B (the file the model card names for LiteRT-LM.js). */
export const GEMMA_REVISION = '2e12bfd869b2962984f97a1f2a26807316d534cc';
export const GEMMA_FILE = 'gemma-4-E2B-it-gpu.litertlm';
export const GEMMA_URL = `https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/${GEMMA_REVISION}/${GEMMA_FILE}`;
export const GEMMA_BYTES = 2_340_870_772;
export const GEMMA_SHA256 = 'd3cfec6ae2e027a994e51366d44dbf522ec7531a4a35fbbfcd3e9cc9b927afc1';

/** Transformers.js fallback (ONNX build of Qwen2.5-0.5B-Instruct). */
export const QWEN_REPO = 'onnx-community/Qwen2.5-0.5B-Instruct';
export const QWEN_REVISION = '22942cb7d7ba4cc81bb4673549ca4d4614469b5e';
/** Tokenizer and config files downloaded alongside the weights. */
const QWEN_SIDE_FILES = 7_031_673 + 7_849 + 678 + 242;
export const QWEN_DTYPE = { webgpu: 'q4f16', wasm: 'q8' } as const;

/**
 * LiteRT-LM WASM runtime, self-hosted on our own origin (ADR-0014 §1, closes A2-S-03 when deployed). The build step
 * web/scripts/copy-litert-runtime.mjs copies all four variants from node_modules into dist/litert/<version>/ and
 * checks each file against web/src/ai/litert-runtime.lock.json. The version in the path keeps long-lived caching safe.
 * The ONNX Runtime used by the fallback is self-hosted too (bundled by Vite).
 */
export const LITERT_VERSION = '0.20.0';
export const LITERT_WASM_BASE = `/litert/${LITERT_VERSION}/`;

export const MODELS: Record<ModelId, ModelInfo> = {
  'gemma-4-e2b': {
    id: 'gemma-4-e2b',
    label: 'Gemma 4 E2B (recommended)',
    family: 'Google Gemma 4',
    engine: 'litert',
    licence: 'Apache-2.0',
    sourceUrl: 'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm',
    downloadBytes: { webgpu: GEMMA_BYTES },
    requiresWebGpu: true,
    memoryNote: '≈ 1.8 GB GPU memory (Google web benchmark); a recent laptop GPU is recommended',
    description: 'Google’s on-device Gemma 4 model running on LiteRT-LM with WebGPU. Best answer quality.',
  },
  'qwen2.5-0.5b': {
    id: 'qwen2.5-0.5b',
    label: 'Qwen2.5 0.5B Instruct (small fallback)',
    family: 'Qwen2.5',
    engine: 'transformers',
    licence: 'Apache-2.0',
    sourceUrl: `https://huggingface.co/${QWEN_REPO}`,
    downloadBytes: { webgpu: 483_003_582 + QWEN_SIDE_FILES, wasm: 512_096_557 + QWEN_SIDE_FILES },
    requiresWebGpu: false,
    memoryNote: '≈ 1 GB RAM; runs on WebGPU or, more slowly, on the CPU (WASM)',
    description: 'Small model on Transformers.js. Much smaller download and works without WebGPU, but answers are simpler.',
  },
};

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  return `${Math.round(bytes / 1e6)} MB`;
}

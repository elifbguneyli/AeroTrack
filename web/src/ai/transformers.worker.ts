/// <reference lib="webworker" />
/**
 * Web Worker running the small fallback model with Transformers.js so CPU (WASM) inference never blocks the UI.
 * Messages: {type:'load', device} -> progress/ready|error ; {type:'generate', id, messages, maxTokens, temperature}
 * -> token*, done|error ; {type:'abort'}.
 */
import { env, InterruptableStoppingCriteria, pipeline, TextStreamer, type TextGenerationPipeline } from '@huggingface/transformers';
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { QWEN_DTYPE, QWEN_REPO, QWEN_REVISION } from './models';

type InMsg =
  | { type: 'load'; device: 'webgpu' | 'wasm' }
  | { type: 'generate'; id: number; messages: { role: string; content: string }[]; maxTokens: number; temperature: number }
  | { type: 'abort' };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let generator: TextGenerationPipeline | null = null;
const stopping = new InterruptableStoppingCriteria();

// Self-hosted ONNX Runtime WASM (bundled by Vite from the installed onnxruntime-web), no blob: scripts, single-threaded.
env.allowLocalModels = false;
env.useWasmCache = false;
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number; proxy?: boolean } };
if (onnx.wasm) {
  onnx.wasm.wasmPaths = { mjs: new URL(ortMjsUrl, self.location.href).href, wasm: new URL(ortWasmUrl, self.location.href).href };
  onnx.wasm.numThreads = 1;
  onnx.wasm.proxy = false;
}

const fileBytes = new Map<string, { loaded: number; total: number }>();

// Surface otherwise-silent failures (e.g. WASM traps or memory exhaustion in async ONNX Runtime code) to the page.
ctx.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
  const reason = event.reason instanceof Error ? `${event.reason.name}: ${event.reason.message}` : String(event.reason);
  ctx.postMessage({ type: 'error', message: `Model worker failure: ${reason}` });
});

ctx.onmessage = async (event: MessageEvent<InMsg>) => {
  const msg = event.data;
  if (msg.type === 'abort') {
    stopping.interrupt();
    return;
  }
  if (msg.type === 'load') {
    try {
      generator = (await pipeline('text-generation', QWEN_REPO, {
        revision: QWEN_REVISION,
        device: msg.device,
        dtype: QWEN_DTYPE[msg.device],
        progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
          if (p.status === 'progress' && p.file && p.total) {
            fileBytes.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
            let loaded = 0;
            let total = 0;
            for (const f of fileBytes.values()) {
              loaded += f.loaded;
              total += f.total;
            }
            ctx.postMessage({ type: 'progress', loaded, total });
          }
        },
      })) as TextGenerationPipeline;
      ctx.postMessage({ type: 'ready' });
    } catch (error) {
      ctx.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) });
    }
    return;
  }
  if (msg.type === 'generate') {
    if (!generator) {
      ctx.postMessage({ type: 'error', id: msg.id, message: 'The local model is not loaded.' });
      return;
    }
    stopping.reset();
    try {
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text: string) => ctx.postMessage({ type: 'token', id: msg.id, text }),
      });
      const output = (await generator(msg.messages, {
        max_new_tokens: msg.maxTokens,
        temperature: msg.temperature,
        do_sample: msg.temperature > 0,
        streamer,
        stopping_criteria: stopping,
      })) as { generated_text: { role: string; content: string }[] }[];
      const last = output[0]?.generated_text.at(-1);
      ctx.postMessage({ type: 'done', id: msg.id, text: last?.role === 'assistant' ? last.content : '' });
    } catch (error) {
      ctx.postMessage({ type: 'error', id: msg.id, message: error instanceof Error ? error.message : String(error) });
    }
  }
};

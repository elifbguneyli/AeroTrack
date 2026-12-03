/**
 * Consent-gated model download with byte-level progress, stored in the browser Cache API so the model is
 * downloaded once per device. Returns a stream of the cached file for the engine to read.
 */
import type { LoadProgress } from './types';

export const MODEL_CACHE = 'aerotrack-local-models-v1';

export async function isCached(url: string, cacheStorage: CacheStorage | undefined = globalThis.caches): Promise<boolean> {
  if (!cacheStorage) return false;
  const cache = await cacheStorage.open(MODEL_CACHE);
  return Boolean(await cache.match(url));
}

export async function deleteCached(url: string, cacheStorage: CacheStorage | undefined = globalThis.caches): Promise<boolean> {
  if (!cacheStorage) return false;
  const cache = await cacheStorage.open(MODEL_CACHE);
  return cache.delete(url);
}

/**
 * Ensures the file at `url` is in the cache (downloading it with progress if needed) and returns the cached
 * response body. Throws on HTTP errors, size mismatches or abort.
 */
export async function fetchModelToCache(
  url: string,
  expectedBytes: number,
  onProgress: (p: LoadProgress) => void,
  signal?: AbortSignal,
  deps: { fetchFn?: typeof fetch; cacheStorage?: CacheStorage } = {},
): Promise<ReadableStream<Uint8Array>> {
  const fetchFn = deps.fetchFn ?? globalThis.fetch.bind(globalThis);
  const cacheStorage = deps.cacheStorage ?? globalThis.caches;
  if (!cacheStorage) throw new Error('This browser does not provide the Cache API needed to store the model.');
  const cache = await cacheStorage.open(MODEL_CACHE);
  const hit = await cache.match(url);
  if (hit?.body) {
    onProgress({ phase: 'downloading', loadedBytes: expectedBytes, totalBytes: expectedBytes, fromCache: true });
    return hit.body;
  }

  const response = await fetchFn(url, { signal, mode: 'cors', credentials: 'omit' });
  if (!response.ok || !response.body) throw new Error(`Model download failed (HTTP ${response.status}).`);
  const total = Number(response.headers.get('content-length')) || expectedBytes;
  let loaded = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      onProgress({ phase: 'downloading', loadedBytes: loaded, totalBytes: total, fromCache: false });
      controller.enqueue(chunk);
    },
    flush() {
      if (loaded !== expectedBytes) {
        throw new Error(`Downloaded ${loaded} bytes but expected ${expectedBytes}; the model was not saved.`);
      }
    },
  });
  await cache.put(url, new Response(response.body.pipeThrough(counter), { headers: { 'content-length': String(expectedBytes) } }));
  const stored = await cache.match(url);
  if (!stored?.body) throw new Error('The model could not be stored in the browser cache (storage quota?).');
  return stored.body;
}

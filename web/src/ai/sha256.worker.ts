/// <reference lib="webworker" />
/**
 * Dedicated hash worker (ADR-0014 §2): keeps SHA-256 of the 2.34 GB model off the UI thread.
 * Messages in:  {type:'update', bytes: ArrayBuffer} -> {type:'ack', bytes: n}
 *               {type:'digest'}                     -> {type:'digest', hex}
 * Any failure -> {type:'error', message}. The worker never fetches anything; it only hashes bytes it is given.
 */
import { Sha256 } from './sha256';

type InMsg = { type: 'update'; bytes: ArrayBuffer } | { type: 'digest' };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let hash = new Sha256();

ctx.onmessage = (event: MessageEvent<InMsg>) => {
  const msg = event.data;
  try {
    if (msg.type === 'update') {
      hash.update(new Uint8Array(msg.bytes));
      ctx.postMessage({ type: 'ack', bytes: msg.bytes.byteLength });
    } else if (msg.type === 'digest') {
      ctx.postMessage({ type: 'digest', hex: hash.hex() });
      hash = new Sha256();
    }
  } catch (error) {
    ctx.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};

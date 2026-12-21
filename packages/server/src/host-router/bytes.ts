// Bytes handed to route code, and the small event emitter the raw request and response use.
import { unsupported } from "./errors.js";

type HostBuffer = { from(buffer: ArrayBufferLike, offset: number, length: number): Uint8Array };

/** Bytes on a host without Buffer: a Uint8Array's toString() would quietly give "104,105" where a route expects text. */
class PageBytes extends Uint8Array {
  override toString(): string {
    return unsupported("Buffer's toString() on bytes from the router", "this host has no Buffer");
  }
}

/**
 * Bytes as route code expects them where Fastify hands it a Buffer (an upload's toBuffer(), a parseAs "buffer" body,
 * an onSend payload, inject's rawPayload): a Buffer over the same memory when the host has one.
 * ponytail: the route modules call Buffer methods on these (toString("utf8") and others). Without Buffer, toString()
 * refuses and the other Buffer methods are missing, so those routes fail loudly in a page. Upgrade path: the slice
 * that runs the routes in a page provides a Buffer or changes those callers; this helper is the one place to change.
 */
export function hostBytes(bytes: Uint8Array): Uint8Array {
  const buffer = (globalThis as { Buffer?: HostBuffer }).Buffer;
  if (buffer) return buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return new PageBytes(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
}

export function isBytes(value: unknown): value is Uint8Array {
  return value instanceof Uint8Array;
}

type Listener = (...args: unknown[]) => void;

/** The part of Node's EventEmitter that route code uses on req.raw and reply.raw. */
export class Emitter {
  #listeners = new Map<string | symbol, Array<{ listener: Listener; once: boolean; fired?: boolean }>>();

  on(event: string | symbol, listener: Listener): this {
    const list = this.#listeners.get(event) ?? [];
    list.push({ listener, once: false });
    this.#listeners.set(event, list);
    return this;
  }

  addListener(event: string | symbol, listener: Listener): this {
    return this.on(event, listener);
  }

  once(event: string | symbol, listener: Listener): this {
    this.on(event, listener);
    this.#listeners.get(event)!.at(-1)!.once = true;
    return this;
  }

  /** Removes the listener added last, as Node does. */
  off(event: string | symbol, listener: Listener): this {
    const list = this.#listeners.get(event) ?? [];
    for (let index = list.length - 1; index >= 0; index -= 1) {
      if (list[index]!.listener === listener) {
        list.splice(index, 1);
        break;
      }
    }
    return this;
  }

  removeListener(event: string | symbol, listener: Listener): this {
    return this.off(event, listener);
  }

  removeAllListeners(event?: string | symbol): this {
    if (event === undefined) this.#listeners.clear();
    else this.#listeners.delete(event);
    return this;
  }

  listenerCount(event: string | symbol): number {
    return this.#listeners.get(event)?.length ?? 0;
  }

  emit(event: string | symbol, ...args: unknown[]): boolean {
    const list = this.#listeners.get(event);
    if (!list || list.length === 0) return false;
    for (const entry of [...list]) {
      // As Node's once wrapper: it runs one time, even when a listener before it emits the same event again, and it
      // removes its own registration, not a later on() of the same function.
      if (entry.once) {
        if (entry.fired) continue;
        entry.fired = true;
        if (list.includes(entry)) list.splice(list.indexOf(entry), 1);
      }
      entry.listener.apply(this, args);
    }
    return true;
  }
}

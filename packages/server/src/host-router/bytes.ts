// Bytes handed to route code, and the small event emitter the raw request and response use.

type HostBuffer = { from(buffer: ArrayBufferLike, offset: number, length: number): Uint8Array };

/**
 * Bytes as route code expects them where Fastify hands it a Buffer (an upload's toBuffer(), a parseAs "buffer" body,
 * an onSend payload, inject's rawPayload): a Buffer over the same memory when the host has one, the Uint8Array itself
 * when it has none.
 * ponytail: the route modules call Buffer methods on these (toString("utf8") and others), so in a page without Buffer
 * they get a plain Uint8Array and those calls fail. Upgrade path: the slice that runs the routes in a page either
 * provides a Buffer or changes those callers; this helper is the one place to change.
 */
export function hostBytes(bytes: Uint8Array): Uint8Array {
  const buffer = (globalThis as { Buffer?: HostBuffer }).Buffer;
  return buffer ? buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) : bytes;
}

export function isBytes(value: unknown): value is Uint8Array {
  return value instanceof Uint8Array;
}

type Listener = (...args: unknown[]) => void;

/** The part of Node's EventEmitter that route code uses on req.raw and reply.raw. */
export class Emitter {
  #listeners = new Map<string | symbol, Array<{ listener: Listener; once: boolean }>>();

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
      if (entry.once) this.off(event, entry.listener);
      entry.listener.apply(this, args);
    }
    return true;
  }
}

/**
 * `ReadableStream.from(source)` without the call, which Chromium's web views and older iPhones lack (#11270): a piece is
 * read only when one is asked for, and the source is ended (its iterator's return()) when the stream is cancelled.
 */
export function readableStreamFrom(source: AsyncIterable<Uint8Array>): ReadableStream<Uint8Array> {
  const pieces = source[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const next = await pieces.next();
        if (next.done) controller.close();
        else controller.enqueue(next.value);
      },
      async cancel(reason) {
        await pieces.return?.(reason);
      },
    },
    { highWaterMark: 0 },
  );
}

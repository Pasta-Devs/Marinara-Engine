// A batch member without named cases that nothing can settle: Node ends its process with exit code 13.
console.log(`beforeExit listeners: ${process.listenerCount("beforeExit")}`);
await new Promise(() => {});

/**
 * On the desktop app's Node (#11270), code behind Node's `--permission` flag can still reach two things of Electron's
 * that the flag does not cover: Electron's own bindings, which act on the computer outside the sandbox, and its
 * archive support, which writes a temporary file. Prepending this to a runner's source removes both before any
 * untrusted code loads. It is a no-op string on plain Node, which has neither, so a runner applies it only when it
 * runs on Electron's Node. Shared by the data-transform runner (#11472) and the personal-extension runner so both
 * stay closed the same way.
 */
export const ELECTRON_LOCKDOWN_SOURCE = `delete process._linkedBinding;
Object.defineProperty(process, "noAsar", { value: true });
`;

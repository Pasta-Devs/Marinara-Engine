// Hands this process a window secret the way the desktop app's shell hands one to its server. The server takes it out of
// the environment as it loads its settings, so import this file before anything of the server's.
import { makeWindowSecret, WINDOW_SECRET_ENV } from "../../../desktop/window-secret.mjs";

export const windowSecret = makeWindowSecret();
process.env[WINDOW_SECRET_ENV] = windowSecret;

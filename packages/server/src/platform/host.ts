// What this host can do (#10605), so code that depends on it asks one place. The Node server answers from its build
// flags; a native build supplies the same names with its own answers.
import { getEngineSourceRoot, isLiteBuild, isPackagedDesktopApp } from "../config/runtime-config.js";

export interface HostCapabilities {
  /**
   * The server may start other programs: a personal extension's server code in its OS sandbox, Professor Mari's shell
   * and the helper programs (git, ffmpeg, tar). Every computer can, though one may lack the sandbox or a program. A
   * phone app's web view starts none, so these features are off there, not missing from one machine.
   */
  readonly childProcesses: boolean;
  /**
   * Local AI models: llama.cpp servers run as child processes (the chat, utility, decision and embedding models) and
   * ONNX models run in this process (voice input, the built-in voices, the local embedder, the emotion classifier).
   * The Lite build has none.
   */
  readonly localModels: boolean;
  /**
   * The server may treat its install folder as a source checkout: the git updater, reading the build's commit and
   * branch with git, and the Windows launcher's shortcut migration. The packaged desktop app has none of these. Its
   * folder holds no checkout, every app update replaces it, and it is read-only once signed.
   */
  readonly sourceCheckout: boolean;
  /**
   * Professor Mari may read and change the Engine's own source here: in a checkout, and in the packaged desktop app
   * while source mode is on, where the source is the app's own copy (getEngineSourceRoot). That copy is no checkout: it
   * holds no Git repository, and the updater leaves it alone.
   */
  readonly engineSource: boolean;
  /**
   * A program the server starts may open a sign-in page in the browser of the person at this computer, as Claude
   * Code's sign-in does: the packaged desktop app, whose window and browser are on the server's computer. A checkout
   * or Docker may run where nobody sits, so its people sign in with a command there instead.
   */
  readonly browserSignIn: boolean;
  /**
   * The build holds the packages of Professor Mari's Pi runtime. Every computer's does. The phone build leaves them out
   * (NODE_ONLY_PACKAGES in scripts/web-core-switch.mjs), so she answers on Classic there.
   */
  readonly piRuntime: boolean;
  /**
   * Professor Mari has a workspace: files her tools may read and write, and a shell. Every computer gives her one; in
   * the installed app it is the data folder. The phone build has none, so she is offered only the tools that work on
   * the app's own data there, with the `mari` commands that need no file and no program.
   */
  readonly mariWorkspace: boolean;
  /**
   * The build holds sharp, which decodes and draws pictures. Every computer's does, though it may fail to load on one
   * (Termux). The phone build leaves it out (NODE_ONLY_PACKAGES in scripts/web-core-switch.mjs), so what needs it is
   * not available there rather than broken.
   */
  readonly imageProcessing: boolean;
}

/** Read on every call, as isLiteBuild() is, so a module that reads it at import still does so then. */
export function getHostCapabilities(): HostCapabilities {
  const packaged = isPackagedDesktopApp();
  return {
    childProcesses: true,
    localModels: !isLiteBuild(),
    sourceCheckout: !packaged,
    engineSource: getEngineSourceRoot() !== null,
    browserSignIn: packaged,
    piRuntime: true,
    mariWorkspace: true,
    imageProcessing: true,
  };
}

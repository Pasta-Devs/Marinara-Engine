import { parentPort, workerData } from "node:worker_threads";
import { runScriptInSandbox, type ScriptInput } from "../services/tools/custom-tool-script-sandbox.js";

parentPort?.postMessage(await runScriptInSandbox(workerData as ScriptInput));

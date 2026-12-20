// Types for playwright-ports.mjs, which e2e/start-servers.mjs imports under plain Node.
export declare const PLAYWRIGHT_PORT_DEFAULTS: {
  PLAYWRIGHT_CLIENT_PORT: number;
  PLAYWRIGHT_SERVER_PORT: number;
  PLAYWRIGHT_MOBILE_CLIENT_PORT: number;
  PLAYWRIGHT_MOBILE_SERVER_PORT: number;
};

export declare function resolvePlaywrightPorts(
  env?: NodeJS.ProcessEnv,
  envFile?: string,
): { clientPort: number; serverPort: number; mobileClientPort: number; mobileServerPort: number };

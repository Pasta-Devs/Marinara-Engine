// Types for first-start-terms.mjs, which the tools under scripts/, desktop/ and mobile/ import under plain Node.
export declare const FIRST_START_ANSWERS: Record<"adult-confirmed" | "terms-of-use", string>;
export declare const FIRST_START_STORAGE: Record<string, string>;
export declare const FIRST_START_LAUNCH_ARGUMENTS: string[];
export declare function answerFirstStartOnServer(origin: string): Promise<void>;
export declare function clickPastFirstStart(): boolean;

// Types for first-start-terms.mjs, which the tools under scripts/, desktop/ and mobile/ import under plain Node.
export declare const TERMS_STORAGE_KEY: string;
export declare const ACCEPTED_TERMS: string;
export declare const TERMS_LAUNCH_ARGUMENTS: string[];
export declare function acceptTermsOnServer(origin: string): Promise<void>;
export declare function clickPastTerms(): boolean;

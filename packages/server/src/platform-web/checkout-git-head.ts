// platform/checkout-git-head.ts for the phone build (#11270). The app is not a source checkout, so it answers as a
// computer's install that is not one does.
import type * as Platform from "../platform/checkout-git-head.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./checkout-git-head.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const monorepoGitHead: typeof Platform.monorepoGitHead = async () => {
  throw new Error("This install is not a source checkout");
};

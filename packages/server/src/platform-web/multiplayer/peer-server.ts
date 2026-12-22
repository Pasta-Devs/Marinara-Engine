// platform/multiplayer/peer-server.ts for the phone build (#11270). A room's host listens on a TLS port, which a page
// cannot open, so a phone cannot host a room. The limits and the address key come from the same Node-free file as the
// computer's: middleware/basic-auth.ts and middleware/refused-devices.ts group clients by that key.
import type * as Platform from "../../platform/multiplayer/peer-server.js";
import { refuse } from "../not-available.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./peer-server.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export {
  MULTIPLAYER_PEER_SERVER_LIMITS,
  multiplayerPeerSocketKey,
} from "../../services/multiplayer/peer-server-limits.js";

export const startMultiplayerPeerServer: typeof Platform.startMultiplayerPeerServer = async () =>
  refuse("Hosting a multiplayer room");

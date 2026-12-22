// platform/multiplayer/peer-client.ts for the phone build (#11270). A guest calls the room's host over TLS with a pinned
// certificate, which a page cannot do, so a phone cannot join a room.
import type * as Platform from "../../platform/multiplayer/peer-client.js";
import { refuse } from "../not-available.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./peer-client.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const requestMultiplayerPeer: typeof Platform.requestMultiplayerPeer = async () =>
  refuse("Joining a multiplayer room");

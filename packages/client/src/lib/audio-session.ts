// The page's audio session (navigator.audioSession), which only WebKit has. On an iPhone or iPad its type decides
// whether the page's sound plays beside another app's music, and whether the page gets the microphone.

type AudioSessionType = "auto" | "ambient" | "playback" | "transient" | "transient-solo" | "play-and-record";
type NavigatorWithAudioSession = Navigator & { audioSession?: { type: AudioSessionType } };

/** Whether the page plays game sounds, which mix with other apps' ("ambient"). */
let mixes = false;
/** How many recordings run now. */
let recordings = 0;

function applySessionType(): void {
  if (!mixes || typeof navigator === "undefined") return;
  const audioSession = (navigator as NavigatorWithAudioSession).audioSession;
  if (!audioSession) return;
  // "auto" leaves the choice to WebKit, which picks a session that records while the page does.
  const type = recordings > 0 ? "auto" : "ambient";
  try {
    if (audioSession.type !== type) audioSession.type = type;
  } catch {
    // Audio Session API support is platform-specific. Unsupported browsers can
    // still play normally; they just cannot request mix-with-others behavior.
  }
}

/** The page's sounds play beside other apps' from now on. */
export function setAmbientAudioSession(): void {
  mixes = true;
  applySessionType();
}

/**
 * Call it right before the page records or listens: WebKit gives an "ambient" page no microphone. The function it
 * returns gives the game sounds their session back; call it when the recording has ended.
 */
export function holdRecordingAudioSession(): () => void {
  recordings += 1;
  applySessionType();
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    recordings -= 1;
    applySessionType();
  };
}

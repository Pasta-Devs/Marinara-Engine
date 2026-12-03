// An agent's description in Chat settings' agent menus, without the package's own setup instructions.

const ACTIVE_AGENT_SETUP_DESCRIPTION_MARKERS = [
  "Add the Agent in Chat settings",
  "Add as both a Command and an Agent in Chat settings",
  "Enable it per chat from Chat settings",
] as const;

export function getActiveAgentMenuDescription(description: string): string {
  // Case-blind: installed packages write "Chat Settings → Agents → …", and inside Chat settings that hint only
  // pointed at the place you're standing in (panel 4 #49).
  const lowered = description.toLowerCase();
  const cutoff = ACTIVE_AGENT_SETUP_DESCRIPTION_MARKERS.reduce((earliest, marker) => {
    const index = lowered.indexOf(marker.toLowerCase());
    return index >= 0 ? Math.min(earliest, index) : earliest;
  }, description.length);
  return description.slice(0, cutoff).trim();
}

/** A release channel's name as people read it. The server's own name for "stable" has no text of its own in en.json. */
export function updateChannelLabel(
  channel: { id: string; label: string },
  t: (key: string) => string,
  localize: (englishText: string) => string,
): string {
  return channel.id === "stable" ? t("ui.panels.advancedsettings.channelStable") : localize(channel.label);
}

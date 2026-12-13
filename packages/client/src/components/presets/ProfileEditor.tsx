// Settings profile editor in the center surface, opened from the Presets
// panel's Profiles tab. It hosts ChatProfileBuilder as a page; Chat Settings
// keeps the builder as a dialog so editing there doesn't leave the chat.
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ChatPreset } from "@marinara-engine/shared";
import { ChatProfileBuilder } from "../chat/ChatProfileBuilder";
import { useChatPresets } from "../../hooks/use-chat-presets";
import { chatPresetKeys } from "../../lib/chat-keys";
import { useUIStore } from "../../stores/ui.store";
import { NEW_PROFILE_PREFIX, readNewProfileMode, type ProfileMode } from "./profile-detail-id";

export function ProfileEditor() {
  const profileDetailId = useUIStore((s) => s.profileDetailId);
  const closeProfileDetail = useUIStore((s) => s.closeProfileDetail);
  const { data: profiles, isFetched } = useChatPresets();
  const queryClient = useQueryClient();

  // A page opened as `new:<mode>` that has just been saved. The surface moves to the profile's real id (so New
  // starts a fresh page and deleting the profile closes this one) but keeps the same builder: it holds the saved
  // state, and remounting it would flash and drop the ticked chats.
  const adopted = useRef<{ id: string; mode: ProfileMode } | null>(null);
  const [slot, setSlot] = useState({ id: profileDetailId, key: 0 });
  if (slot.id !== profileDetailId) {
    const keeps = !!profileDetailId && adopted.current?.id === profileDetailId;
    if (!keeps) adopted.current = null;
    setSlot({ id: profileDetailId, key: keeps ? slot.key : slot.key + 1 });
  }
  const adoptedHere = profileDetailId && adopted.current?.id === profileDetailId ? adopted.current : null;

  const handleSaved = (saved: ChatPreset) => {
    const current = useUIStore.getState().profileDetailId;
    const startedAs = current ? readNewProfileMode(current) : null;
    if (!startedAs) return;
    // Keep the mode the page opened with (not the one picked since): the builder's remount key includes it.
    adopted.current = { id: saved.id, mode: startedAs };
    // The list refresh after a create can fail; without the profile in the list, its id would close the page. A
    // later refresh still drops a deleted profile, which closes it.
    queryClient.setQueryData<ChatPreset[]>(chatPresetKeys.list(), (list) =>
      list?.some((item) => item.id === saved.id) ? list : [...(list ?? []), saved],
    );
    // Swap only the id: it skips the leave gate (the page is already saved) and, unlike openProfileDetail, keeps the
    // mobile Back target (the Presets panel), which that action would overwrite from the now-closed panel.
    useUIStore.setState({ profileDetailId: saved.id });
  };

  const newMode = profileDetailId ? readNewProfileMode(profileDetailId) : null;
  const profile =
    profileDetailId && !newMode ? (profiles ?? []).find((candidate) => candidate.id === profileDetailId) : undefined;
  // A deleted profile, a built-in Default (not editable) or a bad `new:` value closes the surface.
  const unavailable =
    !!profileDetailId &&
    (profileDetailId.startsWith(NEW_PROFILE_PREFIX) ? !newMode : isFetched && (!profile || profile.isDefault));

  useEffect(() => {
    if (unavailable) closeProfileDetail();
  }, [unavailable, closeProfileDetail]);

  if (!profileDetailId || unavailable) return null;
  // The builder seeds its fields once, so mount it only when the profile is loaded.
  if (!newMode && !profile && !adoptedHere) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="shimmer h-8 w-48 rounded-xl" />
          <div className="shimmer h-4 w-32 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <ChatProfileBuilder
      key={slot.key}
      open
      variant="page"
      leaveKey={`profileDetailId:${profileDetailId}`}
      onClose={closeProfileDetail}
      onSaved={handleSaved}
      mode={adoptedHere?.mode ?? profile?.mode ?? newMode!}
      // While adopted the builder keeps its own saved state; passing the profile would change its remount key.
      profile={adoptedHere ? null : (profile ?? null)}
      // No currentChatId: edited from the library, the profile isn't for the open chat, so "Where it applies"
      // starts with nothing ticked instead of nominating that chat for an overwrite.
    />
  );
}

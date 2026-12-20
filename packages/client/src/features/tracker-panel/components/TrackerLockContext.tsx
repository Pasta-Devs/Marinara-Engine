import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import {
  isTrackerFieldLocked,
  type CharacterTrackerField,
  type TrackerFieldLocks,
  type TrackerHiddenFields,
} from "@marinara-engine/shared";
import { useCharacterTrackerFieldsOff } from "../hooks/use-character-tracker-fields-off";
import type { TrackerFieldLocksUpdater } from "../hooks/use-tracker-field-lock-updater";

type TrackerHiddenFieldsUpdater = (hiddenFields: TrackerHiddenFields | null | undefined) => TrackerHiddenFields;

interface TrackerLockContextValue {
  fieldLocks?: TrackerFieldLocks | null;
  hiddenTrackerFields?: TrackerHiddenFields | null;
  lockMode: boolean;
  hideMode?: boolean;
  onSetLockMode?: (enabled: boolean) => void;
  onToggleFieldLock?: (key: string) => void;
  onUpdateFieldLocks?: (updater: TrackerFieldLocksUpdater) => void;
  onUpdateHiddenFields?: (updater: TrackerHiddenFieldsUpdater) => void;
  /** Character fields switched off in the Character Tracker's settings: not shown, also in hide mode (#10266). */
  characterFieldsOff?: ReadonlySet<CharacterTrackerField>;
}

const TrackerLockContext = createContext<TrackerLockContextValue>({ lockMode: false });

export function TrackerLockProvider({
  children,
  fieldLocks,
  hiddenTrackerFields,
  lockMode,
  hideMode,
  onSetLockMode,
  onToggleFieldLock,
  onUpdateFieldLocks,
  onUpdateHiddenFields,
}: Omit<TrackerLockContextValue, "characterFieldsOff"> & { children: ReactNode }) {
  const characterFieldsOff = useCharacterTrackerFieldsOff();
  const value = useMemo(
    () => ({
      fieldLocks,
      hiddenTrackerFields,
      lockMode,
      hideMode: hideMode === true,
      onSetLockMode,
      onToggleFieldLock,
      onUpdateFieldLocks,
      onUpdateHiddenFields,
      characterFieldsOff,
    }),
    [
      fieldLocks,
      hiddenTrackerFields,
      lockMode,
      hideMode,
      onSetLockMode,
      onToggleFieldLock,
      onUpdateFieldLocks,
      onUpdateHiddenFields,
      characterFieldsOff,
    ],
  );
  return <TrackerLockContext.Provider value={value}>{children}</TrackerLockContext.Provider>;
}

export function useTrackerLockContext() {
  return useContext(TrackerLockContext);
}

/** Whether a Character Tracker field is on in its settings (#10266). Outside a provider every field is on. */
export function useCharacterTrackerFieldOn() {
  const { characterFieldsOff } = useTrackerLockContext();
  return useCallback((field: CharacterTrackerField) => !characterFieldsOff?.has(field), [characterFieldsOff]);
}

export function useTrackerFieldLock(key: string | undefined) {
  const { fieldLocks, lockMode, onToggleFieldLock } = useTrackerLockContext();
  const onToggleLock = useCallback(() => {
    if (key) onToggleFieldLock?.(key);
  }, [key, onToggleFieldLock]);
  return {
    locked: key ? isTrackerFieldLocked(fieldLocks, key) : false,
    lockMode,
    onToggleLock: key && onToggleFieldLock ? onToggleLock : undefined,
  };
}

// ──────────────────────────────────────────────
// Keyboard shortcuts list ("?")
// ──────────────────────────────────────────────
import { Fragment, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Modal } from "../ui/Modal";
import { cn } from "../../lib/utils";
import { isApplePlatform } from "../../lib/command-center";
import {
  shortcutGroupsFor,
  shortcutKeyLabel,
  shortcutKeysFor,
  shortcutSkipsTyping,
} from "../../lib/keyboard-shortcuts";
import { useOverhaulStore } from "../../stores/overhaul.store";
import { useUIStore } from "../../stores/ui.store";

export function KeyboardShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const apple = useMemo(() => isApplePlatform(), []);
  const overhaul = useOverhaulStore((state) => state.enabled);
  const intuitiveSwipeNavigation = useUIStore((state) => state.intuitiveSwipeNavigation);
  const editLastMessageOnArrowUp = useUIStore((s) => s.editLastMessageOnArrowUp);
  const settingOn = { intuitiveSwipeNavigation, editLastMessageOnArrowUp } as const;

  return (
    <Modal open={open} onClose={onClose} title={t("shortcuts.title")} width="max-w-2xl" mobileFullscreen>
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">{t("shortcuts.intro")}</p>
        <div className="grid gap-4 md:grid-cols-2">
          {shortcutGroupsFor(overhaul).map((group) => (
            <section key={group.id} className="min-w-0">
              <h3 className="mb-1.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)] touch:text-[0.6875rem]">
                {t(group.titleKey)}
              </h3>
              <dl className="divide-y divide-[var(--border)]/50 rounded-lg ring-1 ring-[var(--border)]/70">
                {group.shortcuts.map((shortcut) => {
                  const off = shortcut.requiresSetting ? !settingOn[shortcut.requiresSetting] : false;
                  return (
                    <div
                      key={shortcut.labelKey}
                      className={cn("flex items-center justify-between gap-3 px-2.5 py-1.5", off && "opacity-60")}
                    >
                      <dt className="min-w-0 text-xs text-[var(--foreground)]">
                        {t((overhaul && shortcut.overhaulLabelKey) || shortcut.labelKey)}
                        {shortcutSkipsTyping(shortcut, apple)
                          ? " " + t("shortcuts.notWhileTyping", "(not while typing in a box)")
                          : null}
                        {off ? " " : null}
                        {off ? <span>{t("shortcuts.offInSettings")}</span> : null}
                      </dt>
                      <dd className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                        {shortcutKeysFor(shortcut, apple).map((combo, comboIndex) => (
                          <Fragment key={combo.join("+")}>
                            {comboIndex > 0 && (
                              <span className="text-[0.625rem] text-[var(--muted-foreground)] touch:text-[0.6875rem] max-sm:!text-[13px]">
                                {t(shortcut.sequence ? "shortcuts.then" : "shortcuts.or")}
                              </span>
                            )}
                            <span className="flex items-center gap-0.5">
                              {combo.map((key) => (
                                <kbd
                                  key={key}
                                  className="min-w-5 rounded border border-[var(--border)] bg-[var(--secondary)]/60 px-1.5 py-0.5 text-center font-sans text-[0.625rem] text-[var(--foreground)] touch:text-[0.6875rem]"
                                >
                                  {shortcutKeyLabel(key, t, apple)}
                                </kbd>
                              ))}
                            </span>
                          </Fragment>
                        ))}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </Modal>
  );
}

import { useEffect, useState } from "react";

function getIsPageActive() {
  if (typeof document === "undefined") return true;
  // Native file dialogs temporarily blur the window while the document stays
  // visible. Treating that blur as inactivity rerenders the whole app shell in
  // the middle of file selection and can blank mounted editors in desktop
  // shells. Visibility is the lifecycle signal we actually need here.
  return document.visibilityState === "visible";
}

function watchPageActivity(onChange: (visible: boolean) => void) {
  const update = () => onChange(getIsPageActive());
  update();
  document.addEventListener("visibilitychange", update);
  window.addEventListener("pageshow", update);
  return () => {
    document.removeEventListener("visibilitychange", update);
    window.removeEventListener("pageshow", update);
  };
}

export function usePageActivity() {
  const [isPageActive, setIsPageActive] = useState(getIsPageActive);
  useEffect(() => watchPageActivity(setIsPageActive), []);
  return isPageActive;
}

/** Pause decorative timers without rendering the component on hide or advancing it on return. */
export function startVisibleInterval(tick: () => void, delay: number) {
  let timer: ReturnType<typeof setInterval> | undefined;
  const unsubscribe = watchPageActivity((visible) => {
    if (visible) {
      timer ??= setInterval(tick, delay);
    } else {
      clearInterval(timer);
      timer = undefined;
    }
  });
  return () => {
    unsubscribe();
    clearInterval(timer);
  };
}

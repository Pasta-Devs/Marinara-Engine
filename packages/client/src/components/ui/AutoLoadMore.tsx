import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLoadMoreWhenNear } from "../panels/PanelLoadMoreBar";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

/**
 * Fetches the next page as this spot scrolls near. Key it by what is loaded: a page that arrives remounts it, so a
 * fetch that ends while it is still here failed, and only the Retry button asks again.
 */
export function AutoLoadMore({
  busy,
  paused = false,
  onLoadMore,
}: {
  busy: boolean;
  paused?: boolean;
  onLoadMore: () => void;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (busy) setFailed(false);
    else if (wasBusy.current) setFailed(true);
    wasBusy.current = busy;
  }, [busy]);
  const ref = useLoadMoreWhenNear(onLoadMore, busy || paused || failed || wasBusy.current);
  return (
    <div ref={ref} className="flex min-h-px justify-center">
      {busy && <Spinner size="sm" />}
      {failed && !busy && (
        <Button size="small" onClick={onLoadMore}>
          {t("capabilities.actions.tryAgain")}
        </Button>
      )}
    </div>
  );
}

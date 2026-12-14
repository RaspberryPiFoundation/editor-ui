import { useEffect } from "react";
import {
  clearAutoSaveHostApi,
  registerAutoSaveHostApi,
} from "../../utils/save/autoSaveHostApi";

/**
 * Python/HTML navigation flush: pagehide / beforeunload and project host API.
 * Also retries a failed autosave when the browser comes back online.
 *
 * flushPendingAutoSave (in lifecycle) bypasses throttle and waits for in-flight work.
 */
export const useAutoSaveNavigationFlush = ({
  enabled,
  lifecycle,
  hasPendingAutoSave,
  flushPendingAutoSave,
  shouldFlushBeforeNavigation,
}) => {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    registerAutoSaveHostApi({
      hasPendingAutoSave,
      flushPendingAutoSave,
      shouldFlushBeforeNavigation,
    });

    return () => {
      clearAutoSaveHostApi();
    };
    // Omit useEffectEvent handlers from deps — they stay stable and call lifecycle via refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    lifecycle.setActive(true);

    const handlePageHide = () => {
      flushPendingAutoSave().catch(() => {});
    };

    const handleBeforeUnload = (event) => {
      if (!shouldFlushBeforeNavigation()) {
        return;
      }

      event.preventDefault();
      event.returnValue = "";
    };

    const handleOnline = () => lifecycle.retryNow();

    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("online", handleOnline);
      lifecycle.clearThrottleTimer();
      lifecycle.setActive(false);
      flushPendingAutoSave().catch(() => {});
    };
    // Omit useEffectEvent handlers from deps — they stay stable and call lifecycle via refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, lifecycle]);
};

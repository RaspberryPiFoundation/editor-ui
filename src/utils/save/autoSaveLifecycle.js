import { syncProject } from "../../redux/EditorSlice";
import {
  AUTOSAVE_THROTTLE_MS,
  clearTimerRef,
  getAutosaveRetryDelayMs,
  getRemainingThrottleMs,
  hasOutstandingAutosaveWork,
  isInAutosaveThrottle,
  isRetryableSaveFailure,
} from "./autoSaveScheduling";
import {
  hasProjectChangedForAutoSave,
  isAutoSaveBlocked,
} from "./autoSaveLogic";

/**
 * Python/HTML autosave lifecycle: queue → in-flight save → throttle → flush.
 *
 * requestAutoSave: tries to save immediately, or queues when blocked/in throttle.
 * flushQueuedSave: drains the queue when run/save/throttle allows.
 * flushPendingAutoSave: force-save for navigation/pagehide; bypasses throttle.
 * retryNow: try a queued or failed save straight away (e.g. when back online).
 * Failed autosaves retry with backoff while the failure is retryable (network, 5xx, 408, 429).
 *
 * Unsaved copy: before each save attempt the project is copied to localStorage with the
 * saved version it was based on, and the copy is cleared once that save succeeds.
 * getRestorableUnsavedCopy returns it after a reload only if the server still has that
 * saved version, so a newer save from another device is never overwritten.
 */
export const createAutoSaveLifecycle = ({
  dispatch,
  getContext,
  getScheduler,
  inFlightSavePromiseRef,
  pendingSaveWaitersRef,
  throttleTimerRef,
}) => {
  const retryTimerRef = { current: null };
  let active = true;
  const isEnabled = () => getContext().enabled;

  const hasProjectChanged = () => {
    const {
      project,
      initialComponents,
      initialProjectName,
      initialProjectInstructions,
    } = getContext();

    return hasProjectChangedForAutoSave(project, initialComponents, {
      initialName: initialProjectName,
      initialInstructions: initialProjectInstructions,
    });
  };

  // --- Unsaved copy in localStorage ---

  const unsavedCopyKey = () => {
    const { user, project } = getContext();
    return `editor-unsaved:${user?.profile?.user}:${project?.identifier}`;
  };

  const versionOf = (components, name, instructions) =>
    JSON.stringify({
      components: (components ?? []).map(({ name, extension, content }) => ({
        name,
        extension,
        content,
      })),
      name: name ?? null,
      instructions: instructions ?? null,
    });

  const savedVersion = () => {
    const {
      initialComponents,
      initialProjectName,
      initialProjectInstructions,
    } = getContext();
    return versionOf(
      initialComponents,
      initialProjectName,
      initialProjectInstructions,
    );
  };

  const projectVersion = (project) =>
    versionOf(project?.components, project?.name, project?.instructions);

  const keepUnsavedCopy = (basedOn = savedVersion()) => {
    try {
      localStorage.setItem(
        unsavedCopyKey(),
        JSON.stringify({
          project: getContext().project,
          savedVersion: basedOn,
        }),
      );
    } catch {
      // Storage full or unavailable: autosave still retries from memory.
    }
  };

  const clearUnsavedCopy = () => {
    localStorage.removeItem(unsavedCopyKey());
  };

  const getRestorableUnsavedCopy = () => {
    try {
      const copy = JSON.parse(localStorage.getItem(unsavedCopyKey()));
      return copy?.savedVersion === savedVersion() ? copy.project : null;
    } catch {
      return null;
    }
  };

  // --- Queue: edits while blocked, in-flight, or in throttle ---

  const isSaveBlocked = () => {
    const { codeRunInProgress, saving } = getContext();
    const scheduler = getScheduler();

    return isAutoSaveBlocked({
      codeRunInProgress,
      inFlight: scheduler.inFlight,
      saving,
    });
  };

  const clearQueue = () => {
    getScheduler().queued = false;
  };

  const clearQueueIfUnchanged = () => {
    if (!hasProjectChanged()) {
      clearQueue();
      return true;
    }

    return false;
  };

  const enqueueSave = () => {
    getScheduler().queued = true;
  };

  const resetAutosaveRetry = () => {
    getScheduler().failedAttempts = 0;
  };

  const clearRetryTimer = () => clearTimerRef(retryTimerRef);

  const setActive = (value) => {
    active = value;
    if (!active) {
      clearRetryTimer();
    }
  };

  const handleAutosaveFailure = (error) => {
    if (!active || !isRetryableSaveFailure(error?.status)) {
      clearRetryTimer();
      clearQueue();
      return;
    }

    const scheduler = getScheduler();
    const delay = getAutosaveRetryDelayMs(scheduler.failedAttempts ?? 0);
    scheduler.failedAttempts = (scheduler.failedAttempts ?? 0) + 1;

    clearRetryTimer();
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      retryNow();
    }, delay);
  };

  // --- Throttle: 10s after a successful API save ---

  const getRemainingAutoSaveThrottleMs = () =>
    getRemainingThrottleMs(
      getScheduler().lastCompletedAt,
      AUTOSAVE_THROTTLE_MS,
    );

  const clearThrottleTimer = () => clearTimerRef(throttleTimerRef);

  const startThrottle = () => {
    getScheduler().lastCompletedAt = Date.now();
  };

  const deferUntilThrottleEnds = () => {
    enqueueSave();
    scheduleThrottleFlush();
  };

  // --- In-flight save: API call + Redux pending coordination ---

  const waitForPendingSave = () => {
    if (getContext().saving !== "pending") {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      pendingSaveWaitersRef.current.push(resolve);
    });
  };

  const waitForInFlightSave = async () => {
    if (inFlightSavePromiseRef.current) {
      await inFlightSavePromiseRef.current;
    }

    if (getContext().saving === "pending") {
      await waitForPendingSave();
    }
  };

  const resolveSaveWaiters = () => {
    const waiters = pendingSaveWaitersRef.current;
    pendingSaveWaitersRef.current = [];
    waiters.forEach((resolve) => resolve());
  };

  const startAutoSave = () => {
    const scheduler = getScheduler();
    const { project, user, reactAppApiEndpoint } = getContext();
    scheduler.inFlight = true;

    const savePromise = dispatch(
      syncProject("save")({
        reactAppApiEndpoint,
        project,
        accessToken: user.access_token,
        autosave: true,
      }),
    )
      .unwrap()
      .then(({ project: savedProject }) => {
        if (projectVersion(getContext().project) === projectVersion(project)) {
          clearUnsavedCopy();
        } else {
          keepUnsavedCopy(projectVersion(savedProject));
        }
        resetAutosaveRetry();
        clearRetryTimer();
        startThrottle();
      })
      .catch((error) => {
        handleAutosaveFailure(error);
        throw new Error("autosave failed");
      })
      .finally(() => {
        getScheduler().inFlight = false;
        inFlightSavePromiseRef.current = null;
        flushQueuedSave();
      });

    inFlightSavePromiseRef.current = savePromise;
    return savePromise;
  };

  // --- Entry points ---

  const flushQueuedSave = () => {
    const scheduler = getScheduler();

    if (!scheduler.queued || !hasProjectChanged()) {
      clearQueue();
      return;
    }

    if (isSaveBlocked()) {
      return;
    }

    if (isInAutosaveThrottle(scheduler.lastCompletedAt)) {
      scheduleThrottleFlush();
      return;
    }

    clearQueue();
    startAutoSave().catch(() => {});
  };

  const scheduleThrottleFlush = () => {
    const remainingThrottle = getRemainingAutoSaveThrottleMs();
    if (remainingThrottle <= 0) {
      flushQueuedSave();
      return;
    }

    if (throttleTimerRef.current) {
      return;
    }

    throttleTimerRef.current = setTimeout(() => {
      throttleTimerRef.current = null;
      flushQueuedSave();
    }, remainingThrottle);
  };

  const retryNow = () => {
    if (!active || !isEnabled()) {
      return;
    }

    clearRetryTimer();
    enqueueSave();
    flushQueuedSave();
  };

  const requestAutoSave = () => {
    if (!isEnabled()) {
      return;
    }

    resetAutosaveRetry();

    if (!hasProjectChanged()) {
      clearUnsavedCopy();
      return;
    }

    keepUnsavedCopy();

    if (isSaveBlocked()) {
      enqueueSave();
      return;
    }

    if (isInAutosaveThrottle(getScheduler().lastCompletedAt)) {
      deferUntilThrottleEnds();
      return;
    }

    clearQueue();
    startAutoSave().catch(() => {});
  };

  // --- Navigation flush: bypass throttle ---

  const hasPendingAutoSave = () => {
    const scheduler = getScheduler();

    return (
      isEnabled() &&
      hasProjectChanged() &&
      hasOutstandingAutosaveWork({
        queued: scheduler.queued,
        inFlight: scheduler.inFlight,
        lastCompletedAt: scheduler.lastCompletedAt,
      })
    );
  };

  const shouldFlushBeforeNavigation = () => isEnabled() && hasProjectChanged();

  const flushPendingAutoSave = async () => {
    if (!isEnabled()) {
      return;
    }

    if (hasProjectChanged()) {
      keepUnsavedCopy();
    }

    resetAutosaveRetry();

    await waitForInFlightSave();
    if (clearQueueIfUnchanged()) {
      return;
    }

    clearThrottleTimer();

    const scheduler = getScheduler();
    if (scheduler.inFlight || getContext().saving === "pending") {
      await waitForInFlightSave();
    }
    if (clearQueueIfUnchanged()) {
      return;
    }

    clearQueue();
    return startAutoSave();
  };

  return {
    requestAutoSave,
    flushQueuedSave,
    flushPendingAutoSave,
    hasPendingAutoSave,
    shouldFlushBeforeNavigation,
    hasProjectChanged,
    getRestorableUnsavedCopy,
    retryNow,
    setActive,
    clearThrottleTimer,
    clearRetryTimer,
    resolveSaveWaiters,
  };
};

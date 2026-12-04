import { useEffect, useEffectEvent, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { isEligibleForAutoSave } from "../../utils/save/autoSaveLogic";
import { getAutosaveDebounceMs } from "../../utils/save/autoSaveScheduling";
import { restoreUnsavedChanges } from "../../redux/EditorSlice";
import {
  clearUnsavedProject,
  persistUnsavedProject,
  readUnsavedProject,
} from "../useLocalProjectBackup";
import { createAutoSaveLifecycle } from "../../utils/save/autoSaveLifecycle";
import { useAutoSaveDebounce } from "./useAutoSaveDebounce";
import { useAutoSaveNavigationFlush } from "./useAutoSaveNavigationFlush";
import { useAutoSaveRunDeferral } from "./useAutoSaveRunDeferral";

/**
 * Python/HTML API autosave (not Scratch — see hooks/useScratchSave).
 *
 * Active when enabled is true (from useProjectPersistence as canAutoSave): logged-in
 * author with a saved project. When false, useLocalProjectBackup handles edits instead.
 *
 * Pipeline: project change → debounce → requestAutoSave → queue / throttle / in-flight → API save
 *
 * This hook owns:
 * - Debounce (2s, or 10s for large projects) — useAutoSaveDebounce
 *   - Wait after each edit before trying to save, so rapid keystrokes produce one save
 *   - Use a longer wait for large projects (1MB+) because saves are slower and more expensive
 * - Throttle (10s after a successful API save) — autoSaveLifecycle (below)
 *   - After a successful autosave, hold off further API saves for 10s to reduce save churn and noisy analytics
 *   - The clock starts on success, not when the save is requested — failed saves do not trigger throttle
 * - Queue (edits while blocked, in-flight, or in throttle) — autoSaveLifecycle (below)
 *   - Remember that a save is needed when we cannot run one yet, then retry when the blocker clears
 *   - Blocked while a Python run is active, an autosave is in flight, or Redux reports saving as pending
 *   - Also queues during throttle; when allowed, saves once with the latest edits
 * - Python run deferral — useAutoSaveRunDeferral + autoSaveLifecycle
 *   - Do not snapshot file content mid-run while the runner may be writing files
 *   - When the run finishes, retry any queued autosave
 * - Navigation flush (pagehide / host API) — useAutoSaveNavigationFlush / autoSaveLifecycle
 *   - Persist unsaved changes before the user leaves, even during throttle
 *   - Warn the user on beforeunload when there are dirty changes that autosave would normally handle
 * - Failed saves retry with backoff, and straight away when the browser comes back online
 * - Device copy of unsaved changes (localStorage), so they survive a refresh while saves fail
 *   - Restored once after load without resetting the saved snapshot, so autosave sends it
 *
 * Debounce and throttle work in sequence: debounce waits for a pause in editing before calling
 * requestAutoSave; throttle then limits how often a successful API save can run (at most once
 * per 10s). Edits during throttle are queued, not dropped — when the window ends, one save runs
 * with the latest project state.
 *
 * Timing constants: autoSaveScheduling. Save-cycle logic: autoSaveLifecycle.
 */
export const useAutoSave = ({
  user,
  project,
  reactAppApiEndpoint,
  justLoaded = false,
  enabled: enabledProp,
}) => {
  const dispatch = useDispatch();
  const saving = useSelector((state) => state.editor.saving);
  const codeRunInProgress = useSelector(
    (state) => state.editor.codeRunInProgress,
  );
  const initialComponents = useSelector(
    (state) => state.editor.initialComponents,
  );
  const initialProjectName = useSelector(
    (state) => state.editor.initialProjectName,
  );
  const initialProjectInstructions = useSelector(
    (state) => state.editor.initialProjectInstructions,
  );
  const loading = useSelector((state) => state.editor.loading);

  const enabled = enabledProp ?? isEligibleForAutoSave(user, project);

  // --- Context (read by queue, throttle, and in-flight logic in autoSaveLifecycle) ---
  const contextRef = useRef(null);
  contextRef.current = {
    enabled, // from useProjectPersistence — API autosave path active
    saving, // queue: blocks while Redux save is "pending"
    codeRunInProgress, // queue: blocks during Python run
    project, // current project payload sent to the API
    user, // logged-in author (access token for syncProject)
    initialComponents, // dirty check before save / queue drain
    initialProjectName,
    initialProjectInstructions,
    reactAppApiEndpoint,
    justLoaded, // skip expireJustLoaded until debounce fires after load
  };

  // --- Queue + in-flight refs (rules in autoSaveLifecycle) ---
  const schedulerRef = useRef({
    queued: false, // queue: set when blocked or in throttle
    inFlight: false, // in-flight: blocks new saves; pairs with queue
    lastCompletedAt: null, // throttle: timestamp for 10s window (see below)
    failedAttempts: 0, // retry backoff step after autosave failures
  });
  const inFlightSavePromiseRef = useRef(null); // in-flight: await before flush
  const pendingSaveWaitersRef = useRef([]); // queue: wait for Redux save to finish

  // --- Throttle refs (rules in autoSaveLifecycle) ---
  const throttleTimerRef = useRef(null); // retry flushQueuedSave when throttle elapses

  // --- Lifecycle (queue + throttle + in-flight) ---
  const lifecycleRef = useRef(null);
  if (!lifecycleRef.current) {
    lifecycleRef.current = createAutoSaveLifecycle({
      dispatch,
      getContext: () => contextRef.current,
      getScheduler: () => schedulerRef.current,
      inFlightSavePromiseRef,
      pendingSaveWaitersRef,
      throttleTimerRef,
    });
  }

  const lifecycle = lifecycleRef.current;

  // --- Lifecycle callbacks ---
  // Queue: requestAutoSave (may enqueue), flushQueuedSave (drain queue)
  // Throttle: requestAutoSave (enqueue + schedule), flushPendingAutoSave (bypass), hasPendingAutoSave
  const requestAutoSave = useEffectEvent(() => lifecycle.requestAutoSave());
  const flushQueuedSave = useEffectEvent(() => lifecycle.flushQueuedSave());
  const flushPendingAutoSave = useEffectEvent(() =>
    lifecycle.flushPendingAutoSave(),
  );
  const hasPendingAutoSave = useEffectEvent(() =>
    lifecycle.hasPendingAutoSave(),
  );
  const shouldFlushBeforeNavigation = useEffectEvent(() =>
    lifecycle.shouldFlushBeforeNavigation(),
  );

  useEffect(() => {
    lifecycle.setMounted(true);
    return () => lifecycle.setMounted(false);
  }, [lifecycle]);

  // --- Device copy of unsaved changes ---
  const userId = user?.profile?.user;
  const identifier = project?.identifier;
  const restoredIdentifierRef = useRef(null);

  // Must stay above the restore effect so it skips the render that restores.
  useEffect(() => {
    if (!enabled || restoredIdentifierRef.current !== identifier) {
      return;
    }

    if (!lifecycle.hasProjectChanged()) {
      clearUnsavedProject(userId, identifier);
      return;
    }

    const timer = setTimeout(
      () => persistUnsavedProject(userId, project),
      getAutosaveDebounceMs(project),
    );
    return () => clearTimeout(timer);
  }, [
    enabled,
    lifecycle,
    project,
    userId,
    identifier,
    initialComponents,
    initialProjectName,
    initialProjectInstructions,
  ]);

  useEffect(() => {
    if (
      !enabled ||
      loading !== "success" ||
      restoredIdentifierRef.current === identifier
    ) {
      return;
    }
    restoredIdentifierRef.current = identifier;

    const unsavedProject = readUnsavedProject(userId, identifier);
    if (unsavedProject && !lifecycle.hasProjectChanged()) {
      dispatch(restoreUnsavedChanges(unsavedProject));
    }
  }, [enabled, loading, lifecycle, dispatch, userId, identifier]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const handlePageHide = () => {
      const currentProject = contextRef.current.project;
      if (
        restoredIdentifierRef.current === currentProject?.identifier &&
        lifecycle.hasProjectChanged()
      ) {
        persistUnsavedProject(userId, currentProject);
      }
    };
    const handleOnline = () => lifecycle.retryNow();

    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("online", handleOnline);
    };
  }, [enabled, lifecycle, userId]);

  // Unblocks flushPendingAutoSave when Redux save leaves "pending"
  // and drains any autosave that was queued while pending.
  useEffect(() => {
    if (saving !== "pending") {
      lifecycle.resolveSaveWaiters();
      lifecycle.flushQueuedSave();
    }
  }, [lifecycle, saving]);

  useAutoSaveDebounce({
    enabled,
    dispatch,
    contextRef,
    requestAutoSave,
  });
  useAutoSaveRunDeferral({ enabled, codeRunInProgress, flushQueuedSave });
  useAutoSaveNavigationFlush({
    enabled,
    lifecycle,
    hasPendingAutoSave,
    flushPendingAutoSave,
    shouldFlushBeforeNavigation,
  });

  return {
    requestAutoSave,
    flushPendingAutoSave,
    hasPendingAutoSave,
    shouldFlushBeforeNavigation,
  };
};

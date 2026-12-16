import { useCallback, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { showSavePromptOnce } from "../utils/savePrompt";
import { isOwner } from "../utils/projectHelpers";
import {
  getScratchAllowedOrigin,
  postMessageToScratchIframe,
  shouldRemixScratchProjectOnSave,
} from "../utils/scratchIframe";
import {
  deleteScratchProjectBackup,
  getScratchProjectBackup,
  setScratchProjectBackup,
} from "../utils/scratchProjectBackup";
import { AUTOSAVE_DEBOUNCE_MS } from "../utils/save/autoSaveScheduling";
import { getProjectCacheRules } from "../utils/projectCache";

/**
 * Scratch equivalent of useLocalProjectBackup plus the awaitingSave flow.
 *
 * Backs up the iframe's project (.sb3) to IndexedDB while autosave is off
 * (logged out, or someone else's project before the first remix), restores it
 * when the iframe next loads that project, and remixes or saves it after login
 * when the host has set awaitingSave.
 */
export const useScratchProjectBackup = ({
  enabled = true,
  user,
  project = {},
  hasShownSavePrompt,
  loadCache = true,
  embedded = false,
}) => {
  const dispatch = useDispatch();
  const scratchIframeProjectIdentifier = useSelector(
    (state) => state.editor?.scratchIframeProjectIdentifier,
  );
  const isEmbedded = useSelector((state) => state.editor?.isEmbedded);
  const isBrowserPreview = useSelector((state) => state.editor?.browserPreview);
  const { shouldSkipCache } = getProjectCacheRules({
    embedded,
    isEmbedded,
    isBrowserPreview,
  });

  const identifier = project?.identifier;
  const isScratchProject = project?.project_type === "code_editor_scratch";
  const projectOwner = isOwner(user, project);
  const shouldRemixOnSave = shouldRemixScratchProjectOnSave({
    user,
    identifier,
    projectOwner,
    scratchIframeProjectIdentifier,
  });
  const active = Boolean(enabled && isScratchProject && identifier);

  const stateRef = useRef({});
  stateRef.current = {
    backupEnabled: !user || shouldRemixOnSave,
    canRestore: loadCache && !shouldSkipCache,
    hasShownSavePrompt,
    identifier,
    projectOwner,
    shouldRemixOnSave,
    user,
  };
  const backupKeyRef = useRef(null);
  const projectReadyRef = useRef(false);
  const completeAwaitingSave = useCallback(() => {
    const { user, shouldRemixOnSave, projectOwner } = stateRef.current;
    if (!user || !localStorage.getItem("awaitingSave")) {
      return;
    }

    if (shouldRemixOnSave) {
      postMessageToScratchIframe({ type: "scratch-gui-remix" });
    } else if (projectOwner) {
      postMessageToScratchIframe({ type: "scratch-gui-save" });
    }
    localStorage.removeItem("awaitingSave");
  }, []);

  useEffect(() => {
    if (active && user && projectReadyRef.current) {
      completeAwaitingSave();
    }
  }, [active, user, completeAwaitingSave]);

  useEffect(() => {
    if (!active) {
      return undefined;
    }

    const allowedOrigin = getScratchAllowedOrigin();
    let debounceTimeout = null;
    let disposed = false;

    const markProjectReady = () => {
      projectReadyRef.current = true;
      completeAwaitingSave();
    };

    const handleProjectChanged = () => {
      if (!stateRef.current.backupEnabled) {
        return;
      }

      clearTimeout(debounceTimeout);
      debounceTimeout = setTimeout(() => {
        debounceTimeout = null;
        const { hasShownSavePrompt, user } = stateRef.current;
        showSavePromptOnce({ user, hasShownSavePrompt, dispatch });
        postMessageToScratchIframe({ type: "scratch-gui-get-project" });
      }, AUTOSAVE_DEBOUNCE_MS);
    };

    const handleSnapshot = (snapshot) => {
      const { backupEnabled, identifier } = stateRef.current;
      if (!backupEnabled || !snapshot) {
        return;
      }

      backupKeyRef.current = identifier;
      setScratchProjectBackup(identifier, snapshot).catch((error) => {
        console.warn("Could not back up Scratch project", error);
      });
    };

    const handleProjectLoaded = async () => {
      projectReadyRef.current = false;
      backupKeyRef.current = null;
      const { canRestore, identifier } = stateRef.current;
      const backup = canRestore
        ? await getScratchProjectBackup(identifier).catch(() => undefined)
        : undefined;

      if (disposed || stateRef.current.identifier !== identifier) {
        return;
      }

      if (!backup) {
        markProjectReady();
        return;
      }

      backupKeyRef.current = identifier;
      postMessageToScratchIframe({
        type: "scratch-gui-restore-project",
        project: backup,
      });
    };

    const handleSaveSucceeded = () => {
      const backupKey = backupKeyRef.current;
      if (!backupKey) {
        return;
      }

      backupKeyRef.current = null;
      deleteScratchProjectBackup(backupKey).catch(() => {});
    };

    const handleRestoreFailed = () => {
      const backupKey = backupKeyRef.current;
      backupKeyRef.current = null;
      if (backupKey) {
        deleteScratchProjectBackup(backupKey).catch(() => {});
      }
      markProjectReady();
    };

    const handleMessage = (event) => {
      if (event.origin !== allowedOrigin) return;

      switch (event.data?.type) {
        case "scratch-gui-project-changed":
          handleProjectChanged();
          break;
        case "scratch-gui-project-snapshot":
          handleSnapshot(event.data.project);
          break;
        case "scratch-gui-project-loaded":
          handleProjectLoaded();
          break;
        case "scratch-gui-project-restored":
          markProjectReady();
          break;
        case "scratch-gui-project-restore-failed":
          handleRestoreFailed();
          break;
        case "scratch-gui-saving-succeeded":
        case "scratch-gui-remixing-succeeded":
          handleSaveSucceeded();
          break;
        default:
          break;
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      disposed = true;
      projectReadyRef.current = false;
      window.removeEventListener("message", handleMessage);
      clearTimeout(debounceTimeout);
    };
  }, [active, dispatch, completeAwaitingSave]);
};

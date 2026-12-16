import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { isOwner } from "../utils/projectHelpers";
import { syncProject } from "../redux/EditorSlice";
import { isEligibleForAutoSave } from "../utils/save/autoSaveLogic";
import { useAutoSave } from "./useAutoSave";
import { useLocalProjectBackup } from "./useLocalProjectBackup";
import { usePreviewMode } from "./usePreviewMode";
import { useScratchProjectBackup } from "./useScratchProjectBackup";

/**
 * Project persistence orchestration.
 *
 * On edit (debounced, automatic) — at most one path is active:
 * - neither, when preview mode is on (previewed projects do not persist).
 * - useAutoSave when canAutoSave (logged in as author, saved project).
 * - useLocalProjectBackup when !canAutoSave (not logged in, someone else's project,
 *   or author with no identifier yet).
 *
 * On explicit Save (saveTriggered / awaitingSave): manual save or remix via syncProject,
 * skipped in preview mode.
 *
 * Scratch keeps its code in the iframe, so useScratchProjectBackup handles its
 * local backup and awaitingSave instead.
 */
export const useProjectPersistence = ({
  user,
  project = {},
  justLoaded,
  hasShownSavePrompt,
  saveTriggered,
  reactAppApiEndpoint,
  loadRemix = true,
  loadCache = true,
  embedded = false,
}) => {
  const dispatch = useDispatch();
  const previewMode = usePreviewMode();
  const persistEnabled = !previewMode;

  const canAutoSave = persistEnabled && isEligibleForAutoSave(user, project);

  useAutoSave({
    enabled: canAutoSave,
    user,
    project,
    reactAppApiEndpoint,
    justLoaded,
  });

  useLocalProjectBackup({
    enabled: persistEnabled && !canAutoSave,
    user,
    project,
    justLoaded,
    hasShownSavePrompt,
  });

  useScratchProjectBackup({
    enabled: persistEnabled,
    user,
    project,
    hasShownSavePrompt,
    loadCache,
    embedded,
  });

  const isScratchProject = project?.project_type === "code_editor_scratch";

  useEffect(() => {
    const saveProject = async () => {
      if (
        previewMode ||
        isScratchProject ||
        Object.keys(project).length === 0
      ) {
        return;
      }

      const identifier = project?.identifier;
      const accessToken = user?.access_token;
      const params = { reactAppApiEndpoint, accessToken };

      if (saveTriggered || localStorage.getItem("awaitingSave")) {
        if (isOwner(user, project)) {
          await dispatch(
            syncProject("save")({ ...params, project, autosave: false }),
          );
          localStorage.removeItem("awaitingSave");
        } else if (user && identifier) {
          await dispatch(
            syncProject("remix")({
              ...params,
              project,
            }),
          );
          if (loadRemix) {
            // Ensure the remixed project is loaded, otherwise we'll get in a mess
            await dispatch(
              syncProject("loadRemix")({
                ...params,
                identifier,
              }),
            );
          }
        }
      }
    };
    saveProject();
  }, [
    previewMode,
    isScratchProject,
    saveTriggered,
    project,
    user,
    dispatch,
    reactAppApiEndpoint,
    loadRemix,
  ]);
};

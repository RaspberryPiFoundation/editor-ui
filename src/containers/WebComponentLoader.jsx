import React, { useEffect, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  disableTheming,
  setSenseHatAlwaysEnabled,
  setOfflineEnabled,
  setFriendlyErrorsEnabled,
  setLoadRemixDisabled,
  setReactAppApiEndpoint,
  setScratchApiEndpoint,
  setReadOnly,
  setPreview,
  setAiErrorsEnabled,
} from "../redux/EditorSlice";
import WebComponentProject from "../components/WebComponentProject/WebComponentProject";
import { useTranslation } from "react-i18next";
import { setInstructions } from "../redux/InstructionsSlice";
import { useProject } from "../hooks/useProject";
import { useEmbeddedMode } from "../hooks/useEmbeddedMode";
import { useProjectPersistence } from "../hooks/useProjectPersistence";
import { useSyncUserFromLocalStorage } from "../hooks/useSyncUserFromLocalStorage";
import { useLoadUserSettings } from "../hooks/useUserSettings";
import { SettingsContext } from "../utils/settings";
import NewFileModal from "../components/Modals/NewFileModal";
import ErrorModal from "../components/Modals/ErrorModal";
import RenameFileModal from "../components/Modals/RenameFileModal";
import { ToastContainer } from "react-toastify";
import ToastCloseButton from "../utils/ToastCloseButton";
import Loader from "../components/Loader/Loader";
import LoadFailed from "../components/LoadFailed/LoadFailed";

import resetStyles from "../assets/stylesheets/Reset.scss?inline";
import globalStyles from "../assets/stylesheets/Global.scss?inline";
import internalStyles from "../assets/stylesheets/InternalStyles.scss?inline";
import externalStyles from "../assets/stylesheets/ExternalStyles.scss?inline";
import "../assets/stylesheets/Notifications.scss?inline";
import {
  projectLoadFailed,
  projectOwnerLoadedEvent,
  settingsUpdatedEvent,
} from "../events/WebComponentCustomEvents";

const CODE_EDITOR_FEEDBACK_URL =
  "https://form.raspberrypi.org/f/code-editor-feedback";

const WebComponentLoader = (props) => {
  const {
    assetsIdentifier,
    authKey,
    code,
    embedded = false,
    editableInstructions,
    feedbackFormUrl = CODE_EDITOR_FEEDBACK_URL,
    hostStyles, // Pass in styles from the host
    identifier,
    instructions,
    theme,
    loadRemixDisabled = false,
    locale = "en",
    outputOnly = false,
    outputPanels = ["text", "visual"],
    outputSplitView = false,
    sidebarPlugins = [],
    projectNameEditable = false,
    reactAppApiEndpoint = process.env.REACT_APP_API_ENDPOINT,
    scratchApiEndpoint = process.env.REACT_APP_API_ENDPOINT,
    preview = false,
    readOnly = false,
    senseHatAlwaysEnabled = false,
    friendlyErrorsEnabled = false,
    showSavePrompt = false,
    sidebarOptions = [],
    withProjectbar = false,
    withSidebar = false,
    loadCache = true, // Always use cache unless explicitly disabled
    initialProject = null,
    offlineEnabled = false,
    aiErrorsEnabled = false,
  } = props;
  const dispatch = useDispatch();

  const [projectIdentifier, setProjectIdentifier] = useState(identifier);
  localStorage.setItem("authKey", authKey);
  const user = useSelector((state) => state.auth.user);
  const project = useSelector((state) => state.editor.project);
  const projectOwner = useSelector((state) => state.editor.project.user_name);
  const loading = useSelector((state) => state.editor.loading);
  const saving = useSelector((state) => state.editor.saving);
  const justLoaded = useSelector((state) => state.editor.justLoaded);
  const remixLoadFailed = useSelector((state) => state.editor.remixLoadFailed);
  const loadRemix = !remixLoadFailed && !!user;
  const hasShownSavePrompt = useSelector(
    (state) => state.editor.hasShownSavePrompt,
  );
  const saveTriggered = useSelector((state) => state.editor.saveTriggered);

  const modals = useSelector((state) => state.editor.modals);
  const errorModalShowing = useSelector(
    (state) => state.editor.errorModalShowing,
  );
  const newFileModalShowing = useSelector(
    (state) => state.editor.newFileModalShowing,
  );
  const renameFileModalShowing = useSelector(
    (state) => state.editor.renameFileModalShowing,
  );

  const { i18n } = useTranslation();

  const userSettings = useSelector((state) => state.userSettings);
  const themeDefault = window.matchMedia("(prefers-color-scheme:dark)").matches
    ? "dark"
    : "light";
  // A theme passed in by the host overrides the user's setting.
  const activeTheme = theme || userSettings.theme || themeDefault;

  useEmbeddedMode(embedded);
  useSyncUserFromLocalStorage({ authKey, user });
  useLoadUserSettings({ reactAppApiEndpoint, user, hostTheme: theme });

  useEffect(() => {
    if (theme) {
      dispatch(disableTheming());
    }
  }, [theme, dispatch]);

  useEffect(() => {
    document.dispatchEvent(
      settingsUpdatedEvent({
        theme: userSettings.theme,
        fontSize: userSettings.fontSize,
      }),
    );
  }, [userSettings.theme, userSettings.fontSize]);

  useEffect(() => {
    setProjectIdentifier(identifier);
  }, [identifier]);

  const previousProjectIdentifier = useRef(project.identifier);
  useEffect(() => {
    const savedAsNewProject =
      saving === "success" &&
      previousProjectIdentifier.current !== project.identifier;
    previousProjectIdentifier.current = project.identifier;

    if (
      savedAsNewProject &&
      project.project_type !== "code_editor_scratch" &&
      project.identifier &&
      project.identifier !== projectIdentifier
    ) {
      setProjectIdentifier(project.identifier);
    }
  }, [saving, project.project_type, project.identifier, projectIdentifier]);

  useEffect(() => {
    if (loading === "failed" && !remixLoadFailed) {
      document.dispatchEvent(projectLoadFailed);
    }
  }, [loading, remixLoadFailed]);

  useEffect(() => {
    if (justLoaded) {
      document.dispatchEvent(projectOwnerLoadedEvent(projectOwner));
    }
  }, [projectOwner, justLoaded]);

  useEffect(() => {
    if (locale) {
      i18n.changeLanguage(locale);
    }
  }, [locale, i18n]);

  useProject({
    reactAppApiEndpoint,
    projectIdentifier: projectIdentifier,
    assetsIdentifier: assetsIdentifier,
    code,
    accessToken: user?.access_token,
    loadRemix: loadRemix && !loadRemixDisabled,
    loadCache,
    remixLoadFailed,
    initialProject,
    locale,
    embedded,
  });

  useProjectPersistence({
    reactAppApiEndpoint,
    user,
    project,
    justLoaded,
    hasShownSavePrompt: hasShownSavePrompt || !showSavePrompt,
    saveTriggered,
    loadRemix: loadRemix && !loadRemixDisabled,
    loadCache,
    embedded,
  });

  useEffect(() => {
    dispatch(setReactAppApiEndpoint(reactAppApiEndpoint));
  }, [reactAppApiEndpoint, dispatch]);

  useEffect(() => {
    dispatch(setScratchApiEndpoint(scratchApiEndpoint));
  }, [scratchApiEndpoint, dispatch]);

  useEffect(() => {
    dispatch(setSenseHatAlwaysEnabled(senseHatAlwaysEnabled));
  }, [senseHatAlwaysEnabled, dispatch]);

  useEffect(() => {
    dispatch(setFriendlyErrorsEnabled(friendlyErrorsEnabled));
  }, [friendlyErrorsEnabled, dispatch]);

  useEffect(() => {
    dispatch(setLoadRemixDisabled(loadRemixDisabled));
  }, [loadRemixDisabled, dispatch]);

  useEffect(() => {
    if (instructions) {
      dispatch(setInstructions({ ...instructions, permitOverride: false }));
    }
  }, [instructions, dispatch]);

  useEffect(() => {
    dispatch(setReadOnly(readOnly));
  }, [readOnly, dispatch]);

  useEffect(() => {
    dispatch(setPreview(preview));
  }, [preview, dispatch]);

  useEffect(() => {
    dispatch(setOfflineEnabled(offlineEnabled));
  }, [offlineEnabled, dispatch]);

  useEffect(() => {
    dispatch(setAiErrorsEnabled(aiErrorsEnabled));
  }, [aiErrorsEnabled, dispatch]);

  const webComponentStyles = (
    <>
      <style>{resetStyles.toString()}</style>
      <style>{globalStyles.toString()}</style>
      <style>{externalStyles.toString()}</style>
      <style>{internalStyles.toString()}</style>
    </>
  );

  const renderSuccessState = () => (
    <>
      <SettingsContext.Provider
        value={{
          theme: activeTheme,
          fontSize: userSettings.fontSize,
        }}
      >
        {webComponentStyles}
        {hostStyles && <style>{hostStyles}</style>}

        <div id="wc" className={`--${activeTheme}`}>
          <ToastContainer
            enableMultiContainer
            containerId="top-center"
            position="top-center"
            className="toast--top-center"
            closeButton={ToastCloseButton}
            // clear react-toastify label so it doesn't show as a landmark
            aria-label={undefined}
          />
          <WebComponentProject
            locale={locale}
            withProjectbar={withProjectbar}
            nameEditable={projectNameEditable}
            withSidebar={withSidebar}
            sidebarOptions={sidebarOptions}
            outputOnly={outputOnly}
            outputPanels={outputPanels}
            outputSplitView={outputSplitView}
            editableInstructions={editableInstructions}
            feedbackFormUrl={feedbackFormUrl}
            sidebarPlugins={sidebarPlugins}
          />
          {errorModalShowing && <ErrorModal />}
          {newFileModalShowing && <NewFileModal />}
          {renameFileModalShowing && modals.renameFile && <RenameFileModal />}
        </div>
      </SettingsContext.Provider>
    </>
  );

  const renderFailedState = () => (
    <>
      {webComponentStyles}
      <div className={`--${activeTheme}`}>
        <LoadFailed onRetry={() => window.location.reload()} />
      </div>
    </>
  );

  const renderLoadingState = () => (
    <>
      {webComponentStyles}
      <div className={`--${activeTheme}`}>
        <Loader delay={0} />
      </div>
    </>
  );

  if (loading === "success") {
    return renderSuccessState();
  } else if (["idle", "failed"].includes(loading)) {
    return renderFailedState();
  } else {
    return renderLoadingState();
  }
};

export default WebComponentLoader;

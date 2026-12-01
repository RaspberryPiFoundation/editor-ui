import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import "react-tabs/style/react-tabs.css?inline";
import "react-toastify/dist/ReactToastify.css?inline";
import classnames from "classnames";
import { Button } from "@raspberrypifoundation/design-system-react";

import "../../../assets/stylesheets/Project.scss?inline";
import Output from "../Output/Output";
import { showSavedMessage } from "../../../utils/Notifications";
import GeneralModal from "../../Modals/GeneralModal";
import ProjectBar from "../../ProjectBar/ProjectBar";
import Sidebar from "../../Menus/Sidebar/Sidebar";
import EditorInput from "../EditorInput/EditorInput";
import ResizableWithHandle from "../../../utils/ResizableWithHandle";
import { useContainerMinWidth } from "../../../hooks/useContainerMinWidth";
import ScratchContainer from "./ScratchContainer";

const Project = (props) => {
  const { t } = useTranslation();
  const webComponent = useSelector((state) => state.editor.webComponent);
  const {
    locale = "en",
    nameEditable = true,
    withProjectbar = true,
    withSidebar = true,
    sidebarOptions = [],
    feedbackFormUrl,
    sidebarPlugins = [],
  } = props;
  const saving = useSelector((state) => state.editor.saving);
  const autosave = useSelector((state) => state.editor.lastSaveAutosave);
  const saveError = useSelector((state) => state.editor.saveError);
  const project = useSelector((state) => state.editor.project);
  const isCodeEditorScratchProject =
    project?.project_type === "code_editor_scratch";

  useEffect(() => {
    if (
      !isCodeEditorScratchProject &&
      saving === "success" &&
      autosave === false
    ) {
      showSavedMessage();
    }
  }, [autosave, isCodeEditorScratchProject, saving]);

  const [saveErrorModalOpen, setSaveErrorModalOpen] = useState(false);

  useEffect(() => {
    if (isCodeEditorScratchProject && !!saveError) {
      setSaveErrorModalOpen(true);
    }
  }, [isCodeEditorScratchProject, saveError]);

  const [isDesktop, containerRef] = useContainerMinWidth(720);
  const [loading, setLoading] = useState(true);
  const defaultWidth = isDesktop ? "50%" : "100%";
  const defaultHeight = isDesktop ? "100%" : "50%";
  const maxWidth = isDesktop ? "75%" : "100%";
  const handleDirection = isDesktop ? "right" : "bottom";

  useEffect(() => {
    setLoading(false);
  }, []);

  return (
    <div className="proj" data-testid="project">
      {withProjectbar && <ProjectBar nameEditable={nameEditable} />}
      <div
        className={classnames("proj-container", {
          "proj-container--wc": webComponent,
        })}
      >
        {withSidebar && (
          <Sidebar
            options={sidebarOptions}
            plugins={sidebarPlugins}
            feedbackFormUrl={feedbackFormUrl}
            allowMobileView={!isCodeEditorScratchProject}
            showLogo={!withProjectbar}
          />
        )}
        <div className="project-wrapper" ref={containerRef}>
          {!loading && !isCodeEditorScratchProject && (
            <div className="proj-editor-wrapper">
              <ResizableWithHandle
                data-testid="proj-editor-container"
                className="proj-editor-container"
                defaultWidth={defaultWidth}
                defaultHeight={defaultHeight}
                handleDirection={handleDirection}
                minWidth="25%"
                maxWidth={maxWidth}
              >
                <EditorInput />
              </ResizableWithHandle>
              <Output />
            </div>
          )}
          {!loading && isCodeEditorScratchProject && (
            <ScratchContainer locale={locale} />
          )}
        </div>
      </div>
      {isCodeEditorScratchProject && saveErrorModalOpen && (
        <GeneralModal
          isOpen={saveErrorModalOpen}
          className="save-error-modal"
          heading={t("modals.projectSaveFailed.heading")}
          closeModal={() => setSaveErrorModalOpen(false)}
          text={[
            {
              content:
                saveError === "asset_too_large"
                  ? t("modals.projectSaveFailed.scratchAssetTooLarge.text")
                  : t("modals.projectSaveFailed.scratchProjectTooLarge.text"),
            },
          ]}
          buttons={[
            <Button
              key="accept"
              type="primary"
              text={t("modals.accept")}
              onClick={() => setSaveErrorModalOpen(false)}
            />,
          ]}
        />
      )}
    </div>
  );
};

export default Project;

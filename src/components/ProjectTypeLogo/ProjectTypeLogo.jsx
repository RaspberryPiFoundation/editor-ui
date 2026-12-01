import React from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import webLogo from "../../assets/web_icon.svg";
import pythonLogo from "../../assets/python_icon.svg";
import blocksLogo from "../../assets/blocks_icon.svg";

const logos = {
  python: pythonLogo,
  code_editor_scratch: blocksLogo,
  html: webLogo,
};

const ProjectTypeLogo = ({ className }) => {
  const { t } = useTranslation();
  const projectType = useSelector((state) => state.editor.project.project_type);

  return (
    <img
      className={className}
      src={logos[projectType] ?? null}
      alt={t("header.editorLogoAltText")}
    />
  );
};

export default ProjectTypeLogo;

import React from "react";
import Modal from "react-modal";
import { Button } from "@raspberrypifoundation/design-system-react";

import "../../assets/stylesheets/Modal.scss?inline";
import { useTranslation } from "react-i18next";
import CloseIcon from "../../utils/CloseIcon";

const GeneralModal = ({
  buttons = [],
  children,
  className = "",
  defaultCallback,
  heading,
  isOpen,
  text = [],
  withCloseButton = false,
  closeModal,
}) => {
  const { t } = useTranslation();

  const onKeyDown = (e) => {
    // Let Enter on a focused button activate that button instead
    if (e.key === "Enter" && defaultCallback && !e.target.closest("button")) {
      e.preventDefault();
      defaultCallback();
    }
  };

  return (
    <div onKeyDown={onKeyDown}>
      <Modal
        isOpen={isOpen}
        onRequestClose={closeModal}
        className={`modal-content ${className}`.trim()}
        overlayClassName="modal-overlay"
        contentLabel={heading}
        parentSelector={() =>
          document.querySelector("#app") ||
          document.querySelector("editor-wc").shadowRoot.querySelector("#wc")
        }
        appElement={
          document.querySelector("editor-wc") ||
          document.getElementById("app") ||
          undefined
        }
      >
        <div className="modal-content__header">
          <h2 className="modal-content__heading">{heading}</h2>
          {withCloseButton ? (
            <Button
              type="tertiary"
              onClick={closeModal}
              icon={<CloseIcon />}
              iconOnly
              aria-label={t("modals.close")}
              title={t("modals.close")}
            />
          ) : null}
        </div>
        <div className="modal-content__body">
          {text.map((textItem, i) =>
            textItem.type === "subheading" ? (
              <h3 className="modal-content__subheading" key={i}>
                {textItem.content}
              </h3>
            ) : (
              <p className="modal-content__text" key={i}>
                {textItem.content}
              </p>
            ),
          )}
          {children}
        </div>
        <div className="modal-content__buttons">{buttons}</div>
      </Modal>
    </div>
  );
};

export default GeneralModal;

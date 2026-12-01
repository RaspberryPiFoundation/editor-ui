import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import GeneralModal from "./GeneralModal";

const defaultCallback = vi.fn();
const closeModal = vi.fn();

describe("With close button", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    render(
      <div id="app">
        <GeneralModal
          isOpen={true}
          closeModal={closeModal}
          withCloseButton
          defaultCallback={defaultCallback}
          heading="My modal heading"
          text={[{ content: "Paragraph1", type: "paragraph" }]}
          buttons={[<button onClick={vi.fn()}>My amazing button</button>]}
        />
      </div>,
    );
  });

  test("Renders", () => {
    expect(screen.queryByText("My modal heading")).toBeInTheDocument();
    expect(screen.queryByText("Paragraph1")).toBeInTheDocument();
    expect(screen.queryByText("My amazing button")).toBeInTheDocument();
  });

  test("Clicking close button closes modal", () => {
    fireEvent.click(screen.getByRole("button", { name: "modals.close" }));
    expect(closeModal).toHaveBeenCalled();
  });

  test("Close button keeps its title", () => {
    expect(
      screen.getByRole("button", { name: "modals.close" }),
    ).toHaveAttribute("title", "modals.close");
  });

  test("Pressing Enter on the close button does not call the default callback", () => {
    const closeButton = screen.getByRole("button", { name: "modals.close" });
    const notPrevented = fireEvent.keyDown(closeButton, { key: "Enter" });
    expect(notPrevented).toBe(true);
    expect(defaultCallback).not.toHaveBeenCalled();
  });

  test("Pressing Escape on the close button closes the modal", () => {
    const closeButton = screen.getByRole("button", { name: "modals.close" });
    fireEvent.keyDown(closeButton, { key: "Escape", code: "Escape" });
    expect(closeModal).toHaveBeenCalled();
  });

  test("Pressing Enter calls the default callback", () => {
    const modal = screen.getByRole("dialog");
    fireEvent.keyDown(modal, { key: "Enter" });
    expect(defaultCallback).toHaveBeenCalled();
  });
});

describe("Without close button", () => {
  beforeEach(() => {
    render(
      <div id="app">
        <GeneralModal
          isOpen={true}
          closeModal={closeModal}
          withCloseButton={false}
          defaultCallback={defaultCallback}
          heading="My modal heading"
          text={[{ content: "Paragraph1", type: "paragraph" }]}
          buttons={[<button onClick={vi.fn()}>My amazing button</button>]}
        />
      </div>,
    );
  });

  test("Clicking close button closes modal", () => {
    const closeButton = screen.queryByTitle("modals.close");
    expect(closeButton).not.toBeInTheDocument();
  });
});

import React from "react";
import configureStore from "redux-mock-store";
import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import InputModal from "./InputModal";

let inputBox;
const defaultCallback = vi.fn();
const closeModal = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  const middlewares = [];
  const mockStore = configureStore(middlewares);
  const initialState = {
    editor: {
      nameError: "",
    },
  };
  const store = mockStore(initialState);
  render(
    <Provider store={store}>
      <div id="app">
        <InputModal
          isOpen={true}
          withCloseButton
          closeModal={closeModal}
          defaultCallback={defaultCallback}
          inputs={[
            {
              label: "input",
              helpText: "help me",
              value: "my amazing default",
            },
          ]}
        />
      </div>
    </Provider>,
  );
  inputBox = screen.getByLabelText(/input/);
});

test("Renders help text", () => {
  expect(screen.queryByText("help me")).toBeInTheDocument();
});

test("Input renders with default value", () => {
  expect(inputBox).toHaveValue("my amazing default");
});

test("Pressing Enter in the input calls the default callback", () => {
  fireEvent.keyDown(inputBox, { key: "Enter" });
  expect(defaultCallback).toHaveBeenCalled();
});

test("Pressing Enter on the close button does not call the default callback", () => {
  const closeButton = screen.getByRole("button", { name: "modals.close" });
  expect(fireEvent.keyDown(closeButton, { key: "Enter" })).toBe(true);
  expect(defaultCallback).not.toHaveBeenCalled();
});

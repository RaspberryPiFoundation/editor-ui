import React from "react";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { Provider } from "react-redux";
import RunnerControls from "./RunnerControls";
import configureStore from "redux-mock-store";
import store from "../../app/store";
import {
  codeRunHandled,
  loadingRunner,
  setLoadedRunner,
  triggerCodeRun,
} from "../../redux/EditorSlice";

const middlewares = [];
const mockStore = configureStore(middlewares);

test("Run button shows when code is not running", () => {
  const initialState = {
    editor: {
      codeRunTriggered: false,
      codeRunStopped: false,
    },
  };
  const store = mockStore(initialState);
  render(
    <Provider store={store}>
      <RunnerControls />
    </Provider>,
  );
  const runButton = screen.queryByText("runButton.run");
  expect(runButton).toBeInTheDocument();
});

test("Run button is small when small is set", () => {
  const store = mockStore({ editor: {} });
  render(
    <Provider store={store}>
      <RunnerControls small />
    </Provider>,
  );
  const runButton = screen.getByText("runButton.run").closest("button");
  expect(runButton).toHaveClass("btn--small");
  expect(runButton.parentElement).not.toHaveClass("btn-outer");
});

test("Stop button shows when code is running", () => {
  const initialState = {
    editor: {
      codeRunTriggered: true,
      codeRunStopped: false,
    },
  };
  const store = mockStore(initialState);
  render(
    <Provider store={store}>
      <RunnerControls />
    </Provider>,
  );
  const stopButton = screen.queryByText("runButton.stop");
  expect(stopButton).toBeInTheDocument();
});

describe("When running and stopping code", () => {
  const runStoppedHandler = vi.fn();
  const onRunStopped = (e) => runStoppedHandler(e.detail);

  beforeAll(() => {
    document.addEventListener("editor-runStopped", onRunStopped);
  });

  afterAll(() => {
    document.removeEventListener("editor-runStopped", onRunStopped);
  });

  beforeEach(() => {
    vi.useFakeTimers();
    runStoppedHandler.mockClear();
    store.dispatch(codeRunHandled());
    store.dispatch(loadingRunner("pyodide"));
    store.dispatch(setLoadedRunner("pyodide"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const renderControls = (props = {}) =>
    render(
      <Provider store={store}>
        <RunnerControls {...props} />
      </Provider>,
    );

  test("Clicking run triggers a code run", () => {
    renderControls();
    fireEvent.click(screen.getByRole("button"));
    expect(store.getState().editor.codeRunTriggered).toEqual(true);
  });

  test("The button keeps focus after clicking run", () => {
    renderControls();
    const button = screen.getByRole("button");
    button.focus();
    fireEvent.click(button);

    expect(button).toHaveTextContent("runButton.stop");
    expect(button).toHaveFocus();
  });

  test("Clicking stop sets codeRunStopped to true", () => {
    store.dispatch(triggerCodeRun());
    renderControls();
    fireEvent.click(screen.getByRole("button"));
    expect(store.getState().editor.codeRunStopped).toEqual(true);
  });

  test("Clicking stop changes it to 'Stopping' after a time out", () => {
    store.dispatch(triggerCodeRun());
    renderControls();
    const button = screen.getByRole("button");

    fireEvent.click(button);
    expect(button).toHaveTextContent("runButton.stop");

    act(() => {
      vi.runAllTimers();
    });
    expect(button).toHaveTextContent("runButton.stoppingLabel");
  });

  test("The button keeps focus while stopping", () => {
    store.dispatch(triggerCodeRun());
    renderControls();
    const button = screen.getByRole("button");
    button.focus();
    fireEvent.click(button);

    act(() => {
      vi.runAllTimers();
    });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveFocus();
  });

  test("Clicking stop dispatches editor-runStopped with the embedded context", () => {
    store.dispatch(triggerCodeRun());
    renderControls({ embedded: true });
    fireEvent.click(screen.getByRole("button"));
    expect(runStoppedHandler).toHaveBeenCalledWith({ embedded: true });
  });
});

describe("After saving", () => {
  const renderWithSaveState = (saveState) => {
    const store = mockStore({
      editor: {
        activeRunner: "pyodide",
        loadedRunner: "pyodide",
        ...saveState,
      },
    });
    render(
      <Provider store={store}>
        <RunnerControls />
      </Provider>,
    );
    return screen.getByRole("button", { name: "runButton.run" });
  };

  test("focuses the Run button when a manual save has dropped focus", () => {
    const runButton = renderWithSaveState({
      saving: "success",
      lastSaveAutosave: false,
    });
    expect(runButton).toHaveFocus();
  });

  test("does not focus the Run button after an autosave", () => {
    const runButton = renderWithSaveState({
      saving: "success",
      lastSaveAutosave: true,
    });
    expect(runButton).not.toHaveFocus();
  });

  test("does not take focus from another element", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    const runButton = renderWithSaveState({
      saving: "success",
      lastSaveAutosave: false,
    });
    expect(runButton).not.toHaveFocus();
    expect(input).toHaveFocus();
    input.remove();
  });
});

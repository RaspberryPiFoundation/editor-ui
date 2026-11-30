import React from "react";
import { act, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import configureStore from "redux-mock-store";
import RunConfetti, { CONFETTI_DURATION_MS } from "./RunConfetti";

const mockStore = configureStore([]);

const renderConfetti = ({ codeRunTriggered, projectType }) =>
  render(
    <Provider
      store={mockStore({
        editor: { codeRunTriggered, project: { project_type: projectType } },
      })}
    >
      <RunConfetti />
    </Provider>,
  );

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("shows confetti when a Python run starts", () => {
  renderConfetti({ codeRunTriggered: true, projectType: "python" });
  expect(screen.getByTestId("run-confetti")).toBeInTheDocument();
});

test("clears confetti after 20 seconds", () => {
  renderConfetti({ codeRunTriggered: true, projectType: "python" });
  act(() => vi.advanceTimersByTime(CONFETTI_DURATION_MS - 1));
  expect(screen.getByTestId("run-confetti")).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByTestId("run-confetti")).not.toBeInTheDocument();
});

test("does not show confetti before a run", () => {
  renderConfetti({ codeRunTriggered: false, projectType: "python" });
  expect(screen.queryByTestId("run-confetti")).not.toBeInTheDocument();
});

test("does not show confetti for non-Python projects", () => {
  renderConfetti({ codeRunTriggered: true, projectType: "html" });
  expect(screen.queryByTestId("run-confetti")).not.toBeInTheDocument();
});

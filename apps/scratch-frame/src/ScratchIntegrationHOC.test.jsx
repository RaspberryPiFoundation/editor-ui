import React from "react";
import { render, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import configureStore from "redux-mock-store";
import { saveAs } from "file-saver";
import { postScratchGuiEvent } from "./utils/events.js";

const { mockSaveAs, mockPostScratchGuiEvent } = vi.hoisted(() => ({
  mockSaveAs: vi.fn(),
  mockPostScratchGuiEvent: vi.fn(),
}));

vi.mock("file-saver", () => ({ saveAs: mockSaveAs }));
vi.mock("./utils/events.js", () => ({
  postScratchGuiEvent: mockPostScratchGuiEvent,
}));

describe("ScratchIntegrationHOC", () => {
  const mockSaveProjectSb3 = vi.fn();
  const mockLoadProject = vi.fn();
  const mockVm = {
    saveProjectSb3: mockSaveProjectSb3,
    loadProject: mockLoadProject,
    on: vi.fn(),
    removeListener: vi.fn(),
  };
  const allowedOrigin =
    import.meta.env.REACT_APP_ALLOWED_IFRAME_ORIGINS?.split(",")[0] ||
    "http://localhost:3011";
  const locales = { locale: "en", messagesByLocale: { en: {}, "es-419": {} } };
  let store;
  let Wrapped;

  beforeEach(async () => {
    vi.resetModules();
    saveAs.mockClear();
    mockSaveProjectSb3.mockClear();
    mockLoadProject.mockClear();
    mockVm.on.mockClear();
    mockVm.removeListener.mockClear();
    postScratchGuiEvent.mockClear();
    const mockStore = configureStore([]);
    store = mockStore({
      locales,
      scratchGui: {
        vm: mockVm,
        projectState: { loadingState: "SHOWING_WITH_ID" },
        projectChanged: false,
      },
    });
    const Dummy = () =>
      React.createElement("div", { "data-testid": "wrapped" });
    window.GUI = {
      remixProject: () => ({ type: "remix" }),
      manualUpdateProject: () => ({ type: "manualUpdate" }),
      selectLocale: (locale) => ({ type: "selectLocale", locale }),
      setStageSize: () => ({ type: "setStageSize" }),
    };

    const { default: ScratchIntegrationHOC } =
      await import("./ScratchIntegrationHOC.jsx");
    Wrapped = ScratchIntegrationHOC(Dummy);
  });

  afterEach(() => {
    delete window.GUI;
  });

  const createStore = (scratchGui) =>
    configureStore([])({ locales, scratchGui });

  const getVmHandler = (eventName) =>
    mockVm.on.mock.calls.find(
      ([registeredEventName]) => registeredEventName === eventName,
    )?.[1];

  describe("scratch-gui-download message", () => {
    it("calls saveProjectSb3 and saveAs with blob and filename", async () => {
      const mockBlob = new Blob(["x"], {
        type: "application/octet-stream",
      });
      mockSaveProjectSb3.mockResolvedValue(mockBlob);

      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: allowedOrigin,
          data: {
            type: "scratch-gui-download",
            filename: "my-project.sb3",
          },
        }),
      );

      await waitFor(() => {
        expect(saveAs).toHaveBeenCalledWith(mockBlob, "my-project.sb3");
      });
      expect(mockSaveProjectSb3).toHaveBeenCalledTimes(1);
    });
  });

  describe("document language", () => {
    it("sets the document language to the Scratch locale on mount", () => {
      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      expect(document.documentElement.lang).toBe("en");
    });

    it("updates the document language when the Scratch locale changes", () => {
      const { rerender } = render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );
      const updatedStore = configureStore([])({
        ...store.getState(),
        locales: { ...locales, locale: "es-419" },
      });

      rerender(
        React.createElement(
          Provider,
          { store: updatedStore },
          React.createElement(Wrapped),
        ),
      );

      expect(document.documentElement.lang).toBe("es-419");
    });
  });

  describe("scratch-gui-update-locale message", () => {
    it("selects the matching Scratch locale", () => {
      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: allowedOrigin,
          data: {
            type: "scratch-gui-update-locale",
            locale: "es-LA",
          },
        }),
      );

      expect(store.getActions()).toContainEqual({
        type: "selectLocale",
        locale: "es-419",
      });
    });

    it("falls back to English when Scratch does not support the locale", () => {
      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: allowedOrigin,
          data: {
            type: "scratch-gui-update-locale",
            locale: "xx-XX",
          },
        }),
      );

      expect(store.getActions()).toContainEqual({
        type: "selectLocale",
        locale: "en",
      });
    });
  });

  describe("scratch-gui-get-project message", () => {
    it("posts the project as an sb3 snapshot", async () => {
      const project = new Blob(["x"]);
      mockSaveProjectSb3.mockResolvedValue(project);

      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: allowedOrigin,
          data: { type: "scratch-gui-get-project" },
        }),
      );

      await waitFor(() => {
        expect(postScratchGuiEvent).toHaveBeenCalledWith(
          "scratch-gui-project-snapshot",
          { project },
        );
      });
    });
  });

  describe("scratch-gui-restore-project message", () => {
    it("loads the project and posts project-restored", async () => {
      const arrayBuffer = new ArrayBuffer(8);
      const project = {
        arrayBuffer: vi.fn().mockResolvedValue(arrayBuffer),
      };
      mockLoadProject.mockResolvedValue();

      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: allowedOrigin,
          data: { type: "scratch-gui-restore-project", project },
        }),
      );

      await waitFor(() => {
        expect(mockLoadProject).toHaveBeenCalledWith(arrayBuffer);
        expect(postScratchGuiEvent).toHaveBeenCalledWith(
          "scratch-gui-project-restored",
        );
      });
    });
  });

  describe("scratch-gui-restore-project changes and failures", () => {
    const sendRestore = (project) =>
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: allowedOrigin,
          data: { type: "scratch-gui-restore-project", project },
        }),
      );

    it("does not post project-changed for changes caused by the restore", async () => {
      const project = {
        arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
      };
      mockLoadProject.mockImplementation(async () => {
        getVmHandler("PROJECT_CHANGED")();
      });

      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );
      sendRestore(project);

      await waitFor(() => {
        expect(postScratchGuiEvent).toHaveBeenCalledWith(
          "scratch-gui-project-restored",
        );
      });
      expect(postScratchGuiEvent).not.toHaveBeenCalledWith(
        "scratch-gui-project-changed",
      );

      getVmHandler("PROJECT_CHANGED")();
      expect(postScratchGuiEvent).toHaveBeenCalledWith(
        "scratch-gui-project-changed",
      );
    });

    it("posts restore-failed when the project cannot be loaded", async () => {
      const project = {
        arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
      };
      mockLoadProject.mockRejectedValue(new Error("corrupt"));

      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );
      sendRestore(project);

      await waitFor(() => {
        expect(postScratchGuiEvent).toHaveBeenCalledWith(
          "scratch-gui-project-restore-failed",
        );
      });
      expect(postScratchGuiEvent).not.toHaveBeenCalledWith(
        "scratch-gui-project-restored",
      );
    });
  });

  describe("project loaded", () => {
    it("posts project-loaded once the initial load has settled", () => {
      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      expect(postScratchGuiEvent).toHaveBeenCalledWith(
        "scratch-gui-project-loaded",
      );
    });

    it("does not post project-loaded while the project is loading", () => {
      const loadingStore = createStore({
        vm: mockVm,
        projectState: { loadingState: "LOADING_VM_WITH_ID" },
        projectChanged: false,
      });

      render(
        React.createElement(
          Provider,
          { store: loadingStore },
          React.createElement(Wrapped),
        ),
      );

      expect(postScratchGuiEvent).not.toHaveBeenCalledWith(
        "scratch-gui-project-loaded",
      );
    });
  });

  describe("scratch-gui-upload message", () => {
    it("calls loadProject with arrayBuffer from event.data.file", async () => {
      const arrayBuffer = new ArrayBuffer(8);
      const file = {
        arrayBuffer: vi.fn().mockResolvedValue(arrayBuffer),
      };
      mockLoadProject.mockResolvedValue();

      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: allowedOrigin,
          data: {
            type: "scratch-gui-upload",
            file,
          },
        }),
      );

      await waitFor(() => {
        expect(file.arrayBuffer).toHaveBeenCalledTimes(1);
        expect(mockLoadProject).toHaveBeenCalledWith(arrayBuffer);
        expect(postScratchGuiEvent).toHaveBeenCalledWith(
          "scratch-gui-project-changed",
        );
      });
    });

    describe("Scratch VM project changes", () => {
      it("does not post project-changed while the project is loading", () => {
        const loadingStore = createStore({
          vm: mockVm,
          projectState: { loadingState: "LOADING_VM_WITH_ID" },
          projectChanged: true,
        });

        render(
          React.createElement(
            Provider,
            { store: loadingStore },
            React.createElement(Wrapped),
          ),
        );

        getVmHandler("PROJECT_CHANGED")();

        expect(postScratchGuiEvent).not.toHaveBeenCalledWith(
          "scratch-gui-project-changed",
        );
      });

      it("posts a project-changed event after the initial load has settled", () => {
        const loadingStore = createStore({
          vm: mockVm,
          projectState: { loadingState: "LOADING_VM_WITH_ID" },
          projectChanged: true,
        });

        const { rerender } = render(
          React.createElement(
            Provider,
            { store: loadingStore },
            React.createElement(Wrapped),
          ),
        );

        getVmHandler("PROJECT_CHANGED")();
        expect(postScratchGuiEvent).not.toHaveBeenCalledWith(
          "scratch-gui-project-changed",
        );

        const settledStore = createStore({
          vm: mockVm,
          projectState: { loadingState: "SHOWING_WITH_ID" },
          projectChanged: true,
        });

        rerender(
          React.createElement(
            Provider,
            { store: settledStore },
            React.createElement(Wrapped),
          ),
        );

        const loadedStore = createStore({
          vm: mockVm,
          projectState: { loadingState: "SHOWING_WITH_ID" },
          projectChanged: false,
        });

        rerender(
          React.createElement(
            Provider,
            { store: loadedStore },
            React.createElement(Wrapped),
          ),
        );

        postScratchGuiEvent.mockClear();
        getVmHandler("PROJECT_CHANGED")();

        expect(postScratchGuiEvent).toHaveBeenCalledWith(
          "scratch-gui-project-changed",
        );
      });

      it("posts a project-changed event to the parent window", () => {
        render(
          React.createElement(
            Provider,
            { store },
            React.createElement(Wrapped),
          ),
        );

        getVmHandler("PROJECT_CHANGED")();

        expect(postScratchGuiEvent).toHaveBeenCalledWith(
          "scratch-gui-project-changed",
        );
      });
    });
  });

  describe("Scratch VM run events", () => {
    it("registers a PROJECT_RUN_START listener on mount", () => {
      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      expect(mockVm.on).toHaveBeenCalledWith(
        "PROJECT_RUN_START",
        expect.any(Function),
      );
    });

    it("removes the PROJECT_RUN_START listener on unmount", () => {
      const { unmount } = render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );
      const handler = getVmHandler("PROJECT_RUN_START");

      unmount();

      expect(mockVm.removeListener).toHaveBeenCalledWith(
        "PROJECT_RUN_START",
        handler,
      );
    });

    it("posts a project-run-started event when PROJECT_RUN_START fires", () => {
      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      getVmHandler("PROJECT_RUN_START")();

      expect(postScratchGuiEvent).toHaveBeenCalledWith(
        "scratch-gui-project-run-started",
      );
    });

    it("registers a PROJECT_RUN_STOP listener on mount", () => {
      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      expect(mockVm.on).toHaveBeenCalledWith(
        "PROJECT_RUN_STOP",
        expect.any(Function),
      );
    });

    it("posts a project-run-stopped event when PROJECT_RUN_STOP fires", () => {
      render(
        React.createElement(Provider, { store }, React.createElement(Wrapped)),
      );

      getVmHandler("PROJECT_RUN_STOP")();

      expect(postScratchGuiEvent).toHaveBeenCalledWith(
        "scratch-gui-project-run-stopped",
      );
    });
  });
});

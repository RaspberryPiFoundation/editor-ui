import { act, renderHook } from "@testing-library/react";
import { useScratchProjectBackup } from "./useScratchProjectBackup";
import { AUTOSAVE_DEBOUNCE_MS } from "../utils/save/autoSaveScheduling";
import { postMessageToScratchIframe } from "../utils/scratchIframe";
import {
  deleteScratchProjectBackup,
  getScratchProjectBackup,
  setScratchProjectBackup,
} from "../utils/scratchProjectBackup";
import { showLoginPrompt } from "../utils/Notifications";
import { setHasShownSavePrompt } from "../redux/EditorSlice";

let mockScratchIframeProjectIdentifier;
let mockIsEmbedded;
let mockBrowserPreview;
const mockDispatch = vi.fn();

vi.mock("react-redux", async () => ({
  ...(await vi.importActual("react-redux")),
  useDispatch: () => mockDispatch,
  useSelector: (selector) =>
    selector({
      editor: {
        scratchIframeProjectIdentifier: mockScratchIframeProjectIdentifier,
        isEmbedded: mockIsEmbedded,
        browserPreview: mockBrowserPreview,
      },
    }),
}));
vi.mock("../utils/scratchIframe", async () => ({
  ...(await vi.importActual("../utils/scratchIframe")),
  postMessageToScratchIframe: vi.fn(),
}));
vi.mock("../utils/scratchProjectBackup");
vi.mock("../utils/Notifications");

const scratchProject = {
  identifier: "starter-project",
  project_type: "code_editor_scratch",
  user_id: "owner-id",
};
const user = { access_token: "token", profile: { user: "other-user-id" } };
const ownerUser = { access_token: "token", profile: { user: "owner-id" } };
const snapshot = new Blob(["sb3"]);

const sendScratchMessage = async (data) => {
  await act(async () => {
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: process.env.REACT_APP_SCRATCH_FRAME_URL,
        data,
      }),
    );
  });
};

const renderBackupHook = (props = {}) =>
  renderHook(() =>
    useScratchProjectBackup({
      user: null,
      project: scratchProject,
      hasShownSavePrompt: false,
      ...props,
    }),
  );

beforeEach(() => {
  vi.useFakeTimers();
  mockScratchIframeProjectIdentifier = scratchProject.identifier;
  mockIsEmbedded = false;
  mockBrowserPreview = false;
  getScratchProjectBackup.mockResolvedValue(undefined);
  setScratchProjectBackup.mockResolvedValue();
  deleteScratchProjectBackup.mockResolvedValue();
});

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});

describe("logged out", () => {
  test("requests a snapshot after the debounce when the project changes", async () => {
    renderBackupHook();

    await sendScratchMessage({ type: "scratch-gui-project-changed" });
    expect(postMessageToScratchIframe).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS));

    expect(postMessageToScratchIframe).toHaveBeenCalledWith({
      type: "scratch-gui-get-project",
    });
  });

  test("shows the login prompt after the debounce", async () => {
    renderBackupHook();

    await sendScratchMessage({ type: "scratch-gui-project-changed" });
    expect(showLoginPrompt).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS));

    expect(showLoginPrompt).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(setHasShownSavePrompt());
  });

  test("does not show the login prompt once it has been shown", async () => {
    renderBackupHook({ hasShownSavePrompt: true });

    await sendScratchMessage({ type: "scratch-gui-project-changed" });
    act(() => vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS));

    expect(showLoginPrompt).not.toHaveBeenCalled();
  });

  test("stores the snapshot under the project identifier", async () => {
    renderBackupHook();

    await sendScratchMessage({
      type: "scratch-gui-project-snapshot",
      project: snapshot,
    });

    expect(setScratchProjectBackup).toHaveBeenCalledWith(
      "starter-project",
      snapshot,
    );
  });

  test("restores a backup when the project loads", async () => {
    getScratchProjectBackup.mockResolvedValue(snapshot);
    renderBackupHook();

    await sendScratchMessage({ type: "scratch-gui-project-loaded" });

    expect(getScratchProjectBackup).toHaveBeenCalledWith("starter-project");
    expect(postMessageToScratchIframe).toHaveBeenCalledWith({
      type: "scratch-gui-restore-project",
      project: snapshot,
    });
  });

  test("ignores messages from other origins", async () => {
    renderBackupHook();

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://evil.example.com",
          data: { type: "scratch-gui-project-snapshot", project: snapshot },
        }),
      );
    });

    expect(setScratchProjectBackup).not.toHaveBeenCalled();
  });
});

describe("restoring follows the same cache rules as Python and Web", () => {
  beforeEach(() => {
    getScratchProjectBackup.mockResolvedValue(snapshot);
  });

  const restoreMessage = {
    type: "scratch-gui-restore-project",
    project: snapshot,
  };

  test("does not restore when load_cache is false", async () => {
    renderBackupHook({ loadCache: false });

    await sendScratchMessage({ type: "scratch-gui-project-loaded" });

    expect(postMessageToScratchIframe).not.toHaveBeenCalledWith(restoreMessage);
  });

  test("does not restore in embedded mode", async () => {
    mockIsEmbedded = true;
    renderBackupHook();

    await sendScratchMessage({ type: "scratch-gui-project-loaded" });

    expect(postMessageToScratchIframe).not.toHaveBeenCalledWith(restoreMessage);
  });

  test("restores in embedded mode for browser previews", async () => {
    mockIsEmbedded = true;
    mockBrowserPreview = true;
    renderBackupHook();

    await sendScratchMessage({ type: "scratch-gui-project-loaded" });

    expect(postMessageToScratchIframe).toHaveBeenCalledWith(restoreMessage);
  });

  test("still backs up when load_cache is false", async () => {
    renderBackupHook({ loadCache: false });

    await sendScratchMessage({
      type: "scratch-gui-project-snapshot",
      project: snapshot,
    });

    expect(setScratchProjectBackup).toHaveBeenCalled();
  });
});

describe("after logging in with awaitingSave set", () => {
  beforeEach(() => {
    localStorage.setItem("awaitingSave", "true");
  });

  test("remixes the restored project", async () => {
    getScratchProjectBackup.mockResolvedValue(snapshot);
    renderBackupHook({ user });

    await sendScratchMessage({ type: "scratch-gui-project-loaded" });
    expect(postMessageToScratchIframe).not.toHaveBeenCalledWith({
      type: "scratch-gui-remix",
    });

    await sendScratchMessage({ type: "scratch-gui-project-restored" });

    expect(postMessageToScratchIframe).toHaveBeenCalledWith({
      type: "scratch-gui-remix",
    });
    expect(localStorage.getItem("awaitingSave")).toBeNull();
  });

  test("remixes straight away when there is no backup", async () => {
    renderBackupHook({ user });

    await sendScratchMessage({ type: "scratch-gui-project-loaded" });

    expect(postMessageToScratchIframe).toHaveBeenCalledWith({
      type: "scratch-gui-remix",
    });
    expect(localStorage.getItem("awaitingSave")).toBeNull();
  });

  test("deletes the backup once the remix succeeds", async () => {
    getScratchProjectBackup.mockResolvedValue(snapshot);
    renderBackupHook({ user });

    await sendScratchMessage({ type: "scratch-gui-project-loaded" });
    await sendScratchMessage({ type: "scratch-gui-remixing-succeeded" });

    expect(deleteScratchProjectBackup).toHaveBeenCalledWith("starter-project");
  });

  test("does not remix while logged out", async () => {
    renderBackupHook();

    await sendScratchMessage({ type: "scratch-gui-project-loaded" });

    expect(postMessageToScratchIframe).not.toHaveBeenCalled();
    expect(localStorage.getItem("awaitingSave")).toBe("true");
  });
});

describe("owner with autosave", () => {
  test("does not back up or restore", async () => {
    getScratchProjectBackup.mockResolvedValue(snapshot);
    renderBackupHook({ user: ownerUser });

    await sendScratchMessage({ type: "scratch-gui-project-changed" });
    act(() => vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS));
    await sendScratchMessage({
      type: "scratch-gui-project-snapshot",
      project: snapshot,
    });
    await sendScratchMessage({ type: "scratch-gui-project-loaded" });

    expect(setScratchProjectBackup).not.toHaveBeenCalled();
    expect(getScratchProjectBackup).not.toHaveBeenCalled();
    expect(postMessageToScratchIframe).not.toHaveBeenCalled();
  });
});

describe("when disabled", () => {
  test("ignores Scratch messages", async () => {
    renderBackupHook({ enabled: false });

    await sendScratchMessage({
      type: "scratch-gui-project-snapshot",
      project: snapshot,
    });

    expect(setScratchProjectBackup).not.toHaveBeenCalled();
  });

  test("does nothing for non-Scratch projects", async () => {
    renderBackupHook({
      project: { ...scratchProject, project_type: "python" },
    });

    await sendScratchMessage({
      type: "scratch-gui-project-snapshot",
      project: snapshot,
    });

    expect(setScratchProjectBackup).not.toHaveBeenCalled();
  });
});

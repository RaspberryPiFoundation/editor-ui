import { act, renderHook } from "@testing-library/react";
import { useAutoSave } from ".";
import { restoreUnsavedChanges, syncProject } from "../../redux/EditorSlice";

let mockInitialComponents = [];
let mockInitialProjectName = undefined;
let mockInitialProjectInstructions = undefined;
let mockSaving = "idle";
let mockCodeRunInProgress = false;
let mockLoading = undefined;
let mockDispatch;
let resolveSave;
let rejectSave;

vi.mock("react-redux", async () => ({
  ...(await vi.importActual("react-redux")),
  useDispatch: () => mockDispatch,
  useSelector: (selector) =>
    selector({
      editor: {
        initialComponents: mockInitialComponents,
        initialProjectName: mockInitialProjectName,
        initialProjectInstructions: mockInitialProjectInstructions,
        saving: mockSaving,
        codeRunInProgress: mockCodeRunInProgress,
        loading: mockLoading,
      },
    }),
}));

vi.mock("../../redux/EditorSlice", async () => ({
  ...(await vi.importActual("../../redux/EditorSlice")),
  syncProject: vi.fn((_) => vi.fn()),
}));

vi.useFakeTimers();

const user1 = {
  access_token: "myAccessToken1",
  profile: {
    user: "b48e70e2-d9ed-4a59-aee5-fc7cf09dbfaf",
  },
};

const project = {
  name: "hello world",
  project_type: "python",
  identifier: "hello-world-project",
  components: [
    {
      name: "main",
      extension: "py",
      content: "# hello",
    },
  ],
  user_id: user1.profile.user,
};

const initialComponents = project.components.map((component) => ({
  name: component.name,
  extension: component.extension,
  content: component.content,
}));

const editedProject = {
  ...project,
  components: [
    {
      ...project.components[0],
      content: "# hello edited",
    },
  ],
};

const saveAction = { type: "SAVE_PROJECT" };
const saveProject = vi.fn(() => saveAction);

const createAsyncThunkDispatchMock = () =>
  vi.fn(() => {
    const thunkPromise = new Promise((resolve) => {
      resolveSave = resolve;
      rejectSave = (error) =>
        resolve({
          type: "editor/saveProject/rejected",
          error,
        });
    });
    thunkPromise.unwrap = () =>
      thunkPromise.then((action) => {
        if (action?.error) {
          throw action.error;
        }
        return action;
      });
    return thunkPromise;
  });

beforeEach(() => {
  mockInitialComponents = initialComponents;
  mockInitialProjectName = project.name;
  mockInitialProjectInstructions = project.instructions ?? null;
  mockSaving = "idle";
  mockCodeRunInProgress = false;
  syncProject.mockImplementation(vi.fn((_) => saveProject));

  mockDispatch = createAsyncThunkDispatchMock();
});

afterEach(() => {
  mockLoading = undefined;
  localStorage.clear();
  mockInitialComponents = [];
  mockInitialProjectName = undefined;
  mockInitialProjectInstructions = undefined;
  mockSaving = "idle";
  mockCodeRunInProgress = false;
});

describe("useAutoSave", () => {
  test("does not save when project is unchanged", () => {
    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("saves when project has changed", async () => {
    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    expect(saveProject).toHaveBeenCalledWith({
      project: editedProject,
      accessToken: user1.access_token,
      autosave: true,
      reactAppApiEndpoint: "http://example.com",
    });

    await act(async () => {
      resolveSave(saveAction);
      await Promise.resolve();
    });
  });

  test("queues autosave when a save is already in flight", async () => {
    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSave(saveAction);
      await Promise.resolve();
    });

    act(() => {
      vi.advanceTimersByTime(10000);
    });

    expect(mockDispatch).toHaveBeenCalledTimes(2);
    expect(saveProject).toHaveBeenLastCalledWith({
      project: editedProject,
      accessToken: user1.access_token,
      autosave: true,
      reactAppApiEndpoint: "http://example.com",
    });
  });

  test("queues autosave when redux saving is pending", () => {
    mockSaving = "pending";

    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("drains queued autosave when redux saving leaves pending", async () => {
    mockSaving = "pending";

    const { result, rerender } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).not.toHaveBeenCalled();

    mockSaving = "idle";
    rerender();

    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(saveProject).toHaveBeenCalledWith({
      project: editedProject,
      accessToken: user1.access_token,
      autosave: true,
      reactAppApiEndpoint: "http://example.com",
    });

    await act(async () => {
      resolveSave(saveAction);
      await Promise.resolve();
    });
  });

  test("queues autosave while python code is running", () => {
    mockCodeRunInProgress = true;

    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("retries a queued autosave when a python run completes", async () => {
    const { result, rerender } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    mockCodeRunInProgress = true;
    rerender();

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).not.toHaveBeenCalled();

    mockCodeRunInProgress = false;
    rerender();

    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(saveProject).toHaveBeenCalledWith({
      project: editedProject,
      accessToken: user1.access_token,
      autosave: true,
      reactAppApiEndpoint: "http://example.com",
    });
  });

  test("queues autosave during throttle after a successful auto-save", async () => {
    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    await act(async () => {
      resolveSave(saveAction);
      await Promise.resolve();
    });

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(10000);
    });

    expect(mockDispatch).toHaveBeenCalledTimes(2);
  });

  test("flushPendingAutoSave bypasses throttle", async () => {
    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    await act(async () => {
      resolveSave(saveAction);
      await Promise.resolve();
    });

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);

    await act(async () => {
      const flushPromise = result.current.flushPendingAutoSave();
      await Promise.resolve();
      resolveSave(saveAction);
      await flushPromise;
    });

    expect(mockDispatch).toHaveBeenCalledTimes(2);
  });

  test("flushPendingAutoSave on pagehide saves pending changes", async () => {
    renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
      await Promise.resolve();
      resolveSave(saveAction);
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(saveProject).toHaveBeenCalledWith({
      project: editedProject,
      accessToken: user1.access_token,
      autosave: true,
      reactAppApiEndpoint: "http://example.com",
    });
  });

  test("beforeunload warns when project has unsaved autosave-eligible changes", () => {
    renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    const beforeUnloadEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnloadEvent);

    expect(beforeUnloadEvent.defaultPrevented).toBe(true);
  });

  test("flushPendingAutoSave waits for a redux save in progress before saving again", async () => {
    const { result, rerender } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    mockSaving = "pending";
    rerender();

    let flushPromise;
    act(() => {
      flushPromise = result.current.flushPendingAutoSave();
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockDispatch).not.toHaveBeenCalled();

    mockSaving = "idle";
    await act(async () => {
      rerender();
    });

    await act(async () => {
      resolveSave(saveAction);
      await flushPromise;
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(saveProject).toHaveBeenCalledWith({
      project: editedProject,
      accessToken: user1.access_token,
      autosave: true,
      reactAppApiEndpoint: "http://example.com",
    });
  });

  test("flushPendingAutoSave waits for an in-flight save before saving again", async () => {
    const { result, rerender } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);

    let flushPromise;
    act(() => {
      flushPromise = result.current.flushPendingAutoSave();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);

    mockInitialComponents = editedProject.components.map((component) => ({
      name: component.name,
      extension: component.extension,
      content: component.content,
    }));
    rerender();

    await act(async () => {
      resolveSave(saveAction);
      await flushPromise;
    });
  });

  test("rejects flushPendingAutoSave when the save fails", async () => {
    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    let flushPromise;
    act(() => {
      flushPromise = result.current.flushPendingAutoSave();
    });

    await act(async () => {
      await Promise.resolve();
      rejectSave(new Error("save failed"));
      await expect(flushPromise).rejects.toThrow("autosave failed");
    });
  });

  test("retries a queued autosave after an in-flight save fails", async () => {
    const { result } = renderHook(() =>
      useAutoSave({
        user: user1,
        project: editedProject,
        reactAppApiEndpoint: "http://example.com",
      }),
    );

    act(() => {
      result.current.requestAutoSave();
    });

    act(() => {
      result.current.requestAutoSave();
    });

    await act(async () => {
      rejectSave(new Error("save failed"));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(2);
    expect(saveProject).toHaveBeenLastCalledWith({
      project: editedProject,
      accessToken: user1.access_token,
      autosave: true,
      reactAppApiEndpoint: "http://example.com",
    });
  });
});

describe("useAutoSave when saves fail", () => {
  const unsavedKey = `editor-unsaved:${user1.profile.user}:${project.identifier}`;
  const storedProject = () => JSON.parse(localStorage.getItem(unsavedKey));

  const renderAutoSave = (initialProject) =>
    renderHook(
      ({ project: currentProject }) =>
        useAutoSave({
          user: user1,
          project: currentProject,
          reactAppApiEndpoint: "http://example.com",
        }),
      { initialProps: { project: initialProject } },
    );

  const failSave = async () => {
    await act(async () => {
      rejectSave(new Error("Network Error"));
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    mockLoading = "success";
    localStorage.clear();
  });

  test("keeps a device copy of unsaved edits", () => {
    const { rerender } = renderAutoSave(project);
    rerender({ project: editedProject });

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(storedProject()).toEqual(editedProject);
  });

  test("writes the device copy straight away when the page is hidden", () => {
    const { rerender } = renderAutoSave(project);
    rerender({ project: editedProject });

    window.dispatchEvent(new Event("pagehide"));

    expect(storedProject()).toEqual(editedProject);
  });

  test("clears the device copy once the project matches the saved version", () => {
    localStorage.setItem(unsavedKey, JSON.stringify(editedProject));
    mockLoading = "pending";
    const { rerender } = renderAutoSave(project);
    mockLoading = "success";
    rerender({ project });
    rerender({ project: { ...project } });

    expect(storedProject()).toBeNull();
  });

  test("clears the device copy after a successful save", () => {
    const { rerender } = renderAutoSave(project);
    rerender({ project: editedProject });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(storedProject()).toEqual(editedProject);

    mockInitialComponents = editedProject.components;
    rerender({ project: editedProject });

    expect(storedProject()).toBeNull();
  });

  test("does not write the device copy if the save succeeds first", () => {
    const { rerender } = renderAutoSave(project);
    rerender({ project: editedProject });

    mockInitialComponents = editedProject.components;
    rerender({ project: editedProject });
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(storedProject()).toBeNull();
  });

  test("restores the device copy after load so autosave sends it", () => {
    localStorage.setItem(unsavedKey, JSON.stringify(editedProject));

    renderAutoSave(project);

    expect(mockDispatch).toHaveBeenCalledWith(
      restoreUnsavedChanges(editedProject),
    );
  });

  test("does not restore before the project has loaded", () => {
    localStorage.setItem(unsavedKey, JSON.stringify(editedProject));
    mockLoading = "pending";

    renderAutoSave(project);

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("does not restore another user's device copy", () => {
    localStorage.setItem(
      `editor-unsaved:someone-else:${project.identifier}`,
      JSON.stringify(editedProject),
    );

    renderAutoSave(project);

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("keeps retrying a failed save without another edit", async () => {
    const { result } = renderAutoSave(editedProject);

    act(() => {
      result.current.requestAutoSave();
    });
    await failSave();
    expect(mockDispatch).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(mockDispatch).toHaveBeenCalledTimes(2);
  });

  test("retries a failed save as soon as the browser is back online", async () => {
    const { result } = renderAutoSave(editedProject);

    act(() => {
      result.current.requestAutoSave();
    });
    await failSave();

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(mockDispatch).toHaveBeenCalledTimes(2);
  });

  test("stops retrying once unmounted", async () => {
    const { result, unmount } = renderAutoSave(editedProject);

    act(() => {
      result.current.requestAutoSave();
    });
    unmount();
    await failSave();
    const callsAfterUnmount = mockDispatch.mock.calls.length;

    act(() => {
      vi.advanceTimersByTime(120000);
      window.dispatchEvent(new Event("online"));
    });
    expect(mockDispatch).toHaveBeenCalledTimes(callsAfterUnmount);
  });
});

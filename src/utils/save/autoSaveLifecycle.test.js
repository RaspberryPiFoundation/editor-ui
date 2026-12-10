import { syncProject } from "../../redux/EditorSlice";
import { createAutoSaveLifecycle } from "./autoSaveLifecycle";

vi.mock("../../redux/EditorSlice", async () => ({
  ...(await vi.importActual("../../redux/EditorSlice")),
  syncProject: vi.fn((_) => vi.fn()),
}));

vi.useFakeTimers();

const user1 = {
  access_token: "myAccessToken1",
  profile: { user: "author-id" },
};

const project = {
  name: "hello world",
  identifier: "hello-world-project",
  user_id: "author-id",
  components: [{ name: "main", extension: "py", content: "# hello" }],
};

const initialComponents = project.components.map((component) => ({
  ...component,
}));

const editedProject = {
  ...project,
  components: [{ ...project.components[0], content: "# hello edited" }],
};

const saveAction = { type: "SAVE_PROJECT" };
const saveProject = vi.fn(() => saveAction);

/** flushPendingAutoSave is async; yield so it reaches its next await. */
const awaitAsyncFlush = () => Promise.resolve();

/** Resolve the mocked dispatch and await the full startAutoSave promise chain. */
const completeInFlightSave = async ({
  inFlightSavePromiseRef,
  resolveSave,
}) => {
  const savePromise = inFlightSavePromiseRef.current;
  await resolveSave();
  await savePromise;
};

const createLifecycle = ({
  context = {},
  scheduler = { queued: false, inFlight: false, lastCompletedAt: null },
} = {}) => {
  const schedulerState = { ...scheduler };
  const inFlightSavePromiseRef = { current: null };
  const pendingSaveWaitersRef = { current: [] };
  const throttleTimerRef = { current: null };

  let resolveSave;
  let rejectSave;
  const dispatch = vi.fn(() => {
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
        return action.payload;
      });
    return thunkPromise;
  });

  const baseContext = {
    enabled: true,
    saving: "idle",
    codeRunInProgress: false,
    project: editedProject,
    user: user1,
    initialComponents,
    initialProjectName: project.name,
    initialProjectInstructions: null,
    reactAppApiEndpoint: "http://example.com",
    ...context,
  };

  const lifecycle = createAutoSaveLifecycle({
    dispatch,
    getContext: () => baseContext,
    getScheduler: () => schedulerState,
    inFlightSavePromiseRef,
    pendingSaveWaitersRef,
    throttleTimerRef,
  });

  return {
    lifecycle,
    schedulerState,
    dispatch,
    baseContext,
    inFlightSavePromiseRef,
    pendingSaveWaitersRef,
    resolveSave: (savedProject = editedProject) =>
      resolveSave({ ...saveAction, payload: { project: savedProject } }),
    rejectSave: (error = new Error("save failed")) => rejectSave(error),
  };
};

beforeEach(() => {
  syncProject.mockImplementation(vi.fn((_) => saveProject));
});

describe("autoSaveLifecycle", () => {
  test("requestAutoSave does not save when project is unchanged", () => {
    const { lifecycle, dispatch } = createLifecycle({
      context: { project },
    });

    lifecycle.requestAutoSave();

    expect(dispatch).not.toHaveBeenCalled();
  });

  test("requestAutoSave saves when project has changed", async () => {
    const { lifecycle, dispatch, inFlightSavePromiseRef, resolveSave } =
      createLifecycle();

    lifecycle.requestAutoSave();

    expect(saveProject).toHaveBeenCalledWith({
      project: editedProject,
      accessToken: user1.access_token,
      autosave: true,
      reactAppApiEndpoint: "http://example.com",
    });

    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  test("requestAutoSave queues when redux saving is pending", () => {
    const { lifecycle, dispatch, schedulerState } = createLifecycle({
      context: { saving: "pending" },
    });

    lifecycle.requestAutoSave();

    expect(dispatch).not.toHaveBeenCalled();
    expect(schedulerState.queued).toBe(true);
  });

  test("requestAutoSave queues during throttle after a successful save", async () => {
    const { lifecycle, dispatch, inFlightSavePromiseRef, resolveSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });

    lifecycle.requestAutoSave();
    expect(dispatch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(10000);
    expect(inFlightSavePromiseRef.current).not.toBeNull();
    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });

    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  test("resolveSaveWaiters resumes flushPendingAutoSave waiting on redux save", async () => {
    const {
      lifecycle,
      dispatch,
      baseContext,
      inFlightSavePromiseRef,
      pendingSaveWaitersRef,
      resolveSave,
    } = createLifecycle({
      context: { saving: "pending" },
    });

    const flushPromise = lifecycle.flushPendingAutoSave();
    await awaitAsyncFlush(); // flushPendingAutoSave blocked in waitForPendingSave
    expect(pendingSaveWaitersRef.current).toHaveLength(1);
    expect(dispatch).not.toHaveBeenCalled();

    baseContext.saving = "idle";
    lifecycle.resolveSaveWaiters();
    await awaitAsyncFlush(); // flush resumes after Redux save wait ends
    await awaitAsyncFlush(); // flush reaches startAutoSave
    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });
    await flushPromise;

    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  test("hasPendingAutoSave is false when disabled", () => {
    const { lifecycle } = createLifecycle({
      context: { enabled: false },
      scheduler: { queued: true, inFlight: false, lastCompletedAt: null },
    });

    expect(lifecycle.hasPendingAutoSave()).toBe(false);
  });

  test("flushPendingAutoSave rejects when save fails", async () => {
    const { lifecycle, inFlightSavePromiseRef, rejectSave } = createLifecycle();

    const flushPromise = lifecycle.flushPendingAutoSave();
    await awaitAsyncFlush(); // flush passes waitForInFlightSave and calls startAutoSave
    expect(inFlightSavePromiseRef.current).not.toBeNull();

    rejectSave();
    await expect(flushPromise).rejects.toThrow("autosave failed");
  });

  test("failed autosave retries with backoff, not immediately", async () => {
    const {
      lifecycle,
      dispatch,
      schedulerState,
      inFlightSavePromiseRef,
      rejectSave,
    } = createLifecycle();

    lifecycle.requestAutoSave();
    const firstSavePromise = inFlightSavePromiseRef.current;
    rejectSave();
    await expect(firstSavePromise).rejects.toThrow("autosave failed");
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(schedulerState.failedAttempts).toBe(1);

    vi.advanceTimersByTime(1999);
    expect(dispatch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledTimes(2);

    const retrySavePromise = inFlightSavePromiseRef.current;
    rejectSave();
    await expect(retrySavePromise).rejects.toThrow("autosave failed");

    vi.advanceTimersByTime(4999);
    expect(dispatch).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledTimes(3);
  });

  test("keeps retrying while the save keeps failing", async () => {
    const { lifecycle, dispatch, inFlightSavePromiseRef, rejectSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    for (let attempt = 1; attempt <= 7; attempt++) {
      const savePromise = inFlightSavePromiseRef.current;
      rejectSave();
      await expect(savePromise).rejects.toThrow("autosave failed");
      vi.advanceTimersByTime(60000);
      expect(dispatch).toHaveBeenCalledTimes(attempt + 1);
    }
  });

  test("successful retry resets the backoff", async () => {
    const {
      lifecycle,
      schedulerState,
      inFlightSavePromiseRef,
      rejectSave,
      resolveSave,
    } = createLifecycle();

    lifecycle.requestAutoSave();
    const firstSavePromise = inFlightSavePromiseRef.current;
    rejectSave();
    await expect(firstSavePromise).rejects.toThrow("autosave failed");

    vi.advanceTimersByTime(2000);
    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });
    expect(schedulerState.failedAttempts).toBe(0);
  });

  test("retryNow saves straight away after a failure", async () => {
    const { lifecycle, dispatch, inFlightSavePromiseRef, rejectSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    const firstSavePromise = inFlightSavePromiseRef.current;
    rejectSave();
    await expect(firstSavePromise).rejects.toThrow("autosave failed");

    lifecycle.retryNow();
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  test("retryNow does nothing when the project is unchanged", () => {
    const { lifecycle, dispatch } = createLifecycle({ context: { project } });

    lifecycle.retryNow();
    expect(dispatch).not.toHaveBeenCalled();
  });

  test("does not retry a failure that cannot succeed on retry", async () => {
    const { lifecycle, dispatch, inFlightSavePromiseRef, rejectSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    const savePromise = inFlightSavePromiseRef.current;
    rejectSave({ status: 422 });
    await expect(savePromise).rejects.toThrow("autosave failed");

    vi.advanceTimersByTime(120000);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  test("a failure that cannot succeed cancels an earlier scheduled retry", async () => {
    const { lifecycle, dispatch, inFlightSavePromiseRef, rejectSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    const networkFailure = inFlightSavePromiseRef.current;
    rejectSave();
    await expect(networkFailure).rejects.toThrow("autosave failed");

    lifecycle.requestAutoSave();
    const rejectedSave = inFlightSavePromiseRef.current;
    rejectSave({ status: 422 });
    await expect(rejectedSave).rejects.toThrow("autosave failed");

    vi.advanceTimersByTime(120000);
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  test("does not retry once inactive", async () => {
    const { lifecycle, dispatch, inFlightSavePromiseRef, rejectSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    const savePromise = inFlightSavePromiseRef.current;
    lifecycle.setActive(false);
    rejectSave();
    await expect(savePromise).rejects.toThrow("autosave failed");

    vi.advanceTimersByTime(120000);
    lifecycle.retryNow();
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  test("requestAutoSave after a failure attempts save again", async () => {
    const {
      lifecycle,
      dispatch,
      inFlightSavePromiseRef,
      rejectSave,
      resolveSave,
    } = createLifecycle();

    lifecycle.requestAutoSave();
    const firstSavePromise = inFlightSavePromiseRef.current;
    rejectSave();
    await expect(firstSavePromise).rejects.toThrow("autosave failed");

    lifecycle.requestAutoSave();
    expect(dispatch).toHaveBeenCalledTimes(2);

    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });
    vi.advanceTimersByTime(120000);
    expect(dispatch).toHaveBeenCalledTimes(2);
  });
});

describe("autoSaveLifecycle unsaved copy", () => {
  const unsavedKey = "editor-unsaved:author-id:hello-world-project";
  const storedCopy = () => JSON.parse(localStorage.getItem(unsavedKey));

  beforeEach(() => localStorage.clear());

  test("requestAutoSave keeps a copy before saving", () => {
    const { lifecycle } = createLifecycle();

    lifecycle.requestAutoSave();

    expect(storedCopy().project).toEqual(editedProject);
  });

  test("flushPendingAutoSave keeps a copy straight away", () => {
    const { lifecycle } = createLifecycle();

    lifecycle.flushPendingAutoSave();

    expect(storedCopy().project).toEqual(editedProject);
  });

  test("a failed save keeps the copy", async () => {
    const { lifecycle, inFlightSavePromiseRef, rejectSave } = createLifecycle();

    lifecycle.requestAutoSave();
    const savePromise = inFlightSavePromiseRef.current;
    rejectSave();
    await expect(savePromise).rejects.toThrow("autosave failed");

    expect(storedCopy().project).toEqual(editedProject);
  });

  test("a successful save clears the copy", async () => {
    const { lifecycle, inFlightSavePromiseRef, resolveSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });

    expect(storedCopy()).toBeNull();
  });

  test("clears the copy when the saved project only gained file ids", async () => {
    const { lifecycle, baseContext, inFlightSavePromiseRef, resolveSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    baseContext.project = {
      ...editedProject,
      components: editedProject.components.map((component) => ({
        ...component,
        id: "saved-id",
      })),
    };
    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });

    expect(storedCopy()).toBeNull();
  });

  test("keeps the copy if the project changed while saving", async () => {
    const { lifecycle, baseContext, inFlightSavePromiseRef, resolveSave } =
      createLifecycle();

    lifecycle.requestAutoSave();
    baseContext.project = { ...editedProject, name: "renamed" };
    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });

    expect(storedCopy()).not.toBeNull();
  });

  test("a copy of edits made while saving is restorable against the newly saved version", async () => {
    const { lifecycle, baseContext, inFlightSavePromiseRef, resolveSave } =
      createLifecycle();
    const editedWhileSaving = { ...editedProject, name: "renamed" };

    lifecycle.requestAutoSave();
    baseContext.project = editedWhileSaving;
    await completeInFlightSave({ inFlightSavePromiseRef, resolveSave });

    const { lifecycle: afterReload } = createLifecycle({
      context: {
        project: editedProject,
        initialComponents: editedProject.components,
        initialProjectName: editedProject.name,
      },
    });
    expect(afterReload.getRestorableUnsavedCopy()).toEqual(editedWhileSaving);
  });

  test("requestAutoSave clears the copy when the project is back to the saved version", () => {
    localStorage.setItem(
      unsavedKey,
      JSON.stringify({ project: editedProject }),
    );
    const { lifecycle } = createLifecycle({ context: { project } });

    lifecycle.requestAutoSave();

    expect(storedCopy()).toBeNull();
  });

  test("a copy is restorable while the server still has the version it was based on", () => {
    createLifecycle().lifecycle.requestAutoSave();

    const { lifecycle: afterReload } = createLifecycle({
      context: { project },
    });

    expect(afterReload.getRestorableUnsavedCopy()).toEqual(editedProject);
  });

  test("a copy is not restorable once the project was saved elsewhere", () => {
    createLifecycle().lifecycle.requestAutoSave();

    const savedElsewhere = [
      { name: "main", extension: "py", content: "# saved on another device" },
    ];
    const { lifecycle: afterReload } = createLifecycle({
      context: { project, initialComponents: savedElsewhere },
    });

    expect(afterReload.getRestorableUnsavedCopy()).toBeNull();
  });
});

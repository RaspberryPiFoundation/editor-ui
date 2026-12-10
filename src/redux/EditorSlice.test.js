import reducer, {
  syncProject,
  stopCodeRun,
  showRenameFileModal,
  closeRenameFileModal,
  openFile,
  closeFile,
  setFocussedFileIndex,
  updateComponentName,
  setLoadRemixDisabled,
  setIsOutputOnly,
  setErrorDetails,
  dismissErrorLine,
  setReadOnly,
  setPreview,
  setOfflineEnabled,
  addProjectComponent,
  updateProjectComponent,
  setCascadeUpdate,
  setProject,
  applyScratchProjectIdentifierUpdate,
  setScratchLastSavedTime,
  scratchSaveStarted,
  scratchSaveSucceeded,
  scratchSaveFailed,
  setFriendlyErrorsEnabled,
  setFriendlyError,
  setAiErrorsEnabled,
  openAiHintSettings,
  clearAiHintToggleFocusRequest,
  restoreUnsavedChanges,
} from "./EditorSlice";

const mockCreateRemix = vi.fn();
const mockDeleteProject = vi.fn();
const mockLoadAssets = vi.fn();
const mockReadProject = vi.fn();
const mockCreateOrUpdateProject = vi.fn();

vi.mock("../utils/apiCallHandler", () => ({
  default: () => ({
    createRemix: vi.fn(mockCreateRemix),
    deleteProject: vi.fn(mockDeleteProject),
    loadAssets: vi.fn(mockLoadAssets),
    readProject: vi.fn(mockReadProject),
    createOrUpdateProject: vi.fn(mockCreateOrUpdateProject),
  }),
}));

const originalDateNow = Date.now;

afterEach(() => {
  Date.now = originalDateNow;
});

const friendlyErrorHtml =
  '<div class="pfem__title">Friendly error title</div>' +
  '<div class="pfem__summary">A friendly summary of the error</div>';

test("Action stopCodeRun sets codeRunStopped to true", () => {
  const previousState = {
    codeRunTriggered: true,
    codeRunStopped: false,
  };
  const expectedState = {
    codeRunTriggered: true,
    codeRunStopped: true,
  };
  expect(reducer(previousState, stopCodeRun())).toEqual(expectedState);
});

test("Action setLoadRemixDisabled sets loadRemixDisabled to true", () => {
  const previousState = {
    loadRemixDisabled: false,
  };
  const expectedState = {
    loadRemixDisabled: true,
  };
  expect(reducer(previousState, setLoadRemixDisabled(true))).toEqual(
    expectedState,
  );
});

test("Action setLoadRemixDisabled sets loadRemixDisabled to false", () => {
  const previousState = {
    loadRemixDisabled: true,
  };
  const expectedState = {
    loadRemixDisabled: false,
  };
  expect(reducer(previousState, setLoadRemixDisabled(false))).toEqual(
    expectedState,
  );
});

test("Action setIsOutputOnly sets isOutputOnly to true", () => {
  const previousState = {
    isOutputOnly: false,
  };
  const expectedState = {
    isOutputOnly: true,
  };
  expect(reducer(previousState, setIsOutputOnly(true))).toEqual(expectedState);
});

test("Action setOutputOnly sets isOutputOnly to false", () => {
  const previousState = {
    isOutputOnly: true,
  };
  const expectedState = {
    isOutputOnly: false,
  };
  expect(reducer(previousState, setIsOutputOnly(false))).toEqual(expectedState);
});

test("Action setErrorDetails sets errorDetails to true", () => {
  const previousState = {
    errorDetails: {},
  };
  const expectedState = {
    errorDetails: { type: "Interrupted", message: "Some error message" },
    errorLineDismissed: false,
  };
  expect(
    reducer(
      previousState,
      setErrorDetails({ type: "Interrupted", message: "Some error message" }),
    ),
  ).toEqual(expectedState);
});

test("Action setErrorDetails resets a dismissed error line", () => {
  const previousState = {
    errorDetails: { type: "NameError", line: 2, file: "main.py" },
    errorLineDismissed: true,
  };
  const expectedState = {
    errorDetails: {},
    errorLineDismissed: false,
  };
  expect(reducer(previousState, setErrorDetails({}))).toEqual(expectedState);
});

test("Action dismissErrorLine sets errorLineDismissed to true", () => {
  const previousState = { errorLineDismissed: false };
  const expectedState = { errorLineDismissed: true };
  expect(reducer(previousState, dismissErrorLine())).toEqual(expectedState);
});

test("Action setReadOnly correctly sets readOnly", () => {
  const previousState = { readOnly: false };
  const expectedState = { readOnly: true };
  expect(reducer(previousState, setReadOnly(true))).toEqual(expectedState);
});

test("Action setPreview correctly sets preview", () => {
  const previousState = { preview: false };
  const expectedState = { preview: true };
  expect(reducer(previousState, setPreview(true))).toEqual(expectedState);
});

test("Action setOfflineEnabled correctly sets offlineEnabled", () => {
  const previousState = { offlineEnabled: false };
  const expectedState = { offlineEnabled: true };
  expect(reducer(previousState, setOfflineEnabled(true))).toEqual(
    expectedState,
  );
});

test("Action addProjectComponent adds component to project with correct content", () => {
  const previousState = {
    project: {
      components: [],
    },
  };
  const expectedState = {
    project: {
      components: [
        {
          name: "main",
          extension: "py",
          content: "print('hello world')",
        },
      ],
    },
    saving: "idle",
  };
  expect(
    reducer(
      previousState,
      addProjectComponent({
        name: "main",
        extension: "py",
        content: "print('hello world')",
      }),
    ),
  ).toEqual(expectedState);
});

test("Action updateProjectComponent updates component in project with correct content", () => {
  const previousState = {
    project: {
      components: [
        {
          name: "main",
          extension: "py",
          content: "print('hello world')",
        },
      ],
    },
    cascadeUpdate: false,
  };
  const expectedState = {
    project: {
      components: [
        {
          name: "main",
          extension: "py",
          content: "print('hello there world!')",
        },
      ],
    },
    cascadeUpdate: true,
  };
  expect(
    reducer(
      previousState,
      updateProjectComponent({
        name: "main",
        extension: "py",
        content: "print('hello there world!')",
        cascadeUpdate: true,
      }),
    ),
  ).toEqual(expectedState);
});

test("Action setCascadeUpdate sets cascadeUpdate correctly", () => {
  const previousState = { cascadeUpdate: true };
  const expectedState = { cascadeUpdate: false };
  expect(reducer(previousState, setCascadeUpdate(false))).toEqual(
    expectedState,
  );
});

test("Showing rename modal sets file state and showing status", () => {
  const previousState = {
    renameFileModalShowing: false,
    modals: {},
  };
  const expectedState = {
    renameFileModalShowing: true,
    modals: {
      renameFile: {
        name: "main",
        ext: ".py",
        fileKey: 0,
      },
    },
  };
  expect(
    reducer(
      previousState,
      showRenameFileModal({ name: "main", ext: ".py", fileKey: 0 }),
    ),
  ).toEqual(expectedState);
});

test("closing rename modal updates showing status", () => {
  const previousState = {
    nameError: "some error",
    renameFileModalShowing: true,
    modals: {
      renameFile: {
        name: "main",
        ext: ".py",
        fileKey: 0,
      },
    },
  };
  const expectedState = {
    nameError: "",
    renameFileModalShowing: false,
    modals: {
      renameFile: {
        name: "main",
        ext: ".py",
        fileKey: 0,
      },
    },
  };
  expect(reducer(previousState, closeRenameFileModal())).toEqual(expectedState);
});

test("Action setFriendlyErrorsEnabled sets friendlyErrorsEnabled to true", () => {
  const previousState = {
    friendlyErrorsEnabled: false,
  };
  const expectedState = {
    friendlyErrorsEnabled: true,
  };
  expect(reducer(previousState, setFriendlyErrorsEnabled(true))).toEqual(
    expectedState,
  );
});

test("Action setFriendlyErrorsEnabled sets friendlyErrorsEnabled to false and clears friendlyError", () => {
  const previousState = {
    friendlyErrorsEnabled: true,
    friendlyError: {
      html: friendlyErrorHtml,
    },
  };
  const expectedState = {
    friendlyErrorsEnabled: false,
    friendlyError: null,
  };
  expect(reducer(previousState, setFriendlyErrorsEnabled(false))).toEqual(
    expectedState,
  );
});

test("Action setFriendlyError sets friendlyError", () => {
  const previousState = {
    friendlyError: null,
  };
  const expectedState = {
    friendlyError: {
      html: friendlyErrorHtml,
    },
  };
  expect(
    reducer(
      previousState,
      setFriendlyError({
        html: friendlyErrorHtml,
      }),
    ),
  ).toEqual(expectedState);
});

describe("When project has no identifier", () => {
  const dispatch = vi.fn();
  const project = {
    name: "hello world",
    project_type: "python",
    components: [
      {
        name: "main",
        extension: "py",
        content: "# hello",
      },
    ],
  };
  const access_token = "myToken";

  const initialState = {
    editor: {
      project: project,
      saving: "idle",
    },
    auth: {
      isLoadingUser: false,
    },
  };

  let saveThunk;
  let saveAction;

  beforeEach(() => {
    Date.now = vi.fn(() => 1669808953);
    saveThunk = syncProject("save");
    saveAction = saveThunk({
      project,
      accessToken: access_token,
      autosave: false,
    });
  });

  test("Saving creates new project", async () => {
    await saveAction(dispatch, () => initialState);
    expect(mockCreateOrUpdateProject).toHaveBeenCalledWith(
      project,
      access_token,
    );
  });

  test("Successfully creating project triggers fulfilled action", async () => {
    mockCreateOrUpdateProject.mockImplementationOnce(() =>
      Promise.resolve({ status: 200 }),
    );
    await saveAction(dispatch, () => initialState);
    expect(dispatch.mock.calls[1][0].type).toBe("editor/saveProject/fulfilled");
  });

  test("The saveProject/fulfilled action sets saving to success", async () => {
    const returnedProject = {
      ...project,
      identifier: "auto-generated-identifier",
    };
    const expectedState = {
      project: returnedProject,
      saving: "success",
      lastSavedTime: 1669808953,
      initialComponents: [
        {
          name: "main",
          extension: "py",
          content: "# hello",
        },
      ],
      initialProjectName: "hello world",
      initialProjectInstructions: null,
    };

    expect(
      reducer(
        initialState.editor,
        saveThunk.fulfilled({ project: returnedProject }),
      ),
    ).toEqual(expectedState);
  });

  // TODO: Autosave state testing
});

describe("When project has an identifier", () => {
  const dispatch = vi.fn();
  const project = {
    name: "hello world",
    project_type: "python",
    identifier: "my-project-identifier",
    components: [
      {
        name: "main",
        extension: "py",
        content: "# hello",
      },
    ],
    image_list: [],
  };
  const access_token = "myToken";
  const initialState = {
    editor: {
      project: project,
      saving: "idle",
    },
    auth: {
      isLoadingUser: false,
    },
  };

  let saveThunk;
  let saveAction;

  let remixThunk;
  let remixAction;

  beforeEach(() => {
    localStorage.clear();
    Date.now = vi.fn(() => 1669808953);

    saveThunk = syncProject("save");
    saveAction = saveThunk({
      project,
      accessToken: access_token,
      autosave: false,
    });
    remixThunk = syncProject("remix");
    remixAction = remixThunk({ project, accessToken: access_token });
  });

  afterEach(() => {
    localStorage.clear();
  });

  test("The saveProject/pending action sets saveTriggered to false", async () => {
    const newState = reducer(
      initialState.editor,
      saveThunk.pending({ project }),
    );
    expect(newState.saveTriggered).toBe(false);
  });

  test("Saving updates existing project", async () => {
    await saveAction(dispatch, () => initialState);
    expect(mockCreateOrUpdateProject).toHaveBeenCalledWith(
      project,
      access_token,
    );
  });

  test("Successfully updating project triggers fulfilled action", async () => {
    mockCreateOrUpdateProject.mockImplementationOnce(() =>
      Promise.resolve({ status: 200 }),
    );
    await saveAction(dispatch, () => initialState);
    expect(dispatch.mock.calls[1][0].type).toBe("editor/saveProject/fulfilled");
  });

  test("A rejected save carries the response status", async () => {
    mockCreateOrUpdateProject.mockImplementationOnce(() =>
      Promise.reject({ response: { status: 503 } }),
    );
    await saveAction(dispatch, () => initialState);
    expect(dispatch.mock.calls[1][0].type).toBe("editor/saveProject/rejected");
    expect(dispatch.mock.calls[1][0].payload).toEqual({ status: 503 });
  });

  test("A save that never reaches the server rejects without a status", async () => {
    mockCreateOrUpdateProject.mockImplementationOnce(() =>
      Promise.reject(new Error("Network Error")),
    );
    await saveAction(dispatch, () => initialState);
    expect(dispatch.mock.calls[1][0].type).toBe("editor/saveProject/rejected");
    expect(dispatch.mock.calls[1][0].payload.status).toBeUndefined();
  });

  test("The saveProject/fulfilled action sets saving to success", async () => {
    const expectedState = {
      project: project,
      saving: "success",
      lastSavedTime: 1669808953,
      initialComponents: [
        {
          name: "main",
          extension: "py",
          content: "# hello",
        },
      ],
      initialProjectName: "hello world",
      initialProjectInstructions: null,
    };

    expect(
      reducer(initialState.editor, saveThunk.fulfilled({ project })),
    ).toEqual(expectedState);
  });

  test("The remixProject/pending action sets saveTriggered to false", async () => {
    const newState = reducer(
      initialState.editor,
      remixThunk.pending({ project }),
    );
    expect(newState.saveTriggered).toBe(false);
  });

  test("Remixing triggers createRemix API call", async () => {
    await remixAction(dispatch, () => initialState);
    expect(mockCreateRemix).toHaveBeenCalledWith(project, access_token);
  });

  test("Successfully remixing project triggers fulfilled action", async () => {
    mockCreateRemix.mockImplementationOnce(() =>
      Promise.resolve({ status: 200 }),
    );
    await remixAction(dispatch, () => initialState);
    expect(dispatch.mock.calls[1][0].type).toBe(
      "editor/remixProject/fulfilled",
    );
  });

  test("The remixProject/fulfilled action sets saving and lastSaveAutosave", async () => {
    const expectedState = {
      project: project,
      saving: "success",
      lastSaveAutosave: false,
      initialComponents: [
        {
          name: "main",
          extension: "py",
          content: "# hello",
        },
      ],
      initialProjectName: "hello world",
      initialProjectInstructions: null,
    };

    expect(
      reducer(initialState.editor, remixThunk.fulfilled({ project })),
    ).toEqual(expectedState);
  });

  test("The remixProject/fulfilled action removes original project from local storage", async () => {
    localStorage.setItem(project.identifier, JSON.stringify(project));

    const remixedProject = Object.assign({}, project);
    remixedProject.identifier = "my-remixed-project";

    reducer(
      initialState.editor,
      remixThunk.fulfilled({ project: remixedProject }),
    );

    expect(localStorage.getItem(project.identifier)).toBeNull();
  });
});

describe("When deleting a project", () => {
  const dispatch = vi.fn();
  let project = { identifier: "my-amazing-project", name: "hello world" };
  const access_token = "myToken";
  const initialState = {
    editor: {
      project: {},
      modals: { deleteProject: project },
      projectListLoaded: "success",
    },
    auth: { user: { access_token } },
  };

  let deleteThunk;
  let deleteAction;

  beforeEach(() => {
    deleteThunk = syncProject("delete");
    deleteAction = deleteThunk({
      identifier: project.identifier,
      accessToken: access_token,
    });
  });

  test("Deleting a project triggers deleteProject API call", async () => {
    await deleteAction(dispatch, () => initialState);
    expect(mockDeleteProject).toHaveBeenCalledWith(
      project.identifier,
      access_token,
    );
  });

  test("Successfully deleting project triggers fulfilled action", async () => {
    mockDeleteProject.mockImplementationOnce(() =>
      Promise.resolve({ status: 200 }),
    );
    await deleteAction(dispatch, () => initialState);
    expect(dispatch.mock.calls[1][0].type).toBe(
      "editor/deleteProject/fulfilled",
    );
  });

  test("The deleteProject/fulfilled action closes delete project modal and reloads projects list", () => {
    const expectedState = {
      project: {},
      modals: { deleteProject: null },
      projectListLoaded: "idle",
    };
    expect(reducer(initialState.editor, deleteThunk.fulfilled({}))).toEqual(
      expectedState,
    );
  });
});

describe("Opening files", () => {
  const initialState = {
    openFiles: [["main.py", "file1.py"]],
    focussedFileIndices: [0],
  };

  test("Opening unopened file adds it to openFiles and focusses that file", () => {
    const expectedState = {
      openFiles: [["main.py", "file1.py", "file2.py"]],
      focussedFileIndices: [2],
    };
    expect(reducer(initialState, openFile("file2.py"))).toEqual(expectedState);
  });

  test("Opening already open file focusses that file", () => {
    const expectedState = {
      openFiles: [["main.py", "file1.py"]],
      focussedFileIndices: [1],
    };
    expect(reducer(initialState, openFile("file1.py"))).toEqual(expectedState);
  });

  test("Switching file focus", () => {
    const expectedState = {
      openFiles: [["main.py", "file1.py"]],
      focussedFileIndices: [1],
    };
    expect(
      reducer(
        initialState,
        setFocussedFileIndex({ panelIndex: 0, fileIndex: 1 }),
      ),
    ).toEqual(expectedState);
  });
});

describe("Closing files", () => {
  test("Closing the last file when focussed transfers focus to the left", () => {
    const initialState = {
      openFiles: [["main.py", "file1.py"]],
      focussedFileIndices: [1],
    };
    const expectedState = {
      openFiles: [["main.py"]],
      focussedFileIndices: [0],
    };
    expect(reducer(initialState, closeFile("file1.py"))).toEqual(expectedState);
  });

  test("Closing not the last file when focussed does not change focus", () => {
    const initialState = {
      openFiles: [["main.py", "file1.py", "file2.py"]],
      focussedFileIndices: [1],
    };
    const expectedState = {
      openFiles: [["main.py", "file2.py"]],
      focussedFileIndices: [1],
    };
    expect(reducer(initialState, closeFile("file1.py"))).toEqual(expectedState);
  });

  test("Closing unfocussed file before file that is in focus keeps same file in focus", () => {
    const initialState = {
      openFiles: [["main.py", "file1.py", "file2.py", "file3.py"]],
      focussedFileIndices: [2],
    };
    const expectedState = {
      openFiles: [["main.py", "file2.py", "file3.py"]],
      focussedFileIndices: [1],
    };
    expect(reducer(initialState, closeFile("file1.py"))).toEqual(expectedState);
  });

  test("Closing unfocussed file after file that is in focus keeps same file in focus", () => {
    const initialState = {
      openFiles: [["main.py", "file1.py", "file2.py", "file3.py"]],
      focussedFileIndices: [1],
    };
    const expectedState = {
      openFiles: [["main.py", "file1.py", "file3.py"]],
      focussedFileIndices: [1],
    };
    expect(reducer(initialState, closeFile("file2.py"))).toEqual(expectedState);
  });
});

describe("Updating file name", () => {
  const initialState = {
    project: {
      components: [
        { name: "file", extension: "py" },
        { name: "another_file", extension: "py" },
      ],
    },
    openFiles: [["file.py"]],
  };

  test("If file is open updates name in project and openFiles and saves", () => {
    const expectedState = {
      project: {
        components: [
          { name: "my_file", extension: "py" },
          { name: "another_file", extension: "py" },
        ],
      },
      openFiles: [["my_file.py"]],
      saving: "idle",
    };
    expect(
      reducer(
        initialState,
        updateComponentName({ key: 0, name: "my_file", extension: "py" }),
      ),
    ).toEqual(expectedState);
  });

  test("If file is closed updates name in project and saves", () => {
    const expectedState = {
      project: {
        components: [
          { name: "file", extension: "py" },
          { name: "my_file", extension: "py" },
        ],
      },
      openFiles: [["file.py"]],
      saving: "idle",
    };
    expect(
      reducer(
        initialState,
        updateComponentName({ key: 1, name: "my_file", extension: "py" }),
      ),
    ).toEqual(expectedState);
  });
});

describe("Loading a project", () => {
  const dispatch = vi.fn();
  const identifier = "my-project-identifier";
  const accessToken = "myToken";
  const locale = "es-LA";

  let initialState;
  let loadThunk;

  beforeEach(() => {
    initialState = { editor: {}, auth: {} };
    loadThunk = syncProject("load");
  });

  describe("when assetsOnly is false", () => {
    let loadAction;

    beforeEach(() => {
      loadAction = loadThunk({
        identifier,
        locale,
        accessToken,
        assetsOnly: false,
      });
    });

    test("readProject is called", async () => {
      await loadAction(dispatch, () => initialState);
      expect(mockReadProject).toHaveBeenCalledWith(
        identifier,
        locale,
        accessToken,
      );
    });
  });

  describe("when assetsOnly is true", () => {
    let loadAction;

    beforeEach(() => {
      loadAction = loadThunk({
        identifier,
        locale,
        accessToken,
        assetsOnly: true,
      });
    });

    test("loadAssets is called", async () => {
      await loadAction(dispatch, () => initialState);
      expect(mockLoadAssets).toHaveBeenCalledWith(
        identifier,
        locale,
        accessToken,
      );
    });
  });
});

describe("initialComponents snapshot", () => {
  const project = {
    project_type: "python",
    components: [{ name: "main", extension: "py", content: "print('hello')" }],
  };

  test("setProject captures the snapshot", () => {
    const state = reducer(undefined, setProject(project));
    expect(state.initialComponents).toEqual([
      {
        name: "main",
        extension: "py",
        content: "print('hello')",
      },
    ]);
  });

  test("setProject captures multiple components", () => {
    const multiComponentProject = {
      project_type: "python",
      components: [
        { name: "main", extension: "py", content: "# first" },
        { name: "utils", extension: "py", content: "# second" },
      ],
    };
    const state = reducer(undefined, setProject(multiComponentProject));
    expect(state.initialComponents).toEqual([
      {
        name: "main",
        extension: "py",
        content: "# first",
      },
      {
        name: "utils",
        extension: "py",
        content: "# second",
      },
    ]);
  });

  test("updateProjectComponent does not change the initial snapshot", () => {
    const state = reducer(undefined, setProject(project));
    const edited = reducer(
      state,
      updateProjectComponent({
        name: "main",
        extension: "py",
        content: "print('edited')",
        cascadeUpdate: false,
      }),
    );
    expect(edited.initialComponents).toEqual([
      {
        name: "main",
        extension: "py",
        content: "print('hello')",
      },
    ]);
    expect(edited.project.components[0].content).toBe("print('edited')");
  });

  test("setProject resets snapshot when loading a new project", () => {
    let state = reducer(undefined, setProject(project));
    state = reducer(
      state,
      updateProjectComponent({
        name: "main",
        extension: "py",
        content: "print('edited')",
        cascadeUpdate: false,
      }),
    );

    const newProject = {
      project_type: "python",
      components: [
        { name: "main", extension: "py", content: "print('new project')" },
      ],
    };
    state = reducer(state, setProject(newProject));
    expect(state.initialComponents).toEqual([
      {
        name: "main",
        extension: "py",
        content: "print('new project')",
      },
    ]);
  });

  test("loadProject/fulfilled captures initial components", () => {
    const loadThunk = syncProject("load");
    const pendingState = reducer(
      undefined,
      loadThunk.pending("req1", {}, undefined, { requestId: "req1" }),
    );
    const fulfilledAction = loadThunk.fulfilled({ project }, "req1");
    const fulfilledState = reducer(
      { ...pendingState, loading: "pending", currentLoadingRequestId: "req1" },
      fulfilledAction,
    );
    expect(fulfilledState.initialComponents).toEqual([
      {
        name: "main",
        extension: "py",
        content: "print('hello')",
      },
    ]);
  });

  test("saveProject/fulfilled updates initialComponents", () => {
    const saveThunk = syncProject("save");
    const stateWithProject = reducer(undefined, setProject(project));
    const stateAfterSave = reducer(
      stateWithProject,
      saveThunk.fulfilled({ project }),
    );
    expect(stateAfterSave.initialComponents).toEqual([
      {
        name: "main",
        extension: "py",
        content: "print('hello')",
      },
    ]);
  });

  test("restoreUnsavedChanges keeps the saved snapshot so the changes stay unsaved", () => {
    const stateWithProject = reducer(undefined, setProject(project));
    const localProject = {
      ...project,
      components: [{ name: "main", extension: "py", content: "# local" }],
    };
    const restoredState = reducer(
      stateWithProject,
      restoreUnsavedChanges(localProject),
    );
    expect(restoredState.project).toEqual(localProject);
    expect(restoredState.initialComponents).toEqual(
      stateWithProject.initialComponents,
    );
  });

  test("remixProject/fulfilled updates initialComponents", () => {
    const remixThunk = syncProject("remix");
    const remixedProject = {
      ...project,
      identifier: "remixed-id",
      components: [
        { name: "main", extension: "py", content: "print('remixed')" },
      ],
    };
    const stateWithProject = reducer(undefined, setProject(project));
    const stateAfterRemix = reducer(
      stateWithProject,
      remixThunk.fulfilled({ project: remixedProject }),
    );
    expect(stateAfterRemix.initialComponents).toEqual([
      {
        name: "main",
        extension: "py",
        content: "print('remixed')",
      },
    ]);
  });

  test("setProject stores the original Scratch iframe identifier", () => {
    const state = reducer(
      undefined,
      setProject({
        identifier: "scratch-project",
        project_type: "code_editor_scratch",
        components: [],
      }),
    );

    expect(state.scratchIframeProjectIdentifier).toBe("scratch-project");
  });

  test("applyScratchProjectIdentifierUpdate updates the parent Scratch project identifier without reloading the iframe", () => {
    const initialState = reducer(
      undefined,
      setProject({
        identifier: "scratch-project",
        project_type: "code_editor_scratch",
        components: [],
      }),
    );

    const updatedState = reducer(
      initialState,
      applyScratchProjectIdentifierUpdate({
        projectIdentifier: "student-remix",
      }),
    );

    expect(updatedState.project.identifier).toBe("student-remix");
    expect(updatedState.scratchIframeProjectIdentifier).toBe("scratch-project");
  });

  test("setScratchLastSavedTime updates the saved timestamp for Scratch projects", () => {
    const initialState = reducer(
      undefined,
      setProject({
        identifier: "scratch-project",
        project_type: "code_editor_scratch",
        components: [],
      }),
    );

    const updatedState = reducer(
      initialState,
      setScratchLastSavedTime({ lastSavedTime: 1669808953 }),
    );

    expect(updatedState.lastSavedTime).toBe(1669808953);
  });

  test("Scratch save lifecycle actions update editor save state", () => {
    Date.now = vi.fn(() => 1669808953);
    const initialState = reducer(
      undefined,
      setProject({
        identifier: "scratch-project",
        project_type: "code_editor_scratch",
        components: [],
      }),
    );

    const savingState = reducer(initialState, scratchSaveStarted());
    expect(savingState.saving).toBe("pending");

    const savedState = reducer(
      savingState,
      scratchSaveSucceeded({ autosave: true }),
    );
    expect(savedState.saving).toBe("success");
    expect(savedState.lastSavedTime).toBe(1669808953);
    expect(savedState.lastSaveAutosave).toBe(true);

    const failedState = reducer(savedState, scratchSaveFailed());
    expect(failedState.saving).toBe("failed");
  });

  test("records the reason a scratch save failed", () => {
    const initialState = reducer(
      undefined,
      setProject({
        identifier: "scratch-project",
        project_type: "code_editor_scratch",
        components: [],
      }),
    );

    const failedState = reducer(
      initialState,
      scratchSaveFailed({ reason: "assetTooLarge" }),
    );
    expect(failedState.saveError).toBe("assetTooLarge");
  });

  test("records no reason when a scratch save fails for another cause", () => {
    const initialState = reducer(
      undefined,
      setProject({
        identifier: "scratch-project",
        project_type: "code_editor_scratch",
        components: [],
      }),
    );

    const failedState = reducer(initialState, scratchSaveFailed());
    expect(failedState.saveError).toBe("");
  });

  test("clears the failure reason once a scratch save succeeds", () => {
    const initialState = reducer(
      undefined,
      setProject({
        identifier: "scratch-project",
        project_type: "code_editor_scratch",
        components: [],
      }),
    );

    const failedState = reducer(
      initialState,
      scratchSaveFailed({ reason: "assetTooLarge" }),
    );
    const savedState = reducer(
      failedState,
      scratchSaveSucceeded({ autosave: true }),
    );

    expect(savedState.saveError).toBe("");
  });

  test("keeps the failure reason when a scratch save is retried", () => {
    const initialState = reducer(
      undefined,
      setProject({
        identifier: "scratch-project",
        project_type: "code_editor_scratch",
        components: [],
      }),
    );

    const failedState = reducer(
      initialState,
      scratchSaveFailed({ reason: "assetTooLarge" }),
    );
    const retryingState = reducer(failedState, scratchSaveStarted());

    expect(retryingState.saveError).toBe("assetTooLarge");
  });
});

describe("saveProject/fulfilled for a project that already has an identifier", () => {
  const saveThunk = syncProject("save");
  const savedProject = {
    name: "my project",
    project_type: "python",
    identifier: "my-project",
    components: [
      { id: "main-id", name: "main", extension: "py", content: "# main" },
    ],
  };

  const stateWithNewFile = () => {
    const state = reducer(undefined, setProject(savedProject));
    return reducer(
      state,
      addProjectComponent({
        name: "extra",
        extension: "py",
        content: "# extra",
      }),
    );
  };

  const saveResponse = (components) => ({
    project: { ...savedProject, components },
  });

  test("stores the server ID of a file added since the last load", () => {
    const state = reducer(
      stateWithNewFile(),
      saveThunk.fulfilled(
        saveResponse([
          { id: "main-id", name: "main", extension: "py", content: "# main" },
          {
            id: "extra-id",
            name: "extra",
            extension: "py",
            content: "# extra",
          },
        ]),
      ),
    );

    expect(state.project.components).toEqual([
      { id: "main-id", name: "main", extension: "py", content: "# main" },
      { id: "extra-id", name: "extra", extension: "py", content: "# extra" },
    ]);
  });

  test("keeps edits made while the save was in flight", () => {
    const editedDuringSave = reducer(
      stateWithNewFile(),
      updateProjectComponent({
        name: "extra",
        extension: "py",
        content: "# typed during save",
        cascadeUpdate: false,
      }),
    );

    const state = reducer(
      editedDuringSave,
      saveThunk.fulfilled(
        saveResponse([
          { id: "main-id", name: "main", extension: "py", content: "# main" },
          {
            id: "extra-id",
            name: "extra",
            extension: "py",
            content: "# extra",
          },
        ]),
      ),
    );

    expect(state.project.components[1]).toEqual({
      id: "extra-id",
      name: "extra",
      extension: "py",
      content: "# typed during save",
    });
  });

  test("does not give a new file the ID of a differently named server file", () => {
    const state = reducer(
      stateWithNewFile(),
      saveThunk.fulfilled(
        saveResponse([
          { id: "main-id", name: "main", extension: "py", content: "# main" },
          { id: "other-id", name: "other", extension: "py", content: "" },
        ]),
      ),
    );

    expect(state.project.components[1].id).toBeUndefined();
  });
});

test("Action setAiErrorsEnabled sets aiErrorsEnabled to true", () => {
  const previousState = { aiErrorsEnabled: false };
  const expectedState = { aiErrorsEnabled: true };
  expect(reducer(previousState, setAiErrorsEnabled(true))).toEqual(
    expectedState,
  );
});

test("Action setAiErrorsEnabled sets aiErrorsEnabled to false", () => {
  const previousState = { aiErrorsEnabled: true };
  const expectedState = { aiErrorsEnabled: false };
  expect(reducer(previousState, setAiErrorsEnabled(false))).toEqual(
    expectedState,
  );
});

test("Action openAiHintSettings opens the settings panel and requests toggle focus", () => {
  const previousState = {
    sidebarShowing: false,
    selectedSidebarOption: "file",
    aiHintToggleFocusRequested: false,
  };
  const expectedState = {
    sidebarShowing: true,
    selectedSidebarOption: "settings",
    aiHintToggleFocusRequested: true,
  };
  expect(reducer(previousState, openAiHintSettings())).toEqual(expectedState);
});

test("Action clearAiHintToggleFocusRequest clears the focus request", () => {
  const previousState = { aiHintToggleFocusRequested: true };
  const expectedState = { aiHintToggleFocusRequested: false };
  expect(reducer(previousState, clearAiHintToggleFocusRequest())).toEqual(
    expectedState,
  );
});

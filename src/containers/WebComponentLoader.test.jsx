import { render, screen, act, waitFor } from "@testing-library/react";
import React from "react";
import { Provider } from "react-redux";
import configureStore from "redux-mock-store";
import { configureStore as configureRealStore } from "@reduxjs/toolkit";
import WebComponentLoader from "./WebComponentLoader";
import {
  applyScratchProjectIdentifierUpdate,
  disableTheming,
  editorInitialState,
  setReadOnly,
  setPreview,
  setSenseHatAlwaysEnabled,
  setReactAppApiEndpoint,
  setScratchApiEndpoint,
  default as EditorReducer,
} from "../redux/EditorSlice";
import { setInstructions } from "../redux/InstructionsSlice";
import { setUser } from "../redux/WebComponentAuthSlice";
import { useProject } from "../hooks/useProject";
import { useProjectPersistence } from "../hooks/useProjectPersistence";
import { Cookies, CookiesProvider } from "react-cookie";
import UserSettingsReducer, {
  setUserSettings,
  userSettingsInitialState,
} from "../redux/UserSettingsSlice";

vi.mock("../hooks/useProject", () => ({
  useProject: vi.fn(),
}));

vi.mock("../hooks/useProjectPersistence", () => ({
  useProjectPersistence: vi.fn(),
}));

const mockedChangeLanguage = vi.fn(() => Promise.resolve());

vi.mock("react-i18next", () => ({
  useTranslation: () => {
    return {
      i18n: {
        changeLanguage: mockedChangeLanguage,
      },
      t: (str) => str,
    };
  },
}));

let store;
let cookies;
const code = "print('This project is amazing')";
const identifier = "My amazing project";
const steps = [{ title: "Step 1", content: "Do something" }];
const instructions = {
  currentStepPosition: 3,
  project: { steps: steps },
  permitOverride: false,
};
const authKey = "my_key";
const user = { access_token: "my_token" };

describe("When initially rendered", () => {
  beforeEach(() => {
    document.dispatchEvent = vi.fn();
    const mockStore = configureStore([]);
    const initialState = {
      editor: {
        loading: "success",
        project: {
          components: [],
          user_name: "Joe Bloggs",
        },
        openFiles: [],
        focussedFileIndices: [],
        justLoaded: true,
      },
      instructions: {},
      auth: {},
      userSettings: userSettingsInitialState,
    };
    store = mockStore(initialState);
    cookies = new Cookies();
    render(
      <Provider store={store}>
        <CookiesProvider cookies={cookies}>
          <WebComponentLoader
            code={code}
            identifier={identifier}
            senseHatAlwaysEnabled={true}
            instructions={instructions}
            authKey={authKey}
            theme="light"
            locale="es-LA"
          />
        </CookiesProvider>
      </Provider>,
    );
  });

  test("It fires the projectOwnerLoadedEvent with correct name", () => {
    expect(document.dispatchEvent).toHaveBeenCalledWith(
      new CustomEvent("editor-projectOwnerLoaded", {
        bubbles: true,
        cancelable: false,
        composed: true,
        detail: { user_name: "Joe Bloggs" },
      }),
    );
  });

  test("it sets the language in i18n", () => {
    expect(mockedChangeLanguage).toHaveBeenCalledWith("es-LA");
  });

  test("the notifications container is not a landmark region", () => {
    expect(
      screen.queryByRole("region", { name: /notifications/i }),
    ).not.toBeInTheDocument();
  });

  describe("scratch API endpoint", () => {
    describe("when scratch API endpoint isn't set", () => {
      beforeEach(() => {
        render(
          <Provider store={store}>
            <WebComponentLoader />
          </Provider>,
        );
      });

      test("it defaults to env", () => {
        expect(store.getActions()).toEqual(
          expect.arrayContaining([
            setScratchApiEndpoint("http://localhost:3009"),
          ]),
        );
      });
    });

    describe("when scratch API endpoint is set", () => {
      beforeEach(() => {
        render(
          <Provider store={store}>
            <WebComponentLoader
              scratchApiEndpoint="http://local.dev"
              theme="light"
            />
          </Provider>,
        );
      });

      test("it uses the specified prop", () => {
        expect(store.getActions()).toEqual(
          expect.arrayContaining([setScratchApiEndpoint("http://local.dev")]),
        );
      });
    });
  });

  describe("react app API endpoint", () => {
    describe("when react app API endpoint isn't set", () => {
      beforeEach(() => {
        render(
          <Provider store={store}>
            <CookiesProvider cookies={cookies}>
              <WebComponentLoader
                code={code}
                identifier={identifier}
                senseHatAlwaysEnabled={true}
                instructions={instructions}
                readOnly={true}
                authKey={authKey}
                theme="light"
              />
            </CookiesProvider>
          </Provider>,
        );
      });

      test("it defaults", () => {
        expect(store.getActions()).toEqual(
          expect.arrayContaining([
            setReactAppApiEndpoint("http://localhost:3009"),
          ]),
        );
      });
    });

    describe("when react app API endpoint is set", () => {
      beforeEach(() => {
        render(
          <Provider store={store}>
            <CookiesProvider cookies={cookies}>
              <WebComponentLoader
                code={code}
                identifier={identifier}
                senseHatAlwaysEnabled={true}
                instructions={instructions}
                readOnly={true}
                authKey={authKey}
                reactAppApiEndpoint="http://local.dev"
                theme="light"
              />
            </CookiesProvider>
          </Provider>,
        );
      });

      test("it uses the specified prop", () => {
        expect(store.getActions()).toEqual(
          expect.arrayContaining([setReactAppApiEndpoint("http://local.dev")]),
        );
      });
    });
  });
});

describe("When no user is in state", () => {
  beforeEach(() => {
    const mockStore = configureStore([]);
    const initialState = {
      editor: {
        loading: "success",
        project: {
          components: [],
        },
        openFiles: [],
        focussedFileIndices: [],
        hasShownSavePrompt: false,
        remixLoadFailed: false,
        justLoaded: false,
        saveTriggered: false,
      },
      instructions: {},
      auth: {},
      userSettings: userSettingsInitialState,
    };
    store = mockStore(initialState);
    cookies = new Cookies();
  });

  describe("with no user in local storage", () => {
    beforeEach(() => {
      render(
        <Provider store={store}>
          <CookiesProvider cookies={cookies}>
            <WebComponentLoader
              code={code}
              identifier={identifier}
              senseHatAlwaysEnabled={true}
              instructions={instructions}
              readOnly={true}
              authKey={authKey}
              theme="light"
            />
          </CookiesProvider>
        </Provider>,
      );
    });

    test("Calls useProject hook with correct attributes", () => {
      expect(useProject).toHaveBeenCalledWith({
        assetsIdentifier: undefined,
        projectIdentifier: identifier,
        code,
        initialProject: null,
        accessToken: undefined,
        loadRemix: false,
        locale: "en",
        loadCache: true,
        remixLoadFailed: false,
        reactAppApiEndpoint: "http://localhost:3009",
        embedded: false,
      });
    });

    test("Passes embedded prop to useProject hook", () => {
      render(
        <Provider store={store}>
          <CookiesProvider cookies={cookies}>
            <WebComponentLoader
              code={code}
              identifier={identifier}
              embedded={true}
            />
          </CookiesProvider>
        </Provider>,
      );

      expect(useProject).toHaveBeenLastCalledWith(
        expect.objectContaining({ embedded: true }),
      );
    });

    test("Calls useProjectPersistence hook with correct attributes", () => {
      expect(useProjectPersistence).toHaveBeenCalledWith({
        project: {
          components: [],
        },
        loadRemix: false,
        hasShownSavePrompt: true,
        justLoaded: false,
        user: undefined,
        saveTriggered: false,
        reactAppApiEndpoint: "http://localhost:3009",
        loadCache: true,
        embedded: false,
      });
    });

    test("Enables the SenseHat", () => {
      expect(store.getActions()).toEqual(
        expect.arrayContaining([setSenseHatAlwaysEnabled(true)]),
      );
    });

    test("Sets the instructions", () => {
      expect(store.getActions()).toEqual(
        expect.arrayContaining([setInstructions(instructions)]),
      );
    });

    test("Sets the read only state correctly", () => {
      expect(store.getActions()).toEqual(
        expect.arrayContaining([setReadOnly(true)]),
      );
    });

    test("Sets the preview state correctly", () => {
      const { unmount } = render(
        <Provider store={store}>
          <CookiesProvider cookies={cookies}>
            <WebComponentLoader
              code={code}
              identifier={identifier}
              preview={true}
              authKey={authKey}
              theme="light"
            />
          </CookiesProvider>
        </Provider>,
      );

      expect(store.getActions()).toEqual(
        expect.arrayContaining([setPreview(true)]),
      );
      unmount();
    });

    test("Disables theming", () => {
      expect(store.getActions()).toEqual(
        expect.arrayContaining([disableTheming()]),
      );
    });

    test("Does not overwrite the theme cookie with the host theme", () => {
      expect(cookies.cookies.theme).toBeUndefined();
    });

    test("Sets theme class on the root element", () => {
      const { container } = render(
        <Provider store={store}>
          <CookiesProvider cookies={cookies}>
            <WebComponentLoader
              code={code}
              identifier={identifier}
              senseHatAlwaysEnabled={true}
              instructions={instructions}
              authKey={authKey}
              theme="dark"
            />
          </CookiesProvider>
        </Provider>,
      );

      expect(container.querySelector("[id='wc']")).toHaveAttribute(
        "class",
        "--dark",
      );
    });
  });

  describe("with assetsIdentifier set", () => {
    const assetsIdentifier = "my-assets-identifier";

    beforeEach(() => {
      render(
        <Provider store={store}>
          <CookiesProvider cookies={cookies}>
            <WebComponentLoader
              code={code}
              assetsIdentifier={assetsIdentifier}
              senseHatAlwaysEnabled={true}
              instructions={instructions}
              authKey={authKey}
              theme="light"
            />
          </CookiesProvider>
        </Provider>,
      );
    });

    test("Calls useProject hook with correct attributes", () => {
      expect(useProject).toHaveBeenCalledWith({
        assetsIdentifier: assetsIdentifier,
        code,
        initialProject: null,
        accessToken: undefined,
        loadRemix: false,
        locale: "en",
        loadCache: true,
        remixLoadFailed: false,
        reactAppApiEndpoint: "http://localhost:3009",
        embedded: false,
      });
    });
  });

  describe("When theme is not set", () => {
    beforeEach(() => {
      render(
        <Provider store={store}>
          <CookiesProvider cookies={cookies}>
            <WebComponentLoader />
          </CookiesProvider>
        </Provider>,
      );
    });

    test("Does not disable theming", () => {
      expect(store.getActions()).not.toEqual(
        expect.arrayContaining([disableTheming()]),
      );
    });

    test("Does not set the theme", () => {
      expect(cookies.cookies.theme).toBeUndefined();
    });
  });

  afterEach(async () => {
    localStorage.clear();
    await act(async () => cookies.remove("theme"));
  });
});

describe("When user is in state", () => {
  describe("before a remix load attempt", () => {
    beforeEach(() => {
      localStorage.setItem(authKey, JSON.stringify(user));
      const mockStore = configureStore([]);
      const initialState = {
        editor: {
          loading: "idle",
          project: {
            components: [],
          },
          openFiles: [],
          focussedFileIndices: [],
          hasShownSavePrompt: false,
          remixLoadFailed: false,
          justLoaded: false,
          saveTriggered: false,
        },
        instructions: {},
        auth: { user },
        userSettings: userSettingsInitialState,
      };
      store = mockStore(initialState);
      cookies = new Cookies();
    });

    describe("when user data is set", () => {
      beforeEach(() => {
        vi.useFakeTimers();
        render(
          <Provider store={store}>
            <CookiesProvider cookies={cookies}>
              <WebComponentLoader authKey={authKey} />
            </CookiesProvider>
          </Provider>,
        );
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      test("removes if user data is removed from local storage", () => {
        localStorage.removeItem(authKey);
        vi.advanceTimersByTime(50000);
        expect(store.getActions()).toEqual(
          expect.arrayContaining([setUser(null)]),
        );
      });

      test("updates user if data is updated in local storage", () => {
        localStorage.setItem(
          authKey,
          JSON.stringify({
            access_token: "new_token",
            other_user_data: "data",
          }),
        );
        vi.advanceTimersByTime(50000);
        expect(store.getActions()).toEqual(
          expect.arrayContaining([
            setUser({ access_token: "new_token", other_user_data: "data" }),
          ]),
        );
      });
    });

    describe("when user is set in local storage", () => {
      beforeEach(() => {
        render(
          <Provider store={store}>
            <CookiesProvider cookies={cookies}>
              <WebComponentLoader
                identifier={identifier}
                instructions={instructions}
                authKey={authKey}
                theme="light"
                loadRemixDisabled={false}
              />
            </CookiesProvider>
          </Provider>,
        );
      });

      test("Calls useProject hook with correct attributes", () => {
        expect(useProject).toHaveBeenCalledWith({
          assetsIdentifier: undefined,
          projectIdentifier: identifier,
          code: undefined,
          initialProject: null,
          accessToken: "my_token",
          loadRemix: true,
          locale: "en",
          loadCache: true,
          remixLoadFailed: false,
          reactAppApiEndpoint: "http://localhost:3009",
          embedded: false,
        });
      });

      describe("when loadRemixDisabled is true", () => {
        beforeEach(() => {
          render(
            <Provider store={store}>
              <CookiesProvider cookies={cookies}>
                <WebComponentLoader
                  identifier={identifier}
                  instructions={instructions}
                  authKey={authKey}
                  theme="light"
                  loadRemixDisabled={true}
                />
              </CookiesProvider>
            </Provider>,
          );
        });

        test("Calls useProject hook with loadRemix set to false, i.e. it is overidden", () => {
          expect(useProject).toHaveBeenCalledWith({
            assetsIdentifier: undefined,
            projectIdentifier: identifier,
            code: undefined,
            initialProject: null,
            accessToken: "my_token",
            loadRemix: false,
            locale: "en",
            loadCache: true,
            remixLoadFailed: false,
            reactAppApiEndpoint: "http://localhost:3009",
            embedded: false,
          });
        });
      });

      test("Calls useProjectPersistence hook with correct attributes", () => {
        expect(useProjectPersistence).toHaveBeenCalledWith({
          reactAppApiEndpoint: "http://localhost:3009",
          user,
          project: { components: [] },
          loadRemix: true,
          hasShownSavePrompt: true,
          justLoaded: false,
          saveTriggered: false,
          loadCache: true,
          embedded: false,
        });
      });

      test("Sets the instructions", () => {
        expect(store.getActions()).toEqual(
          expect.arrayContaining([setInstructions(instructions)]),
        );
      });
    });

    afterEach(async () => {
      localStorage.clear();
      await act(async () => cookies.remove("theme"));
    });
  });

  describe("after a remix load has failed", () => {
    beforeEach(() => {
      localStorage.setItem(authKey, JSON.stringify(user));
      const middlewares = [];
      const mockStore = configureStore(middlewares);
      const initialState = {
        editor: {
          loading: "failed",
          project: {
            components: [],
          },
          openFiles: [],
          focussedFileIndices: [],
          hasShownSavePrompt: false,
          remixLoadFailed: true,
          justLoaded: false,
          saveTriggered: false,
        },
        instructions: {},
        auth: { user },
        userSettings: userSettingsInitialState,
      };
      store = mockStore(initialState);
      cookies = new Cookies();
    });

    describe("when user in state and local storage", () => {
      beforeEach(() => {
        render(
          <Provider store={store}>
            <CookiesProvider cookies={cookies}>
              <WebComponentLoader
                identifier={identifier}
                instructions={instructions}
                authKey={authKey}
                theme="light"
              />
            </CookiesProvider>
          </Provider>,
        );
      });

      test("Calls useProject hook with correct attributes", () => {
        expect(useProject).toHaveBeenCalledWith({
          assetsIdentifier: undefined,
          projectIdentifier: identifier,
          code: undefined,
          initialProject: null,
          accessToken: "my_token",
          loadRemix: false,
          locale: "en",
          loadCache: true,
          remixLoadFailed: true,
          reactAppApiEndpoint: "http://localhost:3009",
          embedded: false,
        });
      });

      test("Does not trigger project load failed event", () => {
        const eventTypes = document.dispatchEvent.mock.calls.map(
          ([event]) => event.type,
        );
        expect(eventTypes).not.toContain("editor-projectLoadFailed");
      });
    });

    afterEach(async () => {
      localStorage.clear();
      await act(async () => cookies.remove("theme"));
    });
  });

  describe("when a project fails to load", () => {
    beforeEach(() => {
      localStorage.setItem(authKey, JSON.stringify(user));
      const middlewares = [];
      const mockStore = configureStore(middlewares);
      const initialState = {
        editor: {
          loading: "failed",
          project: {
            components: [],
          },
          openFiles: [],
          focussedFileIndices: [],
          hasShownSavePrompt: false,
          remixLoadFailed: false,
          justLoaded: false,
          saveTriggered: false,
        },
        instructions: {},
        auth: { user },
        userSettings: userSettingsInitialState,
      };
      store = mockStore(initialState);
      cookies = new Cookies();
      render(
        <Provider store={store}>
          <CookiesProvider cookies={cookies}>
            <WebComponentLoader
              identifier={identifier}
              instructions={instructions}
              authKey={authKey}
              theme="light"
            />
          </CookiesProvider>
        </Provider>,
      );
    });

    test("triggers project load failed event", () => {
      const eventTypes = document.dispatchEvent.mock.calls.map(
        ([event]) => event.type,
      );
      expect(eventTypes).toContain("editor-projectLoadFailed");
    });

    test("renders the load failed component", () => {
      expect(screen.getByTestId("load-failed")).toBeInTheDocument();
    });
  });

  describe("when a project is loading", () => {
    beforeEach(() => {
      const middlewares = [];
      const mockStore = configureStore(middlewares);
      const initialState = {
        editor: {
          loading: "pending",
          project: {
            components: [],
          },
          openFiles: [],
          focussedFileIndices: [],
          hasShownSavePrompt: false,
          remixLoadFailed: false,
          justLoaded: false,
          saveTriggered: false,
        },
        instructions: {},
        auth: { user },
        userSettings: userSettingsInitialState,
      };
      store = mockStore(initialState);
      cookies = new Cookies();
      render(
        <Provider store={store}>
          <CookiesProvider cookies={cookies}>
            <WebComponentLoader
              identifier={identifier}
              authKey={authKey}
              theme="light"
            />
          </CookiesProvider>
        </Provider>,
      );
    });

    test("renders the loader component", async () => {
      expect(await screen.findByTestId("loader")).toBeInTheDocument();
    });
  });
});

describe("when a Scratch remix updates the project identifier", () => {
  test("keeps the existing project load state and locale instead of reloading the iframe project", async () => {
    const scratchStore = configureRealStore({
      reducer: {
        editor: EditorReducer,
        instructions: (state = {}) => state,
        auth: (state = { user }) => state,
        userSettings: UserSettingsReducer,
      },
      preloadedState: {
        editor: {
          ...editorInitialState,
          loading: "success",
          project: {
            identifier: "teacher-project",
            project_type: "code_editor_scratch",
            components: [],
          },
        },
      },
      auth: { user },
      userSettings: userSettingsInitialState,
    });

    render(
      <Provider store={scratchStore}>
        <CookiesProvider cookies={new Cookies()}>
          <WebComponentLoader identifier="teacher-project" locale="ga-IE" />
        </CookiesProvider>
      </Provider>,
    );

    const scratchIframe = await screen.findByTitle("Scratch");
    const scratchUrl = new URL(scratchIframe.getAttribute("src"));

    expect(scratchUrl.searchParams.get("locale")).toBe("ga-IE");

    act(() => {
      scratchStore.dispatch(
        applyScratchProjectIdentifierUpdate({
          projectIdentifier: "student-remix",
        }),
      );
    });

    await waitFor(() => {
      expect(useProject).toHaveBeenLastCalledWith({
        assetsIdentifier: undefined,
        projectIdentifier: "teacher-project",
        code: undefined,
        initialProject: null,
        accessToken: "my_token",
        loadRemix: true,
        locale: "ga-IE",
        loadCache: true,
        remixLoadFailed: false,
        reactAppApiEndpoint: "http://localhost:3009",
        embedded: false,
      });
    });
  });
});

describe("when the host swaps the identifier attribute", () => {
  test("loads the newly requested project", () => {
    const mockStore = configureStore([]);
    store = mockStore({
      editor: {
        ...editorInitialState,
        loading: "success",
        project: { identifier: "teacher-original", components: [] },
      },
      auth: { user },
      userSettings: userSettingsInitialState,
      instructions: {},
    });
    cookies = new Cookies();

    const tree = (projectIdentifier) => (
      <Provider store={store}>
        <CookiesProvider cookies={cookies}>
          <WebComponentLoader
            identifier={projectIdentifier}
            authKey={authKey}
            loadRemixDisabled={true}
          />
        </CookiesProvider>
      </Provider>
    );

    const { rerender } = render(tree("teacher-original"));
    rerender(tree("student-remix"));

    expect(useProject).toHaveBeenLastCalledWith(
      expect.objectContaining({
        projectIdentifier: "student-remix",
        loadRemix: false,
      }),
    );
  });
});

describe("user settings", () => {
  const renderWithSettings = (userSettings, props = {}) => {
    document.dispatchEvent = vi.fn();
    const mockStore = configureStore([]);
    store = mockStore({
      editor: {
        ...editorInitialState,
        loading: "success",
        project: { components: [] },
      },
      instructions: {},
      auth: {},
      userSettings: { ...userSettingsInitialState, ...userSettings },
    });
    cookies = new Cookies();
    return render(
      <Provider store={store}>
        <CookiesProvider cookies={cookies}>
          <WebComponentLoader {...props} />
        </CookiesProvider>
      </Provider>,
    );
  };

  test("uses the theme from user settings", () => {
    const { container } = renderWithSettings({ theme: "dark" });
    expect(container.querySelector("[id='wc']")).toHaveClass("--dark");
  });

  test("a theme passed by the host overrides user settings", () => {
    const { container } = renderWithSettings(
      { theme: "dark" },
      { theme: "light" },
    );
    expect(container.querySelector("[id='wc']")).toHaveClass("--light");
  });

  test("seeds user settings from cookies", () => {
    document.cookie = "fontSize=large; path=/";
    renderWithSettings({});
    expect(store.getActions()).toEqual(
      expect.arrayContaining([setUserSettings({ fontSize: "large" })]),
    );
    document.cookie = "fontSize=; path=/; max-age=0";
  });

  test("fires the settings updated event", () => {
    renderWithSettings({ theme: "dark", fontSize: "large" });
    const event = document.dispatchEvent.mock.calls
      .map(([e]) => e)
      .find((e) => e.type === "editor-settingsUpdated");
    expect(event.detail).toEqual({ theme: "dark", fontSize: "large" });
  });
});

import {
  getScratchIframeContentWindow,
  getScratchAllowedOrigin,
  postMessageToScratchIframe,
  shouldRemixScratchProjectOnSave,
  subscribeToScratchProjectIdentifierUpdates,
} from "./scratchIframe";

describe("scratchIframe", () => {
  let mockPostMessage;
  let mockContentWindow;
  let mockShadowQuerySelector;
  let originalQuerySelector;

  beforeEach(() => {
    mockPostMessage = vi.fn();
    mockContentWindow = { postMessage: mockPostMessage };
    mockShadowQuerySelector = vi.fn(() => ({
      contentWindow: mockContentWindow,
    }));
    originalQuerySelector = document.querySelector;
    document.querySelector = vi.fn(() => ({
      shadowRoot: {
        querySelector: mockShadowQuerySelector,
      },
    }));
  });

  afterEach(() => {
    document.querySelector = originalQuerySelector;
  });

  describe("getScratchIframeContentWindow", () => {
    it("returns the Scratch iframe contentWindow", () => {
      const result = getScratchIframeContentWindow();
      expect(document.querySelector).toHaveBeenCalledWith("editor-wc");
      expect(result).toBe(mockContentWindow);
    });

    it("returns undefined when the Scratch iframe is not rendered", () => {
      mockShadowQuerySelector.mockReturnValue(null);
      expect(getScratchIframeContentWindow()).toBeUndefined();
    });
  });

  describe("postMessageToScratchIframe", () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = {
        ...originalEnv,
        REACT_APP_SCRATCH_FRAME_URL: "https://scratch-frame.example.com",
      };
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it("calls postMessage on the Scratch iframe with message and ASSETS_URL", () => {
      const message = { type: "scratch-gui-download", filename: "cool.sb3" };
      postMessageToScratchIframe(message);
      expect(mockPostMessage).toHaveBeenCalledTimes(1);
      expect(mockPostMessage).toHaveBeenCalledWith(
        message,
        "https://scratch-frame.example.com",
      );
    });

    it("does nothing when the Scratch iframe is not rendered", () => {
      mockShadowQuerySelector.mockReturnValue(null);
      expect(() =>
        postMessageToScratchIframe({ type: "scratch-gui-get-project" }),
      ).not.toThrow();
    });

    it("uses only the origin when REACT_APP_SCRATCH_FRAME_URL includes a path", () => {
      process.env = {
        ...originalEnv,
        REACT_APP_SCRATCH_FRAME_URL:
          "https://scratch-frame.example.com/branches/main",
      };
      const message = { type: "scratch-gui-download", filename: "cool.sb3" };
      postMessageToScratchIframe(message);
      expect(mockPostMessage).toHaveBeenCalledTimes(1);
      expect(mockPostMessage).toHaveBeenCalledWith(
        message,
        "https://scratch-frame.example.com",
      );
    });
  });

  describe("subscribeToScratchProjectIdentifierUpdates", () => {
    const originalScratchFrameUrl = process.env.REACT_APP_SCRATCH_FRAME_URL;

    beforeEach(() => {
      process.env.REACT_APP_SCRATCH_FRAME_URL =
        "https://scratch-frame.example.com";
    });

    afterEach(() => {
      process.env.REACT_APP_SCRATCH_FRAME_URL = originalScratchFrameUrl;
    });

    it("calls the handler with the updated project id", () => {
      const handler = vi.fn();
      const unsubscribe = subscribeToScratchProjectIdentifierUpdates(handler);

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://scratch-frame.example.com",
          data: {
            type: "scratch-gui-project-id-updated",
            projectId: "project-456",
          },
        }),
      );

      expect(handler).toHaveBeenCalledWith("project-456");
      unsubscribe();
    });

    it("accepts updates when REACT_APP_SCRATCH_FRAME_URL contains a path", () => {
      process.env.REACT_APP_SCRATCH_FRAME_URL =
        "https://scratch-frame.example.com/branches/main";
      const handler = vi.fn();
      const unsubscribe = subscribeToScratchProjectIdentifierUpdates(handler);

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://scratch-frame.example.com",
          data: {
            type: "scratch-gui-project-id-updated",
            projectId: "project-789",
          },
        }),
      );

      expect(handler).toHaveBeenCalledWith("project-789");
      unsubscribe();
    });

    it("ignores unrelated messages", () => {
      const handler = vi.fn();
      const unsubscribe = subscribeToScratchProjectIdentifierUpdates(handler);

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://other.example.com",
          data: {
            type: "scratch-gui-project-id-updated",
            projectId: "project-456",
          },
        }),
      );

      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://scratch-frame.example.com",
          data: {
            type: "scratch-gui-saving-succeeded",
          },
        }),
      );

      expect(handler).not.toHaveBeenCalled();
      unsubscribe();
    });
  });

  describe("getScratchAllowedOrigin", () => {
    const originalEnv = process.env;

    afterEach(() => {
      process.env = originalEnv;
    });

    it("returns origin when REACT_APP_SCRATCH_FRAME_URL contains a path", () => {
      process.env = {
        ...originalEnv,
        REACT_APP_SCRATCH_FRAME_URL:
          "https://scratch-frame.example.com/branches/main",
      };
      expect(getScratchAllowedOrigin()).toBe(
        "https://scratch-frame.example.com",
      );
    });
  });

  describe("shouldRemixScratchProjectOnSave", () => {
    it("returns true for the first save of an educator-owned project", () => {
      expect(
        shouldRemixScratchProjectOnSave({
          user: { profile: { user: "student-id" } },
          identifier: "teacher-project",
          projectOwner: false,
          scratchIframeProjectIdentifier: "teacher-project",
        }),
      ).toBe(true);
    });

    it("returns false after the parent project id has been updated", () => {
      expect(
        shouldRemixScratchProjectOnSave({
          user: { profile: { user: "student-id" } },
          identifier: "student-remix",
          projectOwner: false,
          scratchIframeProjectIdentifier: "teacher-project",
        }),
      ).toBe(false);
    });
  });
});

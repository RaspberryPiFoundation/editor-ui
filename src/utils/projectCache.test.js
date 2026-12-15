import { getProjectCacheRules } from "./projectCache";

describe("getProjectCacheRules", () => {
  afterEach(() => {
    window.history.replaceState({}, "", "/");
  });

  test("uses the cache when not embedded", () => {
    expect(getProjectCacheRules({}).shouldSkipCache).toBe(false);
  });

  test("skips the cache when embedded", () => {
    expect(getProjectCacheRules({ isEmbedded: true }).shouldSkipCache).toBe(
      true,
    );
  });

  test("uses the cache for embedded browser previews", () => {
    expect(
      getProjectCacheRules({ isEmbedded: true, isBrowserPreview: true })
        .shouldSkipCache,
    ).toBe(false);
  });

  test("uses the cache when an embedded editor has browserPreview in the URL", () => {
    window.history.replaceState({}, "", "/?browserPreview=true");

    expect(
      getProjectCacheRules({ embedded: true }).canUseBrowserPreviewCache,
    ).toBe(true);
    expect(getProjectCacheRules({ embedded: true }).shouldSkipCache).toBe(
      false,
    );
  });
});

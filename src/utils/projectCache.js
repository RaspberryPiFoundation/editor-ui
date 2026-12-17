// Embedded editors don't restore local copies, except for browser previews.
export const getProjectCacheRules = ({
  embedded = false,
  isEmbedded = false,
  isBrowserPreview = false,
}) => {
  const browserPreviewFromQuery =
    new URLSearchParams(window.location.search).get("browserPreview") ===
    "true";
  const canUseBrowserPreviewCache =
    isBrowserPreview || (embedded && browserPreviewFromQuery);
  const shouldSkipCache =
    (embedded || isEmbedded) && !canUseBrowserPreviewCache;

  return { canUseBrowserPreviewCache, shouldSkipCache };
};

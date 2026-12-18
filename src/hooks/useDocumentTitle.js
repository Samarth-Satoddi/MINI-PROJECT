import { useEffect } from "react";

const BASE_TITLE = "Local Services Marketplace";

/**
 * Keeps browser document title aligned with the active page.
 */
export function useDocumentTitle(pageTitle) {
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} — ${BASE_TITLE}` : BASE_TITLE;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [pageTitle]);
}

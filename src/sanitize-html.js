import createDOMPurify from "dompurify";

export function createHtmlSanitizer(window) {
  const purifier = createDOMPurify(window);
  return markup =>
    purifier.sanitize(markup, {
      RETURN_DOM_FRAGMENT: true,
      USE_PROFILES: { html: true, svg: true }
    });
}

if (typeof window !== "undefined") {
  window.AKSanitize = createHtmlSanitizer(window);
}

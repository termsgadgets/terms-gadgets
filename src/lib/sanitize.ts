import "server-only";
import sanitizeHtml from "sanitize-html";

/**
 * Allowlist for product descriptions written in the admin rich-text editor
 * (TipTap). Anything else — scripts, styles, event handlers, iframes — is
 * stripped, so the stored HTML is safe to render on the storefront.
 */
export function sanitizeDescription(html: string) {
  const clean = sanitizeHtml(html, {
    allowedTags: ["p", "br", "h2", "h3", "strong", "b", "em", "i", "u", "s", "blockquote", "ul", "ol", "li", "a"],
    // rel/target are set by transformTags below; they must be allowed or they get stripped again.
    allowedAttributes: { a: ["href", "rel", "target"] },
    allowedSchemes: ["https", "http", "mailto"],
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer nofollow", target: "_blank" }),
    },
  });
  // The editor emits "<p></p>" for an empty document.
  return clean.replace(/<p>\s*<\/p>/g, "").trim();
}

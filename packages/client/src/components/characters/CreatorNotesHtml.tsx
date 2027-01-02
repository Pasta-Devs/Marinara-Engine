// Creator notes that hold HTML, shown as the formatted page their author wrote. The card browser and the Library
// share it, so both clean and confine someone else's markup in the same way.
import { useId, useMemo } from "react";
import { decodeEncodedChatHtmlTags, extractChatStyleBlocks, sanitizeChatHtml } from "../../lib/chat-html";
import { scopeChatMessageCss } from "../../lib/chat-message-css";
import { protectMarkdownCode } from "../../lib/markdown-code";
import { handleRemoteImageClick, useRemoteImagePolicy } from "../../lib/remote-image-policy";
import { cn } from "../../lib/utils";

/**
 * Use it for notes that `containsChatHtml` finds HTML in. `className` is the look of the box. The notes' own CSS can
 * restyle that box (a rule for `body` lands on it), so a limit that must hold belongs on an element around it.
 */
export function CreatorNotesHtml({ content, className }: { content: string; className: string }) {
  const id = useId();
  const scopeClass = `mari-bot-notes-${id.replace(/[^a-zA-Z0-9_-]/g, "") || "content"}`;
  const remoteImages = useRemoteImagePolicy();
  const renderedHtml = useMemo(() => {
    const code = protectMarkdownCode(content);
    const { html, css } = extractChatStyleBlocks(decodeEncodedChatHtmlTags(code.text));
    const clean = sanitizeChatHtml(code.restoreHtml(html), { allowStyle: true, allowLinks: false, remoteImages });
    const scopedCss = scopeChatMessageCss(css, `.${scopeClass}`, { remoteUrls: remoteImages.loadAll });
    return scopedCss ? `<style>${scopedCss}</style>${clean}` : clean;
  }, [content, remoteImages, scopeClass]);

  return (
    <div
      data-bot-browser-rich-text
      // Paint containment also holds the card's absolutely placed elements, and !important beats its own CSS.
      className={cn("relative !overflow-x-hidden whitespace-pre-wrap !contain-paint", className, scopeClass)}
      onClick={handleRemoteImageClick}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
}

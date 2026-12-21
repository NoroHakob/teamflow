"use client";

import { memo } from "react";
import { renderToReactElement } from "@tiptap/static-renderer/pm/react";

import {
  richTextClassName,
  richTextExtensions,
} from "@/lib/rich-text-extensions";
import { parseRichText } from "@/lib/schemas/rich-text";
import { cn } from "@/lib/utils";

/**
 * A message's content as React elements, never as an HTML string. Anything that
 * isn't a valid document, such as messages from before the rich text editor,
 * is shown as the plain text it is.
 */
export const MessageContent = memo(function MessageContent({
  content,
}: {
  content: string;
}) {
  const parsed = parseRichText(content);

  return (
    <div className={cn(richTextClassName, "whitespace-pre-wrap")}>
      {parsed.success
        ? renderToReactElement({
            content: parsed.doc,
            extensions: richTextExtensions,
          })
        : content}
    </div>
  );
});

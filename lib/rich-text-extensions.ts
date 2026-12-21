import type { Extensions } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";

// What messages can contain, shared by the composer and the message renderer:
// doc, paragraph, text, hardBreak, bulletList, orderedList, listItem and the
// marks bold, italic, strike, code. The server enforces the same set in
// lib/schemas/rich-text.ts; change both together.
export const richTextExtensions: Extensions = [
  StarterKit.configure({
    blockquote: false,
    codeBlock: false,
    heading: false,
    horizontalRule: false,
    link: false,
    underline: false,
    dropcursor: false,
    gapcursor: false,
    // Would add an empty paragraph after every list.
    trailingNode: false,
  }),
];

/** Looks shared by the composer and sent messages (Tailwind resets lists). */
export const richTextClassName =
  "text-sm leading-relaxed break-words [&_p]:min-h-[1lh] [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-0.5 [&_li]:marker:text-muted-foreground [&_code]:rounded [&_code]:border [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]";

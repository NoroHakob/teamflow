import { z } from "zod";

// The only rich text a message may contain, as TipTap/ProseMirror JSON. Keep in
// step with lib/rich-text-extensions.ts, which defines the same set for the
// editor and the renderer. Free of TipTap imports, so the API stays light.

export type MarkType = "bold" | "italic" | "strike" | "code";
type MarkNode = { type: MarkType };
type InlineNode =
  | { type: "text"; text: string; marks?: MarkNode[] }
  | { type: "hardBreak"; marks?: MarkNode[] };
type ParagraphNode = { type: "paragraph"; content?: InlineNode[] };
type ListItemNode = {
  type: "listItem";
  content: [ParagraphNode, ...BlockNode[]];
};
type BlockNode =
  | ParagraphNode
  | { type: "bulletList"; content: ListItemNode[] }
  | {
      type: "orderedList";
      attrs?: { start?: number; type?: "1" | "a" | "A" | "i" | "I" | null };
      content: ListItemNode[];
    };
export type RichTextDoc = { type: "doc"; content: BlockNode[] };

/** Size limit of the serialized document, in UTF-8 bytes. */
export const RICH_TEXT_MAX_BYTES = 20 * 1024;

const MAX_LIST_LEVELS = 8;
// doc + (list + listItem) per level + paragraph + text
const MAX_NODE_DEPTH = 1 + MAX_LIST_LEVELS * 2 + 2;

// Strict objects: unknown keys and attributes are rejected, not stripped.
const marksSchema = z
  .array(z.strictObject({ type: z.enum(["bold", "italic", "strike", "code"]) }))
  .refine((marks) => new Set(marks.map(({ type }) => type)).size === marks.length)
  // The editor's code mark excludes every other mark.
  .refine(
    (marks) => marks.length < 2 || marks.every(({ type }) => type !== "code"),
  );

const inlineSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("text"),
    text: z.string().min(1),
    marks: marksSchema.optional(),
  }),
  z.strictObject({
    type: z.literal("hardBreak"),
    marks: marksSchema.optional(),
  }),
]);

const paragraphSchema = z.strictObject({
  type: z.literal("paragraph"),
  content: z.array(inlineSchema).optional(),
});

// Lists and list items contain each other; the annotation ends the type cycle.
const listItemsSchema = z
  .array(z.lazy((): z.ZodType<ListItemNode> => listItemSchema))
  .min(1);

// Discriminated, so each block is only checked against its own type.
const blockSchema = z.discriminatedUnion("type", [
  paragraphSchema,
  z.strictObject({ type: z.literal("bulletList"), content: listItemsSchema }),
  z.strictObject({
    type: z.literal("orderedList"),
    attrs: z
      .strictObject({
        start: z.int().min(0).optional(),
        type: z.enum(["1", "a", "A", "i", "I"]).nullable().optional(),
      })
      .optional(),
    content: listItemsSchema,
  }),
]);

const listItemSchema = z.strictObject({
  type: z.literal("listItem"),
  content: z.tuple([paragraphSchema], blockSchema),
});

const docSchema = z.strictObject({
  type: z.literal("doc"),
  content: z.array(blockSchema).min(1),
});

function isDeeperThan(node: unknown, limit: number): boolean {
  if (limit === 0) return true;
  if (typeof node !== "object" || node === null || !("content" in node)) {
    return false;
  }
  return (
    Array.isArray(node.content) &&
    node.content.some((child) => isDeeperThan(child, limit - 1))
  );
}

type ParseResult =
  | { success: true; doc: RichTextDoc }
  | { success: false; error: string };

/** Parses and strictly validates a serialized document. */
export function parseRichText(json: string): ParseResult {
  if (new TextEncoder().encode(json).length > RICH_TEXT_MAX_BYTES) {
    return {
      success: false,
      error: "Message is too large. Shorten it or remove some formatting.",
    };
  }

  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return { success: false, error: "Message format is invalid." };
  }

  // Before the schema, which recurses into nested lists.
  if (isDeeperThan(value, MAX_NODE_DEPTH)) {
    return {
      success: false,
      error: `Lists can be nested at most ${MAX_LIST_LEVELS} levels deep.`,
    };
  }

  const parsed = docSchema.safeParse(value);
  return parsed.success
    ? { success: true, doc: parsed.data }
    : { success: false, error: "Message contains unsupported content." };
}

/**
 * Stored message content as a document, to edit it. Messages from before the
 * rich text editor are plain text: each line becomes a paragraph.
 */
export function toRichTextDoc(content: string): RichTextDoc {
  const parsed = parseRichText(content);
  if (parsed.success) return parsed.doc;
  return {
    type: "doc",
    content: content.split(/\r?\n/).map((line) => ({
      type: "paragraph",
      ...(line !== "" && { content: [{ type: "text", text: line }] }),
    })),
  };
}

function nodeText(node: BlockNode | ListItemNode | InlineNode): string {
  switch (node.type) {
    case "text":
      return node.text;
    case "hardBreak":
      return "\n";
    case "paragraph":
      return (node.content ?? []).map(nodeText).join("");
    default:
      return node.content.map(nodeText).join("\n");
  }
}

/** The document's text without formatting; blocks are separated by newlines. */
export function richTextToPlainText(doc: RichTextDoc) {
  return doc.content.map(nodeText).join("\n");
}

/** Drops blank paragraphs from the start and end of the document. */
export function trimRichText(doc: RichTextDoc): RichTextDoc {
  const isFilled = (node: BlockNode) =>
    node.type !== "paragraph" || nodeText(node).trim() !== "";
  const first = doc.content.findIndex(isFilled);
  const last = doc.content.findLastIndex(isFilled);
  return { type: "doc", content: doc.content.slice(first, last + 1) };
}

"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  Bold,
  Code,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Strikethrough,
  Undo2,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

// Shortcuts are TipTap's defaults for these extensions.
type ToolbarItem = {
  label: string;
  icon: LucideIcon;
  /** Keys after Ctrl (⌘ on Apple devices). */
  keys: string[];
  run: (editor: Editor) => void;
};

const MARKS = [
  {
    name: "bold",
    label: "Bold",
    icon: Bold,
    keys: ["B"],
    run: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    name: "italic",
    label: "Italic",
    icon: Italic,
    keys: ["I"],
    run: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    name: "strike",
    label: "Strikethrough",
    icon: Strikethrough,
    keys: ["Shift", "S"],
    run: (editor) => editor.chain().focus().toggleStrike().run(),
  },
  {
    name: "code",
    label: "Inline code",
    icon: Code,
    keys: ["E"],
    run: (editor) => editor.chain().focus().toggleCode().run(),
  },
] as const satisfies (ToolbarItem & { name: string })[];

const LISTS = [
  {
    name: "bulletList",
    label: "Bullet list",
    icon: List,
    keys: ["Shift", "8"],
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    name: "orderedList",
    label: "Ordered list",
    icon: ListOrdered,
    keys: ["Shift", "7"],
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
] as const satisfies (ToolbarItem & { name: string })[];

const HISTORY = [
  {
    name: "undo",
    label: "Undo",
    icon: Undo2,
    keys: ["Z"],
    run: (editor) => editor.chain().focus().undo().run(),
  },
  {
    name: "redo",
    label: "Redo",
    icon: Redo2,
    keys: ["Shift", "Z"],
    run: (editor) => editor.chain().focus().redo().run(),
  },
] as const satisfies (ToolbarItem & { name: string })[];

// Only rendered inside an open tooltip, so never on the server.
function Shortcut({ keys }: { keys: string[] }) {
  const isApple = /Mac|iPhone|iPad/.test(navigator.userAgent);
  return (
    <span className="opacity-70">
      {[isApple ? "⌘" : "Ctrl", ...keys].join("+")}
    </span>
  );
}

function ToolbarTooltip({
  item,
  children,
}: {
  item: ToolbarItem;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>
        {item.label} <Shortcut keys={item.keys} />
      </TooltipContent>
    </Tooltip>
  );
}

export function ComposerToolbar({
  editor,
  disabled,
}: {
  /** Null until the editor is created in the browser. */
  editor: Editor | null;
  disabled: boolean;
}) {
  // Re-renders only when one of these values changes, not on every keystroke.
  const state = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor && {
        bold: editor.isActive("bold"),
        italic: editor.isActive("italic"),
        strike: editor.isActive("strike"),
        code: editor.isActive("code"),
        bulletList: editor.isActive("bulletList"),
        orderedList: editor.isActive("orderedList"),
        undo: editor.can().undo(),
        redo: editor.can().redo(),
      },
  });

  const toggle = (item: (typeof MARKS)[number] | (typeof LISTS)[number]) => (
    <ToolbarTooltip key={item.name} item={item}>
      <Toggle
        size="sm"
        aria-label={item.label}
        pressed={state?.[item.name] ?? false}
        onPressedChange={() => editor && item.run(editor)}
        disabled={disabled || !editor}
        className="text-muted-foreground aria-pressed:text-foreground"
      >
        <item.icon aria-hidden />
      </Toggle>
    </ToolbarTooltip>
  );

  const divider = (
    <Separator orientation="vertical" className="mx-1 my-1.5 h-auto" />
  );

  return (
    <div
      role="group"
      aria-label="Formatting"
      className="flex flex-wrap items-stretch gap-0.5 border-b p-1"
    >
      {MARKS.map(toggle)}
      {divider}
      {LISTS.map(toggle)}
      {divider}
      {HISTORY.map((item) => (
        <ToolbarTooltip key={item.name} item={item}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={item.label}
            onClick={() => editor && item.run(editor)}
            disabled={disabled || !state?.[item.name]}
            className="text-muted-foreground"
          >
            <item.icon aria-hidden />
          </Button>
        </ToolbarTooltip>
      ))}
    </div>
  );
}

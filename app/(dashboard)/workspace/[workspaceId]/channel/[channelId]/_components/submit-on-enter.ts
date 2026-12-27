import type { EditorView } from "@tiptap/pm/view";

// The Enter rules shared by the composer and the message editor.

function isInListItem({ state }: EditorView) {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "listItem") return true;
  }
  return false;
}

/**
 * A TipTap handleKeyDown that submits the form around the editor on Enter. It
 * runs before TipTap's own key bindings; returning false leaves the key to them.
 */
export function submitOnEnter(view: EditorView, event: KeyboardEvent) {
  // Enter that confirms an IME composition (e.g. Japanese input) must not send.
  if (event.key !== "Enter" || event.isComposing) return false;

  // Mod+Enter always sends. Otherwise Shift+Enter is a line break, and Enter in
  // a list adds an item (or leaves the list from an empty one).
  const isMod = event.ctrlKey || event.metaKey;
  if (!isMod && (event.shiftKey || isInListItem(view))) return false;

  view.dom.closest("form")?.requestSubmit();
  return true;
}

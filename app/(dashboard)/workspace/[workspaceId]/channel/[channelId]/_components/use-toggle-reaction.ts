import { ORPCError } from "@orpc/client";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { orpc } from "@/lib/orpc";
import type { MessageReaction } from "@/lib/schemas/dto";
import { toggleReactionSchema } from "@/lib/schemas/reaction";

import {
  cancelMessageFetches,
  findMessage,
  getMessagePages,
  messageKeys,
  setMessagePages,
  wasNotSaved,
  withMessageUpdated,
  withReactionToggled,
} from "./message-cache";

/** What a toggle changed in one of the caches that hold the message. */
type Snapshot = {
  queryKey: QueryKey;
  /** The reactions before this toggle, and as shown while it's being saved. */
  previous: MessageReaction[];
  optimistic: MessageReaction[];
};

type ToggleInput = { messageId: string; emoji: string };

function isReactedByMe(reactions: MessageReaction[], emoji: string) {
  return reactions.some((r) => r.emoji === emoji && r.reactedByMe);
}

/**
 * The emojis of the message's other toggles that are shown but not saved yet.
 * They run one at a time, so these all reach the server after `current`.
 */
function laterToggles(queryClient: QueryClient, current: ToggleInput) {
  return (
    queryClient
      .getMutationCache()
      .findAll({
        mutationKey: orpc.message.toggleReaction.mutationKey(),
        status: "pending",
      })
      // The context is set once onMutate has changed the caches.
      .filter(({ state }) => state.context !== undefined)
      .map(({ state }) => state.variables as ToggleInput)
      .filter(
        (input) => input !== current && input.messageId === current.messageId,
      )
      .map(({ emoji }) => emoji)
  );
}

/**
 * Adds or removes the user's reactions to a message. `threadId` is the
 * top-level message when the message is shown in its thread's panel.
 */
export function useToggleReaction(
  channelId: string,
  messageId: string,
  threadId?: string,
) {
  const queryClient = useQueryClient();
  const queryKeys = messageKeys(channelId, messageId, threadId);

  const toggleReaction = useMutation(
    orpc.message.toggleReaction.mutationOptions({
      // One at a time per message, in the order clicked. Each still shows at
      // once: onMutate runs before a queued mutation waits for its turn.
      scope: { id: `message.toggleReaction:${messageId}` },
      onMutate: async ({ emoji }): Promise<Snapshot[]> => {
        const holdsMessage = (queryKey: QueryKey) =>
          findMessage(getMessagePages(queryClient, queryKey), messageId) !==
          undefined;
        // A fetch landing after this would overwrite the optimistic reactions.
        await cancelMessageFetches(queryClient, queryKeys.filter(holdsMessage));

        return queryKeys.flatMap((queryKey) => {
          const previous = findMessage(
            getMessagePages(queryClient, queryKey),
            messageId,
          )?.reactions;
          if (!previous) return [];
          setMessagePages(queryClient, queryKey, (data) =>
            withMessageUpdated(data, messageId, (message) => ({
              ...message,
              reactions: withReactionToggled(message.reactions, emoji),
            })),
          );
          // Read back: structural sharing may store a different object, and
          // onError compares with exactly what the cache holds.
          const optimistic =
            findMessage(getMessagePages(queryClient, queryKey), messageId)
              ?.reactions ?? previous;
          return [{ queryKey, previous, optimistic }];
        });
      },
      onSuccess: ({ reactions }, input) => {
        // Only this message changes: no refetch of the loaded pages. Clicks
        // the server hasn't seen yet are kept on top of its answer.
        const shown = laterToggles(queryClient, input).reduce(
          withReactionToggled,
          reactions,
        );
        for (const queryKey of queryKeys) {
          setMessagePages(queryClient, queryKey, (data) =>
            withMessageUpdated(data, messageId, (message) => ({
              ...message,
              reactions: shown,
            })),
          );
        }
      },
      onError: (error, input, snapshots) => {
        const { emoji } = input;
        const repeats = laterToggles(queryClient, input).filter(
          (later) => later === emoji,
        ).length;

        function rolledBack(
          current: MessageReaction[],
          { previous, optimistic }: Snapshot,
        ) {
          if (current === optimistic) return previous;
          // Something else changed since, so undo only this toggle, unless a
          // refetch has already brought the server's version without it.
          const expected =
            isReactedByMe(optimistic, emoji) !== (repeats % 2 === 1);
          return isReactedByMe(current, emoji) === expected
            ? withReactionToggled(current, emoji)
            : current;
        }

        for (const snapshot of snapshots ?? []) {
          setMessagePages(queryClient, snapshot.queryKey, (data) =>
            withMessageUpdated(data, messageId, (message) => ({
              ...message,
              reactions: rolledBack(message.reactions, snapshot),
            })),
          );
          // It may have been saved after all, e.g. if only the response was
          // lost. Reload when the list is next used, not all its pages now.
          if (!wasNotSaved(error)) {
            void queryClient.invalidateQueries({
              queryKey: snapshot.queryKey,
              refetchType: "none",
            });
          }
        }

        // ORPCError messages are written for users; anything else gets a
        // generic message.
        toast.error(
          error instanceof ORPCError
            ? error.message
            : "Something went wrong. Please try again.",
        );
      },
    }),
  );

  return (emoji: string) => {
    // A stored reaction's emoji may no longer be on the list.
    const parsed = toggleReactionSchema.safeParse({ messageId, emoji });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid reaction.");
      return;
    }
    toggleReaction.mutate(parsed.data);
  };
}

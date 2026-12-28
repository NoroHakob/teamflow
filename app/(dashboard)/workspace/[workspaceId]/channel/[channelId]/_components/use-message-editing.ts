import { useState } from "react";
import { ORPCError } from "@orpc/client";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { orpc } from "@/lib/orpc";
import type { ChatMessage } from "@/lib/schemas/dto";

import {
  cancelMessageFetches,
  findMessage,
  getMessagePages,
  messageListKey,
  setMessagePages,
  threadKey,
  wasNotSaved,
  withMessageUpdated,
} from "./message-cache";

type EditContext = {
  /** The message before this edit, and as shown while it's being saved. */
  previous: ChatMessage;
  optimistic: ChatMessage;
};

/**
 * Which message of the list is being edited (one at most), and saving it.
 * `threadId` is the top-level message when the list is in its thread's panel.
 */
export function useMessageEditing(channelId: string, threadId?: string) {
  const queryClient = useQueryClient();

  // A top-level message can be on screen twice, in the channel and as its
  // thread's parent, so both caches get every edit. The cache helpers skip the
  // one that doesn't have the message.
  function keysFor(messageId: string) {
    return [messageListKey(channelId), threadKey(threadId ?? messageId)];
  }

  const [editing, setEditing] = useState<{
    messageId: string;
    /** False when a failed save reopened it: don't take focus from elsewhere. */
    autoFocus: boolean;
  } | null>(null);
  // Content that failed to save, by message id, to continue from. Kept here
  // because another message may be in edit mode when the save fails.
  const [failedDrafts, setFailedDrafts] = useState<Record<string, string>>({});

  function forgetDraft(messageId: string) {
    setFailedDrafts((drafts) =>
      Object.fromEntries(
        Object.entries(drafts).filter(([id]) => id !== messageId),
      ),
    );
  }

  const updateMessage = useMutation(
    orpc.message.update.mutationOptions({
      onMutate: async ({
        messageId,
        content,
      }): Promise<EditContext | undefined> => {
        const queryKeys = keysFor(messageId);
        // A fetch landing after this would overwrite the optimistic content.
        await cancelMessageFetches(queryClient, queryKeys);
        const previous = queryKeys
          .map((key) =>
            findMessage(getMessagePages(queryClient, key), messageId),
          )
          .find((message) => message !== undefined);
        if (!previous) return undefined;

        const optimistic = { ...previous, content, editedAt: new Date() };
        for (const queryKey of queryKeys) {
          setMessagePages(queryClient, queryKey, (data) =>
            withMessageUpdated(data, messageId, (current) => ({
              ...current,
              content,
              editedAt: optimistic.editedAt,
            })),
          );
        }
        return { previous, optimistic };
      },
      onSuccess: (message) => {
        // Only this message changes: no refetch of the loaded pages.
        // The count stays: it may include a reply that is still being sent.
        for (const queryKey of keysFor(message.id)) {
          setMessagePages(queryClient, queryKey, (data) =>
            withMessageUpdated(data, message.id, ({ replyCount }) => ({
              ...message,
              replyCount,
            })),
          );
        }
      },
      onError: (error, { messageId, content }, context) => {
        const queryKeys = keysFor(messageId);
        if (context) {
          const { previous, optimistic } = context;
          for (const queryKey of queryKeys) {
            setMessagePages(queryClient, queryKey, (data) =>
              withMessageUpdated(data, messageId, (current) =>
                // Unless a refetch has already brought the server's version.
                current.editedAt?.getTime() === optimistic.editedAt?.getTime()
                  ? {
                      ...current,
                      content: previous.content,
                      editedAt: previous.editedAt,
                    }
                  : current,
              ),
            );
          }
        }

        setFailedDrafts((drafts) => ({ ...drafts, [messageId]: content }));
        // Back to edit mode, unless they are editing another message by now.
        setEditing((current) => current ?? { messageId, autoFocus: false });

        if (!wasNotSaved(error)) {
          for (const queryKey of queryKeys) {
            void queryClient.invalidateQueries({ queryKey });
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

  // Not editable again until saved, so two edits of a message can't overlap.
  const savingIds = useMutationState({
    filters: {
      mutationKey: orpc.message.update.mutationKey(),
      status: "pending",
    },
    select: ({ state }) =>
      (state.variables as { messageId: string } | undefined)?.messageId,
  });

  return {
    editing,
    failedDrafts,
    isSaving: (messageId: string) => savingIds.includes(messageId),
    start: (messageId: string) => setEditing({ messageId, autoFocus: true }),
    cancel: (messageId: string) => {
      forgetDraft(messageId);
      setEditing(null);
    },
    save: (messageId: string, content: string) => {
      forgetDraft(messageId);
      setEditing(null);
      updateMessage.mutate({ messageId, content });
    },
  };
}

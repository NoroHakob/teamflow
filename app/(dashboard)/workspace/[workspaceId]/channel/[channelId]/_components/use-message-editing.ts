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
  findMessage,
  messageListKey,
  wasNotSaved,
  withMessageUpdated,
} from "./message-cache";

type EditContext = {
  /** The message before this edit, and as shown while it's being saved. */
  previous: ChatMessage;
  optimistic: ChatMessage;
};

/** Which message of the channel is being edited (one at most), and saving it. */
export function useMessageEditing(channelId: string) {
  const queryClient = useQueryClient();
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
        const queryKey = messageListKey(channelId);
        // A fetch landing after this would overwrite the optimistic content.
        await queryClient.cancelQueries({ queryKey });
        const previous = findMessage(
          queryClient.getQueryData(queryKey),
          messageId,
        );
        if (!previous) return undefined;

        const optimistic = { ...previous, content, editedAt: new Date() };
        queryClient.setQueryData(queryKey, (data) =>
          withMessageUpdated(data, optimistic),
        );
        return { previous, optimistic };
      },
      onSuccess: (message) => {
        // Only this message changes: no refetch of the loaded pages.
        queryClient.setQueryData(messageListKey(channelId), (data) =>
          withMessageUpdated(data, message),
        );
      },
      onError: (error, { messageId, content }, context) => {
        const queryKey = messageListKey(channelId);
        if (context) {
          const { previous, optimistic } = context;
          queryClient.setQueryData(queryKey, (data) => {
            // Unless a refetch has already brought the server's version.
            const current = findMessage(data, messageId);
            return current?.editedAt?.getTime() ===
              optimistic.editedAt?.getTime()
              ? withMessageUpdated(data, previous)
              : data;
          });
        }

        setFailedDrafts((drafts) => ({ ...drafts, [messageId]: content }));
        // Back to edit mode, unless they are editing another message by now.
        setEditing((current) => current ?? { messageId, autoFocus: false });

        if (!wasNotSaved(error)) {
          void queryClient.invalidateQueries({ queryKey });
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

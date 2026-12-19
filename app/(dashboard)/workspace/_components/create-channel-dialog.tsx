"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { orpc } from "@/lib/orpc";
import { channelPath } from "@/lib/routes";
import {
  createChannelSchema,
  toChannelName,
  type CreateChannelInput,
} from "@/lib/schemas/channel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function CreateChannelDialog({ workspaceId }: { workspaceId: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();

  const form = useForm<CreateChannelInput>({
    resolver: zodResolver(createChannelSchema),
    defaultValues: { name: "" },
  });

  const createChannel = useMutation(
    orpc.channel.create.mutationOptions({
      onSuccess: async ({ id, name }) => {
        // Refetch the sidebar's channel list (every workspace's key starts
        // with this one). Awaited, so the dialog stays pending and the new
        // channel is listed by the time we navigate to it. A failed refetch
        // doesn't throw; the channel exists either way.
        await queryClient.invalidateQueries({
          queryKey: orpc.channel.list.key(),
        });
        toast.success(`#${name} created`);
        setOpen(false);
        form.reset();
        // The channel page fetches its own data on the server, so no
        // router.refresh() is needed.
        router.push(channelPath(workspaceId, id));
      },
      onError: (error) => {
        // ORPCError messages are written for users (e.g. the CONFLICT for a
        // taken name); anything else gets a generic message.
        toast.error(
          error instanceof ORPCError
            ? error.message
            : "Something went wrong. Please try again.",
        );
      },
    }),
  );

  function onSubmit(values: CreateChannelInput) {
    createChannel.mutate(values);
  }

  function handleOpenChange(next: boolean) {
    // Stay open until the request settles, so an error keeps the typed name.
    if (createChannel.isPending) return;
    setOpen(next);
    // Start fresh next time instead of showing stale input/errors.
    if (!next) form.reset();
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Create channel"
              className="text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Plus className="size-4" />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent side="right">Create channel</TooltipContent>
      </Tooltip>

      <DialogContent className="sm:max-w-md">
        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6">
          <DialogHeader>
            <DialogTitle>Create Channel</DialogTitle>
            <DialogDescription>
              Channels are where your team talks about a topic
            </DialogDescription>
          </DialogHeader>

          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => {
              const preview = toChannelName(field.value);

              return (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="channel-name">Name</FieldLabel>
                  <Input
                    {...field}
                    id="channel-name"
                    placeholder="My Channel"
                    autoComplete="off"
                    aria-invalid={fieldState.invalid}
                  />
                  {/* An invalid name won't be created, so the error replaces the preview. */}
                  {fieldState.invalid ? (
                    <FieldError errors={[fieldState.error]} />
                  ) : (
                    preview && (
                      <FieldDescription className="break-words">
                        Will be created as{" "}
                        <span className="font-medium text-foreground">
                          #{preview}
                        </span>
                      </FieldDescription>
                    )
                  )}
                </Field>
              );
            }}
          />

          <DialogFooter>
            <Button type="submit" disabled={createChannel.isPending}>
              {createChannel.isPending && (
                <Loader2 aria-hidden className="animate-spin" />
              )}
              Create Channel
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

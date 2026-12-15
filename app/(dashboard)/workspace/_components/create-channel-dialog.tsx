"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { toast } from "sonner";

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

export function CreateChannelDialog() {
  const [open, setOpen] = useState(false);

  const form = useForm<CreateChannelInput>({
    resolver: zodResolver(createChannelSchema),
    defaultValues: { name: "" },
  });

  function handleOpenChange(next: boolean) {
    setOpen(next);
    // Start fresh next time instead of showing stale input/errors.
    if (!next) form.reset();
  }

  function onSubmit() {
    // TODO: call oRPC channel.create with the validated values after Prisma.
    toast("Channel creation is coming soon");
    handleOpenChange(false);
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
            <Button type="submit">Create Channel</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

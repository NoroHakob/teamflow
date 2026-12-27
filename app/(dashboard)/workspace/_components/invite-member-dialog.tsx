"use client";

import { useState } from "react";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { orpc } from "@/lib/orpc";
import { inviteMemberSchema, type InviteMemberInput } from "@/lib/schemas/member";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function InviteMemberDialog() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const form = useForm<InviteMemberInput>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: { name: "", email: "" },
  });

  const inviteMember = useMutation(
    orpc.member.invite.mutationOptions({
      onSuccess: async ({ name }) => {
        // Every workspace's key starts with this one. Awaited, so the dialog
        // stays pending until the list is refetched. A failed refetch doesn't
        // throw; the person was added either way.
        await queryClient.invalidateQueries({
          queryKey: orpc.member.list.key(),
        });
        toast.success(`${name} added to the workspace`);
        setOpen(false);
        form.reset();
      },
      onError: (error) => {
        // ORPCError messages are written for users (e.g. the CONFLICT for an
        // existing member); anything else gets a generic message.
        toast.error(
          error instanceof ORPCError
            ? error.message
            : "Something went wrong. Please try again.",
        );
      },
    }),
  );

  function onSubmit(values: InviteMemberInput) {
    inviteMember.mutate(values);
  }

  function handleOpenChange(next: boolean) {
    // Stay open until the request settles, so an error keeps the typed values.
    if (inviteMember.isPending) return;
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
              aria-label="Invite member"
              className="text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <UserPlus className="size-4" />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent side="right">Invite member</TooltipContent>
      </Tooltip>

      <DialogContent className="sm:max-w-md">
        {/* noValidate: show our inline errors, not the browser's email popup. */}
        <form
          noValidate
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid gap-6"
        >
          <DialogHeader>
            <DialogTitle>Invite Member</DialogTitle>
            <DialogDescription>
              They can sign in with this email to join the workspace.
            </DialogDescription>
          </DialogHeader>

          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="member-name">Name</FieldLabel>
                <Input
                  {...field}
                  id="member-name"
                  placeholder="Jane Doe"
                  autoComplete="off"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="member-email">Email</FieldLabel>
                <Input
                  {...field}
                  id="member-email"
                  type="email"
                  placeholder="jane@example.com"
                  autoComplete="off"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          <DialogFooter>
            <Button type="submit" disabled={inviteMember.isPending}>
              {inviteMember.isPending && (
                <Loader2 aria-hidden className="animate-spin" />
              )}
              Invite Member
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useState } from "react";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { orpc } from "@/lib/orpc";
import {
  createWorkspaceSchema,
  type CreateWorkspaceInput,
} from "@/lib/schemas/workspace";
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

export function CreateWorkspaceDialog() {
  const [open, setOpen] = useState(false);

  const form = useForm<CreateWorkspaceInput>({
    resolver: zodResolver(createWorkspaceSchema),
    defaultValues: { name: "" },
  });

  const createWorkspace = useMutation(
    orpc.workspace.create.mutationOptions({
      onSuccess: ({ id, name }) => {
        toast.success(`Workspace "${name}" created`);
        setOpen(false);
        form.reset();
        // Switch into the new workspace: same URL as <LoginLink orgCode>. Needs a
        // full page load, not router.push(): this is a route handler that
        // redirects to Kinde's domain, not a Next.js page.
        const params = new URLSearchParams({ org_code: id });
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/api/auth/login?${params}`);
      },
      onError: (error) => {
        // ORPCError messages are written for users; anything else (network,
        // unexpected response) gets a generic message.
        toast.error(
          error instanceof ORPCError
            ? error.message
            : "Something went wrong. Please try again.",
        );
      },
    }),
  );

  function onSubmit(values: CreateWorkspaceInput) {
    createWorkspace.mutate(values);
  }

  function handleOpenChange(next: boolean) {
    // Stay open until the request settles, so an error keeps the typed name.
    if (createWorkspace.isPending) return;
    setOpen(next);
    // Start fresh next time instead of showing stale input/errors.
    if (!next) form.reset();
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <button
              type="button"
              aria-label="Create workspace"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-muted-foreground/40 text-muted-foreground transition-colors hover:border-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <Plus className="size-5" />
            </button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent side="right">Create workspace</TooltipContent>
      </Tooltip>

      <DialogContent className="sm:max-w-md">
        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6">
          <DialogHeader>
            <DialogTitle>Create Workspace</DialogTitle>
            <DialogDescription>
              Create a new workspace to get started
            </DialogDescription>
          </DialogHeader>

          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="workspace-name">Name</FieldLabel>
                <Input
                  {...field}
                  id="workspace-name"
                  placeholder="My Workspace"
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
            <Button type="submit" disabled={createWorkspace.isPending}>
              {createWorkspace.isPending && (
                <Loader2 aria-hidden className="animate-spin" />
              )}
              Create Workspace
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { ORPCError } from "@orpc/server";

import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { createChannelSchema } from "@/lib/schemas/channel";

import { authed } from "./base";
import { securedRead, securedWrite } from "./middlewares/arcjet";
import { requireWorkspace } from "./middlewares/workspace";

export type ChannelSummary = { id: string; name: string };

export type ChannelList = {
  /** The session's current workspace (Kinde org code) these channels belong to. */
  workspaceId: string;
  channels: ChannelSummary[];
};

/** Created on first visit so every workspace has at least one channel. */
const DEFAULT_CHANNEL_NAME = "general";

const channelSummary = { id: true, name: true } as const;

// Only the Prisma error code is logged: messages and meta can hold user input
// or connection details.
function logDatabaseError(procedure: string, error: unknown) {
  let code = "unknown";
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    code = error.code;
  } else if (error instanceof Prisma.PrismaClientInitializationError) {
    code = error.errorCode ?? "initialization";
  }
  console.error(`[${procedure}] database error, code: ${code}`);
}

function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function findChannels(workspaceId: string) {
  return db.channel.findMany({
    where: { workspaceId },
    // id breaks ties between channels created in the same millisecond.
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: channelSummary,
  });
}

export const listChannels = authed
  .use(securedRead)
  .use(requireWorkspace)
  .handler(async ({ context }): Promise<ChannelList> => {
    const { workspaceId } = context;

    try {
      let channels = await findChannels(workspaceId);

      if (channels.length === 0) {
        // ON CONFLICT DO NOTHING: when two requests race here, the unique
        // (workspaceId, name) index lets exactly one insert win, without errors.
        await db.channel.createMany({
          data: {
            name: DEFAULT_CHANNEL_NAME,
            workspaceId,
            createdById: context.user.id,
          },
          skipDuplicates: true,
        });
        channels = await findChannels(workspaceId);
      }

      return { workspaceId, channels };
    } catch (error) {
      logDatabaseError("channel.list", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not load channels. Please try again later.",
      });
    }
  });

export const createChannel = authed
  .use(securedWrite)
  .use(requireWorkspace)
  .input(createChannelSchema)
  .handler(async ({ input, context }): Promise<ChannelSummary> => {
    try {
      return await db.channel.create({
        data: {
          name: input.name,
          workspaceId: context.workspaceId,
          createdById: context.user.id,
        },
        select: channelSummary,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ORPCError("CONFLICT", {
          message: "A channel with this name already exists.",
        });
      }
      logDatabaseError("channel.create", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not create the channel. Please try again later.",
      });
    }
  });

export const channelRouter = {
  list: listChannels,
  create: createChannel,
};

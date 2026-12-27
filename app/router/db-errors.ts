import { Prisma } from "@/generated/prisma/client";

// Only the Prisma error code is logged: messages and meta can hold user input
// (channel names, message content) or connection details.
export function logDatabaseError(procedure: string, error: unknown) {
  let code = "unknown";
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    code = error.code;
  } else if (error instanceof Prisma.PrismaClientInitializationError) {
    code = error.errorCode ?? "initialization";
  }
  console.error(`[${procedure}] database error, code: ${code}`);
}

function hasPrismaCode(error: unknown, code: string) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

/** P2002: a unique constraint rejected the write. */
export function isUniqueViolation(error: unknown) {
  return hasPrismaCode(error, "P2002");
}

/** P2003: a foreign key rejected the write, e.g. its parent row was deleted. */
export function isForeignKeyViolation(error: unknown) {
  return hasPrismaCode(error, "P2003");
}

/** P2025: the row to update doesn't exist (any more). */
export function isRecordNotFound(error: unknown) {
  return hasPrismaCode(error, "P2025");
}

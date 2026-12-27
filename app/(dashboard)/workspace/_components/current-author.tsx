"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { CurrentAuthor } from "../_lib/queries";

// The signed-in user as their messages show them, for optimistic messages.
// Display only: the server takes the author from the session.
const CurrentAuthorContext = createContext<CurrentAuthor | null>(null);

export function CurrentAuthorProvider({
  author,
  children,
}: {
  author: CurrentAuthor;
  children: ReactNode;
}) {
  return (
    <CurrentAuthorContext.Provider value={author}>
      {children}
    </CurrentAuthorContext.Provider>
  );
}

export function useCurrentAuthor() {
  const author = useContext(CurrentAuthorContext);
  if (!author) {
    throw new Error(
      "useCurrentAuthor must be used inside CurrentAuthorProvider",
    );
  }
  return author;
}

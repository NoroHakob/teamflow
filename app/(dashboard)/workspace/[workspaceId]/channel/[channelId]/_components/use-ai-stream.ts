import { useEffect, useRef, useState } from "react";
import { ORPCError } from "@orpc/client";
import { toast } from "sonner";

export type AIStreamState = {
  /** "error" only with text: an answer that broke off. Without it: "idle". */
  status: "idle" | "streaming" | "done" | "stopped" | "error";
  /** What has arrived so far, as plain text. */
  text: string;
};

const IDLE: AIStreamState = { status: "idle", text: "" };

function errorMessage(error: unknown) {
  if (!(error instanceof ORPCError)) {
    return "Something went wrong. Please try again.";
  }
  // From Arcjet or from OpenAI: the same to the user.
  if (error.code === "TOO_MANY_REQUESTS") {
    return "AI limit reached. Try again in a few minutes.";
  }
  // The server's messages are written for users.
  return error.message;
}

/**
 * Runs one AI request at a time and collects its text. Stopping, starting over
 * and unmounting abort the request, which also stops it on the server.
 */
export function useAIStream() {
  const [state, setState] = useState<AIStreamState>(IDLE);
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  async function start(
    request: (signal: AbortSignal) => Promise<AsyncIterable<string>>,
  ) {
    running.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    running.current = controller;
    setState({ status: "streaming", text: "" });

    let text = "";
    try {
      for await (const chunk of await request(signal)) {
        // Stopped or replaced: the state isn't this request's any more.
        if (signal.aborted) return;
        text += chunk;
        setState({ status: "streaming", text });
      }
      if (!signal.aborted) setState({ status: "done", text });
    } catch (error) {
      if (signal.aborted) return;
      setState(text === "" ? IDLE : { status: "error", text });
      toast.error(errorMessage(error));
    }
  }

  /** Ends the request but keeps the text that has arrived. */
  function stop() {
    running.current?.abort();
    setState(({ status, text }) => {
      if (status !== "streaming") return { status, text };
      return text === "" ? IDLE : { status: "stopped", text };
    });
  }

  function reset() {
    running.current?.abort();
    setState(IDLE);
  }

  return { ...state, start, stop, reset };
}

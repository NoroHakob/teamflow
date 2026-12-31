import "server-only";

import {
  createOpenAI,
  type OpenAILanguageModelResponsesOptions,
} from "@ai-sdk/openai";
import { APICallError, RetryError, streamText } from "ai";

// The only place that talks to OpenAI. Nothing here may log prompts, message
// content, model output or the API key: errors are described by describeAIError.

/** Small and cheap, and can answer without reasoning first. */
const DEFAULT_MODEL = "gpt-6-luna";

/** For the whole call, including the SDK's retries. */
const TIMEOUT_MS = 45_000;

/** The configured model, or null if there is no API key. */
export function getAIModel() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return createOpenAI({ apiKey })(
    process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL,
  );
}

export type AIModel = NonNullable<ReturnType<typeof getAIModel>>;

/** Starts a text stream; read `stream` and handle its error and abort parts. */
export function streamAIText({
  model,
  instructions,
  prompt,
  maxOutputTokens,
  abortSignal,
}: {
  model: AIModel;
  instructions: string;
  prompt: string;
  maxOutputTokens: number;
  abortSignal: AbortSignal;
}) {
  return streamText({
    model,
    instructions,
    prompt,
    maxOutputTokens,
    abortSignal,
    timeout: TIMEOUT_MS,
    // Reasoning would delay the text and use up maxOutputTokens. Models that
    // don't reason ignore this.
    reasoning: "none",
    providerOptions: {
      openai: {
        // Don't keep people's messages in OpenAI's response storage.
        store: false,
      } satisfies OpenAILanguageModelResponsesOptions,
    },
    telemetry: { isEnabled: false },
    // The default logs the whole error, which holds the prompt. The reader of
    // the stream gets the same error and logs only what is safe.
    onError: () => {},
  });
}

/** What is safe to know about a failed call: never its message or body. */
export type AIErrorInfo = {
  type: string;
  status: number | null;
  isTimeout: boolean;
};

export function describeAIError(error: unknown): AIErrorInfo {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  const type = cause instanceof Error ? cause.name : "unknown";
  return {
    type,
    status: APICallError.isInstance(cause) ? (cause.statusCode ?? null) : null,
    isTimeout: type === "TimeoutError" || type === "AbortError",
  };
}

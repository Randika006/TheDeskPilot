import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

// The only file that talks to the AI. We use Claude models through Runware,
// which accepts Claude's own request format. To use another provider, change
// the address and the key here.

export const AI_MODEL = process.env.AI_MODEL || "claude-sonnet-5-6";

export type Answer<T> = { answer: T; inputTokens: number; outputTokens: number };

// Sends instructions and content, and gets back an answer in a fixed format.
// If the answer doesn't fit the format, or doesn't come, this throws an error.
export async function ask<Schema extends z.ZodType>({ instructions, content, format, model = AI_MODEL }: {
  instructions: string;
  content: string;
  format: Schema;
  model?: string;
}): Promise<Answer<z.infer<Schema>>> {
  if (!process.env.RUNWARE_API_KEY) throw new Error("RUNWARE_API_KEY is not set");

  const client = new Anthropic({
    apiKey: null,
    authToken: process.env.RUNWARE_API_KEY,
    baseURL: "https://api.runware.ai",
    timeout: 30_000, // milliseconds
    maxRetries: 1,
  });
  const response = await client.messages.parse({
    model,
    max_tokens: 4000,
    system: instructions,
    messages: [{ role: "user", content }],
    output_config: { effort: "low", format: zodOutputFormat(format) },
  });
  if (response.stop_reason !== "end_turn" || response.parsed_output === null) {
    throw new Error(`The AI gave no usable answer: ${response.stop_reason}`);
  }
  return {
    answer: response.parsed_output,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}

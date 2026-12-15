import { createOpenAI } from "@ai-sdk/openai";

const DEFAULT_LEVANTO_BASE_URL = "https://api.levanto.ai/v1";

export const CHAT_TITLE_CONTROLLER = "generate-chat-titles-openai-gpt";
export const CHAT_TITLE_LEVANTO_MODEL = "openai/gpt-oss-120b";

/**
 * Returns a Levanto Inference chat model for title generation, or `null` if
 * `LEVANTO_API_KEY` is not configured. Levanto exposes an OpenAI-compatible
 * `/chat/completions` endpoint, so we use the provider's `.chat()` model.
 */
export function getLevantoChatTitleModel() {
  const apiKey = process.env.LEVANTO_API_KEY;
  if (!apiKey) return null;

  const levanto = createOpenAI({
    apiKey,
    baseURL: process.env.LEVANTO_API_BASE_URL || DEFAULT_LEVANTO_BASE_URL,
    headers: { "X-Levanto-Controller": CHAT_TITLE_CONTROLLER },
  });

  return levanto.chat(CHAT_TITLE_LEVANTO_MODEL);
}

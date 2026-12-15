import { beforeEach, describe, expect, mock, test } from "bun:test";

// Generated at runtime so no key-shaped literal lives in source
const TEST_API_KEY = crypto.randomUUID();

const generateTextMock = mock(async (_args: any): Promise<any> => ({}));
const createOpenAIMock = mock((_opts: any) => ({
  chat: (id: string) => ({ provider: "levanto", modelId: id }),
}));

mock.module("ai", () => ({
  generateText: generateTextMock,
  Output: { object: (opts: unknown) => ({ kind: "object", opts }) },
}));
mock.module("@ai-sdk/openai", () => ({
  openai: (id: string) => ({ provider: "openai", modelId: id }),
  createOpenAI: createOpenAIMock,
}));

const { generateChatTitle, writeChatTitle, TITLE_INPUT_MAX_CHARS } =
  await import("@api/chat/utils");

const SAMPLES: string[] = [
  "How much did I spend on software last month?",
  "Show me my unpaid invoices",
  "Create an invoice for Acme Corp for 10 hours of consulting",
  "What is my runway?",
  "Find all transactions from Amazon",
  "Categorize my recent uploads",
  "Which customers are overdue?",
  "Summarize my profit and loss for Q1",
  "Export transactions to CSV",
  "How many hours did I track on the website project?",
  "Add a tag called travel to my flight receipts",
  "What's my burn rate?",
  "Show revenue by customer",
  "Match my inbox receipts to transactions",
  "Quanto ho speso in marketing quest'anno?",
  "¿Cuáles son mis facturas pendientes?",
  "先月の売上を教えてください",
  "Wie hoch ist mein Gewinn im letzten Quartal?",
  "Pasted contract text: " + "lorem ipsum dolor sit amet ".repeat(400),
  "hi",
];

describe("generateChatTitle (levanto)", () => {
  beforeEach(() => {
    process.env.CHAT_TITLE_MODEL_PROVIDER = "levanto";
    process.env.LEVANTO_API_KEY = TEST_API_KEY;
    process.env.LEVANTO_API_BASE_URL = "";
    generateTextMock.mockReset();
    createOpenAIMock.mockClear();
  });

  test("returns 1-8 word unquoted titles for 20 samples", async () => {
    expect(SAMPLES.length).toBe(20);
    generateTextMock.mockImplementation(async () => ({
      output: { title: '"Spending Overview Summary"' },
    }));

    for (const sample of SAMPLES) {
      const title = await generateChatTitle(sample);
      expect(typeof title).toBe("string");
      const words = title!.split(/\s+/).filter(Boolean);
      expect(words.length).toBeGreaterThanOrEqual(1);
      expect(words.length).toBeLessThanOrEqual(8);
      expect(title).not.toMatch(/^["'“”‘’]|["'“”‘’]$/);
    }
  });

  test("uses Levanto model, base URL and controller header", async () => {
    generateTextMock.mockImplementation(async () => ({
      output: { title: "Unpaid Invoices" },
    }));
    await generateChatTitle("Show me my unpaid invoices");

    const opts = createOpenAIMock.mock.calls[0]![0];
    expect(opts.apiKey).toBe(TEST_API_KEY);
    expect(opts.baseURL).toBe("https://api.levanto.ai/v1");
    expect(opts.headers["X-Levanto-Controller"]).toBe(
      "generate-chat-titles-openai-gpt",
    );
    expect(generateTextMock.mock.calls[0]![0].model.modelId).toBe(
      "openai/gpt-oss-120b",
    );
  });

  test("truncates very long messages before the call", async () => {
    generateTextMock.mockImplementation(async () => ({
      output: { title: "Contract Review" },
    }));
    const long = SAMPLES[18]!;
    expect(long.length).toBeGreaterThan(TITLE_INPUT_MAX_CHARS * 5);

    await generateChatTitle(long);
    const prompt: string = generateTextMock.mock.calls[0]![0].prompt;
    expect(prompt.length).toBeLessThan(TITLE_INPUT_MAX_CHARS + 200);
    expect(prompt).not.toContain(long);
  });

  test("returns null when title has more than 8 words", async () => {
    generateTextMock.mockImplementation(async () => ({
      output: { title: "one two three four five six seven eight nine" },
    }));
    expect(await generateChatTitle("hello")).toBeNull();
  });

  test("falls back to plain text when structured output fails", async () => {
    generateTextMock
      .mockImplementationOnce(async () => {
        throw new Error("structured output unsupported");
      })
      .mockImplementationOnce(async () => ({
        text: '“Invoice Help Request”\nextra line',
      }));

    expect(await generateChatTitle("help with invoice")).toBe(
      "Invoice Help Request",
    );
    expect(generateTextMock.mock.calls.length).toBe(2);
  });

  test("keeps gpt-4o-mini when flag is not levanto", async () => {
    process.env.CHAT_TITLE_MODEL_PROVIDER = "openai";
    generateTextMock.mockImplementation(async () => ({
      output: { title: "Some Title" },
    }));
    await generateChatTitle("hello");
    expect(generateTextMock.mock.calls[0]![0].model.modelId).toBe(
      "gpt-4o-mini",
    );
    expect(createOpenAIMock.mock.calls.length).toBe(0);
  });

  test("returns null for empty input without calling the model", async () => {
    expect(await generateChatTitle("   ")).toBeNull();
    expect(generateTextMock.mock.calls.length).toBe(0);
  });
});

describe("writeChatTitle", () => {
  beforeEach(() => {
    process.env.CHAT_TITLE_MODEL_PROVIDER = "levanto";
    process.env.LEVANTO_API_KEY = TEST_API_KEY;
    generateTextMock.mockReset();
  });

  const messages = [{ role: "user", parts: [{ type: "text", text: "hi" }] }];

  test("writes a data-title part", async () => {
    generateTextMock.mockImplementation(async () => ({
      output: { title: "Friendly Greeting" },
    }));
    const write = mock((_part: unknown) => {});
    await writeChatTitle({ write } as any, messages);
    expect(write.mock.calls[0]![0]).toEqual({
      type: "data-title",
      id: "chat-title",
      data: { title: "Friendly Greeting" },
    });
  });

  test("swallows thrown errors", async () => {
    generateTextMock.mockImplementation(async () => {
      throw new Error("boom");
    });
    const write = mock((_part: unknown) => {});
    await expect(
      writeChatTitle({ write } as any, messages),
    ).resolves.toBeUndefined();
    expect(write.mock.calls.length).toBe(0);
  });
});

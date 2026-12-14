import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
const gen = vi.hoisted(() => ({ generateText: vi.fn() }));
vi.mock("ai", () => ({ generateText: gen.generateText, Output: { object: (o: unknown) => o } }));
vi.mock("@ai-sdk/anthropic", () => ({ createAnthropic: () => (id: string) => ({ id }) }));
vi.mock("@ai-sdk/openai", () => ({ createOpenAI: () => (id: string) => ({ id }) }));
vi.mock("@/lib/config/env", () => ({
  env: () => ({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k", AI_MODEL_VISION: "vision-model", AI_MODEL_TEXT: "text-model" }),
  features: { ai: () => true },
}));
vi.mock("../budget", () => ({ assertAiBudget: async () => undefined }));
vi.mock("../usage", () => ({ recordAiUsage: async () => undefined, WEB_SEARCH_USD: 0.01 }));
vi.mock("@/lib/observability/log", () => ({ log: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));

const { generateStructured } = await import("../client");

const call = (over: Record<string, unknown> = {}) => ({
  purpose: "VISION" as never,
  kind: "text" as const,
  schema: z.object({ a: z.string() }),
  schemaName: "x",
  instructions: "i",
  messages: [{ role: "user" as const, content: "hi" }],
  ...over,
});

beforeEach(() => {
  gen.generateText.mockReset(); // a block body: vitest would run a returned function as cleanup after the test
});

describe("generateStructured", () => {
  it("sends a wrong answer back for corrections, three attempts at most", async () => {
    gen.generateText.mockImplementation(async () => {
      throw new Error("Response did not match the schema");
    });
    await expect(generateStructured(call())).rejects.toThrow(/schema/);
    expect(gen.generateText).toHaveBeenCalledTimes(3);
  });

  it("starts no new attempt once its time is used up, so a step is never cut off by the server", async () => {
    gen.generateText.mockImplementation(async () => {
      throw new Error("Response did not match the schema");
    });
    await expect(generateStructured(call({ budgetMs: 100 }))).rejects.toThrow(/schema/);
    expect(gen.generateText).toHaveBeenCalledTimes(1);
  });

  it("returns the first answer that fits", async () => {
    gen.generateText.mockResolvedValue({ output: { a: "ok" }, usage: { inputTokens: 1, outputTokens: 1 } });
    await expect(generateStructured(call())).resolves.toEqual({ a: "ok" });
    expect(gen.generateText).toHaveBeenCalledTimes(1);
  });
});

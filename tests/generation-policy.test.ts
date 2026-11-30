// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { configuredGenerationLanguage, configuredGenerationLanguages, generationBudgetSettings, generationConfigurationReady } from "../convex/lib/generationPolicy";
import { GENERATION_DOCUMENT_MAX, GENERATION_QUERY_MAX, normalizeGenerationInput, validGenerationId } from "../convex/lib/generationContracts";

afterEach(() => vi.unstubAllEnvs());

describe("managed generation policy", () => {
  it("fails closed on missing, malformed, duplicate, or noncanonical language policy", () => {
    expect(configuredGenerationLanguages("")).toEqual([]);
    expect(configuredGenerationLanguages("sw,,ki")).toEqual([]);
    expect(configuredGenerationLanguages("sw,sw")).toEqual([]);
    expect(configuredGenerationLanguages("sw,guz")).toEqual([]);
    expect(configuredGenerationLanguages("sw,ki")).toEqual([{ code: "sw", name: "Kiswahili" }, { code: "ki", name: "Kikuyu" }]);
    expect(configuredGenerationLanguage("en")).toBeUndefined();
  });

  it("accepts only positive safe-integer reservation settings within the daily cap", () => {
    expect(generationBudgetSettings({ SAMIATI_AI_DAILY_BUDGET_MICROUSD: "50", SAMIATI_AI_RESERVATION_MICROUSD: "25" })).toEqual({ daily: 50, reservation: 25 });
    for (const [daily, reservation] of [[undefined, "1"], ["0", "1"], ["5.5", "1"], ["10", "11"], ["9007199254740992", "1"]]) {
      expect(generationBudgetSettings({ SAMIATI_AI_DAILY_BUDGET_MICROUSD: daily, SAMIATI_AI_RESERVATION_MICROUSD: reservation })).toBeNull();
    }
  });

  it("keeps readiness boolean safe and validates bounded identifiers and payloads", () => {
    vi.stubEnv("SAMIATI_ENABLE_TEXT_AI", "true");
    vi.stubEnv("SAMIATI_AI_ALLOWED_CLERK_IDS", "test_subject");
    vi.stubEnv("SAMIATI_TEXT_LANGUAGE_CODES", "sw");
    vi.stubEnv("SAMIATI_AI_DAILY_BUDGET_MICROUSD", "10");
    vi.stubEnv("SAMIATI_AI_RESERVATION_MICROUSD", "1");
    vi.stubEnv("HUGGINGFACE_API_KEY", "test-only");
    vi.stubEnv("SAMIATI_CHAT_MODEL", "BlakHasan/Sunflower-Gemma4-E2B");
    expect(generationConfigurationReady()).toBe(true);
    expect(generationConfigurationReady()).toBeTypeOf("boolean");
    vi.stubEnv("SAMIATI_CHAT_MODEL", "caller/invalid model");
    expect(generationConfigurationReady()).toBe(false);
    expect(validGenerationId("r_1-2")).toBe(true);
    expect(validGenerationId("bad id")).toBe(false);
    expect(normalizeGenerationInput("  hello  ").query).toBe("hello");
    expect(() => normalizeGenerationInput(" ")).toThrow();
    expect(() => normalizeGenerationInput("q".repeat(GENERATION_QUERY_MAX + 1))).toThrow();
    expect(() => normalizeGenerationInput("ok", "d".repeat(GENERATION_DOCUMENT_MAX + 1))).toThrow();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { translateText } from "../convex/translate";

const fakeToken = "fake-huggingface-token";
const fallbackUrl = "https://router.huggingface.co/v1/chat/completions";
const translationArgs = {
  text: "hello",
  sourceLanguage: "en",
  targetLanguage: "ki",
};

type TranslateArgs = typeof translationArgs & { modelUrl?: string };
type TranslateContext = {
  auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
  runMutation: (reference: unknown, args: { service: string; subject: string; tier: string }) => Promise<{ allowed: boolean }>;
};

function handler() {
  return (translateText as unknown as {
    _handler: (ctx: TranslateContext, args: TranslateArgs) => Promise<string>;
  })._handler;
}

function context(authenticated = true) {
  return {
    auth: {
      getUserIdentity: vi.fn(async () => authenticated ? { subject: "fake-user" } : null),
    },
    runMutation: vi.fn(async () => ({ allowed: true })),
  } as unknown as TranslateContext;
}

function successfulResponse() {
  return new Response(JSON.stringify({ choices: [{ message: { content: "translated" } }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.stubEnv("HUGGINGFACE_API_KEY", fakeToken);
  vi.stubEnv("SAMIATI_ENABLE_TEXT_AI", "false");
  vi.stubEnv("SAMIATI_ENABLE_LEGACY_AI", "true");
  vi.stubEnv("SUNFLOWER_MT_KIK_URL", "");
  vi.stubEnv("SUNFLOWER_MT_KIK_EN_URL", "");
  vi.stubEnv("SUNFLOWER_MT_KIK_MODEL", "");
  vi.stubEnv("SUNFLOWER_MT_KIK_EN_MODEL", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("translation egress security", () => {
  it("excludes modelUrl from the public validator and ignores an extra handler property", async () => {
    const registeredArgs = JSON.parse((translateText as unknown as {
      exportArgs: () => string;
    }).exportArgs()) as { type: string; value: Record<string, unknown> };
    expect(registeredArgs.type).toBe("object");
    expect(registeredArgs.value).toHaveProperty("text");
    expect(registeredArgs.value).toHaveProperty("targetLanguage");
    expect(registeredArgs.value).not.toHaveProperty("modelUrl");

    const fetchMock = vi.fn<typeof fetch>(async () => successfulResponse());
    vi.stubGlobal("fetch", fetchMock);
    const ctx = context();
    const result = await handler()(ctx, {
      ...translationArgs,
      modelUrl: "https://attacker.invalid/steal-token",
    });

    expect(result).toBe("translated");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [destination, options] = fetchMock.mock.calls[0];
    expect(destination).toBe(fallbackUrl);
    expect(options?.headers).toEqual({
      Authorization: `Bearer ${fakeToken}`,
      "Content-Type": "application/json",
    });
    const requestBody = JSON.parse(String(options?.body));
    expect(requestBody.model).toBe("BlakHasan/Sunflower-Gemma4-E2B");
    expect(requestBody.messages[1]).toEqual({
      role: "user",
      content: "Translate from English to Kikuyu: hello",
    });
    expect(ctx.runMutation).toHaveBeenCalledWith(expect.anything(), {
      service: "translate",
      subject: "fake-user",
      tier: "free",
    });
  });

  it("does not fetch or consume quota for an unauthenticated caller", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => successfulResponse());
    vi.stubGlobal("fetch", fetchMock);
    const ctx = context(false);

    await expect(handler()(ctx, translationArgs)).rejects.toThrow("Unauthorized");
    expect(ctx.runMutation).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not fetch when the server quota rejects the request", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => successfulResponse());
    vi.stubGlobal("fetch", fetchMock);
    const ctx = context();
    ctx.runMutation = vi.fn(async () => ({ allowed: false }));

    await expect(handler()(ctx, translationArgs)).rejects.toThrow("AI quota exceeded");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the default endpoint and the two server configured Kikuyu direction routes", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => successfulResponse());
    vi.stubGlobal("fetch", fetchMock);
    const ctx = context();

    await handler()(ctx, translationArgs);
    process.env.SUNFLOWER_MT_KIK_URL = "https://hf.example/kik-adapter";
    await handler()(ctx, translationArgs);
    process.env.SUNFLOWER_MT_KIK_EN_URL = "https://hf.example/kik-en-adapter";
    await handler()(ctx, {
      text: "hello",
      sourceLanguage: "ki",
      targetLanguage: "en",
    });

    expect(fetchMock.mock.calls.map(([destination]) => destination)).toEqual([
      fallbackUrl,
      "https://hf.example/kik-adapter",
      "https://hf.example/kik-en-adapter",
    ]);
  });

  it.each([
    ["unsafe protocol", "http://hf.example/model"],
    ["embedded credentials", "https://user:pass@hf.example/model"],
    ["malformed URL", "not a URL"],
  ])("rejects %s in server endpoint configuration", async (_name, endpoint) => {
    process.env.SUNFLOWER_MT_KIK_URL = endpoint;
    const fetchMock = vi.fn<typeof fetch>(async () => successfulResponse());
    vi.stubGlobal("fetch", fetchMock);

    const result = await handler()(context(), translationArgs);

    expect(result).toBe("ERROR: Translation service configuration is invalid.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects redirects without making a second credentialed request", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("", {
      status: 302,
      headers: { location: "https://attacker.invalid/collect" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await handler()(context(), translationArgs);

    expect(result).toBe("ERROR: Translation failed due to a network error. Please check your connection.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(fallbackUrl);
    expect(fetchMock.mock.calls[0][1]?.redirect).toBe("error");
  });
});

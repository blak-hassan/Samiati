
import { v } from "convex/values";
import { action } from "./_generated/server";
import { requireAuthenticatedAction, enforceAiQuotaAction } from "./lib/aiSecurity";
import { requireLegacyAi } from "./lib/capabilities";

// =============================================================================
// SUNFLOWER-GEMMA4-E2B TRANSLATION SERVICE (HuggingFace Inference API)
// =============================================================================
// Uses BlakHasan/Sunflower-Gemma4-E2B via HuggingFace Inference API
// for multilingual translation across 69 African languages.
//
// API: HuggingFace Inference API (Text Generation Pipeline)
// MODEL: BlakHasan/Sunflower-Gemma4-E2B
// KEY: HUGGINGFACE_API_KEY (Set in Convex Dashboard)
// =============================================================================

// Map short codes to human-readable language names for Sunflower prompt format
const LANGUAGE_MAP: Record<string, string> = {
    'sw': 'Swahili',
    'swh_Latn': 'Swahili',
    'ki': 'Kikuyu',
    'kik_Latn': 'Kikuyu',
    'luo': 'Luo',
    'luo_Latn': 'Luo',
    'en': 'English',
    'eng_Latn': 'English',
    'kam': 'Kamba',
    'kam_Latn': 'Kamba',
    'kln': 'Kalenjin',
    'kln_Latn': 'Kalenjin',
    'luy': 'Luhya',
    'luy_Latn': 'Luhya',
    'mer': 'Meru',
    'mer_Latn': 'Meru',
    'mas': 'Maasai',
    'mas_Latn': 'Maasai',
    'lug': 'Luganda',
    'ach': 'Acholi',
    'afr': 'Afrikaans',
    'hau': 'Hausa',
    'ibo': 'Igbo',
    'yor': 'Yoruba',
    'fra': 'French',
    'som': 'Somali',
    'kin': 'Kinyarwanda',
    'lin': 'Lingala',
    'orm': 'Oromo',
    'sna': 'Shona',
    'tsn': 'Tswana',
    'xho': 'Xhosa',
    'zul': 'Zulu',
    'nya': 'Chichewa',
    'sot': 'Sotho',
    'ewe': 'Ewe',
    'ful': 'Fulani',
    'bam': 'Bambara',
    'amh': 'Amharic',
    'mlg': 'Malagasy',
    'nbl': 'Ndebele',
    'pcm': 'Nigerian Pidgin',
    'run': 'Kirundi',
    'nyo': 'Runyoro',
    'nyn': 'Runyankole',
    'cgg': 'Rukiga',
    'xog': 'Lusoga',
    'ttj': 'Rutooro',
    'ruc': 'Ruruuli',
    'kik': 'Kikuyu',
    'teo': 'Ateso',
    'wol': 'Wolof',
    'bfa': 'Bari',
    'rwm': 'Kwamba',
    'dag': 'Dagbani',
    'keo': 'Kakwa',
    'ber': 'Berber',
    'mhi': "Ma'di",
    'led': 'Lendu',
    'kdj': 'Karamojong',
    'pok': 'Pokot',
    'ikx': 'Ik',
    'kpz': 'Kupsabiny',
    'dga': 'Dagaare',
    'kau': 'Kanuri',
    'din': 'Dinka',
    'kpo': 'Ikposo',
};

function validateEndpoint(configuredUrl: string | undefined): string | undefined {
    if (!configuredUrl) return undefined;

    let endpoint: URL;
    try {
        endpoint = new URL(configuredUrl);
    } catch {
        throw new Error("Invalid translation endpoint configuration");
    }
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) {
        throw new Error("Invalid translation endpoint configuration");
    }
    return endpoint.toString();
}

const SUNFLOWER_ROUTER_URL = "https://router.huggingface.co/v1/chat/completions";
const SUNFLOWER_BASE_MODEL = "BlakHasan/Sunflower-Gemma4-E2B";
const TRANSLATION_TIMEOUT_MS = 20_000;

async function callSunflower(text: string, sourceLang: string, targetLang: string): Promise<string> {
    requireLegacyAi();
    const apiKey = process.env.HUGGINGFACE_API_KEY;

    // Resolve the language names
    const sourceName = LANGUAGE_MAP[sourceLang] || sourceLang;
    const langName = LANGUAGE_MAP[targetLang] || targetLang;

    // Per-direction adapter routing (env override, fallback to base).
    // Set in Convex Dashboard once adapters land:
    //   SUNFLOWER_MT_KIK_URL    -> BlakHasan/sunflower-mt-kik (en->ki)
    //   SUNFLOWER_MT_KIK_EN_URL -> BlakHasan/sunflower-mt-kik-en (ki->en)
    const isKikPair =
        (sourceLang === 'en' || sourceLang === 'eng_Latn') &&
            (targetLang === 'ki' || targetLang === 'kik_Latn' || targetLang === 'kik') ||
        (sourceLang === 'ki' || sourceLang === 'kik_Latn' || sourceLang === 'kik') &&
            (targetLang === 'en' || targetLang === 'eng_Latn');
    const kiEn = (sourceLang === 'ki' || sourceLang === 'kik_Latn' || sourceLang === 'kik');
    const configuredUrl = isKikPair
        ? (kiEn ? process.env.SUNFLOWER_MT_KIK_EN_URL : process.env.SUNFLOWER_MT_KIK_URL)
        : undefined;
    const configuredModel = isKikPair
        ? (kiEn ? process.env.SUNFLOWER_MT_KIK_EN_MODEL : process.env.SUNFLOWER_MT_KIK_MODEL)?.trim()
        : undefined;
    let routedUrl: string;
    try {
        routedUrl = validateEndpoint(configuredUrl) || SUNFLOWER_ROUTER_URL;
    } catch {
        console.error("[Sunflower] Invalid translation endpoint configuration");
        return "ERROR: Translation service configuration is invalid.";
    }
    // Preserve compatibility for deployments whose dedicated endpoint encodes the model
    // in its path. OpenAI-compatible /v1/chat/completions endpoints use a supplied model ID.
    const dedicatedPath = new URL(routedUrl).pathname.replace(/\/+$/, '');
    const modelId = configuredModel ||
        (routedUrl !== SUNFLOWER_ROUTER_URL && !dedicatedPath.endsWith('/chat/completions')
            ? dedicatedPath.split('/').pop() || SUNFLOWER_BASE_MODEL
            : SUNFLOWER_BASE_MODEL);

    console.log(`[Sunflower] Translating ${sourceName} to ${langName} via ${modelId}...`);

    if (!apiKey) {
        console.error("HUGGINGFACE_API_KEY is not set!");
        return "ERROR: HuggingFace API key not configured. Please set HUGGINGFACE_API_KEY in Convex Dashboard.";
    }

    try {
        const response = await fetch(routedUrl, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(TRANSLATION_TIMEOUT_MS),
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                model: modelId,
                messages: [
                    {
                        role: "system",
                        content: "You are Sunflower, a helpful assistant made by Sunbird AI who knows many African languages."
                    },
                    {
                        role: "user",
                        content: `Translate from ${sourceName} to ${langName}: ${text}`
                    }
                ],
                max_tokens: 512,
                temperature: 0.0,
            }),
        });

        if (!response.ok) {
            console.error(`[Sunflower] API Error (${response.status})`);

            if (response.status >= 300 && response.status < 400) {
                return "ERROR: Translation failed due to a network error. Please check your connection.";
            }
            
            // Handle 403 Forbidden specifically
            if (response.status === 403) {
                return "ERROR: Translation API access forbidden. This may be due to: (1) Invalid API key, (2) Model requires accepting terms at https://huggingface.co/models/BlakHasan/Sunflower-Gemma4-E2B, or (3) API quota exceeded.";
            }
            
            // Handle 429 Rate Limit
            if (response.status === 429) {
                return "ERROR: Translation API rate limit exceeded. Please wait a moment and try again.";
            }
            
            // Handle model loading (common with HF free tier)
            if (response.status === 503) {
                return "Translation Model is loading, please try again in a moment.";
            }
            
            return `ERROR: Translation API returned status ${response.status}. Please try again.`;
        }

        const result = await response.json();

        // HuggingFace chat completion returns: { choices: [{ message: { content: "..." } }] }
        const content = result?.choices?.[0]?.message?.content;
        if (typeof content === "string" && content.trim()) return content.trim();

        console.error("[Sunflower] Unexpected response format");
        return "ERROR: Translation service returned an unexpected response format.";

    } catch {
        console.error("[Sunflower] Translation request failed");
        return "ERROR: Translation failed due to a network error. Please check your connection.";
    }
}

const MAX_TRANSLATE_LENGTH = 5000;

export const translateText = action({
    args: {
        text: v.string(),
        targetLanguage: v.string(),
        sourceLanguage: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        await requireAuthenticatedAction(ctx);
        requireLegacyAi();
        await enforceAiQuotaAction(ctx, "translate");

        if (args.text.length > MAX_TRANSLATE_LENGTH) {
            return "ERROR: Text too long. Please keep text under 5,000 characters.";
        }
        if (args.targetLanguage.length > 50) {
            return "ERROR: Invalid language code.";
        }
        const sourceLanguage = args.sourceLanguage ?? "en";
        return await callSunflower(args.text, sourceLanguage, args.targetLanguage);
    },
});

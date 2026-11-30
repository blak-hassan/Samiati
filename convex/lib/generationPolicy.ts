import { PRODUCT_LANGUAGES } from "../../src/lib/productLanguages";
import { isTextInferenceConfigured } from "./textInference";
import { parseAiAllowlist } from "./betaAccess";

const POSITIVE_INTEGER = /^[1-9][0-9]{0,14}$/;

export type GenerationLanguage = { code: string; name: string };

export function configuredGenerationLanguages(raw = process.env.SAMIATI_TEXT_LANGUAGE_CODES): GenerationLanguage[] {
    if (!raw || raw.length > 512) return [];
    const codes = raw.split(",").map(code => code.trim());
    if (!codes.length || codes.some(code => !/^[a-z]{2,3}$/.test(code))) return [];
    const registry = new Map(PRODUCT_LANGUAGES.filter(language => language.text === "configured").map(language => [language.code, language]));
    const unique = new Set(codes);
    if (unique.size !== codes.length) return [];
    const languages = codes.map(code => registry.get(code));
    if (languages.some(language => !language)) return [];
    return languages.map(language => ({ code: language!.code, name: language!.name }));
}

export function generationBudgetSettings(env: Record<string, string | undefined> = process.env) {
    const rawDaily = env.SAMIATI_AI_DAILY_BUDGET_MICROUSD;
    const rawReservation = env.SAMIATI_AI_RESERVATION_MICROUSD;
    if (!rawDaily || !rawReservation || !POSITIVE_INTEGER.test(rawDaily) || !POSITIVE_INTEGER.test(rawReservation)) return null;
    const daily = Number(rawDaily);
    const reservation = Number(rawReservation);
    if (!Number.isSafeInteger(daily) || !Number.isSafeInteger(reservation) || reservation > daily) return null;
    return { daily, reservation };
}

export function configuredGenerationLanguage(code: string): GenerationLanguage | undefined {
    return configuredGenerationLanguages().find(language => language.code === code);
}

export function generationConfigurationReady(): boolean {
    return process.env.SAMIATI_ENABLE_TEXT_AI === "true"
        && parseAiAllowlist(process.env.SAMIATI_AI_ALLOWED_CLERK_IDS) !== null
        && configuredGenerationLanguages().length > 0
        && generationBudgetSettings() !== null
        && isTextInferenceConfigured();
}

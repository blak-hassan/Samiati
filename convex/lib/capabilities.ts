import { isBetaSurfaceDeferred, type BetaSurface } from "../../config/betaScope";

/**
 * Server-only feature switches for actions that can incur provider or recurring
 * processing costs. Convex environment values enable a capability only when
 * they are exactly the string "true".
 */
export type ServerCapability =
    | "textAi"
    | "legacyAi"
    | "changaIntake"
    | "changaAudio"
    | "datasetRelease"
    | "voice"
    | "sms"
    | "billing"
    | "changaWorker"
    | "discoverWorkers";

const CAPABILITY_ENV: Record<ServerCapability, string> = {
    textAi: "SAMIATI_ENABLE_TEXT_AI",
    legacyAi: "SAMIATI_ENABLE_LEGACY_AI",
    changaIntake: "SAMIATI_ENABLE_CHANGA_INTAKE",
    changaAudio: "SAMIATI_ENABLE_CHANGA_AUDIO",
    datasetRelease: "SAMIATI_ENABLE_DATASET_RELEASE",
    voice: "SAMIATI_ENABLE_VOICE",
    sms: "SAMIATI_ENABLE_SMS",
    billing: "SAMIATI_ENABLE_BILLING",
    changaWorker: "SAMIATI_ENABLE_CHANGA_WORKER",
    discoverWorkers: "SAMIATI_ENABLE_DISCOVER_WORKERS",
};

export function isCapabilityEnabled(capability: ServerCapability): boolean {
    // Managed text AI owns all current text dispatches. Legacy handlers can
    // only be enabled for isolated diagnostics when managed text is off.
    if (capability === "legacyAi" && process.env.SAMIATI_ENABLE_TEXT_AI === "true") return false;
    return process.env[CAPABILITY_ENV[capability]] === "true";
}

export function requireLegacyAi(): void {
    if (!isCapabilityEnabled("legacyAi")) {
        throw new Error("Feature unavailable: legacyAi");
    }
}

export function requireCapability(capability: ServerCapability): void {
    if (!isCapabilityEnabled(capability)) {
        throw new Error(`Feature unavailable: ${capability}`);
    }
}
/** Permanently closes a reviewed beta surface until a separate code review changes policy. */
export function requireBetaSurface(surface: BetaSurface): void {
    if (isBetaSurfaceDeferred(surface)) {
        throw new Error(`Feature unavailable: ${surface}`);
    }
}

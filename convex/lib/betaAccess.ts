import type { AiService } from "./aiQuota";

const MAX_INVITED_SUBJECTS = 200;
const MAX_SUBJECT_LENGTH = 128;
const SUBJECT_PATTERN = /^[A-Za-z0-9_-]+$/;

export type AdmissionUser = {
    clerkId?: unknown;
    isGuest?: boolean;
};

export type AdmissionResult = { allowed: true } | { allowed: false; message: string };

const denied = (message: string): AdmissionResult => ({ allowed: false, message });

/** Parse a bounded, exact-match allowlist. Invalid policy always denies access. */
export function parseAiAllowlist(raw: string | undefined): Set<string> | null {
    if (typeof raw !== "string" || raw.trim().length === 0 || raw.length > 30_000) return null;
    const entries = raw.split(/[\n,]/).map((entry) => entry.trim()).filter(Boolean);
    if (entries.length === 0 || entries.length > MAX_INVITED_SUBJECTS) return null;
    const ids = new Set<string>();
    for (const subject of entries) {
        if (subject.length > MAX_SUBJECT_LENGTH || !SUBJECT_PATTERN.test(subject)) return null;
        ids.add(subject);
    }
    return ids.size > 0 ? ids : null;
}

/** Pure account/policy decision, intentionally excluding roles and caller claims. */
export function admitAiAccount(
    user: AdmissionUser | null,
    requestedSubject: string,
    rawAllowlist: string | undefined,
): AdmissionResult {
    if (!user || user.isGuest === true || typeof user.clerkId !== "string") {
        return denied("AI access is unavailable for this account.");
    }
    if (user.clerkId !== requestedSubject) {
        return denied("AI access is unavailable for this account.");
    }
    const allowedSubjects = parseAiAllowlist(rawAllowlist);
    if (!allowedSubjects || !allowedSubjects.has(user.clerkId)) {
        return denied("AI access is not enabled for this account.");
    }
    return { allowed: true };
}

export function requiresTextAiCapability(service: AiService): boolean {
    return service === "chat" || service === "search" || service === "translate";
}

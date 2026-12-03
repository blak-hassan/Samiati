export const DEMO_STORAGE_PREFIX = 'samiati:demo:';

// Earlier preview fixtures used these specific keys. Never clear unrelated
// browser/device preferences or real account data while resetting a demo.
export const LEGACY_DEMO_KEYS = [
  'samiati_demo_profile_languages',
  'samiati_my_contributions',
  'samiati_moderation_items',
  'samiati_notifications',
  'samiati_challenges',
  'samiati_demo_profile',
] as const;

export function resetAllDemoData(storage: Pick<Storage, 'length' | 'key' | 'removeItem'>) {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (
      key &&
      (key.startsWith(DEMO_STORAGE_PREFIX) || LEGACY_DEMO_KEYS.some((legacy) => legacy === key))
    ) {
      keys.push(key);
    }
  }
  keys.forEach((key) => storage.removeItem(key));
  return keys.length;
}

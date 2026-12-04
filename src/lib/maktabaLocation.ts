import {
  MAKTABA_RESOURCES,
  MAKTABA_RESOURCE_CATEGORIES,
  type MaktabaResourceCategory,
} from './maktabaResources';
import { PRODUCT_LANGUAGES } from './productLanguages';

export const MAKTABA_PATH = '/dashboard/maktaba';
export const MAKTABA_SEARCH_LIMIT = 120;
export type MaktabaCategory = 'all' | 'datasets' | 'resources' | MaktabaResourceCategory;
export type MaktabaLocation = {
  category: MaktabaCategory;
  search: string;
  language: string;
  dataset?: string;
};

const categories: ReadonlySet<string> = new Set([
  'all',
  'datasets',
  'resources',
  ...MAKTABA_RESOURCE_CATEGORIES.map(({ id }) => id),
]);
export const MAKTABA_LANGUAGES = [
  ...new Set([
    ...MAKTABA_RESOURCES.flatMap(({ languages }) => languages),
    ...PRODUCT_LANGUAGES.map(({ name }) => name),
  ]),
].sort();

const parameterNames = new Set(['category', 'q', 'language', 'dataset']);

export function readMaktabaLocation(params: Pick<URLSearchParams, 'get'>): MaktabaLocation {
  const requestedCategory = params.get('category') ?? 'all';
  const language = params.get('language') ?? 'all';
  const rawDataset = params.get('dataset')?.trim();
  const dataset =
    rawDataset && rawDataset.length <= 128 && !/[\p{Cc}]/u.test(rawDataset)
      ? rawDataset
      : undefined;
  const category = categories.has(requestedCategory)
    ? (requestedCategory as MaktabaCategory)
    : 'all';
  return {
    category: dataset && category !== 'all' ? 'datasets' : category,
    search: (params.get('q') ?? '').slice(0, MAKTABA_SEARCH_LIMIT),
    language: MAKTABA_LANGUAGES.includes(language) ? language : 'all',
    dataset,
  };
}

export function maktabaHref(location: MaktabaLocation): string {
  const params = new URLSearchParams();
  if (location.category !== 'all') params.set('category', location.category);
  if (location.search.trim()) params.set('q', location.search.trim());
  if (location.language !== 'all') params.set('language', location.language);
  if (location.dataset) params.set('dataset', location.dataset);
  return params.size ? `${MAKTABA_PATH}?${params}` : MAKTABA_PATH;
}

export function validateMaktabaReturnUrl(value: string | null): string | null {
  if (value === MAKTABA_PATH) return value;
  if (!value?.startsWith(`${MAKTABA_PATH}?`) || value.length > 2048 || value.includes('#'))
    return null;
  const params = new URLSearchParams(value.slice(MAKTABA_PATH.length + 1));
  for (const name of params.keys()) {
    if (!parameterNames.has(name) || params.getAll(name).length !== 1) return null;
  }
  return maktabaHref(readMaktabaLocation(params));
}

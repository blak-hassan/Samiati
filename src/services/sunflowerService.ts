// =============================================================================
// AI SERVICE — Client-side proxy
// =============================================================================
// Delegates to server-side Convex actions powered by
// Sunflower-Gemma4-E2B via HuggingFace Inference API.
// API key is stored securely in Convex environment variables.
// Wikipedia and Commons enrichment is deferred. The exported helper contracts
// remain available to existing callers and return empty optional results.
// =============================================================================

export interface SearchSource {
  title: string;
  url: string;
  snippet: string;
}

export interface SearchImage {
  title: string;
  url: string;
  thumbnail: string;
  source: string;
  width?: number;
  height?: number;
}

export interface SearchResult {
  answer: string;
  sources: SearchSource[];
  followUps: string[];
  images: SearchImage[];
}

export interface SearchAttachment {
  id: string;
  name: string;
  kind: 'doc' | 'image';
  text?: string;
}

// Retained for callers that depend on the exported language helper. It does
// not initiate optional-content requests while that feature is disabled.
const WIKI_LANG_MAP: Record<string, string> = {
  sw: 'sw',
  ki: 'ki',
  luo: 'luo',
  en: 'en',
};

export function getWikiLangCode(code: string): string {
  return WIKI_LANG_MAP[code] ?? 'en';
}

// Optional Wikipedia links are disabled without fabricating sources.
export async function fetchWikipediaLinks(
  _query: string,
  _lang = 'en',
  _limit = 6,
  _signal?: AbortSignal
): Promise<SearchSource[]> {
  void _query;
  void _lang;
  void _limit;
  void _signal;
  return [];
}

// Optional Wikimedia Commons images are disabled without fabricated media.
export async function fetchCommonsImages(
  _query: string,
  _limit = 9,
  _signal?: AbortSignal
): Promise<SearchImage[]> {
  void _query;
  void _limit;
  void _signal;
  return [];
}

/** Run only the supplied answer operation while optional enrichment is deferred. */
export function searchWithRelatedContent<T>({
  signal,
  search,
  query: _query,
  language: _language,
  dataSaver: _dataSaver,
  onSources: _onSources,
  onImages: _onImages,
}: {
  query: string;
  language: string;
  dataSaver: boolean;
  signal: AbortSignal;
  search: () => Promise<T>;
  onSources: (sources: SearchSource[]) => void;
  onImages: (images: SearchImage[]) => void;
}): Promise<T> {
  void _query;
  void _language;
  void _dataSaver;
  void _onSources;
  void _onImages;
  if (signal.aborted) return Promise.reject(signal.reason);
  return search();
}

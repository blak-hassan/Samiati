import { getProductLanguage } from './productLanguages';

export function maktabaLanguageName(code: string): string {
  return getProductLanguage(code === 'sheng' ? 'sh' : code)?.name ?? code;
}

export function maktabaSearchText(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase();
}

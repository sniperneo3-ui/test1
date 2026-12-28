export type LocaleCode = 'fa' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

export function getLocaleDir(locale: LocaleCode): 'rtl' | 'ltr' {
  return locale === 'fa' ? 'rtl' : 'ltr';
}

export function localeTag(locale: LocaleCode): string {
  return locale === 'fa' ? 'fa-IR' : 'en';
}

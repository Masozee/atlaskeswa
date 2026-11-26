/**
 * Reader-chosen accessibility settings. Stored per browser in localStorage and
 * applied as `data-a11y-*` attributes on <html>; `globals.css` holds the rules
 * each attribute switches on. Colour scheme stays with the ThemeProvider.
 */

export const A11Y_STORAGE_KEY = 'yakkum-a11y';

export const TEXT_SCALES = [100, 115, 130, 150, 175, 200] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

export interface A11ySettings {
  textScale: TextScale;
  lineHeight: 'normal' | 'relaxed' | 'loose';
  letterSpacing: 'normal' | 'wide' | 'wider';
  readableFont: boolean;
  alignLeft: boolean;
  contrast: 'normal' | 'high';
  saturation: 'normal' | 'low' | 'high' | 'gray';
  invert: boolean;
  highlightLinks: boolean;
  highlightHeadings: boolean;
  strongFocus: boolean;
  bigCursor: boolean;
  readingGuide: boolean;
  readingMask: boolean;
  stopAnimations: boolean;
  hideImages: boolean;
  textToSpeech: boolean;
}

export const DEFAULT_A11Y: A11ySettings = {
  textScale: 100,
  lineHeight: 'normal',
  letterSpacing: 'normal',
  readableFont: false,
  alignLeft: false,
  contrast: 'normal',
  saturation: 'normal',
  invert: false,
  highlightLinks: false,
  highlightHeadings: false,
  strongFocus: false,
  bigCursor: false,
  readingGuide: false,
  readingMask: false,
  stopAnimations: false,
  hideImages: false,
  textToSpeech: false,
};

/** Settings key → attribute name, e.g. textScale → data-a11y-text-scale. */
const attrName = (key: string) => `data-a11y-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

/**
 * The <html> attributes for a settings object. A setting at its default gets
 * no attribute, so the stylesheet only ever does work for what was chosen.
 */
export function a11yAttributes(settings: A11ySettings): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const [key, value] of Object.entries(settings) as [keyof A11ySettings, A11ySettings[keyof A11ySettings]][]) {
    if (value === DEFAULT_A11Y[key]) continue;
    attrs[attrName(key)] = value === true ? '' : String(value);
  }
  return attrs;
}

export function applyA11y(settings: A11ySettings) {
  const root = document.documentElement;
  for (const key of Object.keys(DEFAULT_A11Y)) root.removeAttribute(attrName(key));
  for (const [name, value] of Object.entries(a11yAttributes(settings))) root.setAttribute(name, value);
}

export function loadA11y(): A11ySettings {
  try {
    const raw = localStorage.getItem(A11Y_STORAGE_KEY);
    if (!raw) return DEFAULT_A11Y;
    const saved = JSON.parse(raw) as Partial<A11ySettings>;
    const merged = { ...DEFAULT_A11Y };
    for (const key of Object.keys(DEFAULT_A11Y) as (keyof A11ySettings)[]) {
      if (typeof saved[key] === typeof DEFAULT_A11Y[key]) (merged as Record<string, unknown>)[key] = saved[key];
    }
    if (!TEXT_SCALES.includes(merged.textScale)) merged.textScale = 100;
    return merged;
  } catch {
    return DEFAULT_A11Y;
  }
}

export function saveA11y(settings: A11ySettings) {
  try {
    localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode or blocked storage: settings still apply for this visit.
  }
}

/**
 * Inline <head> script: applies saved settings before first paint so a
 * reader who needs large text or high contrast never sees the page flash
 * without it. Mirrors `attrName` / `a11yAttributes` above.
 */
export const A11Y_INIT_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  A11Y_STORAGE_KEY
)})||'{}');var d=${JSON.stringify(DEFAULT_A11Y)};var r=document.documentElement;for(var k in d){if(!(k in s)||s[k]===d[k]||typeof s[k]!==typeof d[k])continue;r.setAttribute('data-a11y-'+k.replace(/[A-Z]/g,function(c){return '-'+c.toLowerCase()}),s[k]===true?'':String(s[k]));}}catch(e){}})();`;

/** How many settings differ from the defaults (for the button badge). */
export function changedCount(settings: A11ySettings) {
  return Object.keys(a11yAttributes(settings)).length;
}

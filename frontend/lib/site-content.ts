/**
 * Editable public pages, served by the Django API at `/v1/site-content/`.
 *
 * Like a survey template and its answers, each page row carries the form that
 * edits it (`schema`) and the values (`content`). The dashboard at
 * `/dashboard/konten` renders the form from the schema; the public pages read
 * the content. Nothing about the copy lives in this codebase: the starting
 * text is seeded by the backend (`seed_site_pages`).
 */

import type { Block } from '@/lib/publications';

export interface ImageValue {
  src: string;
  alt: string;
}

export interface LinkValue {
  label: string;
  href: string;
}

/* ------------------------------------------------------------------ schema */

/** A field inside a repeatable list item. */
export interface SubFieldDef {
  key: string;
  label: string;
  /** `image` here is a bare URL string; `textarea` accepts inline markup. */
  type: 'text' | 'textarea' | 'image';
  hint?: string;
}

export type FieldDef = { key: string; label: string; hint?: string } & (
  | { type: 'text' }
  /** Prose with `*italic*`, `**bold**` and `[label](href)`. */
  | { type: 'textarea' }
  /** Several paragraphs, edited as one text with blank lines between them. */
  | { type: 'paragraphs' }
  /** `{ src, alt }`; required unless `optional`. */
  | { type: 'image'; optional?: boolean }
  /** Repeatable items, e.g. FAQ entries or partner logos. */
  | { type: 'list'; itemLabel: string; fields: SubFieldDef[] }
  /** A full article body in the publication WYSIWYG editor. */
  | { type: 'blocks' }
);

export interface SchemaSection {
  title: string;
  fields: FieldDef[];
}

/** `/v1/site-content/` list row. */
export interface SitePageSummary {
  key: string;
  label: string;
  description: string;
  path: string;
  updated_by_name: string | null;
  updated_at: string | null;
}

/** `/v1/site-content/<key>/`. */
export interface SitePageRecord extends SitePageSummary {
  schema: SchemaSection[];
  content: Record<string, unknown>;
}

/* --------------------------------------------------------- content shapes */

/** What each seeded page's content holds; the backend fixture is the source. */
export interface SiteContentMap {
  situs: {
    footer_tagline: string;
    footer_copyright: string;
    footer_links: LinkValue[];
    partners: ImageValue[];
  };
  beranda: {
    hero_location: string;
    hero_title: string;
    hero_cta_label: string;
    klas_image: ImageValue;
    klas_title: string;
    klas_text: string;
    klas_cta_label: string;
    pub_title: string;
    pub_text: string;
    pub_link_label: string;
    partners_title: string;
    faq_title: string;
    faq_text: string;
    faq_items: { question: string; answer: string }[];
    faq_cta_label: string;
    faq_image: ImageValue;
  };
  'tentang-kami': {
    title: string;
    lead: string;
    ommha_title: string;
    ommha_paragraphs: string[];
    ommha_cta_label: string;
    mitra_title: string;
    mitra_text: string;
    contact_title: string;
    contact_text: string;
    contact_cta_label: string;
  };
  'hubungi-kami': {
    title: string;
    lead: string;
    contact_title: string;
    email: string;
    response_time: string;
    support_hours: string;
    before_title: string;
    before_text: string;
    links: LinkValue[];
  };
  'tentang-ommha': ArticleContent;
  'klasifikasi-ommha': ArticleContent;
}

export interface ArticleContent {
  title: string;
  description: string;
  cover: ImageValue;
  body: Block[];
}

export type SitePageKey = keyof SiteContentMap;
export type SiteContent<K extends SitePageKey> = SiteContentMap[K];

/* ------------------------------------------------------------------- fetch */

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || 'https://api.atlaskeswa.id'}/v1/site-content`;

/**
 * A page's content for a server component, rendered per request so CMS edits
 * show immediately. Throws when the API cannot serve it; the route's error
 * boundary takes over.
 */
export async function fetchSiteContent<K extends SitePageKey>(key: K): Promise<SiteContent<K>> {
  const res = await fetch(`${API_BASE}/${key}/`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Konten halaman "${key}" gagal dimuat (${res.status}).`);
  const record: SitePageRecord = await res.json();
  return record.content as unknown as SiteContent<K>;
}

/* ------------------------------------------------------------------ images */

const OPTIMIZED_HOSTS = /^https?:\/\/(api\.atlaskeswa\.id|(www\.)?atlaskeswa\.id|127\.0\.0\.1:8000|localhost:8000)\/media\//;

/**
 * next/image only optimizes site paths and the media hosts in next.config;
 * a URL pasted from anywhere else is served as-is instead of failing the page.
 */
export function isUnoptimizedImage(src: string) {
  return /^https?:\/\//.test(src) && !OPTIMIZED_HOSTS.test(src);
}

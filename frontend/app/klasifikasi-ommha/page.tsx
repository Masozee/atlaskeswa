import type { Metadata } from 'next';
import { ArticlePage } from '@/components/article-page';
import { fetchSiteContent } from '@/lib/site-content';

/* Copy, cover and body are edited in the CMS (/dashboard/konten/klasifikasi-ommha). */

export async function generateMetadata(): Promise<Metadata> {
  const content = await fetchSiteContent('klasifikasi-ommha');
  return { title: `${content.title} — OMMHA`, description: content.description };
}

export default async function KlasifikasiOmmhaPage() {
  const content = await fetchSiteContent('klasifikasi-ommha');
  return (
    <ArticlePage
      article={{
        title: content.title,
        description: content.description,
        cover: content.cover.src ? content.cover : undefined,
        body: content.body,
      }}
    />
  );
}

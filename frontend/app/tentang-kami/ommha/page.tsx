import type { Metadata } from 'next';
import { ArticlePage } from '@/components/article-page';
import { fetchSiteContent } from '@/lib/site-content';

/* Copy, cover and body are edited in the CMS (/dashboard/konten/tentang-ommha). */

export async function generateMetadata(): Promise<Metadata> {
  const content = await fetchSiteContent('tentang-ommha');
  return { title: `${content.title} — OMMHA`, description: content.description };
}

export default async function TentangOmmhaPage() {
  const content = await fetchSiteContent('tentang-ommha');
  return (
    <ArticlePage
      article={{
        title: content.title,
        description: content.description,
        parent: { href: '/tentang-kami', label: 'Tentang kami' },
        cover: content.cover.src ? content.cover : undefined,
        body: content.body,
      }}
    />
  );
}

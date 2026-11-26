import { HomePage } from './home-page';
import { fetchSiteContent } from '@/lib/site-content';

/**
 * Fetches the CMS copy on the server so the landing page paints with the
 * edited text, not a flash of the defaults; the page itself is interactive.
 */
export default async function Page() {
  const [content, site] = await Promise.all([fetchSiteContent('beranda'), fetchSiteContent('situs')]);
  return <HomePage content={content} site={site} />;
}

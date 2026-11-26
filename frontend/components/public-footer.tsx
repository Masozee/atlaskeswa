'use client';

import Link from 'next/link';
import Image from 'next/image';
import { PUBLIC_CONTAINER } from '@/lib/public-layout';
import { useSiteContent } from '@/hooks/use-site-content';

/** Footer for every public surface. Lifted out of the landing page so the two
 *  stay identical. Copy and links come from the CMS ("Seluruh situs"); it sits
 *  below the fold, so it reads them client-side on every page type. */
export function PublicFooter() {
  const site = useSiteContent('situs');
  return (
    <footer className="border-t py-10">
      <div className={PUBLIC_CONTAINER}>
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="relative h-8 w-8">
              <Image src="/OMMHA.png" alt="Logo OMMHA" fill sizes="32px" className="object-contain" />
            </div>
            <div>
              <div className="font-semibold">OMMHA</div>
              <div className="text-xs text-muted-foreground">{site?.footer_tagline}</div>
            </div>
          </div>
          <div className="flex items-center gap-6 text-sm text-muted-foreground">
            {(site?.footer_links ?? []).map((link) => (
              <Link key={`${link.href}-${link.label}`} href={link.href} className="hover:text-foreground transition-colors">
                {link.label}
              </Link>
            ))}
          </div>
          <div className="text-sm text-muted-foreground">
            {site?.footer_copyright}
          </div>
        </div>
      </div>
    </footer>
  );
}

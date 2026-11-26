import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { PublicNav } from '@/components/public-nav';
import { PublicFooter } from '@/components/public-footer';
import { DevNotice } from '@/components/dev-notice';
import { Button } from '@/components/ui/button';
import { PUBLIC_CONTAINER } from '@/lib/public-layout';
import { fetchSiteContent, isUnoptimizedImage } from '@/lib/site-content';
import { InlineText } from '@/components/inline-text';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';

/** Inline markup stripped, for meta tags. */
function plain(text: string) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*+/g, '');
}

export async function generateMetadata(): Promise<Metadata> {
  const content = await fetchSiteContent('tentang-kami');
  return { title: `${plain(content.title)} — OMMHA`, description: plain(content.lead) };
}

function Chapter({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      {/* Larger than the data pages' chapter labels: here the heading sits over
          prose at the same size, so it needs the extra step to outrank it. */}
      <h2 className="text-lg font-medium mb-4">{title}</h2>
      {children}
    </section>
  );
}

export default async function TentangKamiPage() {
  const [content, site] = await Promise.all([
    fetchSiteContent('tentang-kami'),
    fetchSiteContent('situs'),
  ]);

  return (
    <div className="font-geist min-h-screen bg-background">
      <DevNotice />
      <PublicNav />

      <main className={`${PUBLIC_CONTAINER} pb-24`}>
        <div className="pt-10 pb-12">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.08]">
            {content.title}
          </h1>
          <p className="mt-4 text-[0.9375rem] text-foreground/80 max-w-[62ch]">
            <InlineText text={content.lead} />
          </p>
        </div>

        <div className="border-t" />

        <div className="space-y-16 lg:space-y-20 pt-12 lg:pt-16">
          <Chapter title={<InlineText text={content.ommha_title} />}>
            <div className="space-y-4 text-[0.9375rem] text-foreground/80 leading-relaxed max-w-[68ch]">
              {content.ommha_paragraphs.map((text, index) => (
                <p key={index}>
                  <InlineText text={text} />
                </p>
              ))}
            </div>
            <Button asChild variant="outline" className="rounded-sm shadow-none gap-2 mt-6">
              <Link href="/tentang-kami/ommha">
                {content.ommha_cta_label}
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
              </Link>
            </Button>
          </Chapter>

          <Chapter title={content.mitra_title}>
            <p className="text-[0.9375rem] text-foreground/80 leading-relaxed max-w-[68ch] mb-8">
              <InlineText text={content.mitra_text} />
            </p>
            {/* Partner marks go monochrome: they are evidence of support, not the
                identity of this page. */}
            <div className="flex flex-wrap items-center gap-x-12 gap-y-8">
              {site.partners.map((logo, index) => (
                <div
                  key={`${logo.src}-${index}`}
                  className="relative h-12 w-28 grayscale opacity-70 transition-all duration-300 hover:grayscale-0 hover:opacity-100"
                >
                  <Image
                    src={logo.src}
                    alt={logo.alt}
                    fill
                    sizes="112px"
                    unoptimized={isUnoptimizedImage(logo.src)}
                    className="object-contain"
                  />
                </div>
              ))}
            </div>
          </Chapter>

          <Chapter title={content.contact_title}>
            <p className="text-[0.9375rem] text-foreground/80 leading-relaxed max-w-[68ch]">
              <InlineText text={content.contact_text} />
            </p>
            <Button asChild variant="outline" className="rounded-sm shadow-none gap-2 mt-6">
              <Link href="/hubungi-kami">
                {content.contact_cta_label}
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
              </Link>
            </Button>
          </Chapter>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

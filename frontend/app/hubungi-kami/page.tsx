import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicNav } from '@/components/public-nav';
import { PublicFooter } from '@/components/public-footer';
import { DevNotice } from '@/components/dev-notice';
import { PUBLIC_CONTAINER } from '@/lib/public-layout';
import { fetchSiteContent } from '@/lib/site-content';
import { InlineText } from '@/components/inline-text';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';

export async function generateMetadata(): Promise<Metadata> {
  const content = await fetchSiteContent('hubungi-kami');
  return {
    title: `${content.title} — OMMHA`,
    description: 'Kontak tim OMMHA untuk pertanyaan tentang data layanan kesehatan jiwa.',
  };
}

function Chapter({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      {/* Larger than the data pages' chapter labels: here the heading sits over
          prose at the same size, so it needs the extra step to outrank it. */}
      <h2 className="text-lg font-medium mb-4">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-[0.9375rem] mt-1">{children}</dd>
    </div>
  );
}

export default async function HubungiKamiPage() {
  const content = await fetchSiteContent('hubungi-kami');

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
          <Chapter title={content.contact_title}>
            <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Email">
                <a
                  href={`mailto:${content.email}`}
                  className="text-primary hover:underline underline-offset-4"
                >
                  {content.email}
                </a>
              </Field>
              <Field label="Waktu respon">{content.response_time}</Field>
              <Field label="Jam dukungan">{content.support_hours}</Field>
            </dl>
          </Chapter>

          <Chapter title={content.before_title}>
            <p className="text-[0.9375rem] text-foreground/80 leading-relaxed max-w-[68ch] mb-6">
              <InlineText text={content.before_text} />
            </p>
            <ul className="space-y-3">
              {content.links.map((link, index) => (
                <li key={index}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center gap-2 py-1 -my-1 text-[0.9375rem] font-medium hover:underline underline-offset-4"
                  >
                    {link.label}
                    <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
                  </Link>
                </li>
              ))}
            </ul>
          </Chapter>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

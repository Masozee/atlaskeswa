'use client';

import { use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { PageContentForm } from '@/components/site-content/page-content-form';
import { useSitePage } from '@/hooks/use-site-content';
import { useCurrentUser } from '@/hooks/use-auth';

export default function EditSitePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = use(params);
  const router = useRouter();
  const { data: page, isLoading, isError } = useSitePage(key);
  const { data: user, isLoading: userLoading } = useCurrentUser();

  const header = (
    <PageHeader
      breadcrumbs={[
        { label: 'Dasbor', href: '/dashboard' },
        { label: 'Halaman situs', href: '/dashboard/konten' },
        { label: page?.label ?? 'Edit' },
      ]}
    />
  );

  if (isLoading || userLoading) {
    return (
      <>
        {header}
        <div className="flex flex-1 items-center justify-center py-24">
          <div className="text-center">
            <div className="h-14 w-14 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
            <p className="text-sm text-muted-foreground">Memuat halaman...</p>
          </div>
        </div>
      </>
    );
  }

  if (isError || !page || user?.role !== 'ADMIN') {
    return (
      <>
        {header}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-24 text-center">
          <p className="text-sm text-muted-foreground">
            {user?.role !== 'ADMIN'
              ? 'Hanya admin yang dapat mengubah halaman situs.'
              : 'Halaman tidak ditemukan atau gagal dimuat.'}
          </p>
          <Button asChild variant="outline">
            <Link href="/dashboard/konten">Kembali ke Daftar Halaman</Link>
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-6 pt-6">
        <div>
          <h1 className="text-xl font-bold">Edit Halaman: {page.label}</h1>
          <p className="text-sm text-muted-foreground">
            {page.path}
            {page.updated_at && (
              <>
                {' '}· Terakhir diubah{' '}
                {new Date(page.updated_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                {page.updated_by_name && <> oleh {page.updated_by_name}</>}
              </>
            )}
          </p>
        </div>
        {/* Keyed by page so switching pages re-seeds the form. */}
        <PageContentForm key={page.key} record={page} onBack={() => router.push('/dashboard/konten')} />
      </div>
    </>
  );
}

'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrentUser } from '@/hooks/use-auth';
import { useSitePages } from '@/hooks/use-site-content';
import { HugeiconsIcon } from '@hugeicons/react';
import { Edit01Icon, LinkSquare02Icon, MoreHorizontalIcon } from '@hugeicons/core-free-icons';

export default function SitePagesAdminPage() {
  const { data: user } = useCurrentUser();
  const { data: pages, isLoading, isError } = useSitePages();

  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Dasbor', href: '/dashboard' }, { label: 'Halaman situs' }]} />
      <div className="flex flex-1 flex-col gap-4 p-4">
        <div>
          <h1 className="text-2xl font-bold">Halaman situs</h1>
          <p className="text-muted-foreground">
            Ubah teks dan gambar halaman publik. Perubahan langsung tampil setelah disimpan.
          </p>
        </div>

        {user && user.role !== 'ADMIN' ? (
          <p className="text-destructive">Hanya admin yang dapat mengubah halaman situs.</p>
        ) : (
          <>
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Halaman</TableHead>
                    <TableHead>Alamat</TableHead>
                    <TableHead>Terakhir diubah</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading && (
                    <TableRow>
                      <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                        Memuat…
                      </TableCell>
                    </TableRow>
                  )}
                  {isError && (
                    <TableRow>
                      <TableCell colSpan={4} className="py-10 text-center text-destructive">
                        Gagal memuat daftar halaman.
                      </TableCell>
                    </TableRow>
                  )}
                  {(pages ?? []).map((page) => {
                    const key = page.key;
                    return (
                      <TableRow key={key}>
                        <TableCell>
                          <Link href={`/dashboard/konten/${key}`} className="font-medium hover:underline underline-offset-4">
                            {page.label}
                          </Link>
                          <p className="text-xs text-muted-foreground">{page.description}</p>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{key === 'situs' ? 'Semua halaman' : page.path}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {page.updated_at
                            ? `${new Date(page.updated_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })}${page.updated_by_name ? ` · ${page.updated_by_name}` : ''}`
                            : '—'}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label={`Aksi untuk ${page.label}`}>
                                <HugeiconsIcon icon={MoreHorizontalIcon} size={16} />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link href={`/dashboard/konten/${key}`}>
                                  <HugeiconsIcon icon={Edit01Icon} size={16} />
                                  Edit
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <a href={page.path} target="_blank" rel="noopener noreferrer">
                                  <HugeiconsIcon icon={LinkSquare02Icon} size={16} />
                                  Lihat halaman
                                </a>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <p className="text-sm text-muted-foreground">
              {pages?.length ?? 0} halaman. Publikasi dikelola di{' '}
              <Link href="/dashboard/publikasi" className="text-primary hover:underline underline-offset-4">
                Semua Publikasi
              </Link>
              ; data peta, penyedia layanan, dan kecamatan berasal dari survei.
            </p>
          </>
        )}
      </div>
    </>
  );
}

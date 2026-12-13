'use client';

import { use, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSurveyResponse, useUpdateSurveyResponse } from '@/hooks/use-survey-responses';
import { useSurveyTemplate } from '@/hooks/use-survey-templates';
import { useCurrentUser } from '@/hooks/use-auth';
import { SurveyWizard } from '@/components/survey/SurveyWizard';
import { SurveyPointEditor } from '@/components/survey/SurveyPointEditor';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { responsesToAnswers, type StoredAnswer } from '@/lib/survey-answers';
import type { SurveyAnswers, SurveyTemplate } from '@/lib/types/survey-template';

function idOf(v: number | { id?: number } | undefined | null): number | undefined {
  if (typeof v === 'number') return v;
  return v?.id;
}

/**
 * Two ways to edit a response:
 * - partial (default): the saved answers are loaded and corrected in place.
 * - full (`?mode=full`): the questionnaire starts empty and is filled again
 *   from the first question. Only the answers are replaced, and only when
 *   saved; surveyor, facility, dates, coordinates, photos, status and notes
 *   stay as they are.
 */
export default function EditSurveyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { id } = use(params);
  const { mode } = use(searchParams);
  const fullEdit = mode === 'full';
  // Full edit asks before the old answers are overwritten; the wizard awaits
  // the answer through this resolver.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmResolver = useRef<((ok: boolean) => void) | null>(null);
  const askConfirm = () =>
    new Promise<boolean>((resolve) => {
      confirmResolver.current = resolve;
      setConfirmOpen(true);
    });
  const settleConfirm = (ok: boolean) => {
    confirmResolver.current?.(ok);
    confirmResolver.current = null;
    setConfirmOpen(false);
  };
  const responseId = Number(id);
  const router = useRouter();

  const { data: response, isLoading, error } = useSurveyResponse(responseId);
  const templateId = idOf(response?.template);
  const { data: template, isLoading: templateLoading } = useSurveyTemplate(templateId);
  const updateResponse = useUpdateSurveyResponse(responseId);
  const { data: currentUser, isLoading: userLoading } = useCurrentUser();

  const breadcrumbs = [
    { label: 'Dasbor', href: '/dashboard' },
    { label: 'Survei', href: '/dashboard/survey' },
    { label: `${fullEdit ? 'Edit Penuh' : 'Edit Sebagian'} #${id}` },
  ];
  // PageHeader needs the sidebar, which temporary editors don't get.
  const header = currentUser?.role === 'TEMP_EDITOR' ? null : <PageHeader breadcrumbs={breadcrumbs} />;

  if (isLoading || templateLoading || userLoading) {
    return (
      <>
        {header}
        <div className="flex flex-1 items-center justify-center py-24">
          <div className="text-center">
            <div className="h-14 w-14 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
            <p className="text-sm text-muted-foreground">Memuat survei...</p>
          </div>
        </div>
      </>
    );
  }

  if (error || !response || !template) {
    return (
      <>
        {header}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-24 text-center">
          <p className="text-sm text-muted-foreground">Survei tidak ditemukan atau gagal dimuat.</p>
          <Button asChild variant="outline">
            <Link href="/dashboard/survey">Kembali ke Daftar Survei</Link>
          </Button>
        </div>
      </>
    );
  }

  // DRAFT / REJECTED responses are editable by their surveyor; admins can
  // correct a response at any status (backend enforces the same rule).
  const status = response.verification_status;
  const isAdmin = currentUser?.role === 'ADMIN';
  // A temporary editor is issued for this one survey so it can be fixed
  // whatever its status; the API refuses it for any other survey.
  const isTempEditor =
    currentUser?.role === 'TEMP_EDITOR' && currentUser.temp_access?.survey_id === responseId;
  const lockedStatus = status !== 'DRAFT' && status !== 'REJECTED';
  const editable = !lockedStatus || isAdmin || isTempEditor;
  if (!editable) {
    return (
      <>
        {header}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-24 text-center">
          <p className="max-w-md text-sm text-muted-foreground">
            Survei ini sudah diajukan atau terverifikasi, sehingga tidak dapat diubah.
          </p>
          <Button asChild variant="outline">
            <Link href={`/dashboard/survey/${id}`}>Lihat Detail</Link>
          </Button>
        </div>
      </>
    );
  }

  const initialAnswers: SurveyAnswers = fullEdit
    ? {}
    : responsesToAnswers((response.answers as unknown as StoredAnswer[]) ?? []);

  const handleSubmit = async (answers: SurveyAnswers) => {
    if (fullEdit && !(await askConfirm())) {
      throw new Error('Penyimpanan dibatalkan.');
    }
    await updateResponse.mutateAsync({
      survey_date: response.survey_date,
      survey_period_start: response.survey_period_start,
      survey_period_end: response.survey_period_end,
      surveyor_notes: response.surveyor_notes,
      answers,
    });
  };

  return (
    <>
      {header}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-6 pt-6">
        <div>
          <h1 className="text-xl font-bold">
            {fullEdit ? 'Edit Penuh' : 'Edit Sebagian'} Survei #{id}
          </h1>
          <p className="text-sm text-muted-foreground">
            {response.service_name ?? 'Fasilitas'} · {response.status_display ?? status}
          </p>
        </div>
        <div className="flex items-start justify-between gap-4 rounded-md border px-4 py-3 text-sm">
          <p className="text-muted-foreground">
            {fullEdit
              ? 'Kuesioner dimulai dari awal dengan jawaban kosong. Jawaban lama baru diganti saat Anda menyimpan; surveyor, fasilitas, tanggal, koordinat, foto, status dan catatan tetap.'
              : 'Jawaban tersimpan dimuat untuk perbaikan kecil. Untuk mengisi ulang seluruh kuesioner, gunakan Edit Penuh.'}
          </p>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link href={fullEdit ? `/dashboard/survey/${id}/edit` : `/dashboard/survey/${id}/edit?mode=full`}>
              {fullEdit ? 'Edit Sebagian' : 'Edit Penuh'}
            </Link>
          </Button>
        </div>
        {lockedStatus && !isTempEditor && (
          <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Survei ini berstatus {response.status_display ?? status}. Sebagai admin Anda dapat
            mengoreksinya; statusnya tidak berubah dan setiap perubahan tercatat di log audit.
          </div>
        )}
        <SurveyPointEditor
          responseId={responseId}
          latitude={response.latitude}
          longitude={response.longitude}
        />
        {/* One question at a time, as on the mobile app: changing an answer
            re-routes the questions after it. */}
        <SurveyWizard
          // A new key remounts the wizard when switching mode.
          key={fullEdit ? 'full' : 'partial'}
          fresh={fullEdit}
          submitLabel={fullEdit ? 'Simpan & Ganti Semua Jawaban' : undefined}
          template={template as SurveyTemplate}
          initialAnswers={initialAnswers}
          onSave={handleSubmit}
          // A temporary editor has no detail page to return to; it stays here.
          onSaved={isTempEditor ? undefined : () => router.push(`/dashboard/survey/${id}`)}
          onBack={isTempEditor ? undefined : () => router.push(`/dashboard/survey/${id}`)}
        />
      </div>
      <AlertDialog open={confirmOpen} onOpenChange={(open) => !open && settleConfirm(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ganti semua jawaban survei #{id}?</AlertDialogTitle>
            <AlertDialogDescription>
              Semua jawaban lama dihapus dan diganti dengan jawaban yang baru Anda isi. Surveyor,
              fasilitas, tanggal, koordinat, foto, status dan catatan tidak berubah. Perubahan
              tercatat di log audit, tetapi jawaban lama tidak dapat dipulihkan dari sini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => settleConfirm(false)}>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => settleConfirm(true)}
            >
              Ganti Semua Jawaban
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

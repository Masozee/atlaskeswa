'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSurveyResponse, useUpdateSurveyResponse } from '@/hooks/use-survey-responses';
import { useSurveyTemplate } from '@/hooks/use-survey-templates';
import { useCurrentUser } from '@/hooks/use-auth';
import { SurveyWizard } from '@/components/survey/SurveyWizard';
import { SurveyPointEditor } from '@/components/survey/SurveyPointEditor';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { responsesToAnswers, type StoredAnswer } from '@/lib/survey-answers';
import type { SurveyAnswers, SurveyTemplate } from '@/lib/types/survey-template';

function idOf(v: number | { id?: number } | undefined | null): number | undefined {
  if (typeof v === 'number') return v;
  return v?.id;
}

export default function EditSurveyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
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
    { label: `Edit #${id}` },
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

  const initialAnswers: SurveyAnswers = responsesToAnswers(
    (response.answers as unknown as StoredAnswer[]) ?? [],
  );

  const handleSubmit = async (answers: SurveyAnswers) => {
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
          <h1 className="text-xl font-bold">Edit Survei #{id}</h1>
          <p className="text-sm text-muted-foreground">
            {response.service_name ?? 'Fasilitas'} · {response.status_display ?? status}
          </p>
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
          template={template as SurveyTemplate}
          initialAnswers={initialAnswers}
          onSave={handleSubmit}
          // A temporary editor has no detail page to return to; it stays here.
          onSaved={isTempEditor ? undefined : () => router.push(`/dashboard/survey/${id}`)}
          onBack={isTempEditor ? undefined : () => router.push(`/dashboard/survey/${id}`)}
        />
      </div>
    </>
  );
}

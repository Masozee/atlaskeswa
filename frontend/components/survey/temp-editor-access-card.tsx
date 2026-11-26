'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Copy01Icon, Key01Icon, Tick02Icon } from 'hugeicons-react';
import { Badge } from '@/components/ui/badge';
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
import {
  useGenerateTempEditorAccess,
  useRevokeTempEditorAccess,
  useTempEditorAccess,
} from '@/hooks/use-temp-editor-access';

/** DD-MM-YYYY HH:mm in the viewer's local time. */
function formatDateTime(iso?: string) {
  if (!iso) return '-';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function CopyField({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Gagal menyalin ke papan klip');
    }
  };
  return (
    <div>
      <div className="text-xs font-medium text-muted-foreground mb-1">{label}</div>
      <div className="flex items-center gap-1 rounded-md border bg-muted/40 pl-2">
        <span className={`flex-1 truncate text-sm ${mono ? 'font-mono' : 'font-medium'}`}>{value}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={copy}
          aria-label={`Salin ${label.toLowerCase()}`}
        >
          {copied ? <Tick02Icon className="h-4 w-4" /> : <Copy01Icon className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

export function TempEditorAccessCard({ surveyId }: { surveyId: number }) {
  const { data: access, isLoading } = useTempEditorAccess(surveyId);
  const generate = useGenerateTempEditorAccess(surveyId);
  const revoke = useRevokeTempEditorAccess(surveyId);
  // The password only exists in the POST response; keep it until the page is left.
  const [password, setPassword] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const email = access?.email ?? `${surveyId}@atlaskeswa.id`;
  const exists = access?.exists === true;
  const active = exists && access?.is_active === true;

  const handleGenerate = () => {
    generate.mutate(undefined, {
      onSuccess: (data) => {
        setPassword(data.password ?? null);
        toast.success('Akses editor sementara dibuat. Salin kata sandinya sekarang.');
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : 'Gagal membuat akses'),
    });
  };

  const [copiedAll, setCopiedAll] = useState(false);
  const copyAll = async () => {
    if (!password) return;
    const text = [
      `Akses editor sementara Survei #${surveyId}`,
      `URL: ${window.location.origin}/dashboard/survey/${surveyId}`,
      `Username: ${email}`,
      `Kata sandi: ${password}`,
      access?.expires_at ? `Berlaku hingga: ${formatDateTime(access.expires_at)}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1500);
      toast.success('Detail akses disalin.');
    } catch {
      toast.error('Gagal menyalin ke papan klip');
    }
  };

  const handleRevoke = () => {
    revoke.mutate(undefined, {
      onSuccess: () => {
        setPassword(null);
        toast.success('Akses editor sementara dicabut.');
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : 'Gagal mencabut akses'),
    });
  };

  return (
    <div className="bg-white rounded-lg p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Akses Editor Sementara</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Akun yang hanya dapat mengedit survei ini, berlaku 2 hari.
          </p>
        </div>
        {exists && (
          <Badge variant={active ? 'default' : 'outline'}>{active ? 'Aktif' : 'Nonaktif'}</Badge>
        )}
      </div>

      {isLoading ? (
        <div className="h-16 animate-pulse rounded-md bg-muted" />
      ) : (
        <>
          <CopyField label="Email" value={email} />

          {password && (
            <>
              <CopyField label="Kata Sandi" value={password} />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full gap-2"
                onClick={copyAll}
              >
                {copiedAll ? <Tick02Icon className="h-4 w-4" /> : <Copy01Icon className="h-4 w-4" />}
                {copiedAll ? 'Tersalin' : 'Salin URL, Username & Kata Sandi'}
              </Button>
              <p className="text-xs text-amber-700">
                Salin sekarang. Kata sandi tidak dapat ditampilkan lagi; buat ulang bila hilang.
              </p>
            </>
          )}

          {exists && (
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">
                {active ? 'Berlaku Hingga' : 'Berakhir'}
              </div>
              <div className="text-sm font-medium">{formatDateTime(access?.expires_at)}</div>
              {access?.created_by_name && (
                <div className="text-xs text-muted-foreground mt-0.5">
                  Dibuat oleh {access.created_by_name}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Button
              size="sm"
              className="gap-2"
              onClick={handleGenerate}
              disabled={generate.isPending}
            >
              <Key01Icon className="h-4 w-4" />
              {generate.isPending
                ? 'Membuat...'
                : exists
                  ? 'Buat Ulang Kata Sandi'
                  : 'Buat Akses Sementara'}
            </Button>
            {active && (
              <Button
                size="sm"
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmRevoke(true)}
                disabled={revoke.isPending}
              >
                Cabut Akses
              </Button>
            )}
          </div>
          {exists && (
            <p className="text-xs text-muted-foreground">
              Membuat ulang kata sandi memperpanjang masa berlaku 2 hari dan mengakhiri sesi lama.
            </p>
          )}
        </>
      )}

      <AlertDialog open={confirmRevoke} onOpenChange={setConfirmRevoke}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cabut akses editor sementara?</AlertDialogTitle>
            <AlertDialogDescription>
              {email} tidak akan bisa masuk atau menyimpan perubahan lagi. Anda dapat membuat akses
              baru kapan saja.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleRevoke}>Cabut</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

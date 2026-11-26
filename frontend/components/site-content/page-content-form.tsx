'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ContentField } from '@/components/site-content/content-fields';
import { useSaveSitePage } from '@/hooks/use-site-content';
import type { FieldDef, ImageValue, SitePageRecord } from '@/lib/site-content';

/** Problems the API would refuse anyway, caught before the round trip. */
function validate(fields: FieldDef[], content: Record<string, unknown>): string[] {
  const errors: string[] = [];
  for (const field of fields) {
    const value = content[field.key];
    if (field.type === 'image' && !field.optional && !(value as ImageValue | undefined)?.src?.trim()) {
      errors.push(`${field.label}: gambar wajib diisi.`);
    }
    if (field.type === 'list') {
      const imageKeys = field.fields.filter((sub) => sub.type === 'image').map((sub) => sub.key);
      ((value as Record<string, string>[] | undefined) ?? []).forEach((item, index) => {
        if (imageKeys.some((key) => !item[key]?.trim())) {
          errors.push(`${field.label} #${index + 1}: gambar wajib diisi.`);
        }
      });
    }
  }
  return errors;
}

function firstError(error: unknown): string {
  const errors = (error as { errors?: Record<string, unknown> })?.errors;
  if (errors && typeof errors === 'object') {
    for (const messages of Object.values(errors)) {
      const message = Array.isArray(messages) ? messages[0] : messages;
      if (typeof message === 'string') return message;
    }
  }
  return error instanceof Error ? error.message : 'Gagal menyimpan.';
}

/** An empty value of the right shape, for a field the saved content lacks. */
function emptyValue(field: FieldDef): unknown {
  switch (field.type) {
    case 'paragraphs':
    case 'list':
    case 'blocks':
      return [];
    case 'image':
      return { src: '', alt: '' };
    default:
      return '';
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The editor for one public page, built from the page's schema like a survey
 * from its template. Every section sits on one page; only changed fields are
 * sent on save.
 */
export function PageContentForm({ record, onBack }: { record: SitePageRecord; onBack: () => void }) {
  const save = useSaveSitePage(record.key);
  const fields = useMemo(() => record.schema.flatMap((section) => section.fields), [record.schema]);
  const initial = useMemo(
    () => Object.fromEntries(fields.map((field) => [field.key, record.content[field.key] ?? emptyValue(field)])),
    [fields, record.content]
  );
  const [content, setContent] = useState<Record<string, unknown>>(initial);
  const [saved, setSaved] = useState<Record<string, unknown>>(initial);
  // Re-seeds the uncontrolled rich-text editor when its value is replaced.
  const [editorKey, setEditorKey] = useState(0);

  const changedKeys = fields.map((field) => field.key).filter((key) => !same(content[key], saved[key]));
  const dirty = changedKeys.length > 0;

  // Leaving with unsaved edits asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = (key: string, value: unknown) => setContent((prev) => ({ ...prev, [key]: value }));
  const undo = (key: string) => {
    set(key, saved[key]);
    setEditorKey((k) => k + 1);
  };

  async function handleSave() {
    const errors = validate(fields, content);
    if (errors.length) {
      toast.error(errors[0]);
      return;
    }
    try {
      await save.mutateAsync(Object.fromEntries(changedKeys.map((key) => [key, content[key]])));
      setSaved(content);
      toast.success('Perubahan disimpan dan langsung tampil di situs');
    } catch (error) {
      toast.error(firstError(error));
    }
  }

  function handleBack() {
    if (dirty && !window.confirm('Ada perubahan yang belum disimpan. Tinggalkan halaman ini?')) return;
    onBack();
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      {/* Section index: the page is long, so jump rather than step. */}
      {record.schema.length > 1 && (
        <nav aria-label="Bagian" className="flex flex-wrap gap-2">
          {record.schema.map((section, index) => (
            <a
              key={section.title}
              href={`#bagian-${index + 1}`}
              className="rounded-md border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              {section.title}
            </a>
          ))}
        </nav>
      )}

      <div className="space-y-12">
        {record.schema.map((section, index) => (
          <section key={section.title} id={`bagian-${index + 1}`} className="scroll-mt-20 space-y-6">
            <div className="border-b pb-4">
              <p className="text-sm text-muted-foreground">
                Bagian {index + 1} dari {record.schema.length}
              </p>
              <h2 className="text-xl font-semibold">{section.title}</h2>
            </div>
            <div className="space-y-8">
              {section.fields.map((field) => (
                <ContentField
                  key={field.key}
                  field={field}
                  value={content[field.key]}
                  onChange={(value) => set(field.key, value)}
                  changed={changedKeys.includes(field.key)}
                  onUndo={() => undo(field.key)}
                  editorKey={editorKey}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Actions stay in reach on a long page. */}
      <div className="sticky bottom-0 z-10 flex items-center justify-between gap-4 border-t bg-background/95 py-4 pr-16 backdrop-blur xl:pr-0">
        <Button variant="outline" onClick={handleBack}>
          ← Kembali
        </Button>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-muted-foreground sm:inline">
            {dirty ? `${changedKeys.length} kolom belum disimpan` : 'Semua perubahan tersimpan'}
          </span>
          <Button variant="outline" asChild>
            <a href={record.path} target="_blank" rel="noopener noreferrer">
              Lihat halaman
            </a>
          </Button>
          <Button onClick={handleSave} disabled={save.isPending || !dirty}>
            {save.isPending ? 'Menyimpan...' : 'Simpan Perubahan'}
          </Button>
        </div>
      </div>
    </div>
  );
}

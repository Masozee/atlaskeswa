'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AssetInput } from '@/components/publications/asset-input';
import { RichBodyEditor } from '@/components/publications/rich-body-editor';
import type { Block } from '@/lib/publications';
import type { FieldDef, ImageValue, SubFieldDef } from '@/lib/site-content';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons';

type Item = Record<string, string>;

function FieldShell({
  label,
  htmlFor,
  hint,
  changed,
  onUndo,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  changed?: boolean;
  onUndo?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 min-h-6">
        <Label htmlFor={htmlFor} className="gap-2 text-base font-medium">
          {label}
          {changed && (
            <span className="rounded-sm bg-[#00979D]/10 px-1.5 py-0.5 text-[0.6875rem] font-medium text-[#00979D]">
              Belum disimpan
            </span>
          )}
        </Label>
        {changed && onUndo && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 gap-1 px-2 text-xs text-muted-foreground"
            onClick={onUndo}
          >
            <HugeiconsIcon icon={RefreshIcon} size={12} />
            Batalkan
          </Button>
        )}
      </div>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Paragraphs edited as one text; keeps its own string so blank lines survive typing. */
function ParagraphsInput({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(() => value.join('\n\n'));
  const [last, setLast] = useState(value);
  // Re-seed when the value is replaced from outside (revert, reset).
  if (value !== last) {
    setLast(value);
    if (JSON.stringify(value) !== JSON.stringify(splitParagraphs(text))) setText(value.join('\n\n'));
  }
  return (
    <Textarea
      id={id}
      rows={12}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const next = splitParagraphs(event.target.value);
        setLast(next);
        onChange(next);
      }}
    />
  );
}

function splitParagraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function ImageInput({ id, value, onChange }: { id: string; value: ImageValue; onChange: (v: ImageValue) => void }) {
  return (
    <div className="space-y-2">
      <AssetInput kind="image" id={id} value={value.src} onChange={(src) => onChange({ ...value, src })} />
      <Input
        aria-label="Teks alternatif"
        placeholder="Teks alternatif: jelaskan isi gambar"
        value={value.alt}
        onChange={(event) => onChange({ ...value, alt: event.target.value })}
      />
    </div>
  );
}

function SubField({
  id,
  field,
  value,
  onChange,
}: {
  id: string;
  field: SubFieldDef;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{field.label}</Label>
      {field.type === 'text' && <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} />}
      {field.type === 'textarea' && (
        <Textarea id={id} rows={4} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.type === 'image' && <AssetInput kind="image" id={id} value={value} onChange={(src) => onChange(src)} />}
      {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
    </div>
  );
}

function ListInput({
  id,
  itemLabel,
  fields,
  value,
  onChange,
}: {
  id: string;
  itemLabel: string;
  fields: SubFieldDef[];
  value: Item[];
  onChange: (v: Item[]) => void;
}) {
  const update = (index: number, key: string, next: string) =>
    onChange(value.map((item, i) => (i === index ? { ...item, [key]: next } : item)));
  const move = (index: number, delta: number) => {
    const next = [...value];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {value.map((item, index) => (
        <div key={index} className="rounded-md border bg-muted/20 p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              {itemLabel} {index + 1}
            </span>
            <div className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label="Naikkan"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <HugeiconsIcon icon={ArrowUp01Icon} size={14} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label="Turunkan"
                disabled={index === value.length - 1}
                onClick={() => move(index, 1)}
              >
                <HugeiconsIcon icon={ArrowDown01Icon} size={14} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-destructive hover:text-destructive"
                aria-label={`Hapus ${itemLabel.toLowerCase()}`}
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                <HugeiconsIcon icon={Delete02Icon} size={14} />
              </Button>
            </div>
          </div>
          {fields.map((field) => (
            <SubField
              key={field.key}
              id={`${id}-${index}-${field.key}`}
              field={field}
              value={item[field.key] ?? ''}
              onChange={(next) => update(index, field.key, next)}
            />
          ))}
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => onChange([...value, Object.fromEntries(fields.map((field) => [field.key, '']))])}
      >
        <HugeiconsIcon icon={Add01Icon} size={14} />
        Tambah {itemLabel.toLowerCase()}
      </Button>
    </div>
  );
}

/**
 * One CMS field, rendered by its schema type. `changed` marks an unsaved
 * edit; `onUndo` puts the saved value back.
 */
export function ContentField({
  field,
  value,
  onChange,
  changed,
  onUndo,
  editorKey,
}: {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  changed: boolean;
  onUndo: () => void;
  /** Bumped when the body is replaced from outside, to re-seed the uncontrolled editor. */
  editorKey?: number;
}) {
  const id = `field-${field.key}`;
  return (
    <FieldShell label={field.label} htmlFor={id} hint={field.hint} changed={changed} onUndo={onUndo}>
      {field.type === 'text' && (
        <Input id={id} value={value as string} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.type === 'textarea' && (
        <Textarea id={id} rows={5} value={value as string} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.type === 'paragraphs' && (
        <ParagraphsInput id={id} value={value as string[]} onChange={onChange} />
      )}
      {field.type === 'image' && <ImageInput id={id} value={value as ImageValue} onChange={onChange} />}
      {field.type === 'list' && (
        <ListInput
          id={id}
          itemLabel={field.itemLabel}
          fields={field.fields}
          value={value as Item[]}
          onChange={onChange}
        />
      )}
      {field.type === 'blocks' && (
        <RichBodyEditor key={editorKey} initialBlocks={value as Block[]} onChange={onChange} />
      )}
    </FieldShell>
  );
}

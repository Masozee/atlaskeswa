'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { DynamicQuestion } from './DynamicQuestion';
import {
  buildQuestionsMap,
  getActiveSections,
  getFlowItems,
  type FlowItem,
} from '@/lib/utils/flow-items';
import type {
  Question,
  QuestionOption,
  SurveyAnswers,
  SurveyTemplate,
} from '@/lib/types/survey-template';

/**
 * Detail questions repeat once per classification loop and are stored under
 * "ctx|code". Same rule as the mobile app: letter-suffixed codes (RQA, IQC)
 * and numbered variants (SOQB1, SRQF1), but not root codes like SDQ9 or RQ10.
 */
const isDetailQuestion = (code: string) => /^[A-Z]+Q[A-Z]\d*$/.test(code) || /^SDBQ\d+$/.test(code);

const storageKeyOf = (code: string, ctx: string) => (isDetailQuestion(code) && ctx ? `${ctx}|${code}` : code);

const isEmptyAnswer = (value: unknown) =>
  value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);

const toUpper = (text?: string) => (text ? text.toUpperCase() : '');
const toSentenceCase = (text?: string) => (text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : '');

type Position = { sectionId: number; index: number };

/** One stop on the path through the questionnaire, for progress and the jump list. */
interface PathStop extends Position {
  item: FlowItem;
  sectionName: string;
}

type QuestionItem = Extract<FlowItem, { kind: 'question' }>;

/** Stable identity of a question on the path: survives other stops shifting. */
const questionIdOf = (item: QuestionItem) => `${item.contextKey ?? ''}|${item.question.code}`;

/** Flow conditions look answers up by plain code; detail answers live under
 * "ctx|code", so expose each under its plain code too (first loop wins). */
function resolveAnswers(answers: SurveyAnswers): SurveyAnswers {
  const resolved: SurveyAnswers = { ...answers };
  for (const [key, value] of Object.entries(answers)) {
    if (!key.includes('|')) continue;
    const plain = key.split('|')[1];
    if (plain && !resolved[plain]) resolved[plain] = value;
  }
  return resolved;
}

/** The whole path for a set of answers, section by section. */
function buildPath(
  sections: NonNullable<SurveyTemplate['sections']>,
  answers: SurveyAnswers,
  questionsMap: ReturnType<typeof buildQuestionsMap>,
): PathStop[] {
  const resolved = resolveAnswers(answers);
  const active = getActiveSections(sections, resolved, questionsMap);
  return active.flatMap((section) =>
    getFlowItems(section, resolved, questionsMap, sections, answers).map((item, index) => ({
      sectionId: section.id,
      index,
      item,
      sectionName: toSentenceCase(section.name || section.title || 'Bagian'),
    }))
  );
}

const questionIdsOf = (path: PathStop[]) =>
  path.flatMap((s) => (s.item.kind === 'question' ? [questionIdOf(s.item)] : []));

/**
 * Split saved answers into values and "other" texts, shaped the way the flow
 * engine and the inputs expect: single choice as a scalar, multiple choice as
 * a list, and only detail questions keyed by context.
 */
function prepareAnswers(initial: SurveyAnswers, template: SurveyTemplate) {
  const byCode = new Map<string, Question>();
  template.sections?.forEach((section) => section.questions?.forEach((q) => byCode.set(q.code, q)));

  const answers: SurveyAnswers = {};
  const otherTexts: Record<string, string> = {};

  for (const [rawKey, value] of Object.entries(initial)) {
    if (rawKey.endsWith('__other_text')) {
      const baseKey = rawKey.replace('__other_text', '');
      if (typeof value !== 'string') continue;
      try {
        const parsed = JSON.parse(value);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [choiceValue, text] of Object.entries(parsed)) {
            if (typeof text === 'string') otherTexts[`${baseKey}__choice_${choiceValue}`] = text;
          }
          continue;
        }
      } catch {
        // Older responses store one plain "other" text.
      }
      otherTexts[baseKey] = value;
      continue;
    }

    const code = rawKey.includes('|') ? rawKey.split('|').pop()! : rawKey;
    const key = isDetailQuestion(code) ? rawKey : code;
    const question = byCode.get(code);
    let next = value;
    if (question?.answer_type === 'SINGLE_CHOICE' && Array.isArray(value)) next = value[0] ?? '';
    if (question?.answer_type === 'MULTIPLE_CHOICE' && !Array.isArray(value) && !isEmptyAnswer(value)) {
      next = [String(value)];
    }
    if (answers[key] === undefined) answers[key] = next;
  }
  return { answers, otherTexts };
}

function selectedOtherChoices(question: Question, answer: unknown): QuestionOption[] {
  const choices = question.choices || question.options || [];
  return choices.filter((choice) =>
    choice.has_other_input && (Array.isArray(answer) ? answer.includes(choice.value) : answer === choice.value)
  );
}

function otherInputType(code: string, choice: QuestionOption) {
  if (code === 'Q15' && choice.value === 'TANGGAL') return 'date';
  if (code === 'Q15' && choice.value === 'TIDAK_DIKETAHUI') return 'integer';
  return choice.other_input_type || 'text';
}

interface SurveyWizardProps {
  template: SurveyTemplate;
  /** Saved answers as `responsesToAnswers` returns them. */
  initialAnswers: SurveyAnswers;
  /** Persist the answers payload; throw to report a failure. */
  onSave: (answers: SurveyAnswers) => Promise<void>;
  onSaved?: () => void;
  onBack?: () => void;
  submitLabel?: string;
  /**
   * Filling the questionnaire again from scratch (full edit). Nothing is
   * "new" against an empty start, so re-route markers and toasts stay off.
   */
  fresh?: boolean;
}

/**
 * The questionnaire one question at a time, as in the mobile app. The path is
 * rebuilt from the answers on every change, so changing an answer re-routes
 * the questions that follow it (new branches open, closed ones drop out).
 */
export function SurveyWizard({
  template,
  initialAnswers,
  onSave,
  onSaved,
  onBack,
  submitLabel = 'Simpan Perubahan',
  fresh = false,
}: SurveyWizardProps) {
  const sections = useMemo(() => template.sections ?? [], [template.sections]);
  const prepared = useMemo(() => prepareAnswers(initialAnswers, template), [initialAnswers, template]);
  const [answers, setAnswers] = useState<SurveyAnswers>(prepared.answers);
  const [otherTexts, setOtherTexts] = useState<Record<string, string>>(prepared.otherTexts);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [position, setPosition] = useState<Position | null>(null);
  const [history, setHistory] = useState<Position[]>([]);
  const [atEnd, setAtEnd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const questionsMap = useMemo(() => buildQuestionsMap(sections), [sections]);

  // The whole current path, section by section.
  const path = useMemo(() => buildPath(sections, answers, questionsMap), [sections, answers, questionsMap]);

  // The path as saved. A question not on it was opened by this revision.
  const baselineIds = useMemo(
    () => new Set(questionIdsOf(buildPath(sections, prepared.answers, questionsMap))),
    [sections, prepared.answers, questionsMap]
  );
  const isNewStop = (s: PathStop) =>
    !fresh && s.item.kind === 'question' && !baselineIds.has(questionIdOf(s.item));
  const isAnswered = (s: PathStop) =>
    s.item.kind === 'question' &&
    !isEmptyAnswer(answers[storageKeyOf(s.item.question.code, s.item.contextKey ?? '')]);

  const sectionIds = useMemo(() => [...new Set(path.map((stop) => stop.sectionId))], [path]);

  // Where we are. An answer change can shorten the current section's path, so
  // fall back to the nearest stop that still exists.
  const currentStopIndex = useMemo(() => {
    if (!path.length) return -1;
    if (!position) return 0;
    const exact = path.findIndex((s) => s.sectionId === position.sectionId && s.index === position.index);
    if (exact >= 0) return exact;
    const sameSection = path.filter((s) => s.sectionId === position.sectionId);
    if (sameSection.length) return path.indexOf(sameSection[sameSection.length - 1]);
    return 0;
  }, [path, position]);
  const stop = currentStopIndex >= 0 ? path[currentStopIndex] : undefined;
  const item = stop?.item;

  // Questions only: the count a person thinks in.
  const questionStops = path.filter((s) => s.item.kind === 'question');
  const questionNumber = stop ? questionStops.filter((s) => path.indexOf(s) <= currentStopIndex).length : 0;

  const contextLabel = useMemo(() => {
    if (!item || item.kind === 'end_survey' || !item.contextKey) return null;
    for (const section of sections) {
      for (const question of section.questions ?? []) {
        const choice = question.choices?.find((c) => c.value === item.contextKey);
        if (choice) return choice.mtc_code_display || `${choice.value} — ${choice.label}`;
      }
    }
    return item.contextKey;
  }, [item, sections]);

  /* ---------------------------------------------------------- answers */

  const handleAnswerChange = (question: Question, value: SurveyAnswers[string], ctx: string) => {
    const key = storageKeyOf(question.code, ctx);
    const nextAnswers = { ...answers, [key]: value };
    setAnswers(nextAnswers);
    setDirty(true);

    // Say when this answer re-routed the questionnaire: steps may come and go.
    const before = new Set(questionIdsOf(path));
    const after = new Set(questionIdsOf(buildPath(sections, nextAnswers, questionsMap)));
    const added = [...after].filter((id) => !before.has(id)).length;
    const removed = [...before].filter((id) => !after.has(id)).length;
    if (!fresh && (added || removed)) {
      const parts = [
        added ? `+${added} pertanyaan baru` : '',
        removed ? `−${removed} pertanyaan tidak berlaku lagi` : '',
      ].filter(Boolean);
      toast.info(`Alur berubah karena jawaban ${question.code}: ${parts.join(', ')}`, { id: 'flow-change' });
    }

    // Drop "other" texts of choices that are no longer selected.
    if (question.choices?.some((c) => c.has_other_input)) {
      setOtherTexts((prev) => {
        const next = { ...prev };
        for (const choice of question.choices ?? []) {
          if (!choice.has_other_input) continue;
          const selected = Array.isArray(value) ? value.includes(choice.value) : value === choice.value;
          if (!selected) delete next[`${key}__choice_${choice.value}`];
        }
        const firstOther = question.choices?.find((c) => c.has_other_input);
        if (firstOther) {
          const selected = Array.isArray(value) ? value.includes(firstOther.value) : value === firstOther.value;
          if (!selected) delete next[key];
        }
        return next;
      });
    }

    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  /** Problem with one question's answer, or null. */
  const problemWith = (question: Question, ctx: string): string | null => {
    const key = storageKeyOf(question.code, ctx);
    const answer = answers[key];
    if (question.is_required && isEmptyAnswer(answer)) return 'Pertanyaan ini wajib diisi';
    for (const choice of selectedOtherChoices(question, answer)) {
      const text = String(otherTexts[`${key}__choice_${choice.value}`] ?? otherTexts[key] ?? '').trim();
      if (!text) return 'Input tambahan wajib diisi';
      const type = otherInputType(question.code, choice);
      if (type === 'integer' && !/^\d{4}$/.test(text)) return 'Perkiraan tahun harus 4 digit';
      if (type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(text)) return 'Tanggal harus diisi dari pemilih tanggal';
    }
    if ((question.answer_type as string) === 'LOCATION' && answer) {
      const location = answer as { kecamatan?: string; desa?: string; koordinat?: { latitude: number | null; longitude: number | null } };
      if (!location.koordinat?.latitude || !location.koordinat?.longitude) {
        return 'Koordinat harus diisi. Klik tombol "Dapatkan Lokasi" untuk mengisi koordinat.';
      }
      if (!location.kecamatan) return 'Kecamatan harus dipilih';
      if (!location.desa) return 'Desa/Kelurahan harus diisi';
    }
    return null;
  };

  const flag = (question: Question, ctx: string, message: string) =>
    setErrors((prev) => ({ ...prev, [storageKeyOf(question.code, ctx)]: message }));

  /* -------------------------------------------------------- navigation */

  const goTo = (target: PathStop) => {
    if (stop) setHistory((prev) => [...prev, { sectionId: stop.sectionId, index: stop.index }]);
    setPosition({ sectionId: target.sectionId, index: target.index });
    setAtEnd(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNext = () => {
    if (item?.kind === 'question') {
      const ctx = item.contextKey ?? '';
      const problem = problemWith(item.question, ctx);
      if (problem) {
        flag(item.question, ctx, problem);
        toast.error(problem);
        return;
      }
    }
    const next = path[currentStopIndex + 1];
    if (!next || item?.kind === 'end_survey' || next.item.kind === 'end_survey') {
      if (stop) setHistory((prev) => [...prev, { sectionId: stop.sectionId, index: stop.index }]);
      setAtEnd(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    goTo(next);
  };

  const handlePrevious = () => {
    if (atEnd) {
      setAtEnd(false);
      setHistory((prev) => prev.slice(0, -1));
      return;
    }
    const previous = history[history.length - 1];
    if (previous) {
      setHistory((prev) => prev.slice(0, -1));
      setPosition(previous);
    } else if (currentStopIndex > 0) {
      const before = path[currentStopIndex - 1];
      setPosition({ sectionId: before.sectionId, index: before.index });
    } else {
      onBack?.();
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* -------------------------------------------------------------- save */

  const buildPayload = () => {
    const payload: SurveyAnswers = { ...answers };
    const grouped: Record<string, Record<string, string>> = {};
    for (const [key, text] of Object.entries(otherTexts)) {
      if (!text) continue;
      const marker = key.indexOf('__choice_');
      if (marker >= 0) {
        const base = key.slice(0, marker);
        grouped[base] = { ...(grouped[base] || {}), [key.slice(marker + '__choice_'.length)]: text };
      } else {
        payload[`${key}__other_text`] = text;
      }
    }
    for (const [base, values] of Object.entries(grouped)) payload[`${base}__other_text`] = JSON.stringify(values);
    return payload;
  };

  const handleSave = async () => {
    // Every question on the current path must hold up, not just the one on
    // screen. Steps this revision opened come first: they are the likely gaps.
    const ordered = [...path.filter(isNewStop), ...path.filter((s) => !isNewStop(s))];
    for (const s of ordered) {
      if (s.item.kind !== 'question') continue;
      const ctx = s.item.contextKey ?? '';
      const problem = problemWith(s.item.question, ctx);
      if (problem) {
        flag(s.item.question, ctx, problem);
        goTo(s);
        const origin = isNewStop(s) ? ' (pertanyaan baru dari perubahan jawaban)' : '';
        toast.error(`${s.item.question.code}${origin}: ${problem}`);
        return;
      }
    }
    setSaving(true);
    try {
      await onSave(buildPayload());
      setDirty(false);
      toast.success('Perubahan survei tersimpan.');
      onSaved?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyimpan survei');
    } finally {
      setSaving(false);
    }
  };

  /* ------------------------------------------------------------ render */

  if (!stop) {
    return <p className="text-sm text-muted-foreground">Tidak ada pertanyaan untuk ditampilkan.</p>;
  }

  const progress = questionStops.length
    ? Math.round(((atEnd ? questionStops.length : questionNumber) / questionStops.length) * 100)
    : 0;
  const sectionNumber = sectionIds.indexOf(stop.sectionId) + 1;
  const jumpValue = `${stop.sectionId}:${stop.index}`;

  // Still to fill: required gaps, plus new steps left empty.
  const needsAttention = (s: PathStop) =>
    s.item.kind === 'question' &&
    (problemWith(s.item.question, s.item.contextKey ?? '') !== null || (isNewStop(s) && !isAnswered(s)));
  const pending = questionStops.filter(needsAttention);
  const newStops = questionStops.filter(isNewStop);
  const newUnanswered = newStops.filter((s) => !isAnswered(s));
  const nextPending = atEnd
    ? pending[0]
    : (pending.find((s) => path.indexOf(s) > currentStopIndex) ?? pending.find((s) => path.indexOf(s) < currentStopIndex));
  const sectionStops = questionStops.filter((s) => s.sectionId === stop.sectionId);

  return (
    <div className="flex flex-1 flex-col gap-5">
      {/* Progress */}
      <div>
        <div className="mb-2 flex items-center justify-between text-sm">
          <p className="text-muted-foreground">
            {atEnd
              ? `Semua ${questionStops.length} pertanyaan dilalui`
              : `Pertanyaan ${Math.max(questionNumber, 1)} dari ${questionStops.length} · Bagian ${sectionNumber} dari ${sectionIds.length}`}
          </p>
          <span className="font-medium">{progress}%</span>
        </div>
        <Progress value={progress} className="h-2" />
        {(newStops.length > 0 || pending.length > 0) && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-muted-foreground">
              {newStops.length > 0 && (
                <>
                  <span className="font-medium text-amber-700">{newStops.length} pertanyaan baru</span> dari
                  perubahan jawaban
                  {newUnanswered.length > 0 ? ` (${newUnanswered.length} belum diisi)` : ''}
                  {pending.length > 0 ? ' · ' : ''}
                </>
              )}
              {pending.length > 0 && `${pending.length} perlu diisi`}
            </p>
            {nextPending && (
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => goTo(nextPending)}>
                Lanjut ke yang belum diisi →
              </Button>
            )}
          </div>
        )}
      </div>

      {/* The steps of this section; it grows as answers open new branches. */}
      {!atEnd && sectionStops.length > 0 && (
        <div className="rounded-lg border p-3">
          <p className="mb-2 text-xs text-muted-foreground">
            Langkah di bagian ini · {sectionStops.filter(isAnswered).length}/{sectionStops.length} terjawab
          </p>
          <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
            {sectionStops.map((s) => {
              const q = s.item as QuestionItem;
              const current = s === stop;
              const answered = isAnswered(s);
              const fresh = isNewStop(s);
              const label = `${q.question.code}${q.contextKey ? ` [${q.contextKey}]` : ''}`;
              return (
                <button
                  key={`${s.sectionId}:${s.index}`}
                  type="button"
                  title={`${label} · ${toSentenceCase(q.question.question_text)}`}
                  aria-current={current ? 'step' : undefined}
                  onClick={() => goTo(s)}
                  className={cn(
                    'rounded-md border px-2 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFBF47]',
                    current
                      ? 'border-primary bg-primary text-primary-foreground'
                      : answered
                        ? 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/20'
                        : 'bg-background text-muted-foreground hover:bg-muted',
                    fresh && !current && 'border-amber-400 border-dashed',
                    errors[storageKeyOf(q.question.code, q.contextKey ?? '')] && !current && 'border-destructive text-destructive'
                  )}
                >
                  {answered && !current ? '✓ ' : ''}
                  {label}
                  {fresh && !answered && (
                    <span className={cn('ml-1', current ? 'text-white/90' : 'text-amber-700')}>•baru</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Jump: editing usually means fixing one answer, not walking the lot. */}
      <Select
        value={atEnd ? '' : jumpValue}
        onValueChange={(value) => {
          const target = path.find((s) => `${s.sectionId}:${s.index}` === value);
          if (target) goTo(target);
        }}
      >
        <SelectTrigger className="w-full !h-9" aria-label="Lompat ke pertanyaan">
          <SelectValue placeholder="Lompat ke pertanyaan…" />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {path
            .filter((s) => s.item.kind === 'question')
            .map((s) => {
              const q = s.item.kind === 'question' ? s.item : null;
              const ctx = q?.contextKey ? ` [${q.contextKey}]` : '';
              return (
                <SelectItem key={`${s.sectionId}:${s.index}`} value={`${s.sectionId}:${s.index}`}>
                  <span className="truncate">
                    {isAnswered(s) ? '✓ ' : ''}
                    {q?.question.code}
                    {ctx} · {toSentenceCase(q?.question.question_text).slice(0, 70)}
                    {isNewStop(s) && !isAnswered(s) ? ' — BARU' : ''}
                  </span>
                </SelectItem>
              );
            })}
        </SelectContent>
      </Select>

      {atEnd ? (
        <div className="rounded-lg border bg-muted/30 p-6 space-y-2">
          <h2 className="text-xl font-semibold">Akhir kuesioner</h2>
          <p className="text-muted-foreground">
            Semua pertanyaan pada alur ini sudah dilalui. Simpan untuk menerapkan perubahan, atau kembali untuk
            memeriksa jawaban.
          </p>
          {pending.length > 0 && (
            <p className="text-sm text-amber-800">
              Masih ada {pending.length} pertanyaan yang perlu diisi
              {newUnanswered.length > 0 ? `, ${newUnanswered.length} di antaranya pertanyaan baru` : ''}.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 border-b pb-4">
            <h2 className="text-xl font-semibold">{stop.sectionName}</h2>
            {isNewStop(stop) && (
              <Badge variant="outline" className="border-amber-400 bg-amber-50 text-amber-800">
                Baru dari perubahan jawaban
              </Badge>
            )}
          </div>

          {contextLabel && (
            <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm">
              <span className="text-muted-foreground">Sedang mengisi detail untuk:</span>
              <span className="font-semibold text-primary">{toUpper(contextLabel)}</span>
            </div>
          )}

          <div className="min-h-[16rem]">
            {item?.kind === 'hint' && (
              <div className="space-y-3">
                {item.prevAnswerLabel && (
                  <p className="text-sm text-muted-foreground">Jawaban sebelumnya: {toUpper(item.prevAnswerLabel)}</p>
                )}
                <div className="rounded-lg border border-yellow-300 bg-yellow-50 p-4">
                  <p className="whitespace-pre-line text-sm font-medium text-yellow-900">{toUpper(item.hintText)}</p>
                </div>
              </div>
            )}
            {item?.kind === 'question' &&
              (() => {
                const ctx = item.contextKey ?? '';
                const key = storageKeyOf(item.question.code, ctx);
                const choiceTexts = Object.fromEntries(
                  Object.entries(otherTexts)
                    .filter(([k]) => k.startsWith(`${key}__choice_`))
                    .map(([k, text]) => [k.slice(`${key}__choice_`.length), text])
                );
                return (
                  <DynamicQuestion
                    // A new instance per loop, so inputs never carry over between contexts.
                    key={`${ctx}|${item.question.code}`}
                    // The introduction was its own hint page just before.
                    question={{ ...item.question, introduction_text: undefined }}
                    value={answers[key]}
                    onChange={(value) => handleAnswerChange(item.question, value, ctx)}
                    onOtherTextChange={(text, optionValue) => {
                      setOtherTexts((prev) => ({
                        ...prev,
                        [optionValue ? `${key}__choice_${optionValue}` : key]: text,
                      }));
                      setDirty(true);
                    }}
                    otherText={Object.keys(choiceTexts).length > 0 ? choiceTexts : otherTexts[key]}
                    error={errors[key]}
                  />
                );
              })()}
          </div>
        </>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between gap-4 border-t pt-6">
        <Button variant="outline" onClick={handlePrevious} disabled={!onBack && currentStopIndex === 0 && !atEnd}>
          ← Sebelumnya
        </Button>
        <div className="flex items-center gap-2">
          {!atEnd && (
            <Button variant="outline" onClick={handleSave} disabled={saving || !dirty}>
              {saving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          )}
          {atEnd ? (
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Menyimpan...' : submitLabel}
            </Button>
          ) : (
            <Button onClick={handleNext}>Selanjutnya →</Button>
          )}
        </div>
      </div>
    </div>
  );
}

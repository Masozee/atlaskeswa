'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useTheme } from '@/providers/theme-provider';
import { cn } from '@/lib/utils';
import {
  applyA11y,
  changedCount,
  DEFAULT_A11Y,
  loadA11y,
  saveA11y,
  TEXT_SCALES,
  type A11ySettings,
} from '@/lib/accessibility';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  AccessibilityIcon,
  BlindsIcon,
  BookOpen01Icon,
  Cancel01Icon,
  ContrastIcon,
  Cursor01Icon,
  DropletIcon,
  FocusPointIcon,
  HeadingIcon,
  Image01Icon,
  Link01Icon,
  PauseIcon,
  RefreshIcon,
  RulerIcon,
  TextAlignLeftIcon,
  VolumeHighIcon,
} from '@hugeicons/core-free-icons';

/* ------------------------------------------------------------ controls */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** A labelled on/off tile. */
function Toggle({
  icon,
  label,
  pressed,
  onChange,
}: {
  icon: IconSvgElement;
  label: string;
  pressed: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      className={cn(
        'flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-center text-xs font-medium leading-tight transition-colors',
        'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
        pressed ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'
      )}
    >
      <HugeiconsIcon icon={icon} size={20} aria-hidden />
      {label}
    </button>
  );
}

/** One-of-several choice, as a radio group of buttons. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium" id={`a11y-${label}`}>
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={`a11y-${label}`} className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-md px-2 py-1.5 text-xs font-medium transition-colors',
              'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
              value === option.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- reading aids */

/** A bar (guide) or a lit band in a dimmed page (mask) that follows the pointer. */
function ReadingAid({ guide, mask }: { guide: boolean; mask: boolean }) {
  const [y, setY] = useState<number | null>(null);

  useEffect(() => {
    const move = (event: PointerEvent) => setY(event.clientY);
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  if (y === null) return null;
  const band = 120;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[9998]">
      {mask && (
        <>
          <div className="absolute inset-x-0 top-0 bg-black/60" style={{ height: Math.max(0, y - band / 2) }} />
          <div className="absolute inset-x-0 bottom-0 bg-black/60" style={{ top: y + band / 2 }} />
        </>
      )}
      {guide && (
        <div
          className="absolute inset-x-0 h-2.5 rounded-full border-y-2 border-[#1A1A1A] bg-[#FFBF47]/80"
          style={{ top: y + 14 }}
        />
      )}
    </div>
  );
}

/* --------------------------------------------------------- text to speech */

const READABLE = 'p,h1,h2,h3,h4,h5,h6,li,td,th,dt,dd,label,blockquote,figcaption,caption,a,button,summary,legend';

function speak(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = 'id-ID';
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('id'));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

const stopSpeaking = () => {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
};

/* ---------------------------------------------------------------- widget */

/**
 * Floating accessibility button (bottom right) and its settings panel: text
 * size and spacing, a readable font, contrast and colour, link/heading/focus
 * highlighting, a large cursor, reading guide and mask, motion and image
 * controls, and read-aloud. Opens with Alt+A as well. Settings persist per
 * browser and are applied before paint by `A11Y_INIT_SCRIPT`.
 */
export function AccessibilityWidget() {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<A11ySettings>(DEFAULT_A11Y);
  const [loaded, setLoaded] = useState(false);
  const { theme, setTheme } = useTheme();
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Read once on mount; the init script already painted these.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    setSettings(loadA11y());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    applyA11y(settings);
    saveA11y(settings);
  }, [settings, loaded]);

  const update = useCallback(<K extends keyof A11ySettings>(key: K, value: A11ySettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  // Alt+A opens the panel from anywhere; Escape stops speech.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyA') {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
      if (event.key === 'Escape') stopSpeaking();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Read-aloud: a click on text reads it.
  useEffect(() => {
    if (!settings.textToSpeech) {
      stopSpeaking();
      return;
    }
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || target.closest('[data-a11y-widget]')) return;
      const element = target.closest(READABLE) as HTMLElement | null;
      if (element) speak(element.innerText || element.getAttribute('aria-label') || '');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [settings.textToSpeech]);

  const scaleIndex = TEXT_SCALES.indexOf(settings.textScale);
  const active = changedCount(settings);

  const readPage = () => {
    const main = document.querySelector('main') ?? document.body;
    speak((main as HTMLElement).innerText);
  };

  return (
    <div data-a11y-widget>
      {(settings.readingGuide || settings.readingMask) && (
        <ReadingAid guide={settings.readingGuide} mask={settings.readingMask} />
      )}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            ref={triggerRef}
            type="button"
            aria-label={`Pengaturan aksesibilitas${active ? ` (${active} aktif)` : ''} — Alt+A`}
            title="Aksesibilitas (Alt+A)"
            className={cn(
              'fixed bottom-4 right-4 z-[9999] flex size-12 items-center justify-center rounded-full',
              'bg-primary text-primary-foreground shadow-lg ring-2 ring-background transition-transform hover:scale-105',
              'focus-visible:outline-none focus-visible:ring-[4px] focus-visible:ring-[#FFBF47]',
              'print:hidden'
            )}
          >
            <HugeiconsIcon icon={AccessibilityIcon} size={26} aria-hidden />
            {active > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-[#FFBF47] text-[0.6875rem] font-bold text-[#1A1A1A]">
                {active}
              </span>
            )}
          </button>
        </PopoverTrigger>

        <PopoverContent
          side="top"
          align="end"
          sideOffset={12}
          collisionPadding={12}
          aria-label="Pengaturan aksesibilitas"
          className="z-[9999] w-[min(22rem,calc(100vw-1.5rem))] p-0"
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h2 className="text-base font-semibold">Aksesibilitas</h2>
              <p className="text-xs text-muted-foreground">Tersimpan di peramban ini · Alt+A</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
            </button>
          </div>

          <div className="max-h-[min(70vh,36rem)] space-y-5 overflow-y-auto px-4 py-4">
            <Section title="Teks">
              <div className="space-y-1.5">
                <p className="text-sm font-medium" id="a11y-text-size">
                  Ukuran teks
                </p>
                <div className="flex items-center gap-2" role="group" aria-labelledby="a11y-text-size">
                  <button
                    type="button"
                    aria-label="Perkecil teks"
                    disabled={scaleIndex <= 0}
                    onClick={() => update('textScale', TEXT_SCALES[scaleIndex - 1])}
                    className="flex size-9 items-center justify-center rounded-md border text-sm font-semibold hover:bg-muted disabled:opacity-40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                  >
                    A−
                  </button>
                  <div className="flex-1 text-center">
                    <span className="text-sm font-semibold tabular-nums" aria-live="polite">
                      {settings.textScale}%
                    </span>
                    <div className="mt-1 flex gap-0.5" aria-hidden>
                      {TEXT_SCALES.map((scale, index) => (
                        <span key={scale} className={cn('h-1 flex-1 rounded-full', index <= scaleIndex ? 'bg-primary' : 'bg-muted')} />
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Perbesar teks"
                    disabled={scaleIndex >= TEXT_SCALES.length - 1}
                    onClick={() => update('textScale', TEXT_SCALES[scaleIndex + 1])}
                    className="flex size-9 items-center justify-center rounded-md border text-base font-semibold hover:bg-muted disabled:opacity-40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                  >
                    A+
                  </button>
                </div>
              </div>
              <Choice
                label="Jarak baris"
                value={settings.lineHeight}
                onChange={(v) => update('lineHeight', v)}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'relaxed', label: 'Lega' },
                  { value: 'loose', label: 'Sangat lega' },
                ]}
              />
              <Choice
                label="Jarak huruf"
                value={settings.letterSpacing}
                onChange={(v) => update('letterSpacing', v)}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'wide', label: 'Lebar' },
                  { value: 'wider', label: 'Sangat lebar' },
                ]}
              />
              <div className="grid grid-cols-3 gap-2">
                <Toggle icon={BookOpen01Icon} label="Huruf mudah dibaca" pressed={settings.readableFont} onChange={(v) => update('readableFont', v)} />
                <Toggle icon={TextAlignLeftIcon} label="Rata kiri" pressed={settings.alignLeft} onChange={(v) => update('alignLeft', v)} />
                <Toggle icon={VolumeHighIcon} label="Bacakan teks" pressed={settings.textToSpeech} onChange={(v) => update('textToSpeech', v)} />
              </div>
              {settings.textToSpeech && (
                <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs">
                  <span className="flex-1 text-muted-foreground">Klik teks untuk mendengarkannya. Esc untuk berhenti.</span>
                  <button type="button" onClick={readPage} className="font-medium text-primary hover:underline">
                    Baca halaman
                  </button>
                  <button type="button" onClick={stopSpeaking} className="font-medium hover:underline">
                    Berhenti
                  </button>
                </div>
              )}
            </Section>

            <Section title="Warna dan kontras">
              <Choice
                label="Tema"
                value={theme}
                onChange={(v) => setTheme(v)}
                options={[
                  { value: 'light', label: 'Terang' },
                  { value: 'dark', label: 'Gelap' },
                  { value: 'system', label: 'Sistem' },
                ]}
              />
              <Choice
                label="Saturasi warna"
                value={settings.saturation}
                onChange={(v) => update('saturation', v)}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'low', label: 'Rendah' },
                  { value: 'high', label: 'Tinggi' },
                  { value: 'gray', label: 'Abu-abu' },
                ]}
              />
              <div className="grid grid-cols-3 gap-2">
                <Toggle
                  icon={ContrastIcon}
                  label="Kontras tinggi"
                  pressed={settings.contrast === 'high'}
                  onChange={(v) => update('contrast', v ? 'high' : 'normal')}
                />
                <Toggle icon={DropletIcon} label="Balik warna" pressed={settings.invert} onChange={(v) => update('invert', v)} />
                <Toggle icon={Image01Icon} label="Sembunyikan gambar" pressed={settings.hideImages} onChange={(v) => update('hideImages', v)} />
              </div>
            </Section>

            <Section title="Navigasi dan fokus">
              <div className="grid grid-cols-3 gap-2">
                <Toggle icon={Link01Icon} label="Sorot tautan" pressed={settings.highlightLinks} onChange={(v) => update('highlightLinks', v)} />
                <Toggle icon={HeadingIcon} label="Sorot judul" pressed={settings.highlightHeadings} onChange={(v) => update('highlightHeadings', v)} />
                <Toggle icon={FocusPointIcon} label="Fokus jelas" pressed={settings.strongFocus} onChange={(v) => update('strongFocus', v)} />
                <Toggle icon={Cursor01Icon} label="Kursor besar" pressed={settings.bigCursor} onChange={(v) => update('bigCursor', v)} />
                <Toggle icon={RulerIcon} label="Panduan baca" pressed={settings.readingGuide} onChange={(v) => update('readingGuide', v)} />
                <Toggle icon={BlindsIcon} label="Masker baca" pressed={settings.readingMask} onChange={(v) => update('readingMask', v)} />
                <Toggle icon={PauseIcon} label="Hentikan animasi" pressed={settings.stopAnimations} onChange={(v) => update('stopAnimations', v)} />
              </div>
            </Section>
          </div>

          <div className="flex items-center justify-between border-t px-4 py-3">
            <span className="text-xs text-muted-foreground">{active ? `${active} pengaturan aktif` : 'Semua pengaturan bawaan'}</span>
            <button
              type="button"
              onClick={() => {
                setSettings(DEFAULT_A11Y);
                stopSpeaking();
              }}
              disabled={!active}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium hover:bg-muted disabled:opacity-40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              <HugeiconsIcon icon={RefreshIcon} size={16} aria-hidden />
              Atur ulang
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/**
 * "Skip to main content" — the first thing a keyboard user tabs to. Moves
 * focus to the page's <main> rather than relying on every page carrying an id.
 */
export function SkipToContent() {
  return (
    <a
      href="#konten-utama"
      onClick={(event) => {
        const main = document.querySelector('main');
        if (!main) return;
        event.preventDefault();
        if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
        main.focus();
        main.scrollIntoView();
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[10000] focus:rounded-md focus:bg-[#FFBF47] focus:px-4 focus:py-2 focus:font-semibold focus:text-[#1A1A1A] focus:shadow-lg focus:outline-none"
    >
      Lewati ke konten utama
    </a>
  );
}

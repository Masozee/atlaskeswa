'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Location01Icon, Loading03Icon } from 'hugeicons-react';

export interface Coordinates {
  latitude: number | null;
  longitude: number | null;
}

interface CoordinateFieldsProps {
  value: Coordinates;
  onChange: (value: Coordinates) => void;
  error?: string;
  idPrefix?: string;
}

const LIMITS = { latitude: 90, longitude: 180 } as const;

/** Parse a typed coordinate; accepts a comma as decimal separator. */
function parseCoordinate(text: string, limit: number): { value: number | null; error?: string } {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return { value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return { value: null, error: 'Harus berupa angka' };
  if (Math.abs(num) > limit) return { value: null, error: `Harus antara -${limit} dan ${limit}` };
  return { value: num };
}

const show = (n: number | null) => (n === null || n === undefined ? '' : String(n));

/**
 * Latitude/longitude that can be typed by hand or filled from the browser's
 * GPS. Typing matters on the dashboard: an admin correcting a survey from the
 * office must not be limited to their own position.
 */
export function CoordinateFields({ value, onChange, error, idPrefix = 'coord' }: CoordinateFieldsProps) {
  // While a field is being typed its raw text wins, so half-typed values
  // ("-7.", "") aren't reformatted away; on blur it falls back to the value.
  const [draft, setDraft] = useState<{ latitude?: string; longitude?: string }>({});
  const [fieldErrors, setFieldErrors] = useState<{ latitude?: string; longitude?: string }>({});
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleType = (key: 'latitude' | 'longitude', raw: string) => {
    setDraft((prev) => ({ ...prev, [key]: raw }));
    const parsed = parseCoordinate(raw, LIMITS[key]);
    setFieldErrors((prev) => ({ ...prev, [key]: parsed.error }));
    if (!parsed.error) onChange({ ...value, [key]: parsed.value });
  };

  const handleBlur = (key: 'latitude' | 'longitude') => {
    // An invalid entry stays visible with its error until it is fixed.
    if (!fieldErrors[key]) setDraft((prev) => ({ ...prev, [key]: undefined }));
  };

  const getLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation tidak didukung oleh browser Anda');
      return;
    }
    setIsGettingLocation(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setFieldErrors({});
        setDraft({});
        onChange({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        setIsGettingLocation(false);
      },
      (err) => {
        let message = 'Gagal mendapatkan lokasi';
        if (err.code === err.PERMISSION_DENIED) message = 'Akses lokasi ditolak. Silakan izinkan akses lokasi di browser Anda.';
        else if (err.code === err.POSITION_UNAVAILABLE) message = 'Informasi lokasi tidak tersedia.';
        else if (err.code === err.TIMEOUT) message = 'Waktu permintaan lokasi habis.';
        setGeoError(message);
        setIsGettingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const hasCoordinates = value.latitude !== null && value.longitude !== null;

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        {(['latitude', 'longitude'] as const).map((key) => (
          <div key={key} className="space-y-1">
            <Label htmlFor={`${idPrefix}-${key}`} className="text-xs text-muted-foreground">
              {key === 'latitude' ? 'Latitude' : 'Longitude'}
            </Label>
            <Input
              id={`${idPrefix}-${key}`}
              inputMode="decimal"
              value={draft[key] ?? show(value[key])}
              onChange={(e) => handleType(key, e.target.value)}
              onBlur={() => handleBlur(key)}
              placeholder={key === 'latitude' ? 'cth. -7.6701' : 'cth. 109.6522'}
              aria-invalid={!!fieldErrors[key]}
              className={cn('font-mono', (fieldErrors[key] || (!hasCoordinates && error)) && 'border-destructive')}
            />
            {fieldErrors[key] && <p className="text-xs text-destructive">{fieldErrors[key]}</p>}
          </div>
        ))}
        <Button type="button" variant="outline" onClick={getLocation} disabled={isGettingLocation} className="shrink-0">
          {isGettingLocation ? <Loading03Icon className="h-4 w-4 animate-spin" /> : <Location01Icon className="h-4 w-4" />}
          <span className="ml-2">{isGettingLocation ? 'Mencari...' : 'Lokasi Saya'}</span>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Ketik koordinat titik fasilitas, atau pakai &ldquo;Lokasi Saya&rdquo; hanya jika Anda berada di lokasi.
        {hasCoordinates && (
          <>
            {' '}
            <a
              href={`https://www.openstreetmap.org/?mlat=${value.latitude}&mlon=${value.longitude}#map=17/${value.latitude}/${value.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              Cek di peta
            </a>
          </>
        )}
      </p>
      {geoError && <p className="text-sm text-destructive">{geoError}</p>}
    </div>
  );
}

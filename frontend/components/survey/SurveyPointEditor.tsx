'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useUpdateSurveyResponse } from '@/hooks/use-survey-responses';
import { CoordinateFields, type Coordinates } from './CoordinateFields';

// The API sends DecimalFields as strings ("-7.6701000").
function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

interface SurveyPointEditorProps {
  responseId: number;
  latitude?: number | string | null;
  longitude?: number | string | null;
}

/**
 * The survey's own GPS point (the one recorded by the mobile app and used on
 * the map), saved on its own so a fix doesn't depend on going through the
 * questions.
 */
export function SurveyPointEditor({ responseId, latitude, longitude }: SurveyPointEditorProps) {
  const saved: Coordinates = { latitude: toNumber(latitude), longitude: toNumber(longitude) };
  const [coords, setCoords] = useState<Coordinates>(saved);
  const update = useUpdateSurveyResponse(responseId);

  const dirty = coords.latitude !== saved.latitude || coords.longitude !== saved.longitude;
  // Both or neither: half a coordinate puts nothing on the map.
  const incomplete = (coords.latitude === null) !== (coords.longitude === null);

  const save = async () => {
    try {
      await update.mutateAsync({ gps_latitude: coords.latitude, gps_longitude: coords.longitude });
      toast.success('Koordinat titik survei disimpan');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal menyimpan koordinat');
    }
  };

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div>
        <h2 className="text-sm font-semibold">Koordinat Titik Survei</h2>
        <p className="text-xs text-muted-foreground">
          Lokasi GPS yang direkam saat survei dan dipakai di peta. Disimpan terpisah dari jawaban.
        </p>
      </div>
      <CoordinateFields idPrefix="titik-survei" value={coords} onChange={setCoords} />
      {incomplete && <p className="text-xs text-destructive">Isi latitude dan longitude, atau kosongkan keduanya.</p>}
      <div className="flex justify-end gap-2">
        {dirty && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setCoords(saved)} disabled={update.isPending}>
            Batal
          </Button>
        )}
        <Button type="button" size="sm" onClick={save} disabled={!dirty || incomplete || update.isPending}>
          {update.isPending ? 'Menyimpan...' : 'Simpan Koordinat'}
        </Button>
      </div>
    </section>
  );
}

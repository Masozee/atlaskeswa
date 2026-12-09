'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PROVINSI, KABUPATEN, KECAMATAN_LIST, LocationData } from '@/lib/constants/kebumen-location';
import { CoordinateFields } from './CoordinateFields';

interface LocationInputProps {
  value: LocationData | null;
  onChange: (value: LocationData) => void;
  error?: string;
  required?: boolean;
}

export function LocationInput({ value, onChange, error, required }: LocationInputProps) {
  // Initialize with default values
  const currentValue: LocationData = value || {
    provinsi: PROVINSI,
    kabupaten: KABUPATEN,
    kecamatan: '',
    desa: '',
    koordinat: { latitude: null, longitude: null },
  };

  const handleKecamatanChange = (kecamatan: string) => {
    onChange({
      ...currentValue,
      kecamatan,
    });
  };

  const handleDesaChange = (desa: string) => {
    onChange({
      ...currentValue,
      desa,
    });
  };

  const hasCoordinates = currentValue.koordinat.latitude !== null && currentValue.koordinat.longitude !== null;

  return (
    <div className="space-y-4">
      {/* Provinsi - Fixed */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">
          Provinsi
        </Label>
        <Input
          value={PROVINSI}
          disabled
          className="bg-muted"
        />
      </div>

      {/* Kabupaten - Fixed */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">
          Kabupaten/Kota
        </Label>
        <Input
          value={KABUPATEN}
          disabled
          className="bg-muted"
        />
      </div>

      {/* Kecamatan - Dropdown */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">
          Kecamatan {required && <span className="text-destructive">*</span>}
        </Label>
        <Select
          value={currentValue.kecamatan}
          onValueChange={handleKecamatanChange}
        >
          <SelectTrigger className={!currentValue.kecamatan && error ? 'border-destructive' : ''}>
            <SelectValue placeholder="-- Pilih Kecamatan --" />
          </SelectTrigger>
          <SelectContent>
            {KECAMATAN_LIST.map((kec) => (
              <SelectItem key={kec} value={kec}>
                {kec}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Desa - Text Input */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">
          Desa/Kelurahan {required && <span className="text-destructive">*</span>}
        </Label>
        <Input
          value={currentValue.desa}
          onChange={(e) => handleDesaChange(e.target.value)}
          placeholder="Masukkan nama desa/kelurahan"
          className={!currentValue.desa && error ? 'border-destructive' : ''}
        />
      </div>

      {/* Koordinat - typed by hand or from GPS */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">
          Koordinat {required && <span className="text-destructive">*</span>}
        </Label>
        <CoordinateFields
          idPrefix="lokasi"
          value={currentValue.koordinat}
          onChange={(koordinat) => onChange({ ...currentValue, koordinat })}
          error={error}
        />
        {!hasCoordinates && required && (
          <p className="text-sm text-muted-foreground">
            Koordinat harus diisi sebelum menyimpan survei
          </p>
        )}
      </div>

      {error && (
        <p className="text-sm text-destructive">{error}</p>
      )}
    </div>
  );
}

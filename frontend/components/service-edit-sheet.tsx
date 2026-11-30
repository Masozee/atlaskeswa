'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useService, useUpdateService } from '@/hooks/use-services';
import { toSentenceCase } from '@/lib/utils/text';
import type { Service } from '@/lib/types/api';

type FormState = {
  name: string;
  description: string;
  phone_number: string;
  email: string;
  website: string;
  address: string;
  kecamatan: string;
  city: string;
  province: string;
  operating_hours: string;
  is_active: boolean;
  layanan_descriptions: Record<string, string>;
};

function toForm(service: Service): FormState {
  return {
    name: service.name ?? '',
    description: service.description ?? '',
    phone_number: service.phone_number ?? '',
    email: service.email ?? '',
    website: service.website ?? '',
    address: service.address ?? '',
    kecamatan: service.kecamatan ?? '',
    city: service.city ?? '',
    province: service.province ?? '',
    operating_hours: service.operating_hours ?? '',
    is_active: service.is_active,
    layanan_descriptions: { ...(service.layanan_descriptions ?? {}) },
  };
}

/**
 * Edits one facility (directory Service), including the facility's own
 * description of each service its survey recorded (QL1/QL2). Those
 * descriptions replace the questionnaire's generic wording on /lokasi/[id].
 */
export function ServiceEditSheet({
  serviceId,
  onOpenChange,
}: {
  serviceId: number | null;
  onOpenChange: (open: boolean) => void;
}) {
  const open = serviceId !== null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        {serviceId !== null && (
          <ServiceEditForm key={serviceId} serviceId={serviceId} onDone={() => onOpenChange(false)} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function ServiceEditForm({ serviceId, onDone }: { serviceId: number; onDone: () => void }) {
  const { data: service, error } = useService(serviceId);
  if (!service) {
    return (
      <SheetHeader>
        <SheetTitle>Edit fasilitas</SheetTitle>
        <SheetDescription>{error ? 'Gagal memuat data fasilitas.' : 'Memuat…'}</SheetDescription>
      </SheetHeader>
    );
  }
  return <LoadedForm service={service} onDone={onDone} />;
}

function LoadedForm({ service, onDone }: { service: Service; onDone: () => void }) {
  const update = useUpdateService(service.id);
  const [form, setForm] = useState<FormState>(() => toForm(service));

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const setLayanan = (choiceId: number, text: string) =>
    setForm((prev) => ({
      ...prev,
      layanan_descriptions: { ...prev.layanan_descriptions, [String(choiceId)]: text },
    }));

  async function handleSave() {
    if (!form.name.trim()) {
      toast.error('Nama fasilitas wajib diisi');
      return;
    }
    try {
      await update.mutateAsync(form as unknown as Partial<Service>);
      toast.success('Fasilitas diperbarui');
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal menyimpan');
    }
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>Edit fasilitas</SheetTitle>
        <SheetDescription>
          Perubahan tampil di halaman publik lokasi fasilitas ini.
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-col gap-6 px-4 pb-4">
        <section className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="svc-name">Nama fasilitas *</Label>
            <Input id="svc-name" value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="svc-desc">Deskripsi umum</Label>
            <Textarea
              id="svc-desc"
              rows={3}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="Profil singkat fasilitas"
            />
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-medium">Deskripsi layanan</h3>
            <p className="text-[0.8125rem] text-muted-foreground">
              Jelaskan bagaimana fasilitas ini menjalankan tiap layanan yang tercatat di survei.
              Jika kosong, halaman publik memakai definisi umum dari kuesioner.
            </p>
          </div>
          {(service.layanan ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground rounded-md border border-dashed p-3">
              Belum ada layanan (QL1/QL2) dari survei yang terhubung ke fasilitas ini.
            </p>
          ) : (
            (service.layanan ?? []).map((item) => (
              <div key={item.choice_id} className="space-y-2 rounded-md border p-3">
                <Label htmlFor={`svc-layanan-${item.choice_id}`} className="leading-snug font-normal">
                  {toSentenceCase(item.label)}
                </Label>
                <Textarea
                  id={`svc-layanan-${item.choice_id}`}
                  rows={3}
                  maxLength={2000}
                  value={form.layanan_descriptions[String(item.choice_id)] ?? ''}
                  onChange={(e) => setLayanan(item.choice_id, e.target.value)}
                  placeholder="Contoh: Pendamping TKSK mengantar ODGJ ke puskesmas dan membantu mengurus BPJS."
                />
              </div>
            ))
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="svc-phone">Telepon</Label>
            <Input id="svc-phone" value={form.phone_number} onChange={(e) => set('phone_number', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="svc-email">Email</Label>
            <Input id="svc-email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="svc-web">Situs web</Label>
            <Input id="svc-web" value={form.website} onChange={(e) => set('website', e.target.value)} placeholder="https://" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="svc-address">Alamat</Label>
            <Textarea id="svc-address" rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="svc-kec">Kecamatan</Label>
            <Input id="svc-kec" value={form.kecamatan} onChange={(e) => set('kecamatan', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="svc-city">Kota/Kabupaten</Label>
            <Input id="svc-city" value={form.city} onChange={(e) => set('city', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="svc-prov">Provinsi</Label>
            <Input id="svc-prov" value={form.province} onChange={(e) => set('province', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="svc-hours">Jam operasional</Label>
            <Input id="svc-hours" value={form.operating_hours} onChange={(e) => set('operating_hours', e.target.value)} />
          </div>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Switch id="svc-active" checked={form.is_active} onCheckedChange={(v) => set('is_active', v)} />
            <Label htmlFor="svc-active" className="font-normal">Aktif</Label>
          </div>
        </section>
      </div>

      <SheetFooter className="flex-row justify-end gap-2 border-t">
        <Button variant="outline" onClick={onDone}>Batal</Button>
        <Button onClick={handleSave} disabled={update.isPending}>
          {update.isPending ? 'Menyimpan…' : 'Simpan'}
        </Button>
      </SheetFooter>
    </>
  );
}

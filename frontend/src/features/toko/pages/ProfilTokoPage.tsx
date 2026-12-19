import { useId, useState, type ReactNode } from "react";
import { ImagePlus, Upload } from "lucide-react";
import {
  Button,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";
import { useToast } from "@/hooks/useToast";
import { getProfilToko, simpanProfilToko } from "@/lib/profileToko";

const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

const JENIS_USAHA = [
  "Toko Kelontong",
  "Minimarket",
  "Warung Makan",
  "Kafe",
  "Toko Pakaian",
  "Apotek",
  "Lainnya",
].map((j) => ({ value: j, label: j }));

/* Gaya input sama dengan halaman login / ubah password */
const inputCls = "h-11 text-base md:h-10 md:text-sm";

const bacaSebagaiDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-5 border-t border-app-border pt-8">
      <div>
        <h2 className="text-base font-semibold text-app-text">{title}</h2>
        <p className="mt-0.5 text-xs text-app-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}

export function ProfilTokoPage() {
  const toast = useToast();
  const uid = useId();

  // Nilai awal diambil dari data tersimpan.
  const [awal] = useState(getProfilToko);
  const { hariOperasional: hariAwal, logo: logoAwal, ...formAwal } = awal;

  const [form, setForm] = useState(formAwal);
  type FormKey = keyof typeof form;

  const [hariOperasional, setHariOperasional] = useState<string[]>(hariAwal);
  const [logo, setLogo] = useState<string | null>(logoAwal);
  const [logoError, setLogoError] = useState("");

  const update = (key: FormKey, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const toggleHari = (hari: string) =>
    setHariOperasional((prev) =>
      prev.includes(hari) ? prev.filter((h) => h !== hari) : [...prev, hari],
    );

  const onPickLogo = async (file?: File) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setLogoError("Ukuran logo maksimal 2 MB.");
      return;
    }
    try {
      setLogo(await bacaSebagaiDataUrl(file));
      setLogoError("");
    } catch {
      setLogoError("Logo tidak bisa dibaca.");
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.namaToko.trim()) {
      toast.error("Nama toko wajib diisi");
      return;
    }
    const ok = simpanProfilToko({
      ...form,
      namaToko: form.namaToko.trim(),
      hariOperasional,
      logo,
    });
    if (ok) toast.success("Profil toko berhasil disimpan");
    else toast.error("Gagal menyimpan. Coba perkecil ukuran logo.");
  };

  /* Field teks sederhana: label + input underline */
  const text = (
    key: FormKey,
    label: string,
    extra: React.ComponentProps<typeof Input> = {},
    className = "",
  ) => {
    const id = `${uid}-${key}`;
    return (
      <div className={className}>
        <Field label={label} htmlFor={id}>
          <Input
            id={id}
            variant="underline"
            value={form[key]}
            onChange={(e) => update(key, e.target.value)}
            className={inputCls}
            {...extra}
          />
        </Field>
      </div>
    );
  };

  return (
    <div className="w-full max-w-2xl space-y-8">
      <PageHeader
        title="Profil toko"
        description="Kelola informasi dan identitas toko Anda."
      />

      <form onSubmit={onSubmit} className="space-y-8" noValidate>
        {/* Identitas */}
        <Section
          title="Identitas toko"
          description="Nama, logo, dan deskripsi usaha."
        >
          <div className="flex flex-col gap-6 sm:flex-row">
            {/* Logo */}
            <div className="flex flex-col items-center gap-3 sm:w-40">
              {logo ? (
                <img
                  src={logo}
                  alt="Logo toko"
                  className="h-24 w-24 rounded-lg border border-app-border object-contain"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-dashed border-app-border bg-app-subtle text-app-muted">
                  <ImagePlus className="h-7 w-7" strokeWidth={1.5} />
                </div>
              )}

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-app-border px-4 text-sm font-medium text-app-text transition hover:bg-app-subtle focus-within:ring-2 focus-within:ring-app-primary md:min-h-9">
                <Upload className="h-4 w-4" strokeWidth={1.75} />
                Upload logo
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  onChange={(e) => onPickLogo(e.target.files?.[0])}
                />
              </label>

              <p
                className={`text-center text-xs ${
                  logoError ? "text-app-danger" : "text-app-muted"
                }`}
              >
                {logoError || "PNG atau JPG, maksimal 2 MB."}
              </p>
            </div>

            {/* Fields */}
            <div className="grid flex-1 gap-5 sm:grid-cols-2">
              {text("namaToko", "Nama toko")}
              {text("pemilik", "Nama pemilik", {
                placeholder: "Nama lengkap pemilik",
              })}

              <div className="sm:col-span-2">
                <Field label="Jenis usaha" htmlFor={`${uid}-jenis`}>
                  <Select
                    id={`${uid}-jenis`}
                    options={JENIS_USAHA}
                    value={form.jenisUsaha}
                    onChange={(e) => update("jenisUsaha", e.target.value)}
                  />
                </Field>
              </div>

              <div className="sm:col-span-2">
                <Field label="Deskripsi toko" htmlFor={`${uid}-deskripsi`}>
                  <Textarea
                    id={`${uid}-deskripsi`}
                    rows={3}
                    value={form.deskripsi}
                    onChange={(e) => update("deskripsi", e.target.value)}
                    placeholder="Deskripsi singkat toko"
                  />
                </Field>
              </div>
            </div>
          </div>
        </Section>

        {/* Kontak */}
        <Section
          title="Informasi kontak"
          description="Kontak yang dapat dihubungi pelanggan."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            {text("telepon", "Nomor telepon / WhatsApp", {
              type: "tel",
              placeholder: "08xxxxxxxxxx",
            })}
            {text("email", "Email", {
              type: "email",
              placeholder: "nama@email.com",
            })}
          </div>
        </Section>

        {/* Alamat */}
        <Section title="Alamat toko" description="Lokasi dan alamat lengkap.">
          <div className="grid gap-5 sm:grid-cols-2">
            {text(
              "alamat",
              "Alamat lengkap",
              { placeholder: "Nama jalan, nomor, RT/RW" },
              "sm:col-span-2",
            )}
            {text("kelurahan", "Desa / kelurahan")}
            {text("kecamatan", "Kecamatan")}
            {text("kota", "Kabupaten / kota")}
            {text("provinsi", "Provinsi")}
            {text("kodePos", "Kode pos", {
              inputMode: "numeric",
              maxLength: 5,
              onChange: (e) =>
                update("kodePos", e.target.value.replace(/\D/g, "")),
            })}
          </div>
        </Section>

        {/* Jam operasional */}
        <Section
          title="Jam operasional"
          description="Atur hari dan jam toko beroperasi."
        >
          <div className="space-y-5">
            <div>
              <span className="mb-2 block text-sm font-medium text-app-text">
                Hari operasional
              </span>
              <div className="flex flex-wrap gap-2">
                {HARI.map((hari) => {
                  const aktif = hariOperasional.includes(hari);
                  return (
                    <button
                      key={hari}
                      type="button"
                      aria-pressed={aktif}
                      onClick={() => toggleHari(hari)}
                      className={`min-h-11 rounded-md border px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-primary md:min-h-9 ${
                        aktif
                          ? "border-app-primary bg-app-primary text-app-primary-fg"
                          : "border-app-border text-app-muted hover:bg-app-subtle"
                      }`}
                    >
                      {hari}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              {text("jamBuka", "Jam buka", { type: "time" })}
              {text("jamTutup", "Jam tutup", { type: "time" })}
            </div>

            <div>
              {text("hariLibur", "Hari libur", {
                placeholder: "Contoh: Hari raya, 17 Agustus",
              })}
              <p className="mt-1.5 text-xs text-app-muted">
                Tanggal atau hari libur khusus di luar hari operasional.
              </p>
            </div>
          </div>
        </Section>

        <div className="border-t border-app-border pt-6">
          <Button
            type="submit"
            variant="primary"
            size="md"
            responsive={false}
            className="w-full md:w-auto"
          >
            Simpan perubahan
          </Button>
        </div>
      </form>
    </div>
  );
}
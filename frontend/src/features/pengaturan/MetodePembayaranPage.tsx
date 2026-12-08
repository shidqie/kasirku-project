import { useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Switch,
  Tabs,
} from "@/components/ui";
import {
  EncodedImageFile,
  ImageUploadField,
} from "@/components/shared/ImageUploadField";
import { useToast } from "@/hooks/useToast";
import { useAuthStore } from "@/stores/auth.store";
import { qrisApi } from "@/features/qris/api";
import type { PaymentSettingsConfig } from "@/features/qris/types";
import {
  decodeQrisFromImage,
  getQrisMerchantName,
  isValidQrisPayload,
} from "@/lib/qris";

const toDataUrl = (file: EncodedImageFile) =>
  file.base64.startsWith("data:")
    ? file.base64
    : `data:${file.contentType};base64,${file.base64}`;

export function MetodePembayaranPage() {
  const user = useAuthStore((state) => state.user);
  const canEdit = user?.role === "OWNER" || user?.role === "ADMIN";
  const toast = useToast();

  const [tab, setTab] = useState("qris");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [config, setConfig] =
    useState<PaymentSettingsConfig | null>(null);

  const [pendingFile, setPendingFile] =
    useState<EncodedImageFile | null>(null);

  const [fileError, setFileError] =
    useState<string | null>(null);

  const patch = (changes: Partial<PaymentSettingsConfig>) => {
    setConfig((previous) =>
      previous ? { ...previous, ...changes } : previous
    );
  };

  // =========================================================
  // LOAD PAYMENT SETTINGS
  // =========================================================

  const loadConfig = async () => {
    setLoading(true);

    try {
      const data = await qrisApi.getPaymentSettings();

      setConfig(data);

      // Sinkronkan nama merchant dari QRIS yang tersimpan.
      if (data.qrisImageUrl) {
        try {
          const payload = await decodeQrisFromImage(
            data.qrisImageUrl
          );

          const merchantName = getQrisMerchantName(payload);

          if (
            merchantName &&
            merchantName !== data.qrisMerchantName
          ) {
            setConfig((previous) =>
              previous
                ? {
                    ...previous,
                    qrisMerchantName: merchantName,
                  }
                : previous
            );
          }
        } catch {
          // Gunakan nama merchant dari data tersimpan.
        }
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal memuat pengaturan pembayaran."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // =========================================================
  // HANDLE QRIS IMAGE
  // =========================================================

  const handleFileReady = async (
    file: EncodedImageFile | null
  ) => {
    setFileError(null);

    if (!file) {
      setPendingFile(null);
      return;
    }

    try {
      const payload = await decodeQrisFromImage(
        toDataUrl(file)
      );

      if (!isValidQrisPayload(payload)) {
        throw new Error(
          "Checksum QRIS tidak cocok. Unggah gambar QRIS asli."
        );
      }

      const merchantName = getQrisMerchantName(payload);

      if (!merchantName) {
        throw new Error(
          "Nama merchant tidak ditemukan di QRIS."
        );
      }

      setPendingFile(file);

      patch({
        qrisMerchantName: merchantName,
      });
    } catch (error) {
      setPendingFile(null);

      setFileError(
        `${
          error instanceof Error
            ? error.message
            : "QRIS tidak terbaca."
        } Gambar ini tidak akan disimpan, pilih gambar lain.`
      );
    }
  };

  // =========================================================
  // SAVE PAYMENT SETTINGS
  // =========================================================

  const handleSave = async () => {
    if (!config || !canEdit) return;

    if (
      config.qrisEnabled &&
      !config.qrisMerchantName
    ) {
      toast.error(
        "Nama merchant belum terbaca dari QRIS. Unggah QRIS yang valid."
      );

      return;
    }

    setSaving(true);

    try {
      let latest = config;

      // Upload gambar QRIS jika ada file baru.
      if (pendingFile) {
        latest = await qrisApi.uploadStoreQrisImage({
          filename: pendingFile.filename,
          contentType: pendingFile.contentType,
          base64: pendingFile.base64,
        });

        setPendingFile(null);
      }

      const updated =
        await qrisApi.updatePaymentSettings({
          qrisEnabled: config.qrisEnabled,
          qrisMerchantName: config.qrisMerchantName,
          qrisImageKey: latest.qrisImageKey,
          cashEnabled: config.cashEnabled,
          kasbonEnabled: config.kasbonEnabled,
        });

      setConfig(updated);

      toast.success(
        "Pengaturan pembayaran berhasil disimpan."
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan pengaturan."
      );
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // REMOVE QRIS IMAGE
  // =========================================================

  const handleRemoveQrisImage = async () => {
    if (!config || !canEdit) return;

    setSaving(true);

    try {
      const updated =
        await qrisApi.updatePaymentSettings({
          qrisImageKey: null,
          qrisMerchantName: null,
          qrisEnabled: false,
        });

      setConfig(updated);
      setPendingFile(null);
      setFileError(null);

      toast.info(
        "QRIS dihapus dan metode QRIS dinonaktifkan."
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal menghapus gambar QRIS."
      );
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // LOADING STATE
  // =========================================================

  if (loading || !config) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 sm:px-6 lg:px-8">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // =========================================================
  // SAVE BUTTON
  // =========================================================

  const saveBar = canEdit && (
    <div className="flex justify-end border-t border-app-border pt-3">
      <Button
        type="button"
        loading={saving}
        onClick={handleSave}
      >
        Simpan
      </Button>
    </div>
  );

  // =========================================================
  // QRIS TAB
  // =========================================================

  const qrisTabContent = (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>QRIS Statis</CardTitle>

            <p className="mt-1 text-xs text-app-muted">
              Pengaturan pembayaran QRIS toko.
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-8">
          {/* Pengaturan QRIS */}
          <div className="space-y-4">
            <Switch
              id="qris-enabled"
              label="Aktifkan QRIS"
              description="Tampilkan QRIS sebagai metode bayar di kasir."
              checked={config.qrisEnabled}
              disabled={!canEdit}
              onCheckedChange={(checked) =>
                patch({
                  qrisEnabled: checked,
                })
              }
            />

            <Field
              label="Nama Merchant"
              htmlFor="qris-merchant-name"
              hint="Terisi otomatis dari QRIS yang diunggah."
            >
              <Input
                id="qris-merchant-name"
                value={config.qrisMerchantName ?? ""}
                readOnly
                disabled
                variant="underline"
                inputSize="lg"
                placeholder="Nama merchant"
              />
            </Field>
          </div>

          {/* Upload QRIS */}
          <div className="space-y-3">
            <ImageUploadField
              label="Gambar QRIS"
              helperText="JPG, PNG, WEBP · maks 5 MB"
              maxSizeMb={5}
              initialPreviewUrl={config.qrisImageUrl}
              disabled={!canEdit || saving}
              onFileReady={handleFileReady}
              onRemoveExisting={handleRemoveQrisImage}
            />

            {fileError && (
              <Alert tone="warning">
                {fileError}
              </Alert>
            )}
          </div>
        </div>

        {saveBar}
      </CardContent>
    </Card>
  );

  // =========================================================
  // CASH TAB
  // =========================================================

  const tunaiTabContent = (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <CardTitle>Tunai</CardTitle>

        <p className="text-xs text-app-muted">
          Pengaturan pembayaran uang tunai.
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        <Switch
          id="cash-enabled"
          label="Aktifkan Pembayaran Tunai"
          description="Kasir dapat menerima uang tunai dan menghitung kembalian."
          checked={config.cashEnabled}
          disabled={!canEdit}
          onCheckedChange={(checked) =>
            patch({
              cashEnabled: checked,
            })
          }
        />

        {saveBar}
      </CardContent>
    </Card>
  );

  // =========================================================
  // RECEIVABLE TAB
  // =========================================================

  const piutangTabContent = (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <CardTitle>Piutang</CardTitle>

        <p className="text-xs text-app-muted">
          Pengaturan pembayaran kasbon pelanggan.
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        <Switch
          id="kasbon-enabled"
          label="Aktifkan Piutang / Kasbon"
          description="Pelanggan terdaftar dapat bertransaksi kasbon sesuai limit."
          checked={config.kasbonEnabled}
          disabled={!canEdit}
          onCheckedChange={(checked) =>
            patch({
              kasbonEnabled: checked,
            })
          }
        />

        {saveBar}
      </CardContent>
    </Card>
  );

  // =========================================================
  // PAGE
  // =========================================================

  return (
    <div className="flex min-h-0 w-full flex-col gap-4 px-4 pb-4 sm:px-6 lg:h-full lg:overflow-hidden lg:px-6 lg:pb-3">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <PageHeader title="Pengaturan Pembayaran" />
        </div>

        <Badge
          tone={
            config.qrisConfigured
              ? "success"
              : "default"
          }
        >
          {config.qrisConfigured
            ? "QRIS Aktif"
            : "QRIS Belum Aktif"}
        </Badge>
      </div>

      {/* Permission Warning */}
      {!canEdit && (
        <div className="shrink-0">
          <Alert tone="warning">
            Hanya Owner atau Admin yang dapat mengubah pengaturan ini.
          </Alert>
        </div>
      )}

      {/* Payment Settings Tabs */}
      <div className="min-h-0 flex-1 lg:overflow-hidden">
        <Tabs
          value={tab}
          onValueChange={setTab}
          items={[
            {
              id: "qris",
              label: "QRIS",
              content: qrisTabContent,
            },
            {
              id: "tunai",
              label: "Tunai",
              content: tunaiTabContent,
            },
            {
              id: "piutang",
              label: "Piutang",
              content: piutangTabContent,
            },
          ]}
        />
      </div>
    </div>
  );
}

import { useState, type MouseEvent } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
// DIUBAH: pakai container yang mengambil config QRIS
import { QuickQRISContainer } from "@/components/quick-qris/QuickQRISContainer";
import { useToast } from "@/hooks/useToast";
import { transaksiApi } from "@/features/transaksi/api";
import { uploadQuickQrisProof } from "@/features/qris/upload-proof";
import { Logo } from "@/components/layout/Logo";
import { Avatar, DisabledMenuItem, IconButton, NavIcon } from "@/components/ui";
import { useAuthStore } from "@/stores/auth.store";
import { canAccessMenuItem, MENU_GROUPS } from "@/app/menu.config";

const ROLE_LABEL = {
  OWNER: "Owner",
  ADMIN: "Admin",
  KASIR: "Kasir",
} as const;

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-app-primary ${
    isActive
      ? "bg-app-subtle font-medium text-app-text"
      : "text-app-text/80 hover:bg-app-subtle hover:text-app-text"
  }`;

export function Sidebar() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [quickQrisOpen, setQuickQrisOpen] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const nama = user?.nama ?? "Pengguna";
  const peran = user ? ROLE_LABEL[user.role] : "";

  const handleQuickQrisClick = (e: MouseEvent) => {
    e.preventDefault();
    setQuickQrisOpen(true);
  };

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-app-border bg-app-sidebar lg:flex">
        {/* Merek */}
        <div className="flex h-14 shrink-0 items-center gap-2.5 px-4">
          <Logo className="h-7 w-7" />
          <p className="text-base font-semibold tracking-tight text-app-text">
            Kasirku
          </p>
        </div>

        {/* Navigasi */}
        <nav
          aria-label="Menu utama"
          className="flex-1 overflow-y-auto px-2 pb-4 pt-1 [scrollbar-width:thin]"
        >
          <div className="space-y-5">
            {MENU_GROUPS.map((group) => {
              const items = group.items.filter(
                (item) =>
                  !item.hiddenInMenu &&
                  item.id !== "profil" &&
                  canAccessMenuItem(item, user)
              );
              if (items.length === 0) return null;

              return (
                <section key={group.title}>
                  <h2 className="mb-1 px-3 text-xs text-app-muted">
                    {group.title}
                  </h2>
                  <ul className="space-y-0.5">
                    {items.map((item) => {
                      const isQuickQris = item.id === "qris";

                      if (item.disabled) {
                        return (
                          <li key={item.id}>
                            <DisabledMenuItem
                              icon={
                                <NavIcon
                                  name={item.icon}
                                  className="h-[18px] w-[18px] shrink-0"
                                />
                              }
                              label={item.label}
                              className="py-2"
                            />
                          </li>
                        );
                      }

                      return (
                        <li key={item.id}>
                          <NavLink
                            to={isQuickQris ? "/qris" : item.path}
                            onClick={isQuickQris ? handleQuickQrisClick : undefined}
                            end={item.path === "/"}
                            className={navLinkClass}
                          >
                            <NavIcon
                              name={item.icon}
                              className="h-[18px] w-[18px] shrink-0 text-app-muted"
                            />
                            <span className="truncate">{item.label}</span>
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </nav>

        {/* Profil pengguna */}
        <div className="shrink-0 border-t border-app-border p-2">
          <div className="flex items-center gap-1">
            <Link
              to="/profil"
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 outline-none transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary"
            >
              <Avatar name={nama} size="sm" className="h-8 w-8 bg-app-text text-app-bg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-app-text">
                  {nama}
                </span>
                <span className="block truncate text-xs text-app-muted">
                  {peran}
                </span>
              </span>
            </Link>
            <IconButton
              label="Keluar"
              onClick={logout}
              variant="ghost"
              className="text-app-muted hover:text-danger"
              icon={<LogOut className="h-[18px] w-[18px]" />}
            />
          </div>
        </div>
      </aside>

      {/* Quick QRIS modal: di luar <aside> agar tidak ikut tersembunyi (hidden) di layar kecil */}
      {quickQrisOpen && (
        <QuickQRISContainer
          open={quickQrisOpen}
          onClose={() => setQuickQrisOpen(false)}
          onDone={async (amount, proof) => {
            setQuickQrisOpen(false);
            try {
              const trx = await transaksiApi.create({
                metodeBayar: "QRIS",
                qrisCepat: true,
                nominal: amount,
                catatan: "Pembayaran QRIS cepat",
                items: [],
              });
              let uploaded = false;
              if (trx.payment?.id) {
                try {
                  await uploadQuickQrisProof(trx.payment.id, proof);
                  uploaded = true;
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : "Bukti gagal diunggah."
                  );
                }
              }
              if (uploaded) {
                toast.success("Bukti terkirim. Lanjutkan verifikasi pembayaran.");
                navigate("/verifikasi-pembayaran");
              } else {
                toast.info("Pembayaran QRIS cepat tercatat. Menunggu pembayaran.");
                navigate("/riwayat?tab=menunggu");
              }
            } catch (err) {
              toast.error(
                err instanceof Error ? err.message : "Gagal menyimpan pembayaran QRIS cepat."
              );
            } finally {
              URL.revokeObjectURL(proof.url);
            }
          }}
        />
      )}
    </>
  );
}
import { useEffect, useState, type MouseEvent } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
// DIUBAH: pakai container yang mengambil config QRIS
import { QuickQRISContainer } from "@/components/quick-qris/QuickQRISContainer";
import { useToast } from "@/hooks/useToast";
import { transaksiApi } from "@/features/transaksi/api";
import { uploadQuickQrisProof } from "@/features/qris/upload-proof";
import { Logo } from "@/components/layout/Logo";
import { useProfilToko } from "@/lib/profileToko";
import {
  Avatar,
  Badge,
  DisabledMenuItem,
  IconButton,
  NavIcon,
} from "@/components/ui";
import { useAuthStore } from "@/stores/auth.store";
import { useSidebarStore } from "@/components/layout/Sidebar.store";
import { getVisibleMenuGroups } from "@/app/menu.config";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { usePendingVerifikasiCount } from "@/features/verifikasi";

const ROLE_LABEL = {
  OWNER: "Owner",
  ADMIN: "Admin",
  KASIR: "Kasir",
} as const;

const navLinkClass =
  (collapsed: boolean) =>
  ({ isActive }: { isActive: boolean }) =>
    `relative flex items-center rounded-lg text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-app-primary ${
      collapsed ? "mx-auto h-10 w-10 justify-center" : "gap-3 px-3 py-2"
    } ${
      isActive
        ? "bg-app-subtle font-medium text-app-text"
        : "text-app-text/80 hover:bg-app-subtle hover:text-app-text"
    }`;

/** Abaikan shortcut saat pengguna sedang mengetik di input/editor. */
function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

export function Sidebar() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const collapsed = useSidebarStore((s) => s.collapsed);
  const toggleSidebar = useSidebarStore((s) => s.toggle);
  const [quickQrisOpen, setQuickQrisOpen] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();
  const pendingVerifikasi = usePendingVerifikasiCount(
    hasPermission(user, PERMISSIONS.penggunaRead)
  );
  const visibleGroups = getVisibleMenuGroups(user);

  const nama = user?.nama ?? "Pengguna";
  const peran = user ? ROLE_LABEL[user.role] : "";
  const profilToko = useProfilToko();
  const namaToko = profilToko.namaToko.trim() || "Kasirku";

  // Shortcut: Ctrl/Cmd + B untuk tutup/buka sidebar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "b" &&
        !isTypingTarget(e.target)
      ) {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar]);

  const handleQuickQrisClick = (e: MouseEvent) => {
    e.preventDefault();
    setQuickQrisOpen(true);
  };

  return (
    <>
      <aside
        data-collapsed={collapsed}
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col overflow-hidden border-r border-app-border bg-app-sidebar transition-[width] duration-200 ease-out lg:flex ${
          collapsed ? "w-14" : "w-64"
        }`}
      >
        {/* Merek + tombol tutup/buka */}
        <div
          className={`flex h-14 shrink-0 items-center ${
            collapsed ? "justify-center" : "justify-between pl-4 pr-2"
          }`}
        >
          {collapsed ? (
            // Rail: logo berubah jadi ikon "buka sidebar" saat di-hover (seperti Claude)
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Buka sidebar"
              aria-expanded={false}
              title="Buka sidebar (Ctrl/⌘ + B)"
              className="group flex h-10 w-10 items-center justify-center rounded-lg outline-none transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary"
            >
              <Logo className="h-7 w-7 group-hover:hidden group-focus-visible:hidden" />
              <PanelLeftOpen
                className="hidden h-[18px] w-[18px] text-app-muted group-hover:block group-focus-visible:block"
                strokeWidth={1.75}
              />
            </button>
          ) : (
            <>
              <Link
                to="/"
                className="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-app-primary"
              >
                <Logo className="h-7 w-7 shrink-0" />
                <p className="truncate text-base font-semibold tracking-tight text-app-text">
                  {namaToko}
                </p>
              </Link>
              <IconButton
                label="Tutup sidebar"
                onClick={toggleSidebar}
                variant="ghost"
                className="text-app-muted"
                icon={
                  <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
                }
              />
            </>
          )}
        </div>

        {/* Navigasi */}
        <nav
          aria-label="Menu utama"
          className="flex-1 overflow-y-auto overflow-x-hidden px-2 pb-4 pt-1 [scrollbar-width:thin]"
        >
          <div className={collapsed ? "space-y-3" : "space-y-5"}>
            {visibleGroups.map((group, index) => {
              const items = group.items.filter((item) => item.id !== "profil");
              if (items.length === 0) return null;

              return (
                <section key={group.title}>
                  {collapsed ? (
                    // Rail: judul grup diganti garis pemisah tipis
                    index > 0 && (
                      <div
                        aria-hidden
                        className="mx-auto mb-3 h-px w-6 bg-app-border"
                      />
                    )
                  ) : (
                    <h2 className="mb-1 px-3 text-xs text-app-muted">
                      {group.title}
                    </h2>
                  )}
                  <ul className="space-y-0.5">
                    {items.map((item) => {
                      // Menu dalam pengembangan: tampil, tetapi tidak bisa diklik
                      if (item.disabled) {
                        const icon = (
                          <NavIcon
                            name={item.icon}
                            className="h-[18px] w-[18px] shrink-0 text-app-muted"
                          />
                        );
                        return (
                          <li key={item.id}>
                            {collapsed ? (
                              <div
                                aria-disabled="true"
                                aria-label={`${item.label} (segera hadir)`}
                                title={`${item.label} · Segera Hadir`}
                                className="mx-auto flex h-10 w-10 cursor-not-allowed select-none items-center justify-center rounded-lg opacity-50"
                              >
                                {icon}
                              </div>
                            ) : (
                              <DisabledMenuItem
                                icon={icon}
                                label={item.label}
                                className="py-2"
                              />
                            )}
                          </li>
                        );
                      }

                      const isQuickQris = item.id === "qris";
                      const showBadge =
                        item.id === "verifikasi-registrasi" &&
                        pendingVerifikasi > 0;
                      return (
                        <li key={item.id}>
                          <NavLink
                            to={isQuickQris ? "/qris" : item.path}
                            onClick={isQuickQris ? handleQuickQrisClick : undefined}
                            end={item.path === "/"}
                            className={navLinkClass(collapsed)}
                            // Tooltip + label aksesibel saat hanya ikon yang tampil
                            title={collapsed ? item.label : undefined}
                            aria-label={collapsed ? item.label : undefined}
                          >
                            <NavIcon
                              name={item.icon}
                              className="h-[18px] w-[18px] shrink-0 text-app-muted"
                            />
                            {!collapsed && (
                              <span className="min-w-0 flex-1 truncate">
                                {item.label}
                              </span>
                            )}
                            {showBadge &&
                              (collapsed ? (
                                <span
                                  aria-label={`${pendingVerifikasi} menunggu`}
                                  className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger"
                                />
                              ) : (
                                <Badge tone="danger">
                                  {pendingVerifikasi > 9 ? "9+" : pendingVerifikasi}
                                </Badge>
                              ))}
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
          <div
            className={`flex items-center gap-1 ${
              collapsed ? "flex-col" : ""
            }`}
          >
            <Link
              to="/profil"
              title={collapsed ? `${nama} · ${peran}` : undefined}
              aria-label={collapsed ? `Profil ${nama}` : undefined}
              className={`flex items-center rounded-lg outline-none transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary ${
                collapsed
                  ? "h-10 w-10 justify-center"
                  : "min-w-0 flex-1 gap-3 px-2 py-2"
              }`}
            >
              <Avatar
                name={nama}
                size="sm"
                className="h-8 w-8 shrink-0 bg-app-text text-app-bg"
              />
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-app-text">
                    {nama}
                  </span>
                  <span className="block truncate text-xs text-app-muted">
                    {peran}
                  </span>
                </span>
              )}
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
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { NavIcon } from "@/components/ui/NavIcon";
import {
  BOTTOM_NAV_ITEMS,
  canAccessMenuItem,
  getMenuItem,
  QUICK_ACTION_ITEMS,
  type NavRef,
} from "@/app/menu.config";
import { BottomNavItem } from "./BottomNavItem";
import { QuickActionFab, QuickActionMenuItem } from "../quickaction/QuickActionFab";
import { useSafeBottom } from "@/hooks/useSafeBottom";
import { QuickQRISContainer } from "@/components/quick-qris/QuickQRISContainer";
import { AddKasbonForm } from "@/features/piutang/components/AddKasbonForm";
import { useToast } from "@/hooks/useToast";
import { transaksiApi } from "@/features/transaksi/api";
import { uploadQuickQrisProof } from "@/features/qris/upload-proof";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission } from "@/lib/permissions";

/*
  Lekukan bulat (potongan lingkaran) dengan bahu membulat, seperti referensi.
  - Lingkaran jari-jari 36, berpusat di (100, 0.5) = tepat di garis atas nav.
  - FAB 56px (jari-jari 28) berpusat di titik yang sama, jadi celahnya rata 8px.
  - Bahu dibulatkan jari-jari 8 (tangen ke garis atas dan ke lingkaran).
  Titik tangen: kiri (56.73, .5) -> (64.6, 7.05); kanan (135.4, 7.05) -> (143.27, .5)
*/
const NOTCH_W = 200;
const NOTCH_H = 37;
const NOTCH_PATH =
  "M0 .5 H56.73 A8 8 0 0 1 64.6 7.05 A36 36 0 0 0 135.4 7.05 A8 8 0 0 1 143.27 .5 H200";

const QUICK_ACTION_POSITIONS = [
  { x: -118, y: -60 },
  { x: -49, y: -118 },
  { x: 49, y: -118 },
  { x: 118, y: -60 },
];

export function BottomNav() {
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const safeBottom = useSafeBottom();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);

  const bottomItems = BOTTOM_NAV_ITEMS.map((ref) => ({
    ref,
    item: getMenuItem(ref.path),
  })).filter(({ item }) => canAccessMenuItem(item, user));
  const half = Math.ceil(bottomItems.length / 2);
  const leftItems = bottomItems.slice(0, half);
  const rightItems = bottomItems.slice(half);

  const quickAllowed = (ref: NavRef) => {
    if (ref.access?.permissions?.length) {
      return ref.access.permissions.every((perm) => hasPermission(user, perm));
    }
    return canAccessMenuItem(getMenuItem(ref.path), user);
  };

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const updateHeight = () => {
      document.documentElement.style.setProperty(
        "--bottom-nav-h",
        `${Math.ceil(el.getBoundingClientRect().height)}px`
      );
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    window.addEventListener("resize", updateHeight);
    window.addEventListener("orientationchange", updateHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateHeight);
      window.removeEventListener("orientationchange", updateHeight);
    };
  }, [safeBottom]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const toggle = () => setOpen((v) => !v);

  const go = (to: string) => () => {
    setOpen(false);
    navigate(to);
  };

  // State untuk sheet Quick QRIS & Tambah Kasbon
  const [quickQrisOpen, setQuickQrisOpen] = useState(false);
  const [addKasbonOpen, setAddKasbonOpen] = useState(false);

  // Posisi tiap item diambil dari index-nya, termasuk Quick QRIS,
  // supaya tidak bertumpuk dengan item lain.
  const menuItems: QuickActionMenuItem[] = QUICK_ACTION_ITEMS.filter(
    quickAllowed
  ).map((ref, index) => {
    const position = QUICK_ACTION_POSITIONS[index] ?? QUICK_ACTION_POSITIONS[0];
    const item = getMenuItem(ref.path);

    if (ref.id === "quick-qris" || ref.path === "/qris") {
      return {
        id: "quick-qris",
        label: ref.label,
        icon: <NavIcon name="qrisCepat" className="h-6 w-6" />,
        x: position.x,
        y: position.y,
        onSelect: () => {
          setOpen(false); // tutup speed dial dulu
          setQuickQrisOpen(true);
        },
      };
    }

    if (ref.id === "tambah-piutang") {
      return {
        id: "tambah-piutang",
        label: ref.label,
        icon: <NavIcon name={item.icon} className="h-6 w-6" />,
        x: position.x,
        y: position.y,
        onSelect: () => {
          setOpen(false);
          setAddKasbonOpen(true);
        },
      };
    }

    return {
      id: ref.id ?? item.id,
      label: ref.label,
      icon: <NavIcon name={item.icon} className="h-6 w-6" />,
      x: position.x,
      y: position.y,
      onSelect: go(item.path),
    };
  });

  return (
    <>
      <div
        onClick={() => setOpen(false)}
        aria-hidden
        className={`fixed inset-0 z-40 bg-slate-900/55 backdrop-blur-[2px] transition-opacity duration-300 ease-out motion-reduce:transition-none lg:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <nav ref={navRef} className="fixed inset-x-0 bottom-0 z-50 lg:hidden">
        <div
          className="relative mx-auto max-w-3xl pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
          style={{ paddingBottom: safeBottom }}
        >
          {/* Background: garis atas + lekukan bulat */}
          <div className="pointer-events-none absolute inset-0 flex">
            <div className="flex-1 border-t border-app-border bg-app-surface" />
            <div className="flex flex-none flex-col" style={{ width: NOTCH_W }}>
              <svg
                viewBox={`0 0 ${NOTCH_W} ${NOTCH_H}`}
                width={NOTCH_W}
                height={NOTCH_H}
                className="block"
                aria-hidden
              >
                <path
                  d={`${NOTCH_PATH} V${NOTCH_H} H0 Z`}
                  className="fill-app-surface"
                />
                <path
                  d={NOTCH_PATH}
                  fill="none"
                  className="stroke-app-border"
                  strokeWidth="1"
                />
              </svg>
              <div className="flex-1 bg-app-surface" />
            </div>
            <div className="flex-1 border-t border-app-border bg-app-surface" />
          </div>

          <div className="relative grid grid-cols-5 items-end px-1 min-[400px]:px-2">
            {leftItems.map(({ ref, item }) => (
              <BottomNavItem key={item.id} item={item} label={ref.label} />
            ))}

            {/* Kolom tengah: self-stretch agar pusat FAB selalu tepat di garis atas lekukan meski label lain 2 baris */}
            <div className="relative flex min-w-0 self-stretch flex-col items-center justify-end gap-1 pt-3 pb-1.5">
              <QuickActionFab open={open} onClick={toggle} items={menuItems} />
              <div className="h-6 w-6" aria-hidden />
              <button
                type="button"
                onClick={toggle}
                tabIndex={-1}
                className={`relative z-20 whitespace-nowrap touch-manipulation text-[11px] font-medium outline-none transition-colors duration-200 [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-app-primary min-[400px]:text-xs ${
                  open ? "text-app-text" : "text-app-muted"
                }`}
              >
                Quick Action
              </button>
            </div>

            {rightItems.map(({ ref, item }) => (
              <BottomNavItem key={item.id} item={item} label={ref.label} />
            ))}
          </div>
        </div>
      </nav>

      {/* Sheet Quick QRIS */}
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
          initialNominal={0}
        />
      )}
      <AddKasbonForm
        open={addKasbonOpen}
        onClose={() => setAddKasbonOpen(false)}
        onSuccess={() => {
          setAddKasbonOpen(false);
          if (location.pathname !== "/piutang") {
            navigate("/piutang");
          }
        }}
      />
    </>
  );
}
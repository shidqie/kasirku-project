import { Link } from "react-router-dom";
import { ChevronRight, LogOut } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { NavIcon } from "@/components/ui/NavIcon";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuthStore } from "@/stores/auth.store";
import { canAccessMenuItem, MENU_GROUPS } from "@/app/menu.config";

const groupTitleCls =
  "mb-1.5 px-2 text-[11px] font-medium uppercase tracking-widest text-app-muted";

export function MenuLainnyaPage() {
  const { logout, user } = useAuthStore();

  const groups = MENU_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !item.hiddenInMenu && canAccessMenuItem(item, user)
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="mx-auto max-w-md pb-16">
      <PageHeader
        title="Kasirku"
        description="Point of Sale System"
        className="mb-8 px-2"
      />

      <div className="space-y-7">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className={groupTitleCls}>{group.title}</h2>
            <Card>
              <div className="space-y-0.5 p-1">
                {group.items.map((item) => (
                  <Link
                    key={item.id}
                    to={item.path}
                    className="group flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm text-app-text outline-none transition-colors hover:bg-app-subtle focus-visible:bg-app-subtle"
                  >
                    <NavIcon
                      name={item.icon}
                      className="h-[18px] w-[18px] shrink-0 text-app-muted transition-colors group-hover:text-app-text"
                    />
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-app-muted/60 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            </Card>
          </section>
        ))}

        <section>
          <h2 className={groupTitleCls}>Sesi</h2>
          <Card>
            <div className="p-1">
              <Button
                variant="ghost"
                fullWidth
                onClick={logout}
                leftIcon={<LogOut className="h-[18px] w-[18px]" />}
                className="justify-start px-2 text-danger hover:text-danger"
              >
                Keluar
              </Button>
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}

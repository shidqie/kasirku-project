import { useEffect, useRef } from "react";
import {
  DataTableToolbar,
  type DataTableToolbarProps,
} from "@/components/table/DataTableToolbar";

/**
 * Panel filter: tab status di atas, pencarian + filter di bawahnya.
 * Semua nilai dikelola pemanggil (controlled).
 */

export interface FilterTab {
  id: string;
  label: string;
}

export interface FilterTabsPanelProps extends DataTableToolbarProps {
  tabs: FilterTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  tabsLabel?: string;
}

export function FilterTabsPanel({
  tabs,
  activeTab,
  onTabChange,
  tabsLabel = "Status",
  className = "",
  ...toolbarProps
}: FilterTabsPanelProps) {
  const tabsRef = useRef<HTMLDivElement>(null);

  // Tab aktif selalu terlihat di strip yang bisa digeser (HP).
  useEffect(() => {
    tabsRef.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [activeTab]);

  return (
    <div
      className={`shrink-0 ${className}`}
    >
      <div
        ref={tabsRef}
        role="tablist"
        aria-label={tabsLabel}
        className="flex snap-x overflow-x-auto border-b border-app-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((t) => {
          const active = t.id === activeTab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(t.id)}
              className={`min-h-11 shrink-0 snap-start whitespace-nowrap border-b-2 px-3 text-xs font-semibold outline-none transition-colors focus-visible:bg-app-subtle sm:text-sm ${
                active
                  ? "border-app-text text-app-text"
                  : "border-transparent text-app-muted hover:text-app-text"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="pt-3">
        <DataTableToolbar {...toolbarProps} />
      </div>
    </div>
  );
}
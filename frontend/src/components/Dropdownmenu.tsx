import { Link } from "react-router-dom";
import {
  FileAudio,
  FileVideo,
  Image as ImageIcon,
  FileText,
  Archive,
  Smartphone,
  Globe,
  BookOpen,
  Minimize2,
  ArrowUpRight,
} from "lucide-react";
import type { ComponentType } from "react";
import { CONVERTER_CATEGORIES } from "../data/formats";

interface DropdownMenuProps {
  closeDropdown: () => void;
}

const ICON_MAP: Record<string, ComponentType<{ className?: string }>> = {
  audio: FileAudio,
  video: FileVideo,
  image: ImageIcon,
  document: FileText,
  archive: Archive,
  device: Smartphone,
  webservice: Globe,
  ebook: BookOpen,
  compressor: Minimize2,
};

export default function Dropdownmenu({ closeDropdown }: DropdownMenuProps) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
      role="menu"
      aria-label="Converter workspaces"
    >
      {CONVERTER_CATEGORIES.map((item) => {
        const Icon = ICON_MAP[item.slug] || FileText;
        return (
          <Link
            key={item.slug}
            to={`/converter/${item.slug}`}
            role="menuitem"
            onClick={closeDropdown}
            className="group flex items-start gap-3.5 rounded-xl p-3 min-h-[56px] border border-transparent hover:border-line hover:bg-surface-subtle transition-colors"
          >
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-accent transition-colors group-hover:border-accent/30 group-hover:bg-accent-soft">
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink">{item.label}</span>
                {item.available ? (
                  <ArrowUpRight
                    className="h-3.5 w-3.5 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100"
                    aria-hidden="true"
                  />
                ) : (
                  <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-warn-soft text-warn">
                    Info
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-ink-muted line-clamp-1 font-mono">
                {item.extensions.slice(0, 5).join(" · ")}
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

import { useState, useRef, useEffect, useMemo, type KeyboardEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Menu, Moon, Search, Sun, X, ArrowRight } from "lucide-react";
import BrandLogo from "./BrandLogo";
import Dropdownmenu from "./Dropdownmenu";
import { SEARCHABLE_FORMATS } from "../data/formats";
import { useTheme } from "../context/theme-context";
import { MOTION_DURATION, MOTION_EASE } from "../lib/motion";
import { cn } from "../lib/cn";

const NAV_LINKS = [
  { to: "/", label: "Home" },
  { to: "/aboutpage", label: "About" },
  { to: "/blogpage", label: "Guides" },
  { to: "/contactpage", label: "Contact" },
] as const;

export default function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const headerRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase().replace(/^\./, "");
    if (!term) return [];
    return SEARCHABLE_FORMATS.filter(
      (item) =>
        item.ext.includes(term) ||
        item.section.includes(term) ||
        item.label.toLowerCase().includes(term)
    ).slice(0, 8);
  }, [searchTerm]);

  useEffect(() => {
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
        setSearchOpen(false);
      }
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
        setMobileMenuOpen(false);
        setSearchOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const selectSearchResult = (section: string) => {
    navigate(`/converter/${section}`);
    setSearchTerm("");
    setSearchOpen(false);
    setMobileMenuOpen(false);
    setActiveIndex(-1);
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSearchOpen(true);
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? filtered.length - 1 : prev - 1));
    } else if (event.key === "Enter" && activeIndex >= 0 && filtered[activeIndex]) {
      event.preventDefault();
      selectSearchResult(filtered[activeIndex].section);
    }
  };

  const isConverterActive = pathname.startsWith("/converter");

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 border-b border-line bg-canvas/88 backdrop-blur-md"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center rounded-lg pr-2 focus-visible:outline-accent shrink-0"
          aria-label="Convertio.info home"
        >
          <BrandLogo />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1"
        >
          <Link
            to="/"
            className={cn(
              "relative inline-flex min-h-[44px] items-center px-3.5 text-sm font-medium transition-colors rounded-lg",
              pathname === "/" ? "text-ink" : "text-ink-muted hover:text-ink"
            )}
          >
            Home
            {pathname === "/" && (
              <motion.span
                layoutId="nav-active-indicator"
                transition={{ duration: MOTION_DURATION.standard, ease: MOTION_EASE }}
                className="absolute bottom-2 left-3.5 right-3.5 h-[2px] rounded-full bg-accent"
              />
            )}
          </Link>

          <button
            type="button"
            aria-expanded={dropdownOpen}
            aria-haspopup="menu"
            onClick={() => {
              setDropdownOpen((prev) => !prev);
              setSearchOpen(false);
            }}
            className={cn(
              "relative inline-flex min-h-[44px] items-center gap-1 px-3.5 text-sm font-medium transition-colors rounded-lg cursor-pointer",
              dropdownOpen || isConverterActive ? "text-ink" : "text-ink-muted hover:text-ink"
            )}
          >
            Converters
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-200",
                dropdownOpen && "rotate-180"
              )}
              aria-hidden="true"
            />
            {isConverterActive && (
              <motion.span
                layoutId="nav-active-indicator"
                transition={{ duration: MOTION_DURATION.standard, ease: MOTION_EASE }}
                className="absolute bottom-2 left-3.5 right-3.5 h-[2px] rounded-full bg-accent"
              />
            )}
          </button>

          {NAV_LINKS.slice(1).map((link) => {
            const active = pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "relative inline-flex min-h-[44px] items-center px-3.5 text-sm font-medium transition-colors rounded-lg",
                  active ? "text-ink" : "text-ink-muted hover:text-ink"
                )}
              >
                {link.label}
                {active && (
                  <motion.span
                    layoutId="nav-active-indicator"
                    transition={{ duration: MOTION_DURATION.standard, ease: MOTION_EASE }}
                    className="absolute bottom-2 left-3.5 right-3.5 h-[2px] rounded-full bg-accent"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="relative hidden md:block">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              role="combobox"
              aria-expanded={searchOpen && searchTerm.trim().length > 0}
              aria-controls="header-format-listbox"
              aria-autocomplete="list"
              aria-label="Search file format converter"
              value={searchTerm}
              onFocus={() => {
                setDropdownOpen(false);
                setSearchOpen(true);
              }}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setSearchOpen(true);
                setActiveIndex(-1);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Find format (mp3, pdf)..."
              className="h-10 w-48 lg:w-56 rounded-lg border border-line bg-surface pl-9 pr-8 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-line-strong focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Clear format search"
                onClick={() => {
                  setSearchTerm("");
                  setActiveIndex(-1);
                  searchInputRef.current?.focus();
                }}
                className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <AnimatePresence>
              {searchOpen && searchTerm.trim().length > 0 && (
                <motion.div
                  id="header-format-listbox"
                  role="listbox"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
                  className="studio-popover absolute right-0 top-full mt-2 w-72 overflow-hidden rounded-xl p-1.5 z-50"
                >
                  {filtered.length > 0 ? (
                    filtered.map((item, idx) => (
                      <button
                        key={`${item.section}-${item.ext}`}
                        type="button"
                        role="option"
                        aria-selected={idx === activeIndex}
                        onClick={() => selectSearchResult(item.section)}
                        className={cn(
                          "flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors cursor-pointer",
                          idx === activeIndex
                            ? "bg-accent-soft text-accent-ink"
                            : "text-ink hover:bg-surface-subtle"
                        )}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-semibold uppercase px-1.5 py-0.5 rounded bg-surface-subtle border border-line text-ink">
                            .{item.ext}
                          </span>
                          <span className="text-ink-secondary">{item.label}</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-4 text-center text-xs text-ink-muted">
                      No converters matching <span className="font-mono text-ink">"{searchTerm}"</span>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:border-line-strong hover:text-ink cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <Moon className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 lg:hidden items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-surface-subtle cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {dropdownOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: MOTION_EASE }}
            className="hidden lg:block absolute left-0 right-0 top-full border-b border-line bg-surface shadow-[var(--shadow-popover)]"
          >
            <div className="mx-auto max-w-6xl px-6 py-5 lg:px-8">
              <div className="mb-3 flex items-center justify-between px-3">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  All Conversion Workspaces
                </p>
                <span className="font-mono text-[11px] text-ink-muted">
                  Up to 5 files · 100 MB each
                </span>
              </div>
              <Dropdownmenu closeDropdown={() => setDropdownOpen(false)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: MOTION_EASE }}
            className="lg:hidden absolute left-0 right-0 top-full border-b border-line bg-canvas shadow-[var(--shadow-popover)] max-h-[calc(100dvh-4rem)] overflow-y-auto safe-pb"
          >
            <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 space-y-5">
              <div className="relative md:hidden">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search file format converter"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search format (mp3, pdf, png)..."
                  className="h-11 w-full rounded-lg border border-line bg-surface pl-9 pr-4 text-sm text-ink placeholder:text-ink-muted focus:border-line-strong focus:outline-none"
                />
                {filtered.length > 0 && (
                  <div className="mt-2 rounded-xl border border-line bg-surface p-1.5 space-y-1">
                    {filtered.map((item) => (
                      <button
                        key={`mobile-${item.section}-${item.ext}`}
                        type="button"
                        onClick={() => selectSearchResult(item.section)}
                        className="flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-left text-sm text-ink hover:bg-surface-subtle cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold uppercase text-accent-ink">
                            .{item.ext}
                          </span>
                          <span>{item.label}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-2">
                {NAV_LINKS.map((link) => {
                  const active = pathname === link.to;
                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "flex min-h-[44px] items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors",
                        active
                          ? "border-accent/40 bg-accent-soft text-accent-ink"
                          : "border-line bg-surface text-ink hover:bg-surface-subtle"
                      )}
                    >
                      {link.label}
                    </Link>
                  );
                })}
              </nav>

              <div>
                <p className="mb-2 px-1 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  Converters
                </p>
                <Dropdownmenu closeDropdown={() => setMobileMenuOpen(false)} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

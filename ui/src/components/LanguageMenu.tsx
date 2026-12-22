import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronRight, Languages } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFlyoutAppearance } from "@/components/ui/flyout";
import { useSidebar } from "@/context/SidebarContext";
import { localeDisplayName, selectableLocales, setLocale, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

// Mirrors the Appearance submenu in ThemeToggle.tsx; kept separate so upstream
// changes to that file merge cleanly.
interface LanguageMenuProps {
  className?: string;
  variant?: "menu-action" | "compact-menu-action";
  onAfterSelect?: () => void;
}

function menuOffsets(compact: boolean, refreshed: boolean, mobile: boolean) {
  const tokens = getComputedStyle(document.documentElement);
  const unit = Number.parseFloat(tokens.getPropertyValue("--sz-4px"));
  const border = Number.parseFloat(tokens.getPropertyValue("--sz-1px"));
  const optionInset = border + unit * (refreshed ? 3 : 2.5);
  const parentInset = compact ? optionInset : border + unit * 4;
  return {
    sideOffset: mobile ? unit : parentInset + unit,
    alignOffset: mobile ? 0 : -optionInset,
    collisionPadding: Number.parseFloat(tokens.getPropertyValue("--sz-8px")),
  };
}

export function LanguageMenu({ className, variant = "compact-menu-action", onAfterSelect }: LanguageMenuProps) {
  const { t, i18n } = useTranslation();
  const current = i18n.resolvedLanguage ?? i18n.language;
  const { isMobile } = useSidebar();
  const refreshed = useFlyoutAppearance() === "refreshed";
  const compact = variant === "compact-menu-action";
  const [openedBy, setOpenedBy] = useState<"hover" | "activation" | null>(null);
  const open = openedBy !== null;
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function cancelClose() {
    clearTimeout(closeTimer.current);
  }

  useEffect(() => cancelClose, []);

  function setOpen(next: boolean) {
    cancelClose();
    setOpenedBy(next ? "activation" : null);
  }

  function scheduleClose(event: PointerEvent) {
    if (event.pointerType !== "mouse" || openedBy !== "hover") return;
    cancelClose();
    const delay = getComputedStyle(event.currentTarget).getPropertyValue("--profile-popover-close-delay");
    closeTimer.current = setTimeout(() => setOpenedBy(null), Number.parseFloat(delay));
  }

  // Nothing to choose until a second language is translated.
  if (selectableLocales.length < 2) return null;

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        ref={trigger}
        aria-label={t("language.label")}
        className={cn(
          "flex w-full items-center text-left text-foreground transition-colors hover:bg-accent data-[state=open]:bg-accent",
          compact
            ? "h-(--profile-popover-row-height) gap-(--profile-popover-row-gap) rounded-lg px-2.5 text-(length:--text-compact) font-medium leading-(--profile-popover-label-line-height)"
            : "gap-3 rounded-xl p-3",
          className,
        )}
        onPointerEnter={(event) => {
          cancelClose();
          if (!open && event.pointerType === "mouse") setOpenedBy("hover");
        }}
        onPointerLeave={scheduleClose}
        onPointerDown={(event) => {
          if (open && event.pointerType === "mouse") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className={cn(
          "flex shrink-0 items-center justify-center text-muted-foreground",
          compact ? "size-5" : "rounded-lg border border-border bg-background/70 p-2",
        )}>
          <Languages className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={compact ? undefined : "block text-sm font-medium"}>{t("language.label")}</span>
          {!compact && (
            <span className="block text-xs text-muted-foreground">
              {localeDisplayName(current)}
            </span>
          )}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label={t("language.label")}
        side={isMobile ? "top" : "right"}
        align="start"
        {...(open && menuOffsets(compact, refreshed, isMobile))}
        className="w-(--flyout-width) rounded-xl border-border p-0 shadow-(--shadow-profile-popover)"
        onPointerEnter={cancelClose}
        onPointerLeave={scheduleClose}
        onPointerDownOutside={(event) => {
          if (trigger.current?.contains(event.target as Node)) event.preventDefault();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            setOpen(false);
          } else if (openedBy === "hover") {
            setOpen(true);
          }
        }}
      >
        <DropdownMenuRadioGroup
          data-flyout-options
          className="flex flex-col gap-0.5 p-2.5"
          value={current}
        >
          {selectableLocales.map((value) => (
            <DropdownMenuRadioItem
              key={value}
              value={value}
              trailingCheck
              className="h-(--profile-popover-row-height) gap-(--profile-popover-row-gap) rounded-lg pl-2.5 text-(length:--text-compact) font-medium leading-(--profile-popover-label-line-height) pointer-coarse:min-h-11"
              onSelect={() => {
                setLocale(value);
                onAfterSelect?.();
              }}
            >
              {localeDisplayName(value)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

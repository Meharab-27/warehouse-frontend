import { useQueries } from "@tanstack/react-query";
import { CornerDownLeft, type LucideIcon, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useState } from "react";
import { api } from "@/lib/apiClient";
import {
  canView,
  driver,
  label,
  pages,
  type Row,
  str,
  title,
} from "@/lib/domain";
import { type Action, editor } from "@/lib/forms";
import { t } from "@/lib/i18n";
import { FormDialog } from "./forms";
import { useWorkspace } from "./shared";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";
import { Kbd } from "./ui/kbd";

const searchable = [
  "products",
  "sales-orders",
  "purchase-orders",
  "shipments",
  "invoices",
  "customers",
  "suppliers",
];
const creatable = [
  "sales-orders",
  "purchase-orders",
  "transfers",
  "products",
  "customers",
  "suppliers",
];
/** Jump to a page, start a record or find one, from anywhere. */
export function Palette({
  open,
  setOpen,
  icons,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  icons: Record<string, LucideIcon>;
}) {
  const { user, warehouse } = useWorkspace();
  const router = useRouter();
  const [text, setText] = useState(""),
    [term, setTerm] = useState(""),
    [action, setAction] = useState<Action>();
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 220);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        // A form in progress keeps the screen.
        if (!document.querySelector('[role="dialog"]')) setOpen(true);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setOpen]);
  const words = useDeferredValue(text.trim().toLowerCase());
  const matches = (name: string) =>
    words.split(" ").every((w) => name.toLowerCase().includes(w));
  const mine = Object.entries(pages).filter(([, p]) =>
    p.roles.includes(user.role),
  );
  const sections = searchable.filter((s) => pages[s].roles.includes(user.role));
  const found = useQueries({
    queries: sections.map((section) => {
      const params = { searchTerm: term, limit: 4 };
      return {
        queryKey: ["data", user.id, user.role, `/${section}`, params],
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          api<Row[]>(`/${section}`, { params, signal }),
        enabled: open && term.length > 1,
        staleTime: 30000,
      };
    }),
  });
  const records = sections.flatMap((section, i) =>
    term.length > 1
      ? (found[i].data?.data || [])
          .filter((r) => canView(user, section, r))
          .map((r) => ({ section, r }))
      : [],
  );
  const searching = text.trim() !== term || found.some((q) => q.isLoading);
  const starts = creatable.flatMap((s) => {
    const start = editor(s, user, warehouse);
    return start && matches(start.name) ? [{ section: s, start }] : [];
  });
  const places = mine.filter(([, p]) => matches(p.name));
  function finish() {
    setOpen(false);
    setText("");
    setTerm("");
  }
  function go(path: string) {
    finish();
    router.push(path);
  }
  const nothing =
    !!words && !places.length && !starts.length && !records.length;
  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={(now) => (now ? setOpen(true) : finish())}
        title={t("Search StockFlow")}
        description="Find a page, a record or something to create"
        className="top-[12svh] sm:max-w-[600px]"
      >
        <Command shouldFilter={false}>
          <CommandInput
            value={text}
            onValueChange={setText}
            placeholder={t("Search records, pages and actions")}
          />
          <CommandList>
            {nothing && (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {searching
                  ? t("Searching…")
                  : term.length < 2
                    ? t("Type at least two characters")
                    : t("Nothing matches “{term}”", { term })}
              </p>
            )}
            {!!records.length && (
              <CommandGroup heading="Records">
                {records.map(({ section, r }) => {
                  const Icon = icons[section];
                  return (
                    <CommandItem
                      key={str(r, "id")}
                      value={`${section} ${r.id}`}
                      onSelect={() => go(`/${section}/${r.id}`)}
                    >
                      <Icon className="text-muted-foreground" />
                      <span className="truncate">{label(r)}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                        {str(r, "sku") ||
                          (r.status
                            ? title(str(r, "status"))
                            : pages[section].name)}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            {!!starts.length && (
              <CommandGroup heading="Create">
                {starts.map(({ section, start }) => (
                  <CommandItem
                    key={section}
                    value={`create ${section}`}
                    onSelect={() => {
                      finish();
                      setAction(start);
                    }}
                  >
                    <Plus className="text-muted-foreground" />
                    {start.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {!!places.length && (
              <CommandGroup heading="Go to">
                {places.map(([key, p]) => {
                  const Icon = icons[key] ?? CornerDownLeft;
                  return (
                    <CommandItem
                      key={key}
                      value={`page ${key}`}
                      onSelect={() => go(`/${key}`)}
                    >
                      <Icon className="text-muted-foreground" />
                      {key === "shipments" && user.role === driver
                        ? t("My deliveries")
                        : p.name}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
          <div className="flex items-center gap-4 border-t border-border/80 bg-[#f8fafe] px-4 py-2.5 text-[11.5px] font-medium text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {t("Move")}
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd>
              {t("Open")}
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <Kbd>{t("Esc")}</Kbd>
              {t("Close")}
            </span>
          </div>
        </Command>
      </CommandDialog>
      {action && (
        <FormDialog action={action} close={() => setAction(undefined)} />
      )}
    </>
  );
}

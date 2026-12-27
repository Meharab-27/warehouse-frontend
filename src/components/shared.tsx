import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  ChevronRight,
  ClipboardList,
  Download,
  FilePenLine,
  Inbox,
  RefreshCw,
  TriangleAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Socket } from "socket.io-client";
import { api, download, type Meta, type Params } from "@/lib/apiClient";
import {
  at,
  balance,
  deliveryAddresses,
  label,
  money,
  type NoticeTone,
  pages,
  type Row,
  row,
  str,
  timeZone,
  title,
  type User,
  uuid,
} from "@/lib/domain";
import { dateLocale, t } from "@/lib/i18n";
import { withCopy } from "@/lib/offline";
import { Badge as StatusBadge } from "./ui/badge";
import { Button, buttonVariants } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { DialogContent, DialogTitle, Dialog as Modal } from "./ui/dialog";
import { EmptyDescription, EmptyMedia, Empty as EmptyState } from "./ui/empty";
import { NativeSelect } from "./ui/native-select";
import { Sheet, SheetContent } from "./ui/sheet";
import { Skeleton } from "./ui/skeleton";
import {
  Table as Grid,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

export type WorkspaceContext = {
  user: User;
  notify: (s: string, tone?: NoticeTone) => void;
  warehouse: string;
  setWarehouse: (id: string) => void;
  /** Live events. Undefined until the page has connected. */
  socket?: Socket;
};
export const Context = createContext<WorkspaceContext | null>(null);
export function useWorkspace() {
  const ctx = useContext(Context);
  if (!ctx) throw Error("Session required");
  return ctx;
}
export function useData<T = Row[]>(
  path: string,
  params: Params = {},
  enabled = true,
  options: {
    /** Keep the last page on screen while the next one loads. */
    keep?: boolean;
    refetchInterval?: number | false;
  } = {},
) {
  const { user } = useWorkspace();
  return useQuery({
    queryKey: ["data", user.id, user.role, path, params],
    queryFn: ({ signal, client, queryKey }) =>
      withCopy(client, queryKey, user.role, () =>
        api<T>(path, { params, signal }),
      ),
    enabled: !!path && enabled,
    placeholderData: options.keep ? keepPreviousData : undefined,
    refetchInterval: options.refetchInterval,
  });
}
export function Brand() {
  return (
    <div className="brand">
      <span className="mark" />
      StockFlow
    </div>
  );
}
export function Loading() {
  return (
    <div className="skeleton grid gap-3 p-5" aria-live="polite">
      <span className="sr-only">{t("Loading records…")}</span>
      {["w-2/5", "w-full", "w-11/12", "w-3/4"].map((width) => (
        <Skeleton key={width} className={`h-6 ${width}`} />
      ))}
    </div>
  );
}
export function Problem({
  error,
  retry,
}: {
  error: Error;
  retry?: () => void;
}) {
  return (
    <div className="problem" role="alert">
      <TriangleAlert size={17} />
      <span>{t(error.message)}</span>
      {retry && (
        <Button variant="outline" type="button" onClick={retry}>
          <RefreshCw size={14} />
          {t("Retry")}
        </Button>
      )}
    </div>
  );
}
export function Empty({
  children = "No records found",
}: {
  children?: ReactNode;
}) {
  return (
    <EmptyState className="px-6 py-12">
      <EmptyMedia variant="icon">
        <Inbox />
      </EmptyMedia>
      <EmptyDescription>
        {typeof children === "string" ? t(children) : children}
      </EmptyDescription>
    </EmptyState>
  );
}
export function Header({
  name,
  subtitle,
  children,
}: {
  name: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="pageHeading">
      <div>
        <h1>{t(name)}</h1>
        {subtitle && <p>{t(subtitle)}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
/** A form or record over the page. Render it to open, `close` is asked first. */
export function Dialog({
  name,
  children,
  close,
  busy = false,
  drawer = false,
}: {
  name: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
  drawer?: boolean;
}) {
  const popup = useRef<HTMLDivElement>(null);
  // A phone keyboard would cover the form, so only scanning starts focused.
  const focus = () => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    return (
      popup.current?.querySelector<HTMLElement>(
        touch
          ? '[data-field="barcode"]'
          : "[data-field]:not(:disabled, [aria-disabled='true'])",
      ) ?? popup.current
    );
  };
  const icon = drawer ? (
    <ClipboardList size={18} strokeWidth={1.9} />
  ) : (
    <FilePenLine size={18} strokeWidth={1.9} />
  );
  const inside = (
    <>
      <div className="dialogTop">
        <div className="dialogHeading">
          <span className="dialogIcon" aria-hidden="true">
            {icon}
          </span>
          <DialogTitle className="min-w-0">{t(name)}</DialogTitle>
        </div>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          className="border-border/80 bg-white text-muted-foreground shadow-[0_1px_2px_#0d204114] hover:border-primary/25 hover:bg-white hover:text-foreground"
          aria-label={t("Close")}
          disabled={busy}
          onClick={close}
        >
          <X />
        </Button>
      </div>
      {children}
    </>
  );
  const change = (open: boolean) => {
    if (!open && !busy) close();
  };
  if (drawer)
    return (
      <Sheet open onOpenChange={change}>
        <SheetContent
          ref={popup}
          initialFocus={focus}
          showCloseButton={false}
          className="block overflow-auto overscroll-contain bg-[linear-gradient(180deg,#f9fbff_0%,#f2f5fb_100%)] data-[side=right]:w-full data-[side=right]:sm:max-w-[720px]"
        >
          {inside}
        </SheetContent>
      </Sheet>
    );
  return (
    <Modal open onOpenChange={change}>
      <DialogContent
        ref={popup}
        initialFocus={focus}
        showCloseButton={false}
        className="block max-h-[90dvh] overflow-auto overscroll-contain p-0 sm:max-w-[680px] max-md:top-auto max-md:bottom-0 max-md:max-h-[94dvh] max-md:max-w-full max-md:translate-y-0 max-md:rounded-b-none max-md:data-open:zoom-in-100 max-md:data-open:slide-in-from-bottom-10"
      >
        {inside}
      </DialogContent>
    </Modal>
  );
}
export function Badge({ value }: { value: unknown }) {
  const status = String(value);
  const tone =
    /^(ACTIVE|PAID|DELIVERED|RECEIVED|REVIEWED|SUCCEEDED|APPROVED|READ|YES|CLOSED|COMPLETED|LOW)$/.test(
      status,
    )
      ? "success"
      : /^(CANCELLED|BLOCKED|REJECTED|FAILED|VOID|EXPIRED|RETURNED|INACTIVE|REFUNDED|HIGH)$/.test(
            status,
          )
        ? "destructive"
        : /PENDING|PARTIAL|UNPAID|REQUESTED|SUBMITTED|REVIEW|INVITED|EXPIRING|AWAITING|MEDIUM|^OPEN$/.test(
              status,
            )
          ? "warning"
          : /^(DRAFT|NOT_REQUIRED|NO_ACTION|FALLBACK|FALSE_ALARM)$/.test(status)
            ? "secondary"
            : "info";
  return (
    <StatusBadge variant={tone}>
      <span className="size-1.5 rounded-full bg-current" />
      {title(status)}
    </StatusBadge>
  );
}
export function Photo({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState("");
  useEffect(() => {
    if (!/^https?:\/\//i.test(src)) return;
    const photo = new Image();
    photo.onload = () => setLoaded(src);
    photo.referrerPolicy = "no-referrer";
    photo.src = src;
    return () => {
      photo.onload = null;
    };
  }, [src]);
  if (!/^https?:\/\//i.test(src))
    return (
      <span className="thumb">
        <Box size={18} />
      </span>
    );
  return (
    <span
      className="thumb"
      role="img"
      aria-label={alt}
      style={
        loaded === src
          ? { backgroundImage: `url(${JSON.stringify(src)})` }
          : undefined
      }
    >
      {loaded !== src ? alt.slice(0, 1) : null}
    </span>
  );
}
const labels: Record<string, string> = {
  "salesOrder.customer.billingAddress": "Billing address",
  "salesOrder.customer.deliveryAddresses": "Delivery addresses",
  "product.name": "Product",
  "product.sku": "SKU",
  "product.barcode": "Barcode",
  "location.capacity": "Bin capacity",
  "batch.expiryDate": "Batch expiry",
  "shipment.driver.name": "Driver",
  "supplier.contactPerson": "Contact person",
  "driver.phone": "Driver phone",
  "_count.inventories": "Stock records",
  "customer.phone": "Customer phone",
  "customer.deliveryAddresses": "Delivery addresses",
  "customer.name": "Customer",
  "user.email": "Email",
  "warehouse.name": "Warehouse",
  "category.name": "Category",
  "unit.abbreviation": "Unit",
  "location.code": "Bin",
  "batch.batchNumber": "Batch",
  "parent.code": "Parent",
  "_count.children": "Children",
  "_count.purchaseOrders": "Purchase orders",
  "_count.products": "Products",
  "supplier.companyName": "Supplier",
  "driver.name": "Driver",
  "createdBy.name": "Created by",
  "approvedBy.name": "Approved by",
  "reviewedBy.name": "Reviewed by",
  "recordedBy.name": "Recorded by",
  "sourceWarehouse.name": "Source",
  "destinationWarehouse.name": "Destination",
  "salesOrder.customer.name": "Customer",
  "salesOrder.customer.phone": "Contact phone",
  "salesOrder.warehouse.name": "Warehouse",
  "salesOrder.customer.contactPerson": "Contact",
  "salesOrder.notes": "Order notes",
  "salesOrder.orderNumber": "Order",
  "invoice.invoiceNumber": "Invoice",
  "invoice.status": "Invoice status",
  "salesOrder.invoice.invoiceNumber": "Invoice",
  "salesOrder.invoice.status": "Invoice status",
  "purchaseOrder.poNumber": "Purchase order",
  quantityOnHand: "On hand",
  quantityReserved: "Reserved",
  quantityDamaged: "Damaged",
  usedQuantity: "Used",
  freeSpace: "Free space",
  isActive: "Status",
  trackBatches: "Batch tracking",
  isExpired: "Expired",
  requiresReview: "Problem",
  putawayStatus: "Putaway",
  putawayCompleted: "Putaway completed",
  pendingPutawayQuantity: "Pending putaway",
  isRead: "Read",
  createdAt: "Created",
  supplierRating: "Rating",
  notEnoughData: "Insufficient history",
  startedAt: "Started",
  finishedAt: "Finished",
  detectedAt: "Detected",
  valueAtStake: "Value at stake",
  toolCalls: "Steps",
  neededQuantity: "To order",
  inDraftPurchaseOrders: "In drafts",
  monthlyForecast: "Next 30 days",
  forecast: "Next 30 days",
  leadTimeDays: "Delivery time (days)",
  daysOfStock: "Days of stock left",
  confidence: "Confidence",
  change: "Trend",
  ramadanEffect: "Ramadan effect",
  typicalError: "Usual error",
  userName: "Who",
  entity: "Area",
  entityId: "Record",
};
export const heading = (key: string) =>
  labels[key] ? t(labels[key]) : title(key.split(".").pop() || key);
export { labels };
function mapLink(address: string) {
  return (
    <a
      className="textLink"
      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
      target="_blank"
      rel="noreferrer"
    >
      {address}
    </a>
  );
}
export function AddressList({ addresses }: { addresses: string[] }) {
  if (addresses.length === 1) return mapLink(addresses[0]);
  return (
    <ul className="addressList">
      {addresses.map((address) => (
        <li key={address}>{mapLink(address)}</li>
      ))}
    </ul>
  );
}
export function renderValue(r: Row, key: string): ReactNode {
  if (r.notEnoughData && ["forecast", "suggestedOrder"].includes(key))
    return t("Not enough data");
  const v = key === "balance" ? balance(r) : at(r, key);
  if (key === "salesOrder.customer.deliveryAddresses") {
    const list = deliveryAddresses(v);
    if (!list.length) {
      const billing = at(r, "salesOrder.customer.billingAddress");
      return billing
        ? t("{address} (billing address, confirm before delivery)", {
            address: String(billing),
          })
        : t("Not provided. Confirm with the customer.");
    }
    if (list.length === 1) return <AddressList addresses={list} />;
    return (
      <div>
        <AddressList addresses={list} />
        <small>
          {t("Confirm the exact delivery destination with the customer.")}
        </small>
      </div>
    );
  }
  if (
    (key === "capacity" || key === "freeSpace") &&
    v === null &&
    r.type === "BIN"
  )
    return t("Unlimited");
  if (v === null || v === undefined || v === "") return "—";
  if (key === "isActive" || key === "isRead")
    return (
      <Badge
        value={
          key === "isRead" ? (v ? "READ" : "UNREAD") : v ? "ACTIVE" : "INACTIVE"
        }
      />
    );
  if (typeof v === "boolean")
    return v ? (
      <span
        className={
          ["requiresReview", "isExpired", "refundRequired"].includes(key)
            ? "dangerText"
            : ""
        }
      >
        {t("Yes")}
      </span>
    ) : (
      t("No")
    );
  if (/(^|\.)phone$/.test(key))
    return (
      <a className="textLink" href={`tel:${String(v).replace(/[^+\d]/g, "")}`}>
        {String(v)}
      </a>
    );
  if (/(^|\.)email$/.test(key))
    return (
      <a className="textLink" href={`mailto:${v}`}>
        {String(v)}
      </a>
    );
  if (
    ["role", "putawayStatus", "severity"].includes(key) ||
    /(^|\.)status$/.test(key)
  )
    return <Badge value={v} />;
  if (key === "entityId") {
    const page = str(r, "entity");
    // Older and deleted records may be gone, and the page then says so.
    return pages[page]?.detail && uuid.test(String(v)) ? (
      <Link className="textLink" href={`/${page}/${v}`}>
        {t("Open record")}
      </Link>
    ) : (
      "—"
    );
  }
  if (
    [
      "type",
      "method",
      "proofType",
      "trigger",
      "confidence",
      "action",
      "entity",
    ].includes(key)
  )
    return title(String(v));
  if (
    /Amount$|Price$|^lineTotal$|^amount$|^balance$|^subtotal$|PurchaseValue$|^valueAtStake$/.test(
      key,
    )
  )
    return money(v);
  if (key === "monthlyForecast" || key === "forecast")
    return Number.isFinite(Number(v))
      ? Math.round(Number(v)).toLocaleString("en-US")
      : String(v);
  if (["change", "typicalError", "ramadanEffect"].includes(key)) {
    const percent = Math.round(Number(v) * 100);
    return key === "typicalError"
      ? `±${percent}%`
      : `${percent > 0 ? "+" : ""}${percent}%`;
  }
  if (Array.isArray(v))
    return v
      .map((x) =>
        typeof x === "string"
          ? x
          : Object.values(row(x))
              .filter((y) => typeof y === "string")
              .join(", "),
      )
      .join(" · ");
  if (typeof v === "object") return label(row(v));
  if (
    /^\d{4}-\d\d-\d\d(T|$)/.test(String(v)) &&
    /(Date|At|For|Start|End)$/.test(key)
  ) {
    const isDate = !/(At|For)$/.test(key);
    return new Date(String(v)).toLocaleString(dateLocale(), {
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(isDate
        ? { timeZone: "UTC" }
        : { hour: "2-digit", minute: "2-digit", timeZone }),
    });
  }
  if (
    (key.endsWith("Url") || key === "website") &&
    /^https?:\/\//i.test(String(v))
  )
    return (
      <a className="textLink" href={String(v)} rel="noreferrer" target="_blank">
        {t("Open {name}", { name: heading(key).toLowerCase() })}
      </a>
    );
  return String(v);
}
export function Details({ record, fields }: { record: Row; fields: string }) {
  return (
    <dl className="facts">
      {fields
        .split(" ")
        .filter(
          (k) =>
            k &&
            (k === "balance" ||
              at(record, k) != null ||
              (record.type === "BIN" &&
                (k === "capacity" || k === "freeSpace"))),
        )
        .map((key) => (
          <div key={key}>
            <dt>{heading(key)}</dt>
            <dd>{renderValue(record, key)}</dd>
          </div>
        ))}
    </dl>
  );
}
export type Sort = {
  keys: string[];
  by: string;
  order: string;
  change: (by: string, order: "asc" | "desc") => void;
};
export type Selection = {
  chosen: Set<string>;
  can: (r: Row) => boolean;
  change: (ids: Set<string>) => void;
};
export function Table({
  records,
  columns,
  open,
  href,
  empty,
  sort,
  select,
}: {
  records: Row[];
  columns: string;
  /** Adds a tick box to every row that can be selected. */
  select?: Selection;
  sort?: Sort;
  open?: (r: Row) => void;
  href?: (r: Row) => string;
  empty?: string;
}) {
  const fields = columns.split(" ").filter(Boolean);
  if (!records.length) return <Empty>{empty}</Empty>;
  const pickable = select ? records.filter(select.can) : [];
  const all =
    pickable.length > 0 &&
    pickable.every((r) => select?.chosen.has(str(r, "id")));
  return (
    <Grid className="records">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {select && (
            <TableHead className="w-10">
              <Checkbox
                aria-label={t("Select all on this page")}
                checked={all}
                indeterminate={!all && select.chosen.size > 0}
                disabled={!pickable.length}
                onCheckedChange={(on) =>
                  select.change(
                    new Set(on ? pickable.map((r) => str(r, "id")) : []),
                  )
                }
              />
            </TableHead>
          )}
          {fields.map((k) => {
            if (!sort?.keys.includes(k))
              return <TableHead key={k}>{heading(k)}</TableHead>;
            const active = sort.by === k;
            const ascending = active && sort.order === "asc";
            return (
              <TableHead
                key={k}
                aria-sort={
                  active ? (ascending ? "ascending" : "descending") : "none"
                }
              >
                <button
                  type="button"
                  className="sort"
                  onClick={() => sort.change(k, ascending ? "desc" : "asc")}
                >
                  {heading(k)}
                  {active && (ascending ? <ArrowUp /> : <ArrowDown />)}
                </button>
              </TableHead>
            );
          })}
          {(open || href) && <TableHead aria-label={t("Details")} />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((r, i) => {
          const link = href?.(r);
          const id =
            str(r, "id") ||
            [label(r), r.warehouseId, r.productId, r.batchId, i].join("-");
          return (
            <TableRow
              key={id}
              data-state={select?.chosen.has(id) ? "selected" : undefined}
            >
              {select && (
                <TableCell className="rowSelect">
                  <Checkbox
                    aria-label={t("Select {name}", { name: label(r) })}
                    checked={select.chosen.has(id)}
                    disabled={!select.can(r)}
                    onCheckedChange={(on) => {
                      const next = new Set(select.chosen);
                      if (on) next.add(id);
                      else next.delete(id);
                      select.change(next);
                    }}
                  />
                </TableCell>
              )}
              {fields.map((k, index) => {
                const content = (
                  <>
                    {!index && "imageUrl" in r && (
                      <Photo src={str(r, "imageUrl")} alt={label(r)} />
                    )}
                    {renderValue(r, k)}
                  </>
                );
                return (
                  <TableCell
                    key={k}
                    className={
                      /(code|sku|barcode|number)$/i.test(k)
                        ? "md:whitespace-nowrap"
                        : undefined
                    }
                    data-label={heading(k)}
                    data-empty={
                      k !== "balance" &&
                      !(
                        r.type === "BIN" &&
                        (k === "capacity" || k === "freeSpace") &&
                        at(r, k) === null
                      ) &&
                      (at(r, k) ?? "") === ""
                        ? ""
                        : undefined
                    }
                  >
                    {index === 0 && link ? (
                      <Link className="cellLink" href={link}>
                        {content}
                      </Link>
                    ) : index === 0 && open ? (
                      <button
                        type="button"
                        className="cellLink"
                        onClick={() => open(r)}
                      >
                        {content}
                      </button>
                    ) : (
                      content
                    )}
                  </TableCell>
                );
              })}
              {(open || href) && (
                <TableCell className="rowOpen">
                  {link ? (
                    <Link
                      aria-label={t("View {name}", { name: label(r) })}
                      href={link}
                      className={buttonVariants({
                        variant: "ghost",
                        size: "icon",
                      })}
                    >
                      <ChevronRight />
                    </Link>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      aria-label={t("View {name}", { name: label(r) })}
                      onClick={() => open?.(r)}
                    >
                      <ChevronRight />
                    </Button>
                  )}
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Grid>
  );
}
/** Phones have no column headers, so sorting gets its own control there. */
export function SortSelect({ sort }: { sort: Sort }) {
  return (
    <label className="sortSelect">
      <span>{t("Sort by")}</span>
      <NativeSelect
        className="w-full"
        value={sort.by ? `${sort.by} ${sort.order || "desc"}` : ""}
        onChange={(e) => {
          const [by, order] = e.target.value.split(" ");
          sort.change(by, order as "asc" | "desc");
        }}
      >
        <option value="">{t("Default order")}</option>
        {sort.keys.flatMap((k) =>
          (["asc", "desc"] as const).map((order) => (
            <option key={k + order} value={`${k} ${order}`}>
              {heading(k)}{" "}
              {/(At|Date)$/.test(k)
                ? order === "asc"
                  ? t("(oldest first)")
                  : t("(newest first)")
                : order === "asc"
                  ? t("(low to high)")
                  : t("(high to low)")}
            </option>
          )),
        )}
      </NativeSelect>
    </label>
  );
}
export function Pagination({
  meta,
  change,
}: {
  meta: Meta;
  change: (page: number, limit: number) => void;
}) {
  const { page, limit, total, totalPages } = meta;
  return (
    <div className="pagination">
      <span>
        {total
          ? t("{from}–{to} of {total}", {
              from: (page - 1) * limit + 1,
              to: Math.min(page * limit, total),
              total,
            })
          : t("0 records")}
      </span>
      <NativeSelect
        size="sm"
        aria-label={t("Rows per page")}
        value={limit}
        onChange={(e) => change(1, Number(e.target.value))}
      >
        {[10, 25, 50, 100].map((n) => (
          <option key={n} value={n}>
            {t("{n} per page", { n })}
          </option>
        ))}
      </NativeSelect>
      <Button
        variant="outline"
        size="icon"
        type="button"
        aria-label={t("Previous page")}
        disabled={page <= 1}
        onClick={() => change(page - 1, limit)}
      >
        <ArrowLeft />
      </Button>
      <Button
        variant="outline"
        size="icon"
        type="button"
        aria-label={t("Next page")}
        disabled={page >= totalPages}
        onClick={() => change(page + 1, limit)}
      >
        <ArrowRight />
      </Button>
    </div>
  );
}
export function DownloadButton({
  path,
  name,
  params,
  children,
}: {
  path: string;
  name: string;
  params?: Params;
  children: string;
}) {
  const { notify } = useWorkspace();
  const action = useMutation({
    mutationFn: () => download(path, name, params),
    onSuccess: () => notify("Download started"),
  });
  return (
    <>
      <Button
        variant="outline"
        type="button"
        disabled={action.isPending}
        onClick={() => action.mutate()}
      >
        <Download />
        {action.isPending ? t("Downloading…") : children}
      </Button>
      {action.error && <Problem error={action.error} />}
    </>
  );
}

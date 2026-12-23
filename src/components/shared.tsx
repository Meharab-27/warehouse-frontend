import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronRight,
  Download,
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
  useId,
  useRef,
  useState,
} from "react";
import { api, download, type Meta, type Params } from "@/lib/apiClient";
import {
  at,
  balance,
  deliveryAddresses,
  label,
  money,
  type NoticeTone,
  type Row,
  row,
  str,
  title,
  type User,
} from "@/lib/domain";

export type WorkspaceContext = {
  user: User;
  notify: (s: string, tone?: NoticeTone) => void;
  warehouse: string;
  setWarehouse: (id: string) => void;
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
) {
  const { user } = useWorkspace();
  return useQuery({
    queryKey: ["data", user.id, user.role, path, params],
    queryFn: ({ signal }) => api<T>(path, { params, signal }),
    enabled: !!path && enabled,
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
    <div className="skeleton" aria-live="polite">
      <span className="sr-only">Loading records…</span>
      <i />
      <i />
      <i />
      <i />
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
      <span>{error.message}</span>
      {retry && (
        <button type="button" onClick={retry}>
          <RefreshCw size={14} />
          Retry
        </button>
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
    <div className="empty">
      <Inbox size={32} />
      {children}
    </div>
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
        <h1>{name}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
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
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={drawer ? "drawer" : ""}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="dialogTop">
        <h2 id={id}>{name}</h2>
        <button
          type="button"
          aria-label="Close"
          className="icon"
          disabled={busy}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Badge({ value }: { value: unknown }) {
  const status = String(value);
  const tone =
    /^(ACTIVE|PAID|DELIVERED|RECEIVED|REVIEWED|SUCCEEDED|APPROVED|READ|YES|CLOSED|COMPLETED)$/.test(
      status,
    )
      ? "green"
      : /^(CANCELLED|BLOCKED|REJECTED|FAILED|VOID|EXPIRED|RETURNED|INACTIVE|REFUNDED)$/.test(
            status,
          )
        ? "red"
        : /PENDING|PARTIAL|UNPAID|REQUESTED|SUBMITTED|REVIEW|INVITED|EXPIRING/.test(
              status,
            )
          ? "orange"
          : /^(DRAFT|NOT_REQUIRED)$/.test(status)
            ? "gray"
            : "blue";
  return <span className={`badge ${tone}`}>{title(status)}</span>;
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
  "purchaseOrder.poNumber": "Purchase order",
  quantityOnHand: "On hand",
  quantityReserved: "Reserved",
  quantityDamaged: "Damaged",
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
};
export const heading = (key: string) =>
  labels[key] || title(key.split(".").pop() || key);
export function renderValue(r: Row, key: string): ReactNode {
  if (r.notEnoughData && ["forecast", "suggestedOrder"].includes(key))
    return "Not enough data";
  const v = key === "balance" ? balance(r) : at(r, key);
  if (key === "salesOrder.customer.deliveryAddresses") {
    const list = deliveryAddresses(v);
    if (!list.length)
      return "No delivery address included — confirm with customer.";
    if (list.length === 1) return list[0];
    return (
      <div>
        <ul className="addressList">
          {list.map((address, i) => (
            <li key={`${i}-${address}`}>{address}</li>
          ))}
        </ul>
        <small>Confirm the exact delivery destination with the customer.</small>
      </div>
    );
  }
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
        Yes
      </span>
    ) : (
      "No"
    );
  if (key === "status" || key === "role" || key === "putawayStatus")
    return <Badge value={v} />;
  if (key === "type" || key === "method" || key === "proofType")
    return title(String(v));
  if (
    /Amount$|Price$|^lineTotal$|^amount$|^balance$|^subtotal$|PurchaseValue$/.test(
      key,
    )
  )
    return money(v);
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
    return new Date(String(v)).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(isDate
        ? { timeZone: "UTC" }
        : { hour: "2-digit", minute: "2-digit" }),
    });
  }
  if (
    (key.endsWith("Url") || key === "website") &&
    /^https?:\/\//i.test(String(v))
  )
    return (
      <a className="textLink" href={String(v)} rel="noreferrer" target="_blank">
        Open {heading(key).toLowerCase()}
      </a>
    );
  return String(v);
}
export function Details({ record, fields }: { record: Row; fields: string }) {
  return (
    <dl className="facts">
      {fields
        .split(" ")
        .filter((k) => k && (k === "balance" || at(record, k) != null))
        .map((key) => (
          <div key={key}>
            <dt>{heading(key)}</dt>
            <dd>{renderValue(record, key)}</dd>
          </div>
        ))}
    </dl>
  );
}
export function Table({
  records,
  columns,
  open,
  href,
  empty,
}: {
  records: Row[];
  columns: string;
  open?: (r: Row) => void;
  href?: (r: Row) => string;
  empty?: string;
}) {
  const fields = columns.split(" ").filter(Boolean);
  if (!records.length) return <Empty>{empty}</Empty>;
  return (
    <div className="tableScroll">
      <table>
        <thead>
          <tr>
            {fields.map((k) => (
              <th key={k}>{heading(k)}</th>
            ))}
            {(open || href) && <th aria-label="Details" />}
          </tr>
        </thead>
        <tbody>
          {records.map((r, i) => {
            const link = href?.(r);
            const id =
              str(r, "id") ||
              [label(r), r.warehouseId, r.productId, r.batchId, i].join("-");
            return (
              <tr key={id}>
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
                    <td key={k}>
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
                    </td>
                  );
                })}
                {(open || href) && (
                  <td>
                    {link ? (
                      <Link
                        aria-label={`View ${label(r)}`}
                        href={link}
                        className="icon"
                      >
                        <ChevronRight />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        aria-label={`View ${label(r)}`}
                        className="icon"
                        onClick={() => open?.(r)}
                      >
                        <ChevronRight />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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
          ? (page - 1) * limit +
            1 +
            "–" +
            Math.min(page * limit, total) +
            " of " +
            total
          : "0 records"}
      </span>
      <select
        aria-label="Rows per page"
        value={limit}
        onChange={(e) => change(1, Number(e.target.value))}
      >
        {[10, 25, 50, 100].map((n) => (
          <option key={n} value={n}>
            {n} per page
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => change(page - 1, limit)}
      >
        <ArrowLeft />
      </button>
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= totalPages}
        onClick={() => change(page + 1, limit)}
      >
        <ArrowRight />
      </button>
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
      <button
        type="button"
        disabled={action.isPending}
        onClick={() => action.mutate()}
      >
        <Download />
        {action.isPending ? "Downloading…" : children}
      </button>
      {action.error && <Problem error={action.error} />}
    </>
  );
}
export function Toast({
  message,
  tone = "success",
}: {
  message: string;
  tone?: NoticeTone;
}) {
  return (
    <div
      className={tone === "success" ? "toast" : `toast ${tone}`}
      role={tone === "success" ? "status" : "alert"}
      aria-live={tone === "success" ? "polite" : "assertive"}
    >
      {tone === "success" ? <CheckCircle2 /> : <TriangleAlert />}
      {message}
    </div>
  );
}

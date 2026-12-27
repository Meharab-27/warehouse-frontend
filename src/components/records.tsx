import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  KeyRound,
  Plus,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Socket } from "socket.io-client";
import { ApiError, api } from "@/lib/apiClient";
import {
  admin,
  allowed,
  assigned,
  at,
  buying,
  canDispatch,
  canView,
  customer,
  deliveryAddresses,
  destination,
  handling,
  isPoCreator,
  label,
  num,
  pages,
  type Row,
  row,
  rows,
  staff,
  str,
  title,
} from "@/lib/domain";
import { type Action, actions, editor } from "@/lib/forms";
import { count, t } from "@/lib/i18n";
import { useOrderRooms } from "@/lib/realtime";
import { AssignDriverDispatchDialog } from "./dispatch";
import { FormDialog, useOptions } from "./forms";
import { Picking, Scanner } from "./picking";
import {
  AddressList,
  Badge,
  Details,
  DownloadButton,
  Empty,
  Header,
  Loading,
  Photo,
  Problem,
  renderValue,
  Table,
  useData,
  useWorkspace,
} from "./shared";
import { Tracking } from "./tracking";
import { Button, buttonVariants } from "./ui/button";
import { Skeleton } from "./ui/skeleton";

const SeriesChart = dynamic(() => import("./charts"), {
  ssr: false,
  loading: () => <Skeleton className="h-[190px]" />,
});

const info: Record<string, string> = {
  company: "name address phone email website currency timezone logoUrl",
  profile:
    "name email role phone employeeCode vehicleNumber licenceNumber supplier.companyName supplier.contactPerson supplier.address supplier.paymentTerms supplier.averageRating customer.contactPerson customer.billingAddress customer.deliveryAddresses",
  products:
    "sku barcode category.name unit.abbreviation salePrice trackBatches description",
  warehouses: "name code city address phone createdAt",
  categories: "name description",
  units: "name abbreviation description",
  locations:
    "code type parent.code capacity usedQuantity freeSpace _count.children _count.inventories",
  suppliers:
    "companyName user.name user.email contactPerson phone address paymentTerms averageRating _count.purchaseOrders",
  customers:
    "name user.email phone contactPerson billingAddress deliveryAddresses",
  inventory:
    "product.name product.sku warehouse.name location.code location.capacity batch.batchNumber batch.expiryDate isExpired quantityOnHand quantityReserved available quantityDamaged",
  movements:
    "type product.name product.sku warehouse.name location.code batch.batchNumber quantity referenceType referenceNumber reason note createdBy.name createdAt",
  "purchase-orders":
    "supplier.companyName warehouse.name expectedDate confirmedDeliveryDate totalAmount createdBy.name approvedBy.name notes rejectionReason cancellationReason closeReason supplierRating supplierRatingComment",
  grns: "purchaseOrder.poNumber warehouse.name purchaseOrder.supplier.companyName requiresReview putawayStatus putawayCompleted pendingPutawayQuantity reviewNote reviewedBy.name createdBy.name",
  transfers:
    "sourceWarehouse.name destinationWarehouse.name requestedBy.name approvedBy.name notes rejectionReason cancellationReason",
  "sales-orders":
    "customer.name customer.phone customer.deliveryAddresses warehouse.name createdBy.name totalAmount notes cancellationReason shipment.shipmentNumber shipment.challanNumber shipment.driver.name shipment.driver.vehicleNumber shipment.driver.licenceNumber invoice.invoiceNumber invoice.status",
  shipments:
    "challanNumber salesOrder.orderNumber salesOrder.customer.name salesOrder.customer.phone salesOrder.customer.contactPerson salesOrder.warehouse.name salesOrder.notes driver.name driver.phone driver.vehicleNumber driver.licenceNumber salesOrder.invoice.invoiceNumber salesOrder.invoice.status rescheduledFor failureReason proofType receivedByName proofUrl returnNote",
  invoices:
    "salesOrder.orderNumber customer.name customer.billingAddress subtotal discountAmount taxAmount totalAmount paidAmount balance issuedAt dueDate refundRequired voidReason",
  payments:
    "invoice.invoiceNumber amount currency method status reference paidAt recordedBy.name notes refundedAmount refundedAt failureReason",
  forecasts:
    "productName productSku warehouseName available incoming safetyStock reorderLevel leadTimeDays daysOfStock forecast change ramadanEffect confidence typicalError suggestedOrder",
};
info.users = info.profile;
const lineColumns: Record<string, string> = {
  "purchase-orders":
    "product.name product.sku quantity unitPrice lineTotal acceptedQuantity",
  "sales-orders":
    "product.name product.sku quantity unitPrice lineTotal reserved pickedQuantity returnedGoodQuantity returnedDamagedQuantity",
  grns: "product.name batchNumber expiryDate acceptedQuantity damagedQuantity shortQuantity location.code putawayAt",
  transfers:
    "product.name batch.batchNumber quantity receivedQuantity damagedQuantity differenceReason",
  invoices: "product.name product.sku quantity unitPrice lineTotal",
  shipments: "product.name product.sku quantity",
};
function Timeline({ record: r }: { record: Row }) {
  const history = rows(r.statusHistory);
  const events = history.length
    ? history.slice().reverse()
    : [
        "createdAt",
        "approvedAt",
        "sentAt",
        "reviewedAt",
        "confirmedAt",
        "packedAt",
        "dispatchedAt",
        "receivedAt",
        "deliveredAt",
        "closedAt",
        "cancelledAt",
        "returnedAt",
        "voidedAt",
      ]
        .filter((k) => r[k])
        .map((k) => ({ createdAt: r[k], status: title(k.slice(0, -2)) }));
  if (!events.length) return null;
  return (
    <section className="panel pad">
      <h2>{t("Timeline")}</h2>
      <ol className="timeline">
        {events.map((e: Row) => (
          <li key={str(e, "id") || str(e, "status")}>
            <strong>{title(str(e, "status"))}</strong>
            <small>
              {renderValue(e, "createdAt")} {str(e, "changedBy.name")}
            </small>
            {str(e, "note")}
          </li>
        ))}
      </ol>
    </section>
  );
}
function Payments({ id }: { id: string }) {
  const query = useData(`/invoices/${id}/payments`);
  return (
    <section className="panel">
      <h2>{t("Payment history")}</h2>
      {query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : query.data ? (
        <Table
          records={query.data.data}
          columns="paidAt amount currency method reference status refundedAmount"
        />
      ) : (
        <Loading />
      )}
    </section>
  );
}
function StockFlowQuantities({ record: r }: { record: Row }) {
  const { user } = useWorkspace();
  const warehouseId = str(r, "warehouseId");
  const incoming = useOptions(
    "/purchase-orders",
    { warehouseId },
    allowed("purchase-orders", user.role),
  );
  const transit = useOptions(
    "/transfers",
    { destinationId: warehouseId, status: "IN_TRANSIT" },
    allowed("transfers", user.role),
  );
  const totals: Row = {};
  if (incoming.data)
    totals.incoming = incoming.data
      .filter((po) =>
        ["APPROVED", "SENT", "PARTIALLY_RECEIVED"].includes(str(po, "status")),
      )
      .flatMap((p) => rows(p.items))
      .filter((l) => l.productId === r.productId)
      .reduce((s, l) => s + num(l, "quantity") - num(l, "acceptedQuantity"), 0);
  if (transit.data)
    totals.inTransit = transit.data
      .flatMap((p) => rows(p.items))
      .filter((l) => l.productId === r.productId)
      .reduce((s, l) => s + num(l, "quantity"), 0);
  if (!incoming.isEnabled && !transit.isEnabled) return null;
  return (
    <section className="panel pad">
      <h2>{t("Inbound to {place}", { place: str(r, "warehouse.name") })}</h2>
      <small>
        {t("All bins and batches of {product}", {
          product: str(r, "product.name"),
        })}
      </small>
      {incoming.error && (
        <Problem error={incoming.error} retry={() => incoming.refetch()} />
      )}
      {transit.error && (
        <Problem error={transit.error} retry={() => transit.refetch()} />
      )}
      {incoming.isLoading || transit.isLoading ? (
        <Loading />
      ) : (
        <Details record={totals} fields="incoming inTransit" />
      )}
    </section>
  );
}
const methods: Record<string, string> = {
  average: "Based on average weekly sales.",
  trend: "Based on weekly sales, which are rising or falling.",
  seasonal: "Based on weekly sales and the same season last year.",
  occasional:
    "This product sells now and then, so the number is a rough guide.",
};
/** The sales behind a forecast. */
function SalesWeeks({ forecast: r }: { forecast: Row }) {
  const weeks = Array.isArray(r.recentWeeks) ? r.recentWeeks.map(Number) : [];
  if (weeks.length < 2) return null;
  const end = Date.parse(str(r, "windowEnd"));
  return (
    <section className="panel pad">
      <h2>{t("Units sold each week")}</h2>
      {methods[str(r, "method")] && <p>{t(methods[str(r, "method")])}</p>}
      <SeriesChart
        name={t("Units sold each week")}
        unit="units"
        points={weeks.map((value, i) => ({
          label: new Date(end - (weeks.length - i) * 7 * 86400000 + 86400000)
            .toISOString()
            .slice(0, 10),
          value,
        }))}
        height={190}
      />
    </section>
  );
}
function ProductLinks({ product }: { product: Row }) {
  const suppliers = useOptions("/suppliers");
  if (suppliers.error)
    return (
      <Problem error={suppliers.error} retry={() => suppliers.refetch()} />
    );
  const records = (suppliers.data || []).flatMap((s) =>
    rows(s.products)
      .filter((p) => p.productId === product.id)
      .map((p) => ({ ...p, companyName: s.companyName, supplierId: s.id })),
  );
  return (
    <section className="panel">
      <h2>{t("Supplier pricing")}</h2>
      {suppliers.isLoading ? (
        <Loading />
      ) : (
        <Table
          records={records}
          columns="companyName unitPrice leadTimeDays isActive"
          href={(r) => `/suppliers/${r.supplierId}`}
        />
      )}
    </section>
  );
}
type RecordProps = { section: string; socket?: Socket };
export function RecordPage({
  section,
  id,
  socket,
}: RecordProps & { id: string }) {
  const { user } = useWorkspace();
  const data = useData<Row>(`/${section}/${id}`);
  const record = data.data?.data;
  return (
    <>
      <Link href={`/${section}`} className="back">
        <ArrowLeft />
        {t(pages[section].name)}
      </Link>
      {data.error ? (
        <Problem error={data.error} retry={() => data.refetch()} />
      ) : !record ? (
        <Loading />
      ) : record.id !== id || !canView(user, section, record) ? (
        <Empty>{t("Access restricted")}</Empty>
      ) : (
        <RecordDetails section={section} record={record} socket={socket} />
      )}
    </>
  );
}
export function RecordDetails({
  section,
  record: r,
  close,
  socket,
  warehouse = "",
}: RecordProps & { record: Row; warehouse?: string; close?: () => void }) {
  const { user } = useWorkspace();
  const [action, setAction] = useState<Action>();
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const params = useSearchParams();
  const returned = params.get("payment");
  const [picking, setPicking] = useState(params.get("pick") === "1");
  const payable =
    section === "invoices" &&
    user.role === customer &&
    ["UNPAID", "PARTIALLY_PAID"].includes(str(r, "status"));
  const stripe = useData<Row>("/payments/stripe/config", {}, payable);
  const id = str(r, "id"),
    role = user.role;
  const order = section === "sales-orders";
  const purchase = section === "purchase-orders";
  const orderId = order ? id : str(r, "salesOrderId");
  useOrderRooms(socket, orderId);
  const options = actions(section, user, r, warehouse).filter(
    (a) =>
      !(order && a.path.endsWith("/dispatch")) &&
      !(a.checkout && !stripe.data?.data.configured),
  );
  const dispatchOrder: Row | undefined = order
    ? r
    : section === "shipments"
      ? {
          ...row(r.salesOrder),
          id: str(r, "salesOrderId") || str(r, "salesOrder.id"),
          warehouseId:
            str(r, "salesOrder.warehouseId") ||
            str(r, "salesOrder.warehouse.id"),
        }
      : undefined;
  const dispatchShipment: Row | undefined =
    section === "shipments"
      ? r
      : order && r.shipment
        ? row(r.shipment)
        : undefined;
  const showDispatch =
    !!dispatchOrder && canDispatch(user, dispatchOrder, dispatchShipment);
  if (section === "products" && r.isActive && role === customer) {
    const cart = editor("sales-orders", user, "");
    if (cart)
      options.push({
        ...cart,
        name: "Order product",
        source: [
          { productId: r.id, product: r, quantity: 1, unitPrice: r.salePrice },
        ],
      });
  }
  const state =
    r.status ??
    ("isActive" in r ? (r.isActive ? "ACTIVE" : "INACTIVE") : undefined);
  const items = rows(r.items ?? at(r, "salesOrder.items")).map((l) => ({
    ...l,
    lineTotal: num(l, "quantity") * num(l, "unitPrice"),
    reserved: rows(l.reservations).reduce((s, x) => s + num(x, "quantity"), 0),
  }));
  const image =
    str(r, "profileImage") || str(r, "imageUrl") || str(r, "logoUrl");
  const links: Record<string, unknown> = {
    "sales-orders": r.salesOrderId,
    "purchase-orders": r.purchaseOrderId,
    shipments: r.shipmentId || at(r, "shipment.id"),
    invoices:
      r.invoiceId || at(r, "invoice.id") || at(r, "salesOrder.invoice.id"),
    customers: r.customerId,
    suppliers: r.supplierId,
    products: r.productId,
    ...(role === admin && ["suppliers", "customers"].includes(section)
      ? { users: r.userId || at(r, "user.id") }
      : {}),
  };
  return (
    <div className={close ? "pad stack" : "stack"}>
      <Header name={label(r)}>
        {section === "profile" && (
          <Link
            className={buttonVariants({ variant: "outline" })}
            href="/change-password"
          >
            <KeyRound />
            {t("Change password")}
          </Link>
        )}
        {section === "invoices" && (
          <DownloadButton
            path={`/invoices/${id}/pdf`}
            name={`${str(r, "invoiceNumber")}.pdf`}
          >
            {t("Invoice PDF")}
          </DownloadButton>
        )}
        {section === "shipments" && !!str(r, "challanNumber") && (
          <DownloadButton
            path={`/shipments/${id}/challan`}
            name={`${str(r, "challanNumber")}.pdf`}
          >
            {t("Challan PDF")}
          </DownloadButton>
        )}
        {showDispatch && (
          <Button type="button" onClick={() => setDispatchOpen(true)}>
            {t("Assign driver and dispatch")}
          </Button>
        )}
        {options.map((a, i) => (
          <Button
            key={a.name}
            type="button"
            variant={
              a.danger
                ? "caution"
                : !i && !showDispatch && a.name !== "Pick by product"
                  ? "default"
                  : "outline"
            }
            onClick={() => setAction(a)}
          >
            {t(a.name)}
          </Button>
        ))}
      </Header>
      {section === "invoices" && returned === "success" && (
        <output className="notice info">
          {r.status === "PAID"
            ? t("Thank you. This invoice is paid.")
            : t(
                "Thank you. Your payment is being confirmed and will show here shortly.",
              )}
        </output>
      )}
      {section === "invoices" && returned === "cancelled" && (
        <output className="notice">
          {t("Payment cancelled. You haven’t been charged.")}
        </output>
      )}
      {payable && stripe.data?.data.configured === false && (
        <output className="notice">
          {t(
            "Online payment isn’t available right now. Contact sales to arrange a bank transfer or cash payment.",
          )}
        </output>
      )}
      {r.refundRequired === true && (
        <div className="problem">
          {t(
            "This invoice requires a manual refund. Review the payment history.",
          )}
        </div>
      )}
      {purchase &&
        buying.includes(role) &&
        r.status === "DRAFT" &&
        isPoCreator(user, r) && (
          <output className="notice">
            {t(
              "Another Purchase Manager or Admin must approve this purchase order. Self-approval is not allowed.",
            )}
          </output>
        )}
      {section === "grns" &&
        r.putawayStatus === "PENDING" &&
        num(r, "pendingPutawayQuantity") > 0 && (
          <output className="notice">
            {count(
              num(r, "pendingPutawayQuantity"),
              "1 accepted unit is waiting for a bin.",
              "{n} accepted units are waiting for a bin.",
            )}{" "}
            {r.requiresReview && r.status !== "REVIEWED"
              ? t(
                  "A Warehouse Manager must review this receipt before putaway.",
                )
              : t(
                  "Stock will be posted to inventory after putaway is completed.",
                )}
          </output>
        )}
      {section === "shipments" && <Tracking shipment={r} />}
      {section === "forecasts" && <SalesWeeks forecast={r} />}
      <section className="panel pad">
        <div className="sectionTitle">
          {image && <Photo src={image} alt={label(r)} />}
          <h2>{t("Details")}</h2>
          {state !== undefined && <Badge value={state} />}
        </div>
        <Details
          record={r}
          fields={
            info[section] +
            (section === "products" && buying.includes(role)
              ? " costPrice"
              : "")
          }
        />
        {["users", "profile"].includes(section) &&
          rows(r.warehouses).length > 0 && (
            <p>
              {t("Assigned warehouses")} ·{" "}
              {rows(r.warehouses)
                .map((w) => str(w, "warehouse.name"))
                .join(", ")}
            </p>
          )}
        {["warehouses", "users"].includes(section) && role === admin && (
          <p>
            {t("Assignment ID")} · <code>{id}</code>
          </p>
        )}
        {section === "inventory" && !!r.batchId && (
          <p>
            {t("Batch ID")} · <code>{str(r, "batchId")}</code>
          </p>
        )}
        {section === "products" && role === customer && (
          <p>
            {t("Stock availability is checked when sales confirms your order.")}
          </p>
        )}
        {order && r.status === "PENDING" && (
          <p>{t("Pending orders do not reserve stock.")}</p>
        )}
        {section === "shipments" && (
          <DeliveryAddresses id={orderId} shipment={r} />
        )}
        <div className="actions">
          {Object.entries(links)
            .filter(([key, v]) => !!v && allowed(key, role))
            .map(([key, v]) => (
              <Link key={key} className="textLink" href={`/${key}/${v}`}>
                {t(pages[key].name)}
                <ArrowUpRight />
              </Link>
            ))}
          {section === "warehouses" && (
            <Link href={`/locations?warehouseId=${id}`} className="textLink">
              {t("View locations")}
              <ArrowUpRight />
            </Link>
          )}
          {section === "customers" && (
            <>
              <Link
                className="textLink"
                href={`/sales-orders?customerId=${id}`}
              >
                {t("Order history")}
              </Link>
              <Link className="textLink" href={`/invoices?customerId=${id}`}>
                {t("Invoices")}
              </Link>
            </>
          )}
          {section === "suppliers" && (
            <Link
              className="textLink"
              href={`/purchase-orders?supplierId=${id}`}
            >
              {t("Purchase history")}
            </Link>
          )}
          {section === "products" && role !== customer && (
            <Link className="textLink" href={`/inventory?productId=${id}`}>
              {t("View inventory")}
            </Link>
          )}
        </div>
      </section>
      {section === "inventory" && <StockFlowQuantities record={r} />}
      {section === "products" && role !== customer && (
        <section className="panel">
          <h2>{t("Reorder levels")}</h2>
          <Table
            records={rows(r.reorderLevels).filter((w) =>
              assigned(user, w.warehouseId),
            )}
            columns="warehouse.name reorderLevel safetyStock lowStockAlertActive"
          />
        </section>
      )}
      {section === "products" && buying.includes(role) && (
        <ProductLinks product={r} />
      )}
      {order &&
        handling.includes(role) &&
        ["CONFIRMED", "PICKING"].includes(str(r, "status")) && (
          <Picking order={r} start={() => setPicking(true)} />
        )}
      {lineColumns[section] && (
        <section className="panel">
          <h2>
            {purchase || order
              ? count(
                  items.reduce((s, i) => s + num(i, "quantity"), 0),
                  "Items, 1 unit",
                  "Items, {n} units",
                )
              : t("Items")}
          </h2>
          <Table records={items} columns={lineColumns[section]} />
        </section>
      )}
      {order &&
        picking &&
        role === staff &&
        ["CONFIRMED", "PICKING"].includes(str(r, "status")) && (
          <Scanner order={r} close={() => setPicking(false)} />
        )}
      {purchase && role !== "SUPPLIER" && (
        <section className="panel">
          <h2>{t("Goods receipts")}</h2>
          <Table
            records={rows(r.grns)}
            columns="grnNumber createdAt status requiresReview"
            href={(g) => `/grns/${g.id}`}
          />
        </section>
      )}
      {section === "suppliers" && (
        <>
          <section className="panel">
            <h2>{t("Product pricing")}</h2>
            <Table
              records={rows(r.products)}
              columns="product.name unitPrice leadTimeDays isActive"
              href={(p) => `/products/${p.productId}`}
            />
          </section>
          <section className="panel">
            <h2>{t("Recent orders and ratings")}</h2>
            <Table
              records={rows(r.recentPurchaseOrders)}
              columns="poNumber createdAt totalAmount status supplierRating"
              href={(p) => `/purchase-orders/${p.id}`}
            />
          </section>
        </>
      )}
      {section === "grns" && Array.isArray(r.photos) && r.photos.length > 0 && (
        <section className="panel pad">
          <h2>{t("Receiving photos")}</h2>
          {r.photos
            .filter((s) => typeof s === "string" && /^https?:\/\//.test(s))
            .map((s) => (
              <a key={s} href={s} target="_blank" rel="noreferrer">
                <Photo src={s} alt={t("Damage")} />
              </a>
            ))}
        </section>
      )}
      {section === "invoices" && <Payments id={id} />}
      {lineColumns[section] && <Timeline record={r} />}
      {action && (
        <FormDialog
          action={action}
          close={(ok) => {
            setAction(undefined);
            if (ok) close?.();
          }}
        />
      )}
      {dispatchOpen && dispatchOrder && (
        <AssignDriverDispatchDialog
          salesOrder={dispatchOrder}
          shipment={dispatchShipment}
          close={(ok) => {
            setDispatchOpen(false);
            if (ok) close?.();
          }}
        />
      )}
    </div>
  );
}
export function Account({ section }: { section: string }) {
  const { user } = useWorkspace();
  const [setup, setSetup] = useState(false);
  const company = useData<Row>("/company", {}, section === "company");
  if (section === "profile")
    return <RecordDetails record={user} section="profile" />;
  if (company.error instanceof ApiError && company.error.status === 404) {
    const create = editor(section, user, "");
    return (
      <Header name={t("Company")}>
        {create && (
          <Button type="button" onClick={() => setSetup(true)}>
            <Plus />
            {t("Set up company")}
          </Button>
        )}
        {create && setup && (
          <FormDialog action={create} close={() => setSetup(false)} />
        )}
      </Header>
    );
  }
  return company.error ? (
    <Problem error={company.error} retry={() => company.refetch()} />
  ) : company.data ? (
    <RecordDetails section="company" record={company.data.data} />
  ) : (
    <Loading />
  );
}
export function NotificationList({
  records,
  compact = false,
}: {
  records: Row[];
  compact?: boolean;
}) {
  const client = useQueryClient();
  const { user, notify } = useWorkspace();
  const update = useMutation({
    mutationFn: (suffix: string) =>
      api(`/notifications/${suffix}`, { method: "PATCH" }),
    onSuccess: () => {
      notify("Notifications updated");
      return client.invalidateQueries({ queryKey: ["data"] });
    },
  });
  return (
    <div className="notifications">
      {records.some((r) => !r.isRead) && (
        <Button
          variant="link"
          type="button"
          onClick={() => update.mutate("read-all")}
          disabled={update.isPending}
        >
          <CheckCheck />
          {t("Mark all as read")}
        </Button>
      )}
      {update.error && <Problem error={update.error} />}
      {!records.length && (
        <Empty>
          {compact ? t("You’re all caught up") : t("No notifications found")}
        </Empty>
      )}
      {records.map((r) => {
        const href = destination(row(r.data), user.role);
        return (
          <article className={r.isRead ? "" : "unread"} key={str(r, "id")}>
            <Bell />
            <div>
              <strong>{str(r, "title")}</strong>
              <p>{str(r, "message")}</p>
              <small>
                {title(str(r, "type"))} · {renderValue(r, "createdAt")}
              </small>
              {href && (
                <Link className="textLink" href={href}>
                  {t("View record")} <ArrowUpRight />
                </Link>
              )}
            </div>
            {!r.isRead && (
              <Button
                variant="ghost"
                size="icon"
                type="button"
                aria-label={t("Mark as read")}
                disabled={update.isPending}
                onClick={() => update.mutate(`${r.id}/read`)}
              >
                <Check />
              </Button>
            )}
          </article>
        );
      })}
    </div>
  );
}

function DeliveryAddresses({ id, shipment }: { id: string; shipment: Row }) {
  const { user } = useWorkspace();
  const direct = deliveryAddresses(
    at(shipment, "salesOrder.customer.deliveryAddresses"),
  );
  const canReadOrder = allowed("sales-orders", user.role);
  const result = useData<Row>(
    `/sales-orders/${id}`,
    {},
    canReadOrder && !!id && direct.length === 0,
  );
  const addresses =
    direct.length > 0
      ? direct
      : canReadOrder &&
          result.data &&
          canView(user, "sales-orders", result.data.data)
        ? deliveryAddresses(at(result.data.data, "customer.deliveryAddresses"))
        : [];
  if (direct.length === 0 && canReadOrder && result.error)
    return <Problem error={result.error} retry={() => result.refetch()} />;
  if (direct.length === 0 && canReadOrder && !!id && !result.data)
    return <Loading />;
  if (!addresses.length)
    return (
      <p>
        {t(
          "Use the customer contact details to confirm delivery. No delivery address is included with this shipment.",
        )}
      </p>
    );
  if (addresses.length === 1)
    return (
      <dl className="facts">
        <div>
          <dt>{t("Customer delivery address")}</dt>
          <dd>
            <AddressList addresses={addresses} />
          </dd>
        </div>
      </dl>
    );
  return (
    <div className="stack">
      <dl className="facts">
        <div>
          <dt>{t("Customer delivery addresses")}</dt>
          <dd>
            <AddressList addresses={addresses} />
          </dd>
        </div>
      </dl>
      <output className="notice">
        {t("Confirm the exact delivery destination with the customer.")}
      </output>
    </div>
  );
}

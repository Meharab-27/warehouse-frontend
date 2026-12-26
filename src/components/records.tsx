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
  str,
  title,
} from "@/lib/domain";
import { type Action, actions, editor } from "@/lib/forms";
import { useOrderRooms } from "@/lib/realtime";
import { AssignDriverDispatchDialog } from "./dispatch";
import { FormDialog, useOptions } from "./forms";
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
import { Button, buttonVariants } from "./ui/button";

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
    "productName productSku warehouseName available incoming safetyStock reorderLevel forecast suggestedOrder windowStart windowEnd",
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
      <h2>Timeline</h2>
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
function Picking({ id }: { id: string }) {
  const query = useData<Row>(`/sales-orders/${id}/picking-list`);
  if (query.error)
    return <Problem error={query.error} retry={() => query.refetch()} />;
  if (!query.data) return <Loading />;
  const allocations = rows(query.data.data.items).flatMap((i) =>
    rows(i.allocations).map((a) => ({
      ...a,
      product: i.product,
      remainingToPick: i.remainingToPick,
    })),
  );
  return (
    <section className="panel">
      <h2>Picking list</h2>
      <Table
        records={allocations}
        columns="product.name product.barcode location.code batch.batchNumber batch.expiryDate expired quantity remainingToPick"
      />
    </section>
  );
}
function Payments({ id }: { id: string }) {
  const query = useData(`/invoices/${id}/payments`);
  return (
    <section className="panel">
      <h2>Payment history</h2>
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
      <h2>Inbound to {str(r, "warehouse.name")}</h2>
      <small>All bins and batches of {str(r, "product.name")}</small>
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
      <h2>Supplier pricing</h2>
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
        {pages[section].name}
      </Link>
      {data.error ? (
        <Problem error={data.error} retry={() => data.refetch()} />
      ) : !record ? (
        <Loading />
      ) : record.id !== id || !canView(user, section, record) ? (
        <Empty>Access restricted</Empty>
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
  const returned = useSearchParams().get("payment");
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
            Change password
          </Link>
        )}
        {section === "invoices" && (
          <DownloadButton
            path={`/invoices/${id}/pdf`}
            name={`${str(r, "invoiceNumber")}.pdf`}
          >
            Invoice PDF
          </DownloadButton>
        )}
        {section === "shipments" && !!str(r, "challanNumber") && (
          <DownloadButton
            path={`/shipments/${id}/challan`}
            name={`${str(r, "challanNumber")}.pdf`}
          >
            Challan PDF
          </DownloadButton>
        )}
        {showDispatch && (
          <Button type="button" onClick={() => setDispatchOpen(true)}>
            Assign driver and dispatch
          </Button>
        )}
        {options.map((a, i) => (
          <Button
            key={a.name}
            type="button"
            variant={
              a.danger ? "caution" : !i && !showDispatch ? "default" : "outline"
            }
            onClick={() => setAction(a)}
          >
            {a.name}
          </Button>
        ))}
      </Header>
      {section === "invoices" && returned === "success" && (
        <output className="notice info">
          {r.status === "PAID"
            ? "Thank you. This invoice is paid."
            : "Thank you. Your payment is being confirmed and will show here shortly."}
        </output>
      )}
      {section === "invoices" && returned === "cancelled" && (
        <output className="notice">
          Payment cancelled. You haven’t been charged.
        </output>
      )}
      {payable && stripe.data?.data.configured === false && (
        <output className="notice">
          Online payment isn’t available right now. Contact sales to arrange a
          bank transfer or cash payment.
        </output>
      )}
      {r.refundRequired === true && (
        <div className="problem">
          This invoice requires a manual refund. Review the payment history.
        </div>
      )}
      {purchase &&
        buying.includes(role) &&
        r.status === "DRAFT" &&
        isPoCreator(user, r) && (
          <output className="notice">
            Another Purchase Manager or Admin must approve this purchase order.
            Self-approval is not allowed.
          </output>
        )}
      {section === "grns" &&
        r.putawayStatus === "PENDING" &&
        num(r, "pendingPutawayQuantity") > 0 && (
          <output className="notice">
            {num(r, "pendingPutawayQuantity")} accepted unit
            {num(r, "pendingPutawayQuantity") === 1 ? "" : "s"} awaiting bin
            putaway.{" "}
            {r.requiresReview && r.status !== "REVIEWED"
              ? "A Warehouse Manager must review this receipt before putaway."
              : "Stock will be posted to inventory after putaway is completed."}
          </output>
        )}
      <section className="panel pad">
        <div className="sectionTitle">
          {image && <Photo src={image} alt={label(r)} />}
          <h2>Details</h2>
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
              Assigned warehouses ·{" "}
              {rows(r.warehouses)
                .map((w) => str(w, "warehouse.name"))
                .join(", ")}
            </p>
          )}
        {["warehouses", "users"].includes(section) && role === admin && (
          <p>
            Assignment ID · <code>{id}</code>
          </p>
        )}
        {section === "inventory" && !!r.batchId && (
          <p>
            Batch ID · <code>{str(r, "batchId")}</code>
          </p>
        )}
        {section === "products" && role === customer && (
          <p>Stock availability is checked when sales confirms your order.</p>
        )}
        {order && r.status === "PENDING" && (
          <p>Pending orders do not reserve stock.</p>
        )}
        {section === "shipments" && (
          <DeliveryAddresses id={orderId} shipment={r} />
        )}
        <div className="actions">
          {Object.entries(links)
            .filter(([key, v]) => !!v && allowed(key, role))
            .map(([key, v]) => (
              <Link key={key} className="textLink" href={`/${key}/${v}`}>
                {pages[key].name}
                <ArrowUpRight />
              </Link>
            ))}
          {section === "warehouses" && (
            <Link href={`/locations?warehouseId=${id}`} className="textLink">
              View locations
              <ArrowUpRight />
            </Link>
          )}
          {section === "customers" && (
            <>
              <Link
                className="textLink"
                href={`/sales-orders?customerId=${id}`}
              >
                Order history
              </Link>
              <Link className="textLink" href={`/invoices?customerId=${id}`}>
                Invoices
              </Link>
            </>
          )}
          {section === "suppliers" && (
            <Link
              className="textLink"
              href={`/purchase-orders?supplierId=${id}`}
            >
              Purchase history
            </Link>
          )}
          {section === "products" && role !== customer && (
            <Link className="textLink" href={`/inventory?productId=${id}`}>
              View inventory
            </Link>
          )}
        </div>
      </section>
      {section === "inventory" && <StockFlowQuantities record={r} />}
      {section === "products" && role !== customer && (
        <section className="panel">
          <h2>Reorder levels</h2>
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
      {lineColumns[section] && (
        <section className="panel">
          <h2>
            Items{" "}
            {(purchase || order) &&
              " · " +
                items.reduce((s, i) => s + num(i, "quantity"), 0) +
                " units"}
          </h2>
          <Table records={items} columns={lineColumns[section]} />
        </section>
      )}
      {order &&
        handling.includes(role) &&
        ["CONFIRMED", "PICKING"].includes(str(r, "status")) && (
          <Picking id={id} />
        )}
      {purchase && role !== "SUPPLIER" && (
        <section className="panel">
          <h2>Goods receipts</h2>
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
            <h2>Product pricing</h2>
            <Table
              records={rows(r.products)}
              columns="product.name unitPrice leadTimeDays isActive"
              href={(p) => `/products/${p.productId}`}
            />
          </section>
          <section className="panel">
            <h2>Recent orders and ratings</h2>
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
          <h2>Receiving photos</h2>
          {r.photos
            .filter((s) => typeof s === "string" && /^https?:\/\//.test(s))
            .map((s) => (
              <a key={s} href={s} target="_blank" rel="noreferrer">
                <Photo src={s} alt="Damage" />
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
      <Header name="Company">
        {create && (
          <Button type="button" onClick={() => setSetup(true)}>
            <Plus />
            Set up company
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
          Mark all as read
        </Button>
      )}
      {update.error && <Problem error={update.error} />}
      {!records.length && (
        <Empty>
          {compact ? "You’re all caught up" : "No notifications found"}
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
                  View record <ArrowUpRight />
                </Link>
              )}
            </div>
            {!r.isRead && (
              <Button
                variant="ghost"
                size="icon"
                type="button"
                aria-label="Mark as read"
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
        Use the customer contact details to confirm delivery. No delivery
        address is included with this shipment.
      </p>
    );
  if (addresses.length === 1)
    return (
      <dl className="facts">
        <div>
          <dt>Customer delivery address</dt>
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
          <dt>Customer delivery addresses</dt>
          <dd>
            <AddressList addresses={addresses} />
          </dd>
        </div>
      </dl>
      <output className="notice">
        Confirm the exact delivery destination with the customer.
      </output>
    </div>
  );
}

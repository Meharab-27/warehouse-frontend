import {
  ArrowUpRight,
  Boxes,
  ClipboardList,
  Factory,
  FileText,
  Package,
  RefreshCw,
  ShoppingCart,
  TriangleAlert,
  Truck,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  admin,
  allowed,
  customer,
  driver,
  handling,
  money,
  num,
  type Role,
  type Row,
  row,
  rows,
  supervisors,
  supplier,
  title,
} from "@/lib/domain";
import { useOptions } from "./forms";
import { NotificationList } from "./records";
import {
  Empty,
  Header,
  Loading,
  Problem,
  Table,
  useData,
  useWorkspace,
} from "./shared";

const metrics: Record<string, [string, string, typeof Package]> = {
  products: ["Active products", "products", Package],
  warehouses: ["Warehouses", "warehouses", Warehouse],
  suppliers: ["Suppliers", "suppliers", Factory],
  customers: ["Customers", "customers", Users],
  openSalesOrders: ["Open sales orders", "sales-orders", ShoppingCart],
  openPurchaseOrders: ["Open purchases", "purchase-orders", ClipboardList],
  unpaidInvoices: ["Unpaid invoices", "invoices", FileText],
  quantityOnHand: ["On hand", "inventory", Boxes],
  quantityReserved: ["Reserved", "inventory", Package],
  quantityDamaged: ["Damaged", "inventory", TriangleAlert],
  inventoryRows: ["Stock records", "inventory", Boxes],
  totalOutstanding: ["Outstanding", "invoices", Wallet],
  lowStock: ["Low stock", "products", TriangleAlert],
  grnsRequiringReview: ["Receipts for review", "grns", ClipboardList],
  pendingTransfers: ["Pending transfers", "transfers", Truck],
  activeShipments: ["Active shipments", "shipments", Truck],
  expiringSoon: ["Expiring soon", "inventory", TriangleAlert],
  purchaseOrdersByStatus: ["Purchase orders", "purchase-orders", ClipboardList],
  ordersByStatus: ["Orders", "sales-orders", ShoppingCart],
  salesOrdersByStatus: ["Sales orders", "sales-orders", ShoppingCart],
  shipmentsByStatus: ["Shipments", "shipments", Truck],
  invoicesByStatus: ["Invoices", "invoices", FileText],
};
/** Where each warning can be acted on, by role. */
function attention(key: string, role: Role) {
  if (key === "lowStock")
    return allowed("restock", role) ? "/restock" : "/inventory";
  if (key === "expiringSoon")
    return supervisors.includes(role) ? "/reports/expiry" : "/inventory";
  return `/${metrics[key][1]}`;
}
function StatusChart({
  name,
  path,
  data,
}: {
  name: string;
  path: string;
  data: Row;
}) {
  const max = Math.max(1, ...Object.values(data).map(Number));
  return (
    <section className="panel pad">
      <h2>{name} by status</h2>
      {!Object.keys(data).length && <Empty />}
      {Object.entries(data).map(([status, n]) => (
        <Link
          key={status}
          className="barRow"
          href={`/${path}?status=${status}`}
        >
          <span>{title(status)}</span>
          <div>
            <i style={{ width: `${(Number(n) / max) * 100}%` }} />
          </div>
          <strong>{String(n)}</strong>
        </Link>
      ))}
    </section>
  );
}
export function Dashboard() {
  const { user } = useWorkspace();
  const [tab, setTab] = useState("");
  const dashboard = useData<Row>("/dashboard"),
    notices = useData("/notifications", { limit: 4 });
  if (dashboard.error)
    return (
      <Problem error={dashboard.error} retry={() => dashboard.refetch()} />
    );
  if (!dashboard.data) return <Loading />;
  const r = dashboard.data.data,
    stats = row(r.stats);
  if (r.role !== user.role)
    return <Empty>Sign in again to refresh your account.</Empty>;
  const keys = Object.keys(stats).filter((k) => metrics[k]);
  const focus =
    user.role === admin
      ? ["products", "openSalesOrders", "openPurchaseOrders", "unpaidInvoices"]
      : handling.includes(user.role)
        ? [
            "quantityOnHand",
            "quantityReserved",
            "quantityDamaged",
            "openSalesOrders",
          ]
        : keys.slice(0, 4);
  const groups = keys.filter((k) => k.endsWith("ByStatus"));
  const secondary = keys.filter(
    (k) => !focus.includes(k) && !groups.includes(k),
  );
  const alerts = [
    "lowStock",
    "expiringSoon",
    "grnsRequiringReview",
    "pendingTransfers",
    "quantityDamaged",
  ];
  const recentSales = r.recentSalesOrders,
    recentPurchases = r.recentPurchaseOrders;
  const purchase =
    !!recentPurchases &&
    (!recentSales ||
      tab === "purchases" ||
      (!tab &&
        rows(recentSales).length === 0 &&
        rows(recentPurchases).length > 0));
  const target = purchase ? "purchase-orders" : "sales-orders";
  return (
    <div className="stack dashboard">
      <Header
        name="Overview"
        subtitle={
          "Welcome back, " +
          user.name.split(" ")[0] +
          ". Here’s your " +
          title(user.role).toLowerCase() +
          " overview."
        }
      >
        <button
          type="button"
          disabled={dashboard.isFetching}
          onClick={() => {
            dashboard.refetch();
            notices.refetch();
          }}
        >
          <RefreshCw />
          Refresh
        </button>
      </Header>
      <div className="stats">
        {focus
          .filter((k) => k in stats)
          .map((k) => {
            const [name, path, Icon] = metrics[k],
              value =
                typeof stats[k] === "object"
                  ? Object.values(row(stats[k])).reduce<number>(
                      (n, v) => n + Number(v),
                      0,
                    )
                  : num(stats, k);
            const content = (
              <>
                <div>
                  <span>
                    <Icon />
                    {name}
                  </span>
                  <strong>
                    {k === "totalOutstanding"
                      ? money(value)
                      : value.toLocaleString()}
                  </strong>
                </div>
              </>
            );
            return allowed(path, user.role) ? (
              <Link key={k} className="panel stat" href={`/${path}`}>
                {content}
                <ArrowUpRight />
              </Link>
            ) : (
              <div key={k} className="panel stat">
                {content}
              </div>
            );
          })}
      </div>
      <div className="chartGrid">
        {user.role === admin && <MovementChart />}
        {groups.map((g) => (
          <StatusChart
            key={g}
            name={metrics[g][0]}
            path={metrics[g][1]}
            data={row(stats[g])}
          />
        ))}
      </div>
      <div className="dashboardGrid">
        <div className="stack">
          {user.role === driver && (
            <section className="panel">
              <h2>Assigned deliveries</h2>
              <Table
                records={rows(r.activeShipments).filter(
                  (r) =>
                    !user.warehouses.length ||
                    user.warehouses.some(
                      (w) =>
                        w.warehouseId ===
                        String(row(row(r.salesOrder).warehouse).id),
                    ),
                )}
                columns="shipmentNumber salesOrder.customer.name salesOrder.customer.phone salesOrder.customer.deliveryAddresses status"
                href={(s) => `/shipments/${s.id}`}
              />
            </section>
          )}
          {(!!recentSales || !!recentPurchases) && (
            <section className="panel">
              <div className="panelHead">
                <h2>Recent orders</h2>
                <Link className="textLink" href={`/${target}`}>
                  View all <ArrowUpRight />
                </Link>
              </div>
              {!!recentSales && !!recentPurchases && (
                <div className="switcher">
                  <button
                    type="button"
                    aria-pressed={!purchase}
                    onClick={() => setTab("sales")}
                  >
                    Sales
                  </button>
                  <button
                    type="button"
                    aria-pressed={purchase}
                    onClick={() => setTab("purchases")}
                  >
                    Purchases
                  </button>
                </div>
              )}
              <Table
                records={rows(purchase ? recentPurchases : recentSales)}
                columns={
                  (purchase
                    ? "poNumber " +
                      (user.role === supplier ? "" : "supplier.companyName ")
                    : "orderNumber " +
                      (user.role === customer ? "" : "customer.name ")) +
                  "createdAt totalAmount status"
                }
                href={(s) => `/${target}/${s.id}`}
              />
            </section>
          )}
          {secondary.some((k) => alerts.includes(k)) && (
            <section className="panel pad">
              <h2>Needs attention</h2>
              {secondary
                .filter((k) => alerts.includes(k))
                .map((k) => (
                  <Link
                    className="metric"
                    key={k}
                    href={attention(k, user.role)}
                  >
                    <span>
                      {num(stats, k) > 0 && <TriangleAlert />}
                      {metrics[k][0]}
                    </span>
                    <strong>{num(stats, k).toLocaleString()}</strong>
                  </Link>
                ))}
            </section>
          )}
          {secondary.some((k) => !alerts.includes(k)) && (
            <section className="panel pad">
              <h2>Across your warehouses</h2>
              {secondary
                .filter((k) => !alerts.includes(k))
                .map((k) => (
                  <div className="metric" key={k}>
                    {metrics[k][0]}
                    <strong>{num(stats, k)}</strong>
                  </div>
                ))}
            </section>
          )}
        </div>
        <section className="panel">
          <div className="panelHead">
            <h2>Notifications</h2>
            <Link className="textLink" href="/notifications">
              View all <ArrowUpRight />
            </Link>
          </div>
          {notices.error ? (
            <Problem error={notices.error} retry={() => notices.refetch()} />
          ) : notices.data ? (
            <NotificationList compact records={notices.data.data} />
          ) : (
            <Loading />
          )}
        </section>
      </div>
    </div>
  );
}

function MovementChart() {
  const [period, setPeriod] = useState(7);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - period + 1);
  const result = useOptions("/reports/movements", {
    from: start.toISOString(),
  });
  const days = Array.from({ length: period }, (_, i) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + i);
    return { date: date.toISOString().slice(0, 10), count: 0 };
  });
  const byDate = new Map(days.map((d) => [d.date, d]));
  for (const movement of result.data || []) {
    const day = byDate.get(String(movement.createdAt).slice(0, 10));
    if (day) day.count++;
  }
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <section className="panel pad movementChart">
      <div className="sectionTitle">
        <h2>Stock movements</h2>
        <select
          aria-label="Movement period"
          value={period}
          onChange={(e) => setPeriod(Number(e.target.value))}
        >
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
        </select>
      </div>
      {result.error ? (
        <Problem error={result.error} retry={() => result.refetch()} />
      ) : !result.data ? (
        <Loading />
      ) : !result.data.length ? (
        <Empty>No movements during this period</Empty>
      ) : (
        <div className="daily">
          {days.map((day) => (
            <div key={day.date} title={`${day.date} UTC`}>
              <strong>{day.count}</strong>
              <i style={{ height: `${(day.count / max) * 74}px` }} />
              <small>
                {new Date(day.date).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  timeZone: "UTC",
                })}
              </small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

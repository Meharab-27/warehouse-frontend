import {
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
import dynamic from "next/dynamic";
import Link from "next/link";
import { type CSSProperties, useState } from "react";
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
  str,
  supervisors,
  supplier,
  timeZone,
  title,
} from "@/lib/domain";
import { dateLocale, t } from "@/lib/i18n";
import { StockFloor } from "./floor";
import type { Day } from "./flow";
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
import { Briefing } from "./tasks";
import { Button } from "./ui/button";
import { NativeSelect } from "./ui/native-select";
import { Skeleton } from "./ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";

const FlowChart = dynamic(() => import("./flow"), {
  ssr: false,
  loading: () => <Skeleton className="h-[240px]" />,
});

const metrics: Record<string, [string, string, typeof Package]> = {
  products: ["Active products", "products", Package],
  warehouses: ["Warehouses", "warehouses", Warehouse],
  suppliers: ["Suppliers", "suppliers", Factory],
  customers: ["Customers", "customers", Users],
  openSalesOrders: ["Open sales", "sales-orders", ShoppingCart],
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
      <h2>{t("{name} by status", { name: t(name) })}</h2>
      {!Object.keys(data).length && <Empty>{t("Nothing here yet")}</Empty>}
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
    return <Empty>{t("Sign in again to refresh your account.")}</Empty>;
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
  const floor =
    allowed("inventory", user.role) && allowed("products", user.role);
  const shown = focus.filter((k) => k in stats);
  const watch = secondary.filter((k) => alerts.includes(k));
  const target = purchase ? "purchase-orders" : "sales-orders";
  const other = secondary.filter((k) => !alerts.includes(k));
  const others = !!other.length && (
    <section className="panel pad">
      <h2>{t("Across your warehouses")}</h2>
      {other.map((k) => (
        <div className="metric" key={k}>
          {t(metrics[k][0])}
          <strong>
            {k === "totalOutstanding"
              ? money(num(stats, k))
              : num(stats, k).toLocaleString()}
          </strong>
        </div>
      ))}
    </section>
  );
  const notifications = (
    <section className="panel">
      <div className="panelHead">
        <h2>{t("Notifications")}</h2>
        <Link className="textLink" href="/notifications">
          {t("View all")}
        </Link>
      </div>
      {notices.error ? (
        <Problem error={notices.error} retry={() => notices.refetch()} />
      ) : notices.data ? (
        <NotificationList
          compact
          records={notices.data.data.slice(0, floor ? 1 : 4)}
        />
      ) : (
        <Loading />
      )}
    </section>
  );
  return (
    <div className="stack dashboard">
      <Header
        name={t("Welcome back, {name}", { name: user.name.split(" ")[0] })}
        subtitle={new Date().toLocaleDateString(dateLocale(), {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone,
        })}
      >
        <Button
          variant="outline"
          type="button"
          disabled={dashboard.isFetching}
          onClick={() => {
            dashboard.refetch();
            notices.refetch();
          }}
        >
          <RefreshCw />
          {t("Refresh")}
        </Button>
      </Header>
      <Briefing />
      {floor ? (
        <div className="dashTop">
          <StockFloor>
            <Stats keys={shown} stats={stats} role={user.role} />
          </StockFloor>
          <div className="stack">
            {!!watch.length && (
              <Attention keys={watch} stats={stats} role={user.role} />
            )}
            {notifications}
          </div>
        </div>
      ) : (
        !!shown.length && (
          <Stats plain keys={shown} stats={stats} role={user.role} />
        )
      )}
      <div className="chartGrid">
        {supervisors.includes(user.role) && <MovementChart />}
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
              <h2>{t("Assigned deliveries")}</h2>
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
                <h2>{t("Recent orders")}</h2>
                <Link className="textLink" href={`/${target}`}>
                  {t("View all")}
                </Link>
              </div>
              {!!recentSales && !!recentPurchases && (
                <Tabs
                  value={purchase ? "purchases" : "sales"}
                  onValueChange={(v) => setTab(String(v))}
                  className="px-5 pb-4"
                >
                  <TabsList>
                    <TabsTrigger value="sales">{t("Sales")}</TabsTrigger>
                    <TabsTrigger value="purchases">
                      {t("Purchases")}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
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
          {!floor && !!watch.length && (
            <Attention keys={watch} stats={stats} role={user.role} />
          )}
          {!floor && others}
        </div>
        {floor ? others : notifications}
      </div>
    </div>
  );
}

function Stats({
  keys,
  stats,
  role,
  plain = false,
}: {
  keys: string[];
  stats: Row;
  role: Role;
  plain?: boolean;
}) {
  return (
    <div
      className={plain ? "stats plain" : "stats"}
      style={{ "--n": keys.length } as CSSProperties}
    >
      {keys.map((k) => {
        const [name, path, Icon] = metrics[k];
        const value =
          typeof stats[k] === "object"
            ? Object.values(row(stats[k])).reduce<number>(
                (n, v) => n + Number(v),
                0,
              )
            : num(stats, k);
        const content = (
          <>
            <span>
              <Icon />
              {t(name)}
            </span>
            <strong>
              {k === "totalOutstanding" ? money(value) : value.toLocaleString()}
            </strong>
          </>
        );
        return allowed(path, role) ? (
          <Link key={k} className="stat" href={`/${path}`}>
            {content}
          </Link>
        ) : (
          <div key={k} className="stat">
            {content}
          </div>
        );
      })}
    </div>
  );
}
function Attention({
  keys,
  stats,
  role,
}: {
  keys: string[];
  stats: Row;
  role: Role;
}) {
  return (
    <section className="panel pad">
      <h2>{t("Needs attention")}</h2>
      {keys.map((k) => {
        const [name, , Icon] = metrics[k],
          n = num(stats, k);
        return (
          <Link
            className={n > 0 ? "metric hot" : "metric"}
            key={k}
            href={attention(k, role)}
          >
            <span>
              <Icon />
              {t(name)}
            </span>
            <strong>{n.toLocaleString()}</strong>
          </Link>
        );
      })}
    </section>
  );
}

const inward = ["RECEIPT", "TRANSFER_IN", "RETURN"],
  outward = ["DISPATCH", "TRANSFER_OUT"];
function MovementChart() {
  const [period, setPeriod] = useState(14);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - period + 1);
  const result = useOptions("/reports/movements", {
    from: start.toISOString(),
  });
  const days = Array.from({ length: period }, (_, i): Day => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + i);
    return { date: date.toISOString().slice(0, 10), in: 0, out: 0 };
  });
  const byDate = new Map(days.map((d) => [d.date, d]));
  for (const movement of result.data || []) {
    const day = byDate.get(str(movement, "createdAt").slice(0, 10));
    const units = Math.abs(num(movement, "quantity"));
    if (day && inward.includes(str(movement, "type"))) day.in += units;
    if (day && outward.includes(str(movement, "type"))) day.out += units;
  }
  return (
    <section className="panel pad">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2>{t("Stock in and out")}</h2>
          <small>{t("Units moved each day, without adjustments")}</small>
        </div>
        <NativeSelect
          size="sm"
          aria-label={t("Movement period")}
          value={period}
          onChange={(e) => setPeriod(Number(e.target.value))}
        >
          <option value={7}>{t("Last 7 days")}</option>
          <option value={14}>{t("Last 14 days")}</option>
          <option value={30}>{t("Last 30 days")}</option>
        </NativeSelect>
      </div>
      {result.error ? (
        <Problem error={result.error} retry={() => result.refetch()} />
      ) : !result.data ? (
        <Skeleton className="h-[240px]" />
      ) : !days.some((d) => d.in || d.out) ? (
        <Empty>{t("No stock moved in this period")}</Empty>
      ) : (
        <FlowChart days={days} />
      )}
      <Link className="textLink mt-3" href="/movements">
        {t("View every movement")}
      </Link>
    </section>
  );
}

import {
  ArrowUpRight,
  Box,
  LayoutGrid,
  RotateCcw,
  RotateCw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { arrange, fullness, routeOf } from "@/lib/bins";
import {
  allowed,
  assigned,
  num,
  type Row,
  rows,
  str,
  uuid,
} from "@/lib/domain";
import { count, t } from "@/lib/i18n";
import type { BinScene } from "@/scene/bins";
import {
  Empty,
  Header,
  Loading,
  Problem,
  renderValue,
  useData,
  useWorkspace,
} from "./shared";
import { Button, buttonVariants } from "./ui/button";
import { Input } from "./ui/input";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";

const percent = (bin: Row) =>
  bin.capacity == null ? "" : `${Math.round(fullness(bin) * 100)}%`;
const space = (bin: Row) =>
  bin.capacity == null
    ? count(num(bin, "used"), "{n} unit, no limit", "{n} units, no limit")
    : t("{used} of {capacity} used", {
        used: num(bin, "used").toLocaleString(),
        capacity: num(bin, "capacity").toLocaleString(),
      });

function BinCard({ bin, close }: { bin: Row; close: () => void }) {
  const { user } = useWorkspace();
  const products = rows(bin.products);
  return (
    <section className="binCard" aria-live="polite">
      <div className="panelHead">
        <div>
          <h2>{str(bin, "code")}</h2>
          <small>{space(bin)}</small>
        </div>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label={t("Close")}
          onClick={close}
        >
          <X />
        </Button>
      </div>
      {bin.capacity != null && (
        <div className="binMeter" aria-hidden="true">
          <i style={{ width: `${fullness(bin) * 100}%` }} />
        </div>
      )}
      {products.length ? (
        <ul>
          {products.map((p) => (
            <li key={str(p, "productId") + str(p, "batchNumber")}>
              <div>
                {allowed("products", user.role) ? (
                  <Link className="textLink" href={`/products/${p.productId}`}>
                    {str(p, "name")}
                    <ArrowUpRight />
                  </Link>
                ) : (
                  <strong>{str(p, "name")}</strong>
                )}
                <small>
                  {str(p, "sku")}
                  {str(p, "batchNumber") &&
                    ` · ${t("Batch {n}", { n: str(p, "batchNumber") })}`}
                </small>
                {!!p.expiryDate && (
                  <small
                    className={p.expired || p.expiringSoon ? "dangerText" : ""}
                  >
                    {t(p.expired ? "Expired {date}" : "Expires {date}", {
                      date: String(renderValue(p, "expiryDate")),
                    })}
                  </small>
                )}
                {!!p.lowStock && (
                  <small className="dangerText">
                    {t("Low in this warehouse")}
                  </small>
                )}
              </div>
              <b>
                {num(p, "onHand").toLocaleString()}
                <small>
                  {num(p, "reserved") > 0 &&
                    t("{n} reserved", { n: num(p, "reserved") })}
                </small>
              </b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pad">{t("This bin is empty.")}</p>
      )}
    </section>
  );
}
function Plan({
  bins,
  lit,
  route,
  selected,
  open,
}: {
  bins: Row[];
  lit?: Set<string>;
  route: string[];
  selected: string;
  open: (id: string) => void;
}) {
  const racks = new Map<string, Row[]>();
  for (const bin of [...bins].sort((a, b) =>
    str(a, "code").localeCompare(str(b, "code"), "en", { numeric: true }),
  )) {
    const rack = str(bin, "path.rack") || "—";
    racks.set(rack, [...(racks.get(rack) ?? []), bin]);
  }
  return (
    <div className="binPlan">
      {[...racks].map(([rack, list]) => (
        <section key={rack}>
          <h3>{rack}</h3>
          <div>
            {list.map((bin) => {
              const id = str(bin, "id"),
                stop = route.indexOf(id) + 1;
              const alert = rows(bin.products).some(
                (p) => p.expired || p.lowStock,
              );
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected === id}
                  data-dim={(lit && !lit.has(id)) || undefined}
                  data-alert={alert || undefined}
                  onClick={() => open(id)}
                >
                  <span>
                    {str(bin, "code").replace(`${rack}-`, "")}
                    {stop > 0 && <b>{stop}</b>}
                  </span>
                  <i style={{ height: `${fullness(bin) * 100}%` }} />
                  <small>{percent(bin) || num(bin, "used")}</small>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
/** The selected warehouse, bin by bin, with an order's picking route. */
export function BinFloor({ places }: { places: Row[] }) {
  const { user, warehouse, setWarehouse } = useWorkspace();
  const params = useSearchParams();
  const orderId = params.get("order") ?? "";
  const order = useData<Row>(
    `/sales-orders/${orderId}/picking-list`,
    {},
    uuid.test(orderId),
  );
  const mine = places.filter((p) => assigned(user, p.id));
  const target =
    str(order.data?.data ?? {}, "warehouse.id") ||
    warehouse ||
    str(mine[0] ?? {}, "id");
  const query = useData<Row>(`/warehouses/${target}/floor`, {}, !!target);
  const bins = useMemo(() => rows(query.data?.data.bins), [query.data]);
  const [view, setView] = useState<"3d" | "plan">("3d"),
    [selected, setSelected] = useState(""),
    [over, setOver] = useState(""),
    [term, setTerm] = useState(""),
    [failed, setFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null),
    scene = useRef<BinScene>(undefined);
  const words = term.trim().toLowerCase();
  const found = useMemo(
    () =>
      words
        ? new Set(
            bins
              .filter(
                (b) =>
                  str(b, "code").toLowerCase().includes(words) ||
                  rows(b.products).some((p) =>
                    `${p.name} ${p.sku} ${p.batchNumber ?? ""}`
                      .toLowerCase()
                      .includes(words),
                  ),
              )
              .map((b) => str(b, "id")),
          )
        : undefined,
    [bins, words],
  );
  const route = useMemo(() => routeOf(order.data?.data), [order.data]);
  const lit = found ?? (route.length ? new Set(route) : undefined);
  const drawing = view === "3d" && !failed;
  // Only a change to what is drawn builds the scene again.
  const shape = JSON.stringify(
    bins.map((b) => [b.id, b.code, b.path, b.capacity, b.used, b.products]),
  );
  const [ready, setReady] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `shape` stands for the bins
  useEffect(() => {
    const element = host.current;
    if (!element || !drawing || !bins.length) return;
    let gone = false;
    import("@/scene/bins")
      .then(({ createBins }) => {
        if (gone) return;
        scene.current = createBins(element, arrange(bins), {
          hover: setOver,
          open: setSelected,
        });
        setReady((n) => n + 1);
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [shape, drawing]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ready` marks a new scene
  useEffect(() => {
    scene.current?.show({ selected, lit, route });
  }, [ready, selected, lit, route]);
  const bin = bins.find((b) => b.id === selected),
    hovered = bins.find((b) => b.id === over);
  const used = bins.filter((b) => num(b, "used") > 0).length;
  const reference = str(order.data?.data ?? {}, "orderNumber");
  return (
    <div className="stack">
      <Header
        name={
          str(query.data?.data ?? {}, "warehouse.name") || t("Warehouse floor")
        }
        subtitle={
          bins.length
            ? t("{used} of {total} bins in use", { used, total: bins.length })
            : undefined
        }
      >
        <Tabs value={view} onValueChange={(v) => setView(v as "3d" | "plan")}>
          <TabsList aria-label={t("View")}>
            <TabsTrigger value="3d">
              <Box />
              3D
            </TabsTrigger>
            <TabsTrigger value="plan">
              <LayoutGrid />
              {t("Plan")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </Header>
      {order.error && <Problem error={order.error} />}
      {reference && (
        <output className="notice info routeNotice">
          <span>
            {count(
              route.length,
              "Picking route for {ref}: 1 bin",
              "Picking route for {ref}: {n} bins",
              { ref: reference },
            )}
          </span>
          <Link
            className={buttonVariants({ variant: "outline", size: "sm" })}
            href={`/sales-orders/${orderId}`}
          >
            {t("Back to the order")}
          </Link>
        </output>
      )}
      {query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : !target ? (
        <section className="panel">
          <Empty>{t("No warehouse is assigned to you yet.")}</Empty>
        </section>
      ) : !query.data ? (
        <Loading />
      ) : !bins.length ? (
        <section className="panel">
          <Empty>
            {t(
              "This warehouse has no bins yet. Add zones, racks, shelves and bins under Locations.",
            )}
            {mine.length > 1 && (
              <span className="actions">
                {mine
                  .filter((p) => p.id !== target)
                  .map((p) => (
                    <Button
                      key={str(p, "id")}
                      type="button"
                      variant="outline"
                      onClick={() => setWarehouse(str(p, "id"))}
                    >
                      {str(p, "name")}
                    </Button>
                  ))}
              </span>
            )}
          </Empty>
        </section>
      ) : (
        <div className="binLayout" data-open={!!bin || undefined}>
          <section className="floor" aria-label={t("Warehouse floor")}>
            <div className="floorTop">
              <div className="inputIcon binSearch">
                <Search />
                <Input
                  type="search"
                  placeholder={t("Find a product, batch or bin")}
                  aria-label={t("Find a product, batch or bin")}
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                />
              </div>
              {found && (
                <output>
                  {count(found.size, "1 bin found", "{n} bins found")}
                </output>
              )}
              <div className="floorKey">
                <span className="binRamp">
                  {t("Nearly empty")}
                  <i className="bg-[#2f6290]" />
                  <i className="bg-[#3d86a6]" />
                  <i className="bg-[#55b3b8]" />
                  <i className="bg-[#92efe0]" />
                  {t("Full")}
                </span>
                <span>
                  <i className="bg-[#ff7563]" />
                  {t("Low or expired")}
                </span>
              </div>
            </div>
            {drawing ? (
              <div className="floorStage binStage">
                <div className="floorView" ref={host} aria-hidden="true" />
                <div className="binTools">
                  {(
                    [
                      ["Turn left", RotateCcw, () => scene.current?.turn(-0.5)],
                      ["Turn right", RotateCw, () => scene.current?.turn(0.5)],
                      ["Zoom in", ZoomIn, () => scene.current?.zoom(1.25)],
                      ["Zoom out", ZoomOut, () => scene.current?.zoom(0.8)],
                    ] as const
                  ).map(([name, Icon, act]) => (
                    <Button
                      key={name}
                      variant="glass"
                      size="icon"
                      type="button"
                      aria-label={t(name)}
                      onClick={act}
                    >
                      <Icon />
                    </Button>
                  ))}
                </div>
                {hovered && (
                  <div className="floorCard">
                    <strong>{str(hovered, "code")}</strong>
                    <p>
                      {rows(hovered.products)
                        .map((p) => str(p, "name"))
                        .slice(0, 2)
                        .join(", ") || t("Empty")}
                      {" · "}
                      {space(hovered)}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <Plan
                bins={bins}
                lit={lit}
                route={route}
                selected={selected}
                open={setSelected}
              />
            )}
          </section>
          {bin && <BinCard bin={bin} close={() => setSelected("")} />}
        </div>
      )}
    </div>
  );
}

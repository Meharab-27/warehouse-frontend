import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  LoaderCircle,
  Play,
  Plus,
  ScanSearch,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";
import {
  allowed,
  money,
  num,
  type Row,
  row,
  rows,
  str,
  title,
} from "@/lib/domain";
import { evidence } from "@/lib/evidence";
import { type Action, editor, reviewAnomaly, scanAnomalies } from "@/lib/forms";
import { count, t } from "@/lib/i18n";
import { toolLabel } from "./copilot";
import { FormDialog } from "./forms";
import { RichText } from "./richText";
import {
  Badge,
  Details,
  Empty,
  Header,
  Loading,
  Pagination,
  Problem,
  renderValue,
  Table,
  useData,
  useWorkspace,
} from "./shared";
import { Button, buttonVariants } from "./ui/button";
import { NativeSelect } from "./ui/native-select";
import { Skeleton } from "./ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";

const SeriesChart = dynamic(() => import("./charts"), {
  ssr: false,
  loading: () => <Skeleton className="h-[200px]" />,
});

/* ---------------------------------------------------------------- Restock */

export function Restock({ id }: { id: string }) {
  return id ? <RestockRun id={id} /> : <RestockHome />;
}
/** The run page shows the whole Markdown summary. Lists need one line of it. */
function firstSentence(text: string) {
  const line = text.split("\n").find((l) => /^[^|#\s-]/.test(l)) ?? "";
  return line.replace(/[*`]/g, "").match(/^.+?[.!?](?=\s|$)/)?.[0] ?? line;
}
function RestockHome() {
  const { warehouse } = useWorkspace();
  const router = useRouter(),
    client = useQueryClient();
  const [page, setPage] = useState({ page: 1, limit: 10 });
  const suggestions = useData<Row>("/ai/restock-agent/suggestions", {
    warehouseId: warehouse,
  });
  const status = useData<Row>("/ai/status");
  const runs = useData("/ai/restock-agent/runs", page, true, {
    keep: true,
    refetchInterval: 15000,
  });
  const run = useMutation({
    mutationFn: () =>
      api<Row>("/ai/restock-agent/run", {
        method: "POST",
        body: warehouse ? { warehouseId: warehouse } : {},
      }),
    // The run carries on in the background. Its page shows each step.
    onSuccess: (res) => router.push(`/restock/${res.data.id}`),
    onError: () => client.invalidateQueries({ queryKey: ["data"] }),
  });
  const [loaded] = useState(() => Date.now());
  const current = (runs.data?.data || []).find(
    (r) =>
      r.status === "RUNNING" &&
      loaded - Date.parse(str(r, "startedAt")) < 600000,
  );
  const candidates = rows(suggestions.data?.data.candidates);
  const offline = status.data && !status.data.data.configured;
  return (
    <div className="stack">
      <Header
        name={t("Restock agent")}
        subtitle={t(
          "Works out what to reorder and from whom, then drafts purchase orders. A second person approves every order before it’s sent.",
        )}
      >
        {current ? (
          <Link
            href={`/restock/${current.id}`}
            className={buttonVariants({ variant: "default" })}
          >
            <LoaderCircle className="animate-spin" />
            {t("Watch the agent work")}
          </Link>
        ) : (
          <Button
            type="button"
            disabled={run.isPending}
            onClick={() => run.mutate()}
          >
            <Play />
            {run.isPending ? t("Starting…") : t("Run agent")}
          </Button>
        )}
      </Header>
      {run.error && <Problem error={run.error} />}
      {offline && (
        <output className="notice">
          {t(
            "No AI model is connected, so running the agent won’t draft orders. The calculated suggestions below still work.",
          )}
        </output>
      )}
      {suggestions.error ? (
        <Problem
          error={suggestions.error}
          retry={() => suggestions.refetch()}
        />
      ) : !suggestions.data ? (
        <Loading />
      ) : !candidates.length ? (
        <section className="panel">
          <Empty>
            {t(
              "Nothing to reorder. Stock, deliveries on the way and existing drafts cover expected demand.",
            )}
          </Empty>
        </section>
      ) : (
        <>
          <Proposals data={suggestions.data.data} />
          <section className="panel">
            <h2>{t("Why these products")}</h2>
            <Table
              records={candidates}
              columns="productName warehouseName available incoming inDraftPurchaseOrders reorderLevel monthlyForecast neededQuantity"
              href={(r) => `/products/${r.productId}`}
            />
          </section>
        </>
      )}
      <section className="panel">
        <h2>{t("Past runs")}</h2>
        {runs.error ? (
          <Problem error={runs.error} retry={() => runs.refetch()} />
        ) : !runs.data ? (
          <Loading />
        ) : (
          <>
            <Table
              records={runs.data.data.map((r) => ({
                ...r,
                summary: firstSentence(str(r, "summary")),
              }))}
              columns="startedAt trigger status summary"
              href={(r) => `/restock/${r.id}`}
              empty="No runs yet"
            />
            {!!runs.data.meta?.total && (
              <Pagination
                meta={runs.data.meta}
                change={(n, limit) => setPage({ page: n, limit })}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}
function Proposals({ data }: { data: Row }) {
  const { user } = useWorkspace();
  const [action, setAction] = useState<Action>();
  const proposals = rows(data.proposals),
    unsourced = Array.isArray(data.unsourced) ? data.unsourced : [];
  function draft(p: Row) {
    const warehouseId = str(p, "warehouseId");
    const base = editor("purchase-orders", user, warehouseId);
    if (!base) return;
    setAction({
      ...base,
      name: "Create draft order",
      initial: { warehouseId, supplierId: p.supplierId },
      source: rows(p.items).map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
    });
  }
  return (
    <section className="stack">
      <div>
        <h2>{t("Suggested orders")}</h2>
        <p>
          {t(
            "Best-scored supplier for each product, based on price, lead time, fill rate, quality and rating.",
          )}
        </p>
      </div>
      {!!unsourced.length && (
        <output className="notice">
          {t(
            "No active supplier for {names}. Add one under Suppliers to include it here.",
            { names: unsourced.join(", ") },
          )}
        </output>
      )}
      <div className="proposals">
        {proposals.map((p) => (
          <article
            className="panel"
            key={str(p, "supplierId") + str(p, "warehouseId")}
          >
            <div className="panelHead">
              <div>
                <h3>{str(p, "supplierName")}</h3>
                <small>
                  {t("Deliver to {place}", { place: str(p, "warehouseName") })}
                </small>
              </div>
              <strong>{money(p.total)}</strong>
            </div>
            <ul>
              {rows(p.items).map((i) => (
                <li key={str(i, "productId")}>
                  <span>{str(i, "productName")}</span>
                  <span>
                    {num(i, "quantity").toLocaleString()} × {money(i.unitPrice)}
                  </span>
                </li>
              ))}
            </ul>
            <Button variant="outline" type="button" onClick={() => draft(p)}>
              <Plus />
              {t("Create draft order")}
            </Button>
          </article>
        ))}
      </div>
      {action && (
        <FormDialog action={action} close={() => setAction(undefined)} />
      )}
    </section>
  );
}
const phases: [name: string, tools: string[]][] = [
  ["Check stock and demand", ["get_restock_candidates"]],
  [
    "Compare suppliers and open orders",
    ["compare_suppliers", "get_open_purchase_orders"],
  ],
  ["Draft purchase orders", ["create_draft_purchase_orders"]],
];
/** What a step found, in a few words. */
function finding(step: Row) {
  const out = row(step.output);
  if (str(out, "error")) return str(out, "error");
  const tool = str(step, "toolName");
  if (tool === "get_restock_candidates" && num(out, "total"))
    return count(
      num(out, "total"),
      "{n} product needs stock",
      "{n} products need stock",
    );
  if (tool === "compare_suppliers") {
    const names = new Set(
      rows(step.output).flatMap((p) =>
        rows(p.options).map((o) => str(o, "supplierName")),
      ),
    );
    return names.size ? [...names].join(", ") : "";
  }
  if (tool === "create_draft_purchase_orders")
    return rows(out.created)
      .map((o) => `${str(o, "poNumber")} (${money(o.totalAmount)})`)
      .join(", ");
  return "";
}
function useSeconds(start: string, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return Math.max(0, Math.round((now - Date.parse(start)) / 1000));
}
function Progress({ run, steps }: { run: Row; steps: Row[] }) {
  const running = run.status === "RUNNING";
  const seconds = useSeconds(str(run, "startedAt"), running);
  const used = new Set(steps.map((s) => str(s, "toolName")).filter(Boolean));
  const reached = phases.findLastIndex(([, tools]) =>
    tools.some((tool) => used.has(tool)),
  );
  return (
    <section className="panel pad agent" aria-live="polite">
      <div className="agentTop">
        <LoaderCircle className="animate-spin" />
        <h2>{t("The agent is working")}</h2>
        <time>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </time>
      </div>
      <p>
        {t(
          "You can leave this page. Nothing is ordered until someone else approves it.",
        )}
      </p>
      <ol className="agentPhases">
        {phases.map(([name], i) => {
          const state =
            i < reached ? "done" : i === Math.max(0, reached) ? "now" : "next";
          return (
            <li key={name} data-state={state}>
              {state === "done" ? <Check /> : <i />}
              {t(name)}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
function RestockRun({ id }: { id: string }) {
  const [running, setRunning] = useState(false);
  // Each step arrives as a live event. This is the fallback when that drops.
  const query = useData<Row>(`/ai/restock-agent/runs/${id}`, {}, true, {
    refetchInterval: running ? 4000 : false,
  });
  const r = query.data?.data;
  const active = r?.status === "RUNNING";
  useEffect(() => setRunning(active), [active]);
  const orders = rows(r?.purchaseOrders),
    steps = rows(r?.steps).filter(
      (s) => s.toolName || s.kind === "ERROR" || str(s, "content"),
    );
  return (
    <div className="stack">
      <Link href="/restock" className="back">
        <ArrowLeft />
        {t("Restock agent")}
      </Link>
      {query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : !r ? (
        <Loading />
      ) : (
        <>
          <Header name={t("Restock run")} />
          {active ? (
            <Progress run={r} steps={steps} />
          ) : (
            <section className="panel pad">
              <div className="sectionTitle">
                <h2>{t("Result")}</h2>
                <Badge value={r.status} />
              </div>
              <RichText text={str(r, "summary")} />
              <Details record={r} fields="trigger startedAt finishedAt" />
            </section>
          )}
          {!!orders.length && (
            <section className="panel">
              <h2>{t("Draft orders")}</h2>
              <Table
                records={orders}
                columns="poNumber supplier.companyName warehouse.name totalAmount status"
                href={(o) => `/purchase-orders/${o.id}`}
              />
            </section>
          )}
          {!active &&
            !orders.length &&
            !!rows(row(r.proposals).proposals).length && (
              <Proposals data={row(r.proposals)} />
            )}
          {!!steps.length && (
            <section className="panel pad">
              <h2>
                {active ? t("What it has done so far") : t("How it got there")}
              </h2>
              <ol className="agentSteps">
                {steps.map((s) => (
                  <li
                    key={str(s, "id") || str(s, "index")}
                    data-kind={
                      s.kind === "ERROR" || str(s, "output.error")
                        ? "failed"
                        : s.toolName
                          ? "tool"
                          : "thought"
                    }
                  >
                    <strong>
                      {s.toolName
                        ? toolLabel(str(s, "toolName"))
                        : s.kind === "ERROR"
                          ? t("Problem")
                          : t("Reasoning")}
                    </strong>
                    {finding(s) && <span>{finding(s)}</span>}
                    {str(s, "content") && <p>{str(s, "content")}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------- Anomalies */

const anomalyTypes: Record<string, string> = {
  ADJUSTMENT_SPIKE_USER: "Unusual write-downs",
  ADJUSTMENT_SPIKE_PRODUCT: "Product shrinkage",
  AFTER_HOURS_ACTIVITY: "After-hours activity",
  SUPPLIER_QUALITY: "Supplier quality",
  TRANSFER_LOSS: "Transfer loss",
  SALES_SPIKE: "Sales spike",
};
const typeName = (r: Row) => {
  const type = str(r, "type");
  return anomalyTypes[type] ? t(anomalyTypes[type]) : title(type);
};
const reasonsOf = (r: Row) =>
  Array.isArray(r.reasons) ? r.reasons.map(String) : [];

export function Anomalies({ id }: { id: string }) {
  return id ? <AnomalyPage id={id} /> : <AnomalyList />;
}
function AnomalyList() {
  const { warehouse } = useWorkspace();
  const [filter, setFilter] = useState({
    status: "OPEN",
    severity: "",
    type: "",
  });
  const [page, setPage] = useState({ page: 1, limit: 10 });
  const [scan, setScan] = useState(false);
  const query = useData(
    "/ai/anomalies",
    { ...filter, warehouseId: warehouse, ...page },
    true,
    { keep: true },
  );
  const change = (next: Partial<typeof filter>) => {
    setFilter({ ...filter, ...next });
    setPage({ ...page, page: 1 });
  };
  return (
    <div className="stack">
      <Header
        name={t("Stock anomalies")}
        subtitle={t(
          "Unexplained changes compared with each warehouse’s own history. A flag is a reason to look, not proof of a problem.",
        )}
      >
        <Button type="button" onClick={() => setScan(true)}>
          <ScanSearch />
          {t("Run scan")}
        </Button>
      </Header>
      <div className="filterBar">
        <Tabs
          value={filter.status || "ALL"}
          onValueChange={(v) =>
            change({ status: v === "ALL" ? "" : String(v) })
          }
        >
          <TabsList aria-label={t("Status")} className="max-md:w-full">
            {[
              ["OPEN", "To review"],
              ["CONFIRMED", "Confirmed"],
              ["FALSE_ALARM", "False alarms"],
              ["ALL", "All"],
            ].map(([value, name]) => (
              <TabsTrigger key={value} value={value} className="max-md:px-1">
                {t(name)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <NativeSelect
          aria-label={t("Severity")}
          value={filter.severity}
          onChange={(e) => change({ severity: e.target.value })}
        >
          <option value="">{t("Any severity")}</option>
          {["HIGH", "MEDIUM", "LOW"].map((s) => (
            <option key={s} value={s}>
              {title(s)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t("Type")}
          value={filter.type}
          onChange={(e) => change({ type: e.target.value })}
        >
          <option value="">{t("Any type")}</option>
          {Object.entries(anomalyTypes).map(([key, name]) => (
            <option key={key} value={key}>
              {t(name)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <section className="panel" aria-busy={query.isFetching}>
        {query.error ? (
          <Problem error={query.error} retry={() => query.refetch()} />
        ) : !query.data ? (
          <Loading />
        ) : !query.data.data.length ? (
          <Empty>
            {filter.status === "OPEN"
              ? t("Nothing to review. Scans run every night, or start one now.")
              : t("No anomalies match these filters.")}
          </Empty>
        ) : (
          <ul className="cardList">
            {query.data.data.map((r) => (
              <li key={str(r, "id")}>
                <Link href={`/anomalies/${r.id}`}>
                  <span className="cardMeta">
                    <Badge value={r.severity} />
                    {typeName(r)}
                    {filter.status !== "OPEN" && <Badge value={r.status} />}
                  </span>
                  <strong>{str(r, "title")}</strong>
                  <p>{reasonsOf(r)[0]}</p>
                  <small>
                    {renderValue(r, "detectedAt")}
                    {num(r, "valueAtStake") > 0 &&
                      ` · ${t("{amount} at stake", { amount: money(r.valueAtStake) })}`}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!!query.data?.meta?.total && (
          <Pagination
            meta={query.data.meta}
            change={(n, limit) => setPage({ page: n, limit })}
          />
        )}
      </section>
      {scan && (
        <FormDialog action={scanAnomalies} close={() => setScan(false)} />
      )}
    </div>
  );
}
/** The numbers that raised the flag, next to what is usual. */
function EvidenceChart({ anomaly }: { anomaly: Row }) {
  const found = evidence(anomaly);
  if (!found) return null;
  if (found.kind === "history")
    return (
      <section className="panel pad">
        <h2>{found.name}</h2>
        <p>
          {t(
            "The last bar is the period that was flagged. The dashed line is a usual period.",
          )}
        </p>
        <SeriesChart
          points={found.points}
          name={found.name}
          unit={found.unit}
          usual={found.usual}
          marked
          height={230}
        />
      </section>
    );
  const most = Math.max(found.rate, found.usual, 1);
  return (
    <section className="panel pad">
      <h2>{t("Missing or damaged, as a share of units")}</h2>
      <dl className="compare">
        {(
          [
            ["This time", found.rate, true],
            ["Usual", found.usual, false],
          ] as const
        ).map(([name, value, flagged]) => (
          <div key={name}>
            <dt>{t(name)}</dt>
            <dd>
              <i
                data-flagged={flagged || undefined}
                style={{ width: `${(value / most) * 100}%` }}
              />
              {value.toLocaleString("en-US", { maximumFractionDigits: 1 })}%
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
function AnomalyPage({ id }: { id: string }) {
  const { user } = useWorkspace();
  const [action, setAction] = useState<Action>();
  const query = useData<Row>(`/ai/anomalies/${id}`);
  const r = query.data?.data;
  // Nobody clears a flag about their own work. The API refuses it too.
  const own = !!r?.userId && r.userId === user.id;
  const links = [
    ["products", r?.productId, "Product"],
    ["suppliers", r?.supplierId, "Supplier"],
    ["users", r?.userId, "User"],
  ].filter(([key, value]) => value && allowed(String(key), user.role));
  return (
    <div className="stack">
      <Link href="/anomalies" className="back">
        <ArrowLeft />
        {t("Stock anomalies")}
      </Link>
      {query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : !r ? (
        <Loading />
      ) : (
        <>
          <Header name={str(r, "title")}>
            {r.status === "OPEN" && !own && (
              <>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setAction(reviewAnomaly(id, "FALSE_ALARM"))}
                >
                  {t("False alarm")}
                </Button>
                <Button
                  type="button"
                  onClick={() => setAction(reviewAnomaly(id, "CONFIRMED"))}
                >
                  {t("Confirm anomaly")}
                </Button>
              </>
            )}
          </Header>
          {own && r.status === "OPEN" && (
            <output className="notice">
              {t(
                "This is about your own work, so someone else has to review it.",
              )}
            </output>
          )}
          <section className="panel pad">
            <div className="sectionTitle">
              <h2>{typeName(r)}</h2>
              <Badge value={r.severity} />
              <Badge value={r.status} />
            </div>
            <ul className="reasons">
              {reasonsOf(r).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <Details
              record={r}
              fields={`${num(r, "valueAtStake") > 0 ? "valueAtStake " : ""}windowStart windowEnd detectedAt reviewedAt reviewNote`}
            />
            <div className="actions">
              {links.map(([key, value, name]) => (
                <Link
                  key={String(key)}
                  className="textLink"
                  href={`/${key}/${value}`}
                >
                  {t("View")} {String(name).toLowerCase()}
                  <ArrowUpRight />
                </Link>
              ))}
              {!!r.productId && (
                <Link
                  className="textLink"
                  href={`/movements?productId=${r.productId}`}
                >
                  {t("View stock movements")}
                  <ArrowUpRight />
                </Link>
              )}
            </div>
          </section>
          <EvidenceChart anomaly={r} />
        </>
      )}
      {action && (
        <FormDialog action={action} close={() => setAction(undefined)} />
      )}
    </div>
  );
}

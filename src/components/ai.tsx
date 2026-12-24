import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  History,
  Play,
  Plus,
  ScanSearch,
  SendHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiError, api } from "@/lib/apiClient";
import {
  allowed,
  buying,
  handling,
  money,
  num,
  type Role,
  type Row,
  row,
  rows,
  sales,
  str,
  title,
} from "@/lib/domain";
import { type Action, editor, reviewAnomaly, scanAnomalies } from "@/lib/forms";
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
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";
import { Textarea } from "./ui/textarea";

const toolNames: Record<string, string> = {
  get_restock_candidates: "Checked which products are running low",
  compare_suppliers: "Compared suppliers",
  get_open_purchase_orders: "Checked open purchase orders",
  create_draft_purchase_orders: "Drafted purchase orders",
};
const toolLabel = (tool: string) => toolNames[tool] || title(tool);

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
  const { warehouse, notify } = useWorkspace();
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
        timeout: 240000,
      }),
    onSuccess: async (res) => {
      await client.invalidateQueries({ queryKey: ["data"] });
      const drafts = Array.isArray(res.data.createdPoIds)
        ? res.data.createdPoIds.length
        : 0;
      notify(
        drafts
          ? `${drafts} draft purchase order${drafts === 1 ? "" : "s"} ready for approval`
          : "Run finished. No orders were created.",
      );
      router.push(`/restock/${res.data.id}`);
    },
    onError: () => client.invalidateQueries({ queryKey: ["data"] }),
  });
  const working =
    run.isPending ||
    (runs.data?.data || []).some(
      (r) =>
        r.status === "RUNNING" &&
        Date.now() - Date.parse(str(r, "startedAt")) < 600000,
    );
  const candidates = rows(suggestions.data?.data.candidates);
  const offline = status.data && !status.data.data.configured;
  return (
    <div className="stack">
      <Header
        name="Restock agent"
        subtitle="Works out what to reorder and from whom, then drafts purchase orders. A second person approves every order before it’s sent."
      >
        <Button type="button" disabled={working} onClick={() => run.mutate()}>
          <Play />
          {working ? "Agent is running…" : "Run agent"}
        </Button>
      </Header>
      {working && (
        <output className="notice info">
          The agent is comparing stock, demand and suppliers. This usually takes
          one to two minutes. You can leave this page and come back.
        </output>
      )}
      {run.error && <Problem error={run.error} />}
      {offline && (
        <output className="notice">
          No AI model is connected, so running the agent won’t draft orders. The
          calculated suggestions below still work.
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
            Nothing to reorder. Stock, deliveries on the way and existing drafts
            cover expected demand.
          </Empty>
        </section>
      ) : (
        <>
          <Proposals data={suggestions.data.data} />
          <section className="panel">
            <h2>Why these products</h2>
            <Table
              records={candidates}
              columns="productName warehouseName available incoming inDraftPurchaseOrders reorderLevel monthlyForecast neededQuantity"
              href={(r) => `/products/${r.productId}`}
            />
          </section>
        </>
      )}
      <section className="panel">
        <h2>Past runs</h2>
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
        <h2>Suggested orders</h2>
        <p>
          Best-scored supplier for each product, based on price, lead time, fill
          rate, quality and rating.
        </p>
      </div>
      {!!unsourced.length && (
        <output className="notice">
          No active supplier for {unsourced.join(", ")}. Add one under Suppliers
          to include {unsourced.length === 1 ? "it" : "them"}.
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
                <small>Deliver to {str(p, "warehouseName")}</small>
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
              Create draft order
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
function RestockRun({ id }: { id: string }) {
  const [running, setRunning] = useState(false);
  const query = useData<Row>(`/ai/restock-agent/runs/${id}`, {}, true, {
    refetchInterval: running ? 5000 : false,
  });
  const r = query.data?.data;
  const active = r?.status === "RUNNING";
  useEffect(() => setRunning(active), [active]);
  const orders = rows(r?.purchaseOrders),
    steps = rows(r?.steps);
  return (
    <div className="stack">
      <Link href="/restock" className="back">
        <ArrowLeft />
        Restock agent
      </Link>
      {query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : !r ? (
        <Loading />
      ) : (
        <>
          <Header name="Restock run" />
          <section className="panel pad">
            <div className="sectionTitle">
              <h2>Result</h2>
              <Badge value={r.status} />
            </div>
            {str(r, "summary") ? (
              <RichText text={str(r, "summary")} />
            ) : (
              <p>Still working…</p>
            )}
            <Details record={r} fields="trigger startedAt finishedAt" />
          </section>
          {!!orders.length && (
            <section className="panel">
              <h2>Draft orders</h2>
              <Table
                records={orders}
                columns="poNumber supplier.companyName warehouse.name totalAmount status"
                href={(o) => `/purchase-orders/${o.id}`}
              />
            </section>
          )}
          {!orders.length && !!rows(row(r.proposals).proposals).length && (
            <Proposals data={row(r.proposals)} />
          )}
          {!!steps.length && (
            <section className="panel pad">
              <h2>How it got there</h2>
              <ol className="steps">
                {steps.map((s) => (
                  <li
                    key={str(s, "id")}
                    className={s.kind === "ERROR" ? "failed" : ""}
                  >
                    <strong>
                      {s.toolName
                        ? toolLabel(str(s, "toolName"))
                        : s.kind === "ERROR"
                          ? "Problem"
                          : "Reasoning"}
                    </strong>
                    {str(s, "content") && <p>{str(s, "content")}</p>}
                    {str(s, "output.error") && <p>{str(s, "output.error")}</p>}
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
        name="Stock anomalies"
        subtitle="Unexplained changes compared with each warehouse’s own history. A flag is a reason to look, not proof of a problem."
      >
        <Button type="button" onClick={() => setScan(true)}>
          <ScanSearch />
          Run scan
        </Button>
      </Header>
      <div className="filterBar">
        <Tabs
          value={filter.status || "ALL"}
          onValueChange={(v) =>
            change({ status: v === "ALL" ? "" : String(v) })
          }
        >
          <TabsList aria-label="Status" className="max-md:w-full">
            {[
              ["OPEN", "To review"],
              ["CONFIRMED", "Confirmed"],
              ["FALSE_ALARM", "False alarms"],
              ["ALL", "All"],
            ].map(([value, name]) => (
              <TabsTrigger key={value} value={value} className="max-md:px-1">
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <NativeSelect
          aria-label="Severity"
          value={filter.severity}
          onChange={(e) => change({ severity: e.target.value })}
        >
          <option value="">Any severity</option>
          {["HIGH", "MEDIUM", "LOW"].map((s) => (
            <option key={s} value={s}>
              {title(s)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Type"
          value={filter.type}
          onChange={(e) => change({ type: e.target.value })}
        >
          <option value="">Any type</option>
          {Object.entries(anomalyTypes).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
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
              ? "Nothing to review. Scans run every night, or start one now."
              : "No anomalies match these filters."}
          </Empty>
        ) : (
          <ul className="cardList">
            {query.data.data.map((r) => (
              <li key={str(r, "id")}>
                <Link href={`/anomalies/${r.id}`}>
                  <span className="cardMeta">
                    <Badge value={r.severity} />
                    {anomalyTypes[str(r, "type")] || title(str(r, "type"))}
                    {filter.status !== "OPEN" && <Badge value={r.status} />}
                  </span>
                  <strong>{str(r, "title")}</strong>
                  <p>{reasonsOf(r)[0]}</p>
                  <small>
                    {renderValue(r, "detectedAt")}
                    {num(r, "valueAtStake") > 0 &&
                      ` · ${money(r.valueAtStake)} at stake`}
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
function AnomalyPage({ id }: { id: string }) {
  const { user } = useWorkspace();
  const [action, setAction] = useState<Action>();
  const query = useData<Row>(`/ai/anomalies/${id}`);
  const r = query.data?.data;
  const links = [
    ["products", r?.productId, "Product"],
    ["suppliers", r?.supplierId, "Supplier"],
    ["users", r?.userId, "User"],
  ].filter(([key, value]) => value && allowed(String(key), user.role));
  return (
    <div className="stack">
      <Link href="/anomalies" className="back">
        <ArrowLeft />
        Stock anomalies
      </Link>
      {query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : !r ? (
        <Loading />
      ) : (
        <>
          <Header name={str(r, "title")}>
            {r.status === "OPEN" && (
              <>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setAction(reviewAnomaly(id, "FALSE_ALARM"))}
                >
                  False alarm
                </Button>
                <Button
                  type="button"
                  onClick={() => setAction(reviewAnomaly(id, "CONFIRMED"))}
                >
                  Confirm anomaly
                </Button>
              </>
            )}
          </Header>
          <section className="panel pad">
            <div className="sectionTitle">
              <h2>{anomalyTypes[str(r, "type")] || title(str(r, "type"))}</h2>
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
              fields="valueAtStake windowStart windowEnd detectedAt reviewedAt reviewNote"
            />
            <div className="actions">
              {links.map(([key, value, name]) => (
                <Link
                  key={String(key)}
                  className="textLink"
                  href={`/${key}/${value}`}
                >
                  View {String(name).toLowerCase()}
                  <ArrowUpRight />
                </Link>
              ))}
              {!!r.productId && (
                <Link
                  className="textLink"
                  href={`/movements?productId=${r.productId}`}
                >
                  View stock movements
                  <ArrowUpRight />
                </Link>
              )}
            </div>
          </section>
        </>
      )}
      {action && (
        <FormDialog action={action} close={() => setAction(undefined)} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Copilot */

function starters(role: Role) {
  if (buying.includes(role))
    return [
      "Which products are low on stock?",
      "Which purchase orders are still open?",
      "Compare our suppliers’ on-time delivery",
    ];
  if (handling.includes(role))
    return [
      "Which products are low on stock in my warehouse?",
      "What expires in the next 30 days?",
      "Which orders are waiting to be picked?",
    ];
  return [
    "Which products are available to sell right now?",
    "How were sales over the last 30 days?",
    role === sales
      ? "Which products are low on stock?"
      : "What needs my attention today?",
  ];
}
type Message = { id: string; mine: boolean; text: string; tools: string[] };

export function Copilot({ id }: { id: string }) {
  const { user } = useWorkspace();
  const router = useRouter(),
    client = useQueryClient();
  const [draft, setDraft] = useState(""),
    [history, setHistory] = useState(false);
  const status = useData<Row>("/ai/status");
  const past = useData("/ai/copilot/conversations", { limit: 30 });
  const thread = useData<Row>(`/ai/copilot/conversations/${id}`, {}, !!id);
  const end = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const ask = useMutation({
    mutationFn: (message: string) =>
      api<Row>("/ai/copilot/chat", {
        method: "POST",
        body: { message, ...(id ? { conversationId: id } : {}) },
        timeout: 180000,
      }),
    onSuccess: async (res) => {
      const conversation = str(res.data, "conversationId");
      await client.fetchQuery({
        queryKey: [
          "data",
          user.id,
          user.role,
          `/ai/copilot/conversations/${conversation}`,
          {},
        ],
        queryFn: () => api<Row>(`/ai/copilot/conversations/${conversation}`),
        staleTime: 0,
      });
      void past.refetch();
      if (!id) router.replace(`/copilot/${conversation}`);
      input.current?.focus();
    },
    // Put the question back so it can be sent again.
    onError: (_, message) => setDraft((now) => now || message),
  });
  const messages: Message[] = rows(thread.data?.data.messages).map((m) => ({
    id: str(m, "id"),
    mine: m.role === "USER",
    text: str(m, "content"),
    tools: [...new Set(rows(m.toolsUsed).map((t) => str(t, "tool")))],
  }));
  const count = messages.length + (ask.isPending ? 1 : 0);
  useEffect(() => {
    if (count) end.current?.scrollIntoView({ block: "end" });
  }, [count]);
  const missing =
    status.error instanceof ApiError && status.error.status === 404;
  const offline = missing || (status.data && !status.data.data.configured);
  function send(message: string) {
    if (!message.trim() || ask.isPending || offline) return;
    setDraft("");
    ask.mutate(message.trim());
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    send(draft);
  }
  function onKey(e: KeyboardEvent) {
    // Enter confirms a word in Bangla and other input methods; don't send then.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  }
  return (
    <div className="copilot">
      <aside className={history ? "open" : ""} aria-label="Conversations">
        <Link
          href="/copilot"
          className={buttonVariants({ variant: "outline" })}
          onClick={() => {
            ask.reset();
            setHistory(false);
          }}
        >
          <Plus />
          New conversation
        </Link>
        {past.error ? (
          <Problem error={past.error} retry={() => past.refetch()} />
        ) : (
          <ul>
            {(past.data?.data || []).map((c) => (
              <li key={str(c, "id")}>
                <Link
                  href={`/copilot/${c.id}`}
                  aria-current={c.id === id ? "page" : undefined}
                  onClick={() => setHistory(false)}
                >
                  {str(c, "title")}
                </Link>
              </li>
            ))}
            {past.data && !past.data.data.length && (
              <li>
                <small>Your conversations will appear here.</small>
              </li>
            )}
          </ul>
        )}
      </aside>
      <section className="panel chat">
        <div className="panelHead">
          <h1>Ops Copilot</h1>
          <Button
            variant="outline"
            className="historyToggle"
            type="button"
            aria-expanded={history}
            onClick={() => setHistory(!history)}
          >
            <History />
            History
          </Button>
        </div>
        <div className="messages" aria-live="polite">
          {thread.error && (
            <Problem error={thread.error} retry={() => thread.refetch()} />
          )}
          {id && thread.isLoading && <Loading />}
          {!id && !ask.isPending && (
            <div className="welcome">
              <h2>Ask about stock, orders or suppliers</h2>
              <p>
                Answers come from your live StockFlow data, in English or
                Bangla. The copilot can look things up but can’t change
                anything.
              </p>
              {!offline && (
                <div>
                  {starters(user.role).map((q) => (
                    <Button
                      variant="outline"
                      className="h-auto min-h-11 py-2 text-left whitespace-normal"
                      key={q}
                      type="button"
                      onClick={() => send(q)}
                    >
                      {q}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}
          {messages.map((m) => (
            <article key={m.id} className={m.mine ? "mine" : ""}>
              <span className="sr-only">{m.mine ? "You" : "Copilot"}</span>
              {m.mine ? <p>{m.text}</p> : <RichText text={m.text} />}
              {!!m.tools.length && (
                <small>Looked up: {m.tools.map(toolLabel).join(", ")}</small>
              )}
            </article>
          ))}
          {ask.isPending && (
            <>
              <article className="mine">
                <p>{ask.variables}</p>
              </article>
              <article className="thinking">
                Looking through your data. This can take up to a minute.
              </article>
            </>
          )}
          <div ref={end} />
        </div>
        <form onSubmit={submit}>
          {ask.error && <Problem error={ask.error} />}
          {offline && (
            <output className="notice">
              {missing
                ? "This server doesn’t include the copilot yet."
                : "The copilot isn’t connected to an AI model yet. Ask your administrator to set one up."}
            </output>
          )}
          <div className="composer">
            <Textarea
              className="max-h-40 min-h-10 border-0 py-2 shadow-none focus-visible:ring-0"
              ref={input}
              aria-label="Your question"
              placeholder="Ask a question…"
              rows={1}
              maxLength={2000}
              value={draft}
              disabled={!!offline}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKey}
            />
            <Button
              size="icon"
              type="submit"
              aria-label="Send"
              disabled={!!offline || ask.isPending || !draft.trim()}
            >
              <SendHorizontal />
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

import { useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  CircleAlert,
  CircleCheck,
  History,
  LoaderCircle,
  Maximize2,
  Plus,
  SendHorizontal,
  Square,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiError, api, stream } from "@/lib/apiClient";
import {
  allowed,
  buying,
  handling,
  internal,
  money,
  num,
  type Role,
  type Row,
  row,
  rows,
  sales,
  str,
  title,
  uuid,
} from "@/lib/domain";
import { type Action, editor } from "@/lib/forms";
import { t } from "@/lib/i18n";
import { FormDialog } from "./forms";
import { RichText } from "./richText";
import { Badge, Loading, Problem, useData, useWorkspace } from "./shared";
import { Button, buttonVariants } from "./ui/button";
import { DialogTitle } from "./ui/dialog";
import { Sheet, SheetContent } from "./ui/sheet";
import { Skeleton } from "./ui/skeleton";
import { Textarea } from "./ui/textarea";

const SeriesChart = dynamic(() => import("./charts"), {
  ssr: false,
  loading: () => <Skeleton className="h-[200px]" />,
});
const toolNames: Record<string, string> = {
  get_restock_candidates: "Checked which products are running low",
  compare_suppliers: "Compared suppliers",
  create_draft_purchase_orders: "Drafted purchase orders",
  list_warehouses: "Looked up warehouses",
  search_products: "Searched products",
  get_stock_levels: "Checked stock levels",
  get_expiring_batches: "Checked expiry dates",
  get_sales_summary: "Added up sales",
  get_restock_forecast: "Checked the demand forecast",
  get_anomalies: "Checked stock anomalies",
  get_supplier_scores: "Compared suppliers",
  get_open_purchase_orders: "Checked open purchase orders",
  get_sales_orders: "Looked up sales orders",
  get_shipments: "Looked up shipments",
  get_invoices: "Looked up invoices",
  get_my_tasks: "Checked your task list",
  suggest_purchase_order: "Worked out an order",
};
export const toolLabel = (tool: string) => t(toolNames[tool] || title(tool));

function starters(role: Role) {
  if (buying.includes(role))
    return [
      "Which products are low on stock?",
      "Draft an order for the most urgent product",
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
      ? t("Which invoices are overdue?")
      : t("What needs my attention today?"),
  ];
}

/* ------------------------------------------------------- Parts of an answer */

/** Fills the order form with what the copilot worked out. Nothing is saved. */
function draftAction(block: Row, action?: Action): Action | undefined {
  return (
    action && {
      ...action,
      name: "Create draft order",
      initial: {
        warehouseId: str(block, "warehouseId"),
        supplierId: str(block, "supplierId"),
      },
      source: rows(block.items).map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
    }
  );
}
function Block({ block }: { block: Row }) {
  const { user } = useWorkspace();
  const [action, setAction] = useState<Action>();
  const name = t(str(block, "title"));
  if (block.type === "chart") {
    const points = rows(block.points).map((p) => ({
      label: str(p, "label"),
      value: num(p, "value"),
    }));
    if (!points.length) return null;
    return (
      <section className="answerCard">
        <h3>{name}</h3>
        <SeriesChart
          points={points}
          name={name}
          unit={str(block, "unit")}
          kind={block.kind === "line" ? "line" : "bar"}
        />
      </section>
    );
  }
  if (block.type === "draft-order") {
    const base = editor("purchase-orders", user, str(block, "warehouseId"));
    return (
      <section className="answerCard">
        <div className="answerHead">
          <h3>{str(block, "supplierName")}</h3>
          <strong>{money(block.total)}</strong>
        </div>
        <small>
          {t("Deliver to {place}", { place: str(block, "warehouseName") })}
        </small>
        <ul className="answerRows">
          {rows(block.items).map((i) => (
            <li key={str(i, "productId")}>
              <span>{str(i, "productName")}</span>
              <span className="tabular-nums">
                {num(i, "quantity").toLocaleString()} × {money(i.unitPrice)}
              </span>
            </li>
          ))}
        </ul>
        {base && (
          <Button
            type="button"
            onClick={() => setAction(draftAction(block, base))}
          >
            <Plus />
            {t("Open draft order")}
          </Button>
        )}
        {action && (
          <FormDialog action={action} close={() => setAction(undefined)} />
        )}
      </section>
    );
  }
  if (block.type !== "records") return null;
  const kind = str(block, "kind"),
    list = rows(block.rows),
    open = allowed(kind, user.role);
  if (!list.length) return null;
  return (
    <section className="answerCard">
      <h3>{name}</h3>
      <ul className="answerRows">
        {list.map((r) => {
          const content = (
            <>
              <span>
                <b>{str(r, "title")}</b>
                {str(r, "detail") && <small>{str(r, "detail")}</small>}
              </span>
              {str(r, "status") && <Badge value={r.status} />}
            </>
          );
          return (
            <li key={str(r, "id")}>
              {open && uuid.test(str(r, "id")) ? (
                <Link href={`/${kind}/${r.id}`}>{content}</Link>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ul>
      {open && num(block, "total") > list.length && (
        <Link className="textLink" href={`/${kind}`}>
          {t("See all {n}", { n: num(block, "total") })}
        </Link>
      )}
    </section>
  );
}
type Step = { tool: string; state: "running" | "done" | "failed" };
function Steps({ steps }: { steps: Step[] }) {
  return (
    <ul className="answerSteps">
      {steps.map((s, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: steps are only added
        <li key={i} data-state={s.state}>
          {s.state === "running" ? (
            <LoaderCircle className="animate-spin" />
          ) : s.state === "failed" ? (
            <CircleAlert />
          ) : (
            <CircleCheck />
          )}
          {toolLabel(s.tool)}
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------- Asking */

type Live = { question: string; text: string; steps: Step[]; blocks: Row[] };
/** One conversation: its saved messages and the answer being written. */
function useChat(id: string, opened: (conversation: string) => void) {
  const { user } = useWorkspace();
  const client = useQueryClient();
  const [live, setLive] = useState<Live>(),
    [error, setError] = useState<Error>(),
    [draft, setDraft] = useState("");
  const abort = useRef<AbortController>(undefined);
  const status = useData<Row>("/ai/status");
  const past = useData("/ai/copilot/conversations", { limit: 30 });
  const thread = useData<Row>(`/ai/copilot/conversations/${id}`, {}, !!id);
  useEffect(() => () => abort.current?.abort(), []);
  const missing =
    status.error instanceof ApiError && status.error.status === 404;
  const offline = missing || (status.data && !status.data.data.configured);
  async function send(message: string) {
    const question = message.trim();
    if (!question || live || offline) return;
    setDraft("");
    setError(undefined);
    let now: Live = { question, text: "", steps: [], blocks: [] };
    const show = (next: Partial<Live>) => {
      now = { ...now, ...next };
      setLive(now);
    };
    show({});
    const controller = new AbortController();
    abort.current = controller;
    let conversation = "";
    try {
      await stream(
        "/ai/copilot/chat/stream",
        {
          body: { message: question, ...(id ? { conversationId: id } : {}) },
          signal: controller.signal,
          timeout: 240000,
        },
        ({ event, data }) => {
          if (event === "token") show({ text: now.text + str(data, "text") });
          else if (event === "tool-start")
            // Words before a lookup are the model thinking, not the answer.
            show({
              text: "",
              steps: [
                ...now.steps,
                { tool: str(data, "tool"), state: "running" },
              ],
            });
          else if (event === "tool-end") {
            const at = now.steps.findIndex(
              (s) => s.state === "running" && s.tool === data.tool,
            );
            show({
              steps: now.steps.map((s, i) =>
                i === at ? { ...s, state: data.ok ? "done" : "failed" } : s,
              ),
              blocks: data.block
                ? [...now.blocks, row(data.block)]
                : now.blocks,
            });
          } else if (event === "done")
            conversation = str(data, "conversationId");
          else if (event === "error")
            throw new ApiError(502, str(data, "message"));
        },
      );
      if (!conversation)
        throw new ApiError(
          0,
          "The connection dropped before the answer finished.",
        );
      await client.invalidateQueries({
        queryKey: ["data"],
        predicate: (q) =>
          String(q.queryKey[3]).startsWith("/ai/copilot/conversations"),
      });
      if (!id) {
        // Load the saved messages first, so the answer never leaves the screen.
        const path = `/ai/copilot/conversations/${conversation}`;
        await client.prefetchQuery({
          queryKey: ["data", user.id, user.role, path, {}],
          queryFn: () => api<Row>(path),
        });
        opened(conversation);
        return;
      }
      setLive(undefined);
    } catch (e) {
      if (!controller.signal.aborted) setError(e as Error);
      // Put the question back so it can be sent again.
      setDraft((text) => text || question);
      setLive(undefined);
    }
  }
  return {
    live,
    error,
    draft,
    setDraft,
    missing,
    offline: !!offline,
    past,
    thread,
    send,
    stop: () => abort.current?.abort(),
    reset() {
      abort.current?.abort();
      setError(undefined);
    },
  };
}
type Chat = ReturnType<typeof useChat>;
function Messages({ chat, id }: { chat: Chat; id: string }) {
  const { user } = useWorkspace();
  const { thread, live } = chat;
  const box = useRef<HTMLDivElement>(null),
    follow = useRef(true);
  const messages = rows(thread.data?.data.messages);
  const size =
    messages.length + (live ? live.text.length + live.steps.length + 1 : 0);
  useEffect(() => {
    // Keep up with the answer unless the reader has scrolled back.
    if (size && follow.current && box.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [size]);
  return (
    <div
      className="messages"
      ref={box}
      onScroll={(e) => {
        const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
        follow.current = scrollHeight - scrollTop - clientHeight < 90;
      }}
    >
      {thread.error && (
        <Problem error={thread.error} retry={() => thread.refetch()} />
      )}
      {id && thread.isLoading && <Loading />}
      {!id && !live && (
        <div className="welcome">
          <h2>{t("Ask about stock, orders or suppliers")}</h2>
          <p>
            {t(
              "Answers come from your live StockFlow data, in English or Bangla. The copilot looks things up and prepares drafts. Nothing changes until you save it yourself.",
            )}
          </p>
          {!chat.offline && (
            <div>
              {starters(user.role).map((q) => (
                <Button
                  variant="outline"
                  className="h-auto min-h-11 py-2 text-left whitespace-normal"
                  key={q}
                  type="button"
                  onClick={() => chat.send(t(q))}
                >
                  {t(q)}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      {messages.map((m) => {
        const tools = rows(m.toolsUsed);
        return m.role === "USER" ? (
          <article key={str(m, "id")} className="mine">
            <span className="sr-only">{t("You")}</span>
            <p>{str(m, "content")}</p>
          </article>
        ) : (
          <article key={str(m, "id")}>
            <span className="sr-only">{t("Copilot")}</span>
            <RichText text={str(m, "content")} />
            {tools
              .filter((tool) => tool.block)
              .map((tool, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a saved message doesn't change
                <Block key={i} block={row(tool.block)} />
              ))}
            {!!tools.length && (
              <small>
                {[...new Set(tools.map((x) => toolLabel(str(x, "tool"))))].join(
                  " · ",
                )}
              </small>
            )}
          </article>
        );
      })}
      {live && (
        <>
          <article className="mine">
            <p>{live.question}</p>
          </article>
          <article aria-busy="true">
            {!!live.steps.length && <Steps steps={live.steps} />}
            {live.text ? (
              <RichText text={live.text} />
            ) : (
              !live.steps.some((s) => s.state === "running") && (
                <p className="thinking">{t("Thinking…")}</p>
              )
            )}
            {!!live.text &&
              live.blocks.map((block, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: blocks are only added
                <Block key={i} block={block} />
              ))}
          </article>
        </>
      )}
      <output className="sr-only">
        {live?.steps.length
          ? toolLabel(live.steps[live.steps.length - 1].tool)
          : live
            ? t("Thinking…")
            : ""}
      </output>
    </div>
  );
}
function Composer({ chat }: { chat: Chat }) {
  const { draft, setDraft, live, offline, error, missing } = chat;
  function submit(e: FormEvent) {
    e.preventDefault();
    void chat.send(draft);
  }
  function onKey(e: KeyboardEvent) {
    // Enter confirms a word in Bangla and other input methods; don't send then.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void chat.send(draft);
    }
  }
  return (
    <form onSubmit={submit}>
      {error && <Problem error={error} />}
      {offline && (
        <output className="notice">
          {missing
            ? t("This server doesn’t include the copilot yet.")
            : t(
                "The copilot isn’t connected to an AI model yet. Ask your administrator to set one up.",
              )}
        </output>
      )}
      <div className="composer">
        <Textarea
          className="max-h-40 min-h-10 border-0 py-2 shadow-none focus-visible:ring-0"
          data-field="question"
          aria-label={t("Your question")}
          placeholder={t("Ask a question…")}
          rows={1}
          maxLength={2000}
          value={draft}
          disabled={offline}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
        />
        {live ? (
          <Button
            key="stop"
            size="icon"
            variant="outline"
            type="button"
            aria-label={t("Stop")}
            onClick={chat.stop}
          >
            <Square />
          </Button>
        ) : (
          <Button
            key="send"
            size="icon"
            type="submit"
            aria-label={t("Send")}
            disabled={offline || !draft.trim()}
          >
            <SendHorizontal />
          </Button>
        )}
      </div>
    </form>
  );
}
export function Copilot({ id }: { id: string }) {
  const router = useRouter();
  const [history, setHistory] = useState(false);
  const chat = useChat(id, (conversation) =>
    router.replace(`/copilot/${conversation}`),
  );
  const { past } = chat;
  return (
    <div className="copilot">
      <aside className={history ? "open" : ""} aria-label={t("Conversations")}>
        <Link
          href="/copilot"
          className={buttonVariants({ variant: "outline" })}
          onClick={() => {
            chat.reset();
            setHistory(false);
          }}
        >
          <Plus />
          {t("New conversation")}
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
                <small>{t("Your conversations will appear here.")}</small>
              </li>
            )}
          </ul>
        )}
      </aside>
      <section className="panel chat">
        <div className="panelHead">
          <h1>{t("Ops Copilot")}</h1>
          <Button
            variant="outline"
            className="historyToggle"
            type="button"
            aria-expanded={history}
            onClick={() => setHistory(!history)}
          >
            <History />
            {t("History")}
          </Button>
        </div>
        <Messages chat={chat} id={id} />
        <Composer chat={chat} />
      </section>
    </div>
  );
}
/** The copilot beside whatever page is open. */
export function CopilotPanel() {
  const { user } = useWorkspace();
  const [open, setOpen] = useState(false),
    [id, setId] = useState("");
  const path = usePathname();
  const [from, setFrom] = useState(path);
  if (from !== path) {
    // Following a record from an answer shows that record.
    setFrom(path);
    setOpen(false);
  }
  if (!internal.includes(user.role)) return null;
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        type="button"
        aria-label={t("Ask the copilot")}
        title={t("Ask the copilot")}
        onClick={() => setOpen(true)}
      >
        <Bot />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="chat gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[460px]"
        >
          <PanelChat
            id={id}
            setId={setId}
            key={id ? "thread" : "new"}
            close={() => setOpen(false)}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
function PanelChat({
  id,
  setId,
  close,
}: {
  id: string;
  setId: (id: string) => void;
  close: () => void;
}) {
  const chat = useChat(id, setId);
  return (
    <>
      <div className="panelHead">
        <DialogTitle>{t("Ops Copilot")}</DialogTitle>
        <div className="flex">
          {id && (
            <Button
              variant="ghost"
              size="icon"
              type="button"
              aria-label={t("New conversation")}
              onClick={() => setId("")}
            >
              <Plus />
            </Button>
          )}
          <Link
            href={id ? `/copilot/${id}` : "/copilot"}
            className={buttonVariants({ variant: "ghost", size: "icon" })}
            aria-label={t("Open full page")}
          >
            <Maximize2 />
          </Link>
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
      </div>
      <Messages chat={chat} id={id} />
      <Composer chat={chat} />
    </>
  );
}

import { allowed, money, num, type Role, type Row, str } from "./domain";
import { count, t } from "./i18n";

export type Job = {
  key: string;
  /** 1 blocks someone or is late, 2 is today's work, 3 can wait. */
  priority: number;
  title: string;
  detail: string;
  action: string;
  href: string;
};
const day = 86400000;
function timing(task: Row, now: number) {
  const due = Date.parse(str(task, "due")),
    since = Date.parse(str(task, "since"));
  if (due) {
    const days = Math.floor(due / day) - Math.floor(now / day);
    if (days < 0) return count(-days, "{n} day late", "{n} days late");
    if (days === 0) return t("Due today");
    if (days < 8) return count(days, "Due tomorrow", "Due in {n} days");
  }
  const waited = Math.floor((now - since) / day);
  return waited > 0 ? count(waited, "Waiting {n} day", "Waiting {n} days") : "";
}
/** Title, detail and button for each kind of task the API reports. */
const wording: Record<
  string,
  [title: string, action: string, page: string, named: string]
> = {
  "pick-order": [
    "Pick {ref}",
    "Start picking",
    "sales-orders",
    "Pick {ref} for {party}",
  ],
  "dispatch-order": [
    "Dispatch {ref}",
    "Assign a driver",
    "sales-orders",
    "Dispatch {ref} to {party}",
  ],
  "confirm-order": [
    "Confirm {ref}",
    "Review order",
    "sales-orders",
    "Confirm {ref} from {party}",
  ],
  "approve-purchase": [
    "Approve {ref}",
    "Review order",
    "purchase-orders",
    "Approve {ref} to {party}",
  ],
  "send-purchase": [
    "Send {ref}",
    "Open order",
    "purchase-orders",
    "Send {ref} to {party}",
  ],
  "chase-purchase": [
    "{ref} is late",
    "Open order",
    "purchase-orders",
    "{ref} from {party} is late",
  ],
  "receive-purchase": [
    "Receive {ref}",
    "Receive goods",
    "purchase-orders",
    "Receive {ref} from {party}",
  ],
  "confirm-delivery-date": [
    "Confirm a delivery date for {ref}",
    "Set date",
    "purchase-orders",
    "Confirm a delivery date for {ref}",
  ],
  "review-receipt": [
    "Check the problem on {ref}",
    "Review receipt",
    "grns",
    "Check the problem on {ref} from {party}",
  ],
  "approve-transfer": [
    "Approve transfer {ref}",
    "Review transfer",
    "transfers",
    "Approve transfer {ref} to {party}",
  ],
  "dispatch-transfer": [
    "Send transfer {ref}",
    "Open transfer",
    "transfers",
    "Send transfer {ref} to {party}",
  ],
  "receive-transfer": [
    "Receive transfer {ref}",
    "Receive goods",
    "transfers",
    "Receive transfer {ref} from {place}",
  ],
  deliver: [
    "Deliver {ref}",
    "Open delivery",
    "shipments",
    "Deliver {ref} to {party}",
  ],
  "resolve-failed-delivery": [
    "{ref} wasn’t delivered",
    "Decide what’s next",
    "shipments",
    "{ref} wasn’t delivered to {party}",
  ],
  "review-anomaly": ["{ref}", "Look into it", "anomalies", "{ref}"],
  refund: [
    "Refund {ref}",
    "Open invoice",
    "invoices",
    "Refund {party} for {ref}",
  ],
  "collect-payment": [
    "Collect payment for {ref}",
    "Open invoice",
    "invoices",
    "Collect payment for {ref} from {party}",
  ],
  "pay-invoice": ["Pay invoice {ref}", "Pay", "invoices", "Pay invoice {ref}"],
};
export function describe(
  task: Row,
  role: Role,
  now = Date.now(),
): Job | undefined {
  const kind = str(task, "kind"),
    id = str(task, "id"),
    n = num(task, "count");
  const base = { key: kind + id, priority: num(task, "priority") || 3 };
  if (kind === "restock")
    return {
      ...base,
      title: count(
        n,
        "{n} product is running low",
        "{n} products are running low",
      ),
      detail: t("Stock is at or below the reorder level."),
      action: t("See what to order"),
      href: allowed("restock", role) ? "/restock" : "/inventory",
    };
  if (kind === "expiring-stock")
    return {
      ...base,
      title: count(
        n,
        "{n} batch expires this week",
        "{n} batches expire this week",
      ),
      detail: t("Includes stock that has already expired."),
      action: t("See batches"),
      href: allowed("reports", role) ? "/reports/expiry" : "/inventory",
    };
  const words = wording[kind];
  // A newer API can report work this version can't describe yet.
  if (!words || !id || !allowed(words[2], role)) return;
  const party = str(task, "party"),
    place = str(task, "place");
  const values = { ref: str(task, "reference"), party, place };
  const named = words[3].includes("{place}") ? place : party;
  const done = num(task, "done");
  return {
    ...base,
    title: t(words[named ? 3 : 0], values),
    detail: [
      kind === "pick-order" && n
        ? t("{done} of {n} units picked", { done, n })
        : n > 0
          ? count(n, "{n} unit", "{n} units")
          : "",
      task.amount != null ? money(task.amount) : "",
      timing(task, now),
    ]
      .filter(Boolean)
      .join(" · "),
    action: t(words[1]),
    href: `/${words[2]}/${id}${kind === "pick-order" ? "?pick=1" : ""}`,
  };
}

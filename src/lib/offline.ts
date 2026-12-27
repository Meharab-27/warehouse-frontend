import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { ApiError, api, type Method, type Reply } from "./apiClient";
import { clear, read, readAll, remove, write } from "./device";
import {
  at,
  driver,
  manager,
  num,
  type Role,
  type Row,
  row,
  rows,
  staff,
  str,
  type User,
} from "./domain";
import { t } from "./i18n";

/** People who work where the signal drops. Others get no copies on the device. */
export const fieldRoles: Role[] = [staff, driver, manager];
export const unreachable = (e: unknown) =>
  e instanceof ApiError && e.status === 0;

/* ------------------------------------------------- Copies of viewed records */

type Copy = { at: number; data: unknown };
const week = 7 * 86400000;
/** Loads a query and keeps a copy to show when the API can't be reached. */
export async function withCopy<T>(
  client: QueryClient,
  key: QueryKey,
  role: Role,
  load: () => Promise<T>,
): Promise<T> {
  const id = JSON.stringify(key);
  try {
    const data = await load();
    if (fieldRoles.includes(role))
      void write("copies", id, { at: Date.now(), data }).catch(() => {});
    return data;
  } catch (e) {
    if (!unreachable(e)) throw e;
    const shown = client.getQueryData<T>(key);
    if (shown !== undefined) return shown;
    const copy = fieldRoles.includes(role)
      ? await read<Copy>("copies", id).catch(() => undefined)
      : undefined;
    if (!copy || Date.now() - copy.at > week) throw e;
    return copy.data as T;
  }
}
/** The person who last used this device, for opening the app with no signal. */
export async function withSessionCopy(load: () => Promise<User>) {
  try {
    const user = await load();
    if (fieldRoles.includes(user.role))
      void write("copies", "session", { at: Date.now(), data: user }).catch(
        () => {},
      );
    return user;
  } catch (e) {
    if (!unreachable(e)) throw e;
    const copy = await read<Copy>("copies", "session").catch(() => undefined);
    if (!copy || Date.now() - copy.at > week) throw e;
    return copy.data as User;
  }
}
export const forgetCopies = () => clear("copies").catch(() => {});

/* ---------------------------------------------------------- Unsent changes */

export type Unsent = {
  /** Also the idempotency key, so a change sent twice is counted once. */
  id: string;
  userId: string;
  at: number;
  name: string;
  path: string;
  method: Method;
  body?: Row;
  form?: [string, string | Blob][];
  error?: string;
};
const nothing: Unsent[] = [];
let entries: Unsent[] = nothing;
let sending: Promise<void> | undefined;
const listeners = new Set<() => void>();
function change(next: Unsent[]) {
  entries = next.length ? next : nothing;
  for (const listener of listeners) listener();
}
export const outbox = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  list: () => entries,
  none: () => nothing,
};
export async function openOutbox(userId: string) {
  const all = await readAll<Unsent>("outbox").catch(() => []);
  const known = new Set(entries.map((e) => e.id));
  change(
    [...entries, ...all.filter((e) => !known.has(e.id))]
      .filter((e) => e.userId === userId)
      .sort((a, b) => a.at - b.at),
  );
}
export const canQueue = (path: string) =>
  /^\/sales-orders\/[^/]+\/pick-scan$|^\/shipments\/[^/]+\/(status|proof)$/.test(
    path,
  );
export async function discardUnsent(id: string) {
  await remove("outbox", id);
  change(entries.filter((e) => e.id !== id));
}
async function queue(entry: Unsent) {
  // Storage comes first. If the device refuses, the person must hear about it.
  await write("outbox", entry.id, entry);
  change([...entries, entry]);
}
const recordOf = (path: string) => path.split("/").slice(0, 3).join("/");
/** Sends waiting changes in order. Stops when the API can't be reached. */
export function sendUnsent(client: QueryClient, retry = false) {
  sending ??= (async () => {
    const stuck = new Set<string>();
    let sent = false;
    for (const entry of [...entries]) {
      const record = recordOf(entry.path);
      // Later steps of a record need the earlier ones first.
      if (stuck.has(record) || (entry.error && !retry)) {
        stuck.add(record);
        continue;
      }
      let body: Row | FormData | undefined = entry.body;
      if (entry.form) {
        body = new FormData();
        for (const [key, value] of entry.form) body.append(key, value);
      }
      try {
        await api(entry.path, { method: entry.method, body });
        await discardUnsent(entry.id);
        sent = true;
      } catch (e) {
        const refused =
          e instanceof ApiError &&
          e.status >= 400 &&
          e.status < 500 &&
          ![401, 408, 429].includes(e.status);
        if (!refused) break;
        stuck.add(record);
        const failed = { ...entry, error: (e as Error).message };
        await write("outbox", entry.id, failed).catch(() => {});
        change(entries.map((x) => (x.id === entry.id ? failed : x)));
      }
    }
    if (sent) await client.invalidateQueries({ queryKey: ["data"] });
  })().finally(() => {
    sending = undefined;
  });
  return sending;
}

/** What a waiting change does to the copy of its record on this device. */
export function applyUnsent(path: string, body: Row, record: Row): Row {
  if (path.endsWith("/status")) return { ...record, status: body.status };
  if (path.endsWith("/proof"))
    return {
      ...record,
      status: "DELIVERED",
      receivedByName: body.receivedByName || null,
    };
  if (!path.endsWith("/pick-scan")) return record;
  let done = false;
  const items = rows(record.items).map((item) => {
    const match = body.productId
      ? item.productId === body.productId
      : str(item, "product.barcode") === body.barcode;
    if (done || !match) return item;
    done = true;
    const picked = Math.min(
      num(item, "quantity"),
      num(item, "pickedQuantity") + (num(body, "quantity") || 1),
    );
    return {
      ...item,
      pickedQuantity: picked,
      ...("remainingToPick" in item
        ? { remainingToPick: num(item, "quantity") - picked }
        : {}),
    };
  });
  return {
    ...record,
    items,
    ...(done && record.status === "CONFIRMED" ? { status: "PICKING" } : {}),
  };
}
/** Shows a change on this device before the API has confirmed it. */
export function showChange(
  client: QueryClient,
  path: string,
  body: Row,
  role: Role,
) {
  const record = recordOf(path),
    id = record.split("/")[2],
    list = `/${record.split("/")[1]}`;
  for (const query of client.getQueryCache().findAll({ queryKey: ["data"] })) {
    const where = String(query.queryKey[3]);
    const reply = query.state.data as Reply<Row | Row[]> | undefined;
    if (!reply?.data || (where !== list && !where.startsWith(record))) continue;
    const next = {
      ...reply,
      data: Array.isArray(reply.data)
        ? reply.data.map((r) => (r.id === id ? applyUnsent(path, body, r) : r))
        : applyUnsent(path, body, row(reply.data)),
    };
    client.setQueryData(query.queryKey, next);
    if (fieldRoles.includes(role))
      void write("copies", JSON.stringify(query.queryKey), {
        at: Date.now(),
        data: next,
      }).catch(() => {});
  }
}
/** Sends a change now, or keeps it on the device until there is a connection. */
export async function sendOrQueue(
  client: QueryClient,
  user: User,
  change: {
    name: string;
    path: string;
    method: Method;
    body: Row | FormData;
    id: string;
    /** The screen already shows it, so don't apply it twice. */
    shown?: boolean;
  },
): Promise<Reply<unknown> & { queued?: boolean }> {
  const { path, method, body, id, name, shown } = change;
  const waiting = entries.some((e) => recordOf(e.path) === recordOf(path));
  try {
    // A change can't overtake an earlier one that is still waiting.
    if (waiting) throw new ApiError(0, "");
    return await api<unknown>(path, { method, body });
  } catch (e) {
    if (!unreachable(e) || !canQueue(path)) throw e;
    const form = body instanceof FormData ? [...body.entries()] : undefined;
    await queue({
      id,
      userId: user.id,
      at: Date.now(),
      name,
      path,
      method,
      ...(form ? { form } : { body: body as Row }),
    });
    if (!shown)
      showChange(
        client,
        path,
        form
          ? Object.fromEntries(form.filter(([, v]) => typeof v === "string"))
          : (body as Row),
        user.role,
      );
    if (waiting) void sendUnsent(client);
    return {
      success: true,
      queued: true,
      message: t("Saved on this device. It will send when you’re back online."),
      data: null,
    };
  }
}

/* ------------------------------------------------- Getting ready in advance */

/** Loads today's work so it opens without a connection. */
export async function prepareOffline(client: QueryClient, user: User) {
  const load = (path: string, params: Record<string, string | number> = {}) => {
    const queryKey = ["data", user.id, user.role, path, params];
    return client.fetchQuery({
      queryKey,
      staleTime: 120000,
      queryFn: () =>
        withCopy(client, queryKey, user.role, () =>
          api<Row | Row[]>(path, { params }),
        ),
    });
  };
  const list = async (path: string, params: Record<string, string | number>) =>
    rows((await load(path, params)).data);
  try {
    if (user.role === driver) {
      const open = (await list("/shipments", { page: 1, limit: 25 })).filter(
        (r) =>
          !["DELIVERED", "RETURNED", "CANCELLED"].includes(str(r, "status")),
      );
      for (const r of open) await load(`/shipments/${r.id}`);
    } else if (user.role === staff)
      for (const status of ["PICKING", "CONFIRMED"])
        for (const r of await list("/sales-orders", {
          status,
          page: 1,
          limit: 10,
        }))
          if (at(r, "id")) {
            await load(`/sales-orders/${r.id}`);
            await load(`/sales-orders/${r.id}/picking-list`);
          }
  } catch {
    // Pages load their own data. This only makes it available sooner.
  }
}

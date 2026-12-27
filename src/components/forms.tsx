import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ScanBarcode, ShieldCheck, Trash2 } from "lucide-react";
import {
  type FormEvent,
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { ApiError, api, type Params } from "@/lib/apiClient";
import {
  at,
  binSpace,
  customer,
  emailFeedback,
  label,
  money,
  num,
  type Row,
  row,
  rows,
  str,
  title,
  today,
} from "@/lib/domain";
import {
  type Action,
  applyPutawaySuggestion,
  type Field,
  initialLines,
  lineFields,
} from "@/lib/forms";
import { count, t } from "@/lib/i18n";
import { canQueue, sendOrQueue } from "@/lib/offline";
import { FieldError, payload } from "@/lib/validate";
import { Picker } from "./picker";
import { Details, Dialog, Problem, useData, useWorkspace } from "./shared";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input as TextInput } from "./ui/input";
import { NativeSelect } from "./ui/native-select";
import { Textarea } from "./ui/textarea";

export function useOptions(path: string, params: Params = {}, enabled = true) {
  const { user } = useWorkspace();
  return useQuery({
    queryKey: ["data", user.id, user.role, path, "options", params],
    enabled: !!path && enabled,
    queryFn: async ({ signal }) => {
      const data: Row[] = [];
      let page = 1;
      while (true) {
        const result = await api<Row[]>(path, {
          params: { ...params, page, limit: 100 },
          signal,
        });
        data.push(...result.data);
        if (
          !result.meta ||
          page >= result.meta.totalPages ||
          !result.data.length
        )
          break;
        page++;
      }
      return data;
    },
  });
}
const putawayReasons: Record<string, string> = {
  SAME_PRODUCT_BATCH: "Same product and batch",
  SAME_PRODUCT: "Same product",
  EMPTY_BIN: "Empty bin",
  ANY_BIN: "Other bin with space",
};
function optionLabel(r: Row, f: Field) {
  if (f.valueKey === "batchId")
    return `${str(r, "batch.batchNumber")} · ${str(r, "product.name")}`;
  if (f.valueKey === "locationId") return str(r, "location.code");
  if (r.type === "BIN") return `${r.code} · ${binSpace(r)}`;
  if (r.sku) return `${r.name} · ${r.sku}`;
  return [label(r), r.code && r.name ? r.code : r.vehicleNumber]
    .filter(Boolean)
    .join(" · ");
}
type InputProps = {
  field: Field;
  value: unknown;
  change: (value: unknown, record?: Row) => void;
  filter?: boolean;
  invalid?: string;
};
export function Input({
  field: f,
  value,
  change,
  filter,
  invalid,
}: InputProps) {
  const options = useOptions(f.path || "", f.params, !f.disabled);
  const text = String(value ?? "");
  const name = f.label ? t(f.label) : title(f.key);
  const inputId = useId();
  const hintId = `${inputId}-hint`,
    errorId = `${inputId}-error`;
  const describedBy =
    [f.hint && hintId, invalid && errorId].filter(Boolean).join(" ") ||
    undefined;
  const base = {
    id: inputId,
    required: f.required,
    disabled: f.disabled,
    "aria-invalid": !!invalid || undefined,
    "aria-describedby": describedBy,
    "data-field": f.key,
  };
  const list = f.choices || options.data || [];
  const choices = new Map<string, { name: string; r?: Row }>();
  for (const val of f.options || [])
    choices.set(val, {
      name: val === "true" ? t("Yes") : val === "false" ? t("No") : title(val),
    });
  for (const r of list) {
    const id = str(r, f.valueKey || "id");
    if (id) choices.set(id, { name: optionLabel(r, f), r });
  }
  if (text && f.kind === "select" && !choices.has(text))
    choices.set(text, { name: text });
  const number = f.kind === "number" || f.kind === "money";
  const lines = Array.isArray(value)
    ? value
        .map((x) =>
          typeof x === "string" ? x : Object.values(row(x)).join(", "),
        )
        .join("\n")
    : text;
  if (f.kind === "check")
    return (
      <label className="check">
        <Checkbox
          {...base}
          checked={!!value}
          onCheckedChange={(on) => change(on)}
        />
        {name}
      </label>
    );
  const error = invalid && (
    <small className="fieldError" id={errorId}>
      {t(invalid)}
    </small>
  );
  const problem = options.error && (
    <Problem error={options.error} retry={() => options.refetch()} />
  );
  if (f.kind === "multi") {
    const picked: unknown[] = Array.isArray(value) ? value : [];
    return (
      <fieldset className="wide choices" disabled={f.disabled}>
        <legend>{name}</legend>
        {options.isLoading && <small>{t("Loading…")}</small>}
        {!options.isLoading && !choices.size && (
          <small>{t("None available")}</small>
        )}
        <div>
          {Array.from(choices, ([v, o]) => (
            <label key={v} className="check">
              <Checkbox
                data-field={f.key}
                checked={picked.includes(v)}
                onCheckedChange={(on) =>
                  change(on ? [...picked, v] : picked.filter((x) => x !== v))
                }
              />
              {o.name}
            </label>
          ))}
        </div>
        {f.hint && <small>{t(f.hint)}</small>}
        {error}
        {problem}
      </fieldset>
    );
  }
  const empty = options.isLoading
    ? t("Loading…")
    : filter
      ? t("All")
      : !choices.size
        ? t("No options available")
        : t("Select…");
  return (
    <div
      className={
        ["lines", "area", "file"].includes(f.kind || "")
          ? "field wide"
          : "field"
      }
    >
      <label htmlFor={inputId}>
        {name}
        {f.required && (
          <span className="star" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {f.kind === "select" && f.path && choices.size > 8 ? (
        <Picker
          id={inputId}
          field={f.key}
          choices={Array.from(choices, ([v, o]) => ({
            value: v,
            label: o.name,
          }))}
          value={text}
          change={(v) => change(v, choices.get(v)?.r)}
          disabled={f.disabled}
          invalid={!!invalid}
          describedBy={describedBy}
          placeholder={t(filter ? "All" : "Type to search…")}
        />
      ) : f.kind === "select" ? (
        <NativeSelect
          {...base}
          className="w-full"
          value={text}
          onChange={(e) =>
            change(e.target.value, choices.get(e.target.value)?.r)
          }
        >
          <option value="">{empty}</option>
          {Array.from(choices, ([v, o]) => (
            <option key={v} value={v}>
              {o.name}
            </option>
          ))}
        </NativeSelect>
      ) : f.kind === "area" || f.kind === "lines" ? (
        <Textarea
          {...base}
          value={lines}
          maxLength={f.max}
          rows={3}
          onChange={(e) => change(e.target.value)}
        />
      ) : f.kind === "file" ? (
        <TextInput
          {...base}
          type="file"
          accept="image/*"
          onChange={(e) => change(e.target.files?.[0])}
        />
      ) : (
        <TextInput
          {...base}
          type={
            number
              ? "number"
              : f.kind === "barcode" || f.kind === "uuid"
                ? "text"
                : f.kind || "text"
          }
          value={f.kind === "date" ? text.slice(0, 10) : text}
          inputMode={
            f.kind === "number" ? "numeric" : number ? "decimal" : undefined
          }
          autoComplete={f.kind === "barcode" ? "off" : undefined}
          min={f.future && f.kind === "date" ? today() : f.min}
          max={number ? f.max : undefined}
          maxLength={!number ? f.max : undefined}
          step={f.kind === "money" ? "0.01" : undefined}
          onChange={(e) => change(e.target.value)}
        />
      )}
      {f.hint && <small id={hintId}>{t(f.hint)}</small>}
      {error}
      {problem}
    </div>
  );
}
function Availability({
  warehouse,
  product,
}: {
  warehouse: string;
  product: string;
}) {
  const result = useOptions(
    "/inventory",
    { warehouseId: warehouse, productId: product },
    !!warehouse && !!product,
  );
  if (!warehouse || !product) return null;
  if (result.error)
    return <Problem error={result.error} retry={() => result.refetch()} />;
  return (
    <small>
      {result.data
        ? t("Available here · {n}", {
            n: result.data.reduce((s, r) => s + num(r, "available"), 0),
          })
        : t("Checking stock…")}
    </small>
  );
}
function productPrice(line: Row) {
  return Number(line.unitPrice ?? at(line, "product.salePrice") ?? 0);
}
export function FormDialog({
  action: a,
  close,
}: {
  action: Action;
  close: (success?: boolean) => void;
}) {
  const { user, notify } = useWorkspace(),
    client = useQueryClient();
  const [form, setForm] = useState<Row>(a.initial || {});
  const [lines, setLines] = useState<Row[]>(() =>
    initialLines(a).map((r, i) => ({ ...r, _key: i })),
  );
  const [error, setError] = useState<Error>();
  const [review, setReview] = useState(false);
  const [dirty, setDirty] = useState(false),
    [leaving, setLeaving] = useState(false),
    [scanned, setScanned] = useState<string>();
  const fieldError = error instanceof FieldError ? error : undefined;
  const invalid = (key: string, line?: number) =>
    fieldError?.field === key && fieldError.line === line
      ? fieldError.message
      : undefined;
  // Simple edits save straight away. Orders, stock and money get a second look.
  const checked =
    !a.repeat &&
    !a.checkout &&
    (!!a.lines || /\/(payments|adjustments|refund)$/.test(a.path));
  const errorRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!error) return;
    if (error instanceof FieldError && error.field) {
      const scope =
        error.line === undefined
          ? formRef.current
          : formRef.current?.querySelector(`[data-line="${error.line}"]`);
      const input = scope?.querySelector<HTMLElement>(
        `[data-field="${error.field}"]`,
      );
      if (input) {
        input.focus();
        input.scrollIntoView({ block: "center" });
        return;
      }
    }
    errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  // The same content keeps its key, so sending it again can't count it twice.
  const sent = useRef({ id: "", content: "" });
  const putawayGrnId =
    a.lines === "putaway"
      ? a.path.match(/^\/grns\/([^/]+)\/putaway$/)?.[1] || ""
      : "";
  const purchase = a.lines === "purchase",
    sales = a.lines === "sales",
    transfer = a.lines === "transfer",
    portal = user.role === customer;
  const sameWarehouse =
    transfer &&
    !!form.sourceWarehouseId &&
    (form.destinationWarehouseId === form.sourceWarehouseId ||
      String(form.destinationCode ?? "").trim() ===
        String(form.sourceWarehouseId));
  const supplier = useData<Row>(
    `/suppliers/${form.supplierId}`,
    {},
    purchase && !!form.supplierId,
  );
  const suggestions = useData<Row>(
    putawayGrnId ? `/grns/${putawayGrnId}/putaway-suggestions` : "",
    {},
    !!putawayGrnId,
  );
  const priorOrders = useOptions("/sales-orders", {}, portal && sales);
  const supplierProducts = rows(supplier.data?.data.products);
  const customerWarehouses = new Map<string, Row>();
  for (const l of lines)
    for (const entry of rows(at(l, "product.reorderLevels"))) {
      const w = row(entry.warehouse);
      if (w.id) customerWarehouses.set(String(w.id), w);
    }
  for (const order of priorOrders.data || []) {
    const w = row(order.warehouse);
    if (w.id && order.customerId === user.customer?.id)
      customerWarehouses.set(String(w.id), w);
  }
  const fields =
    a.fields?.({
      ...form,
      _warehouses: Array.from(customerWarehouses.values()),
    }) || [];
  const touch = () => {
    setDirty(true);
    setLeaving(false);
    if (fieldError) setError(undefined);
  };
  const leave = () => {
    if (dirty && !leaving) setLeaving(true);
    else close();
  };
  const change = (k: string, v: unknown, selected?: Row) => {
    touch();
    const next = { ...form, [k]: v };
    if (k === "sourceWarehouseId")
      setLines(
        lines.map((l) => ({ ...l, batchId: "", batchAvailable: undefined })),
      );
    if (k === "destinationWarehouseId" && v) next.destinationCode = "";
    if (k === "destinationCode" && String(v ?? "").trim())
      next.destinationWarehouseId = "";
    if (k === "warehouseId") {
      next.locationId = "";
      next.warehouseCode = "";
    }
    if (k === "type") next.parentId = "";
    if (k === "productId") {
      next.product = selected;
      next.batchId = "";
    }
    if (k === "role" && ["SUPPLIER", "CUSTOMER"].includes(String(v)))
      next.warehouseIds = [];
    if (k === "supplierId")
      setLines(lines.map((l) => ({ ...l, unitPrice: "" })));
    setForm(next);
  };
  const save = useMutation({
    mutationFn: async (body: Row | FormData) => {
      const content = JSON.stringify(
        body instanceof FormData
          ? [...body].map(([k, v]) => [
              k,
              typeof v === "string" ? v : [v.name, v.size, v.lastModified],
            ])
          : body,
      );
      if (sent.current.content !== content)
        sent.current = { id: crypto.randomUUID(), content };
      const { id } = sent.current;
      if (
        /\/(payments|dispatch|proof|reschedule|return|refund|pick-scan)$|^\/shipments\/[^/]+\/status$/.test(
          a.path,
        ) &&
        !a.path.startsWith("/transfers/")
      ) {
        if (body instanceof FormData) body.set("idempotencyKey", id);
        else body.idempotencyKey = id;
      }
      if (canQueue(a.path))
        return sendOrQueue(client, user, {
          id,
          name: t(a.name),
          path: a.path,
          method: a.method,
          body,
        });
      return api<unknown>(a.path, {
        method: a.method,
        body: a.method === "DELETE" ? undefined : body,
      });
    },
    onSuccess: async (res) => {
      const queued = "queued" in res && !!res.queued;
      const feedback = queued
        ? { message: res.message, tone: "warning" as const }
        : a.success
          ? { message: a.success(row(res.data)), tone: "success" as const }
          : emailFeedback(a.path, a.method, res.data, res.message);
      const checkout = str(row(res.data), "stripeCheckoutUrl");
      if (a.checkout && /^https:\/\//.test(checkout)) {
        window.location.assign(checkout);
        return;
      }
      if (!queued) await client.invalidateQueries({ queryKey: ["data"] });
      if (a.path.startsWith("/users/") || a.path === "/company")
        await client.invalidateQueries({ queryKey: ["session"] });
      if (a.repeat) {
        // Stay open and ready for the next scan.
        setScanned(feedback.message);
        sent.current = { id: "", content: "" };
        setForm({ ...a.initial });
        setDirty(false);
        return;
      }
      notify(feedback.message, feedback.tone);
      close(true);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) {
        void client.invalidateQueries({ queryKey: ["data"] });
        setError(
          new Error(`${e.message} Refresh the record before trying again.`),
        );
        setReview(false);
      } else if (e instanceof ApiError && e.status === 403) {
        setError(e);
        setReview(false);
      } else setError(e);
    },
  });
  // Inputs can't take focus until the save has finished and unlocked them.
  const ready = !!scanned && !save.isPending;
  useEffect(() => {
    if (ready)
      formRef.current
        ?.querySelector<HTMLElement>('[data-field="barcode"]')
        ?.focus();
  }, [ready]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (save.isPending) return;
    setError(undefined);
    setScanned(undefined);
    setLeaving(false);
    try {
      const body = payload(a, form, lines);
      if (!review && checked) {
        setReview(true);
        return;
      }
      save.mutate(body);
    } catch (e) {
      setError(e as Error);
    }
  };
  const mutable =
    !!a.lines &&
    ["sales", "purchase", "supplier", "transfer", "levels"].includes(a.lines);
  const totalUnits = lines.reduce((n, l) => n + num(l, "quantity"), 0);
  const totals = lines.reduce(
    (acc, l) => acc + num(l, "quantity") * productPrice(l),
    0,
  );
  const suggestionItems = rows(suggestions.data?.data.items);
  const locked = save.isPending || review;
  const applicableSuggestions = suggestionItems.filter(
    (item) =>
      rows(item.suggestions).length > 0 &&
      lines.some((line) => str(line, "id") === str(item, "grnItemId")),
  );
  const applySuggestions = (items: Row[]) => {
    if (locked || !items.length) return;
    touch();
    setLines((current) =>
      items.reduce((next, item) => applyPutawaySuggestion(next, item), current),
    );
  };
  return (
    <Dialog name={a.name} close={leave} busy={save.isPending}>
      <form ref={formRef} onSubmit={submit} noValidate>
        <div className="formBody">
          {error && !fieldError?.field && (
            <div ref={errorRef}>
              <Problem error={error} />
            </div>
          )}
          {a.note && <p className="note">{t(a.note)}</p>}
          {putawayGrnId && (
            <section className="putawaySuggestions">
              <div className="panelHead">
                <div>
                  <strong>{t("Suggested bins")}</strong>
                  <small>
                    {t(
                      "Ranked by same product and batch, same product, empty bin, then any bin with free space.",
                    )}
                  </small>
                </div>
                {applicableSuggestions.length > 1 && (
                  <Button
                    variant="outline"
                    type="button"
                    disabled={locked}
                    onClick={() => applySuggestions(applicableSuggestions)}
                  >
                    {t("Use suggested bins")}
                  </Button>
                )}
              </div>
              {suggestions.error ? (
                <Problem
                  error={suggestions.error}
                  retry={() => suggestions.refetch()}
                />
              ) : !suggestions.data ? (
                <small>{t("Checking bin capacity…")}</small>
              ) : !suggestionItems.length ? (
                <small>{t("No accepted items are waiting for putaway.")}</small>
              ) : (
                suggestionItems.map((item) => {
                  const grnItemId = str(item, "grnItemId");
                  const choices = rows(item.suggestions);
                  const hasLine = lines.some(
                    (line) => str(line, "id") === grnItemId,
                  );
                  const allocated =
                    num(item, "acceptedQuantity") -
                    num(item, "unallocatedQuantity");
                  return (
                    <article className="suggestion" key={grnItemId}>
                      <div className="lineHeading">
                        <div>
                          <strong>{str(item, "productName")}</strong>
                          <small>
                            {[
                              str(item, "productSku"),
                              str(item, "batchNumber"),
                              t("Accepted {n}", {
                                n: num(item, "acceptedQuantity"),
                              }),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        </div>
                        <Button
                          variant="outline"
                          type="button"
                          disabled={locked || !hasLine || !choices.length}
                          onClick={() => applySuggestions([item])}
                        >
                          {choices.length > 1 ? t("Use split") : t("Use bin")}
                        </Button>
                      </div>
                      {choices.length ? (
                        <ul className="suggestionBins">
                          {choices.map((s) => (
                            <li key={str(s, "locationId")}>
                              <strong>{str(s, "code")}</strong>
                              <span>
                                {putawayReasons[str(s, "reason")] ||
                                  title(str(s, "reason"))}
                              </span>
                              <small>
                                {binSpace(s)} ·{" "}
                                {t("Suggested {n}", {
                                  n: num(s, "suggestedQuantity"),
                                })}
                              </small>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="dangerText">
                          {t("No active bin has free space in this warehouse.")}
                        </p>
                      )}
                      {item.canFulfill === false &&
                        num(item, "unallocatedQuantity") > 0 && (
                          <p className="dangerText" role="alert">
                            {t(
                              "Suggested bins fit {fit} of {total}. Add another bin for the remaining {left}.",
                              {
                                fit: Math.max(0, allocated),
                                total: num(item, "acceptedQuantity"),
                                left: num(item, "unallocatedQuantity"),
                              },
                            )}
                          </p>
                        )}
                    </article>
                  );
                })
              )}
            </section>
          )}
          {priorOrders.error && (
            <Problem
              error={priorOrders.error}
              retry={() => priorOrders.refetch()}
            />
          )}
          {supplier.error && (
            <Problem error={supplier.error} retry={() => supplier.refetch()} />
          )}
          {a.path === "/inventory/adjustments" && form.id !== undefined && (
            <Details
              record={form}
              fields="product.name warehouse.name location.code batch.batchNumber quantityOnHand available"
            />
          )}
          {a.repeat && (
            <p className="inlineRow">
              <ScanBarcode />
              {t(
                "Scan a product barcode or enter it below. This stays open until you’re done.",
              )}
            </p>
          )}
          {scanned && <output className="success">{scanned}</output>}
          <fieldset disabled={save.isPending || review}>
            <div className="fieldGrid">
              {fields.map((f) => (
                <Input
                  key={f.key}
                  field={f}
                  value={form[f.key]}
                  change={(v, r) => change(f.key, v, r)}
                  invalid={invalid(f.key)}
                />
              ))}
            </div>
            {sameWarehouse && (
              <p className="dangerText" role="alert">
                {t("Source and destination warehouses must be different.")}
              </p>
            )}
            {a.lines && (
              <div className="lines">
                {lines.map((line, i) => {
                  const update = (k: string, v: unknown, selected?: Row) => {
                    touch();
                    const next = { ...line, [k]: v };
                    if (k === "productId") {
                      next.product = selected;
                      next.batchId = "";
                      next.batchAvailable = undefined;
                      const match = supplierProducts.find(
                        (p) => p.productId === v && p.isActive,
                      );
                      if (purchase) next.unitPrice = match?.unitPrice ?? "";
                      if (sales) next.unitPrice = selected?.salePrice;
                    }
                    if (k === "batchId") {
                      next.batchAvailable =
                        selected && selected.available !== undefined
                          ? num(selected, "available")
                          : undefined;
                    }
                    if (k === "locationId") next.location = selected;
                    if (
                      a.lines === "grn" &&
                      (k === "damagedQuantity" ||
                        k === "shortQuantity" ||
                        k === "expiryDate") &&
                      (num(next, "damagedQuantity") > 0 ||
                        num(next, "shortQuantity") > 0 ||
                        (next.expiryDate && str(next, "expiryDate") < today()))
                    ) {
                      next.locationId = "";
                      next.location = undefined;
                    }
                    setLines(lines.map((l) => (l === line ? next : l)));
                  };
                  return (
                    <div key={str(line, "_key")} className="line" data-line={i}>
                      <div className="lineHeading">
                        <strong>
                          {mutable
                            ? t("Line {n}", { n: i + 1 })
                            : str(line, "product.name")}
                        </strong>
                        {!mutable && (
                          <small>
                            {a.lines === "grn"
                              ? t("Remaining {n}", {
                                  n: String(line.remaining),
                                })
                              : a.lines === "putaway"
                                ? t("Accepted {n} · Pending {left}", {
                                    n: String(line.acceptedQuantity),
                                    left: String(
                                      line.pendingQuantity ??
                                        line.acceptedQuantity,
                                    ),
                                  })
                                : t("Dispatched {n}", {
                                    n: String(line.quantity),
                                  })}{" "}
                            {str(line, "batch.batchNumber") ||
                              str(line, "batchNumber")}
                          </small>
                        )}
                        {a.lines === "putaway" && (
                          <Button
                            variant="outline"
                            type="button"
                            onClick={() =>
                              setLines([
                                ...lines,
                                {
                                  ...line,
                                  _key: crypto.randomUUID(),
                                  locationId: "",
                                  quantity: "",
                                },
                              ])
                            }
                          >
                            {t("Split")}
                          </Button>
                        )}
                        {((mutable &&
                          !(
                            a.lines === "levels" &&
                            line.warehouseId &&
                            line.id
                          )) ||
                          a.lines === "putaway" ||
                          a.lines === "grn") && (
                          <Button
                            variant="ghost"
                            size="icon"
                            type="button"
                            aria-label={t("Remove line")}
                            onClick={() =>
                              setLines(lines.filter((l) => l !== line))
                            }
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                      <div className="fieldGrid">
                        {lineFields(a, line, form).map((f) => (
                          <Input
                            key={f.key}
                            field={
                              a.lines === "levels" &&
                              line.id &&
                              f.key === "warehouseId"
                                ? {
                                    ...f,
                                    disabled: true,
                                    choices: [row(line.warehouse)],
                                  }
                                : f
                            }
                            value={line[f.key]}
                            change={(v, r) => update(f.key, v, r)}
                            invalid={invalid(f.key, i)}
                          />
                        ))}
                      </div>
                      {sales && !portal && (
                        <Availability
                          warehouse={str(form, "warehouseId")}
                          product={str(line, "productId")}
                        />
                      )}
                      {transfer && typeof line.batchAvailable === "number" && (
                        <small
                          className={
                            num(line, "quantity") > line.batchAvailable
                              ? "dangerText"
                              : ""
                          }
                        >
                          {t("Available in selected batch · {n}", {
                            n: String(line.batchAvailable),
                          })}
                        </small>
                      )}
                      {(sales || purchase) && !!line.productId && (
                        <small>
                          {money(productPrice(line))} × {num(line, "quantity")}{" "}
                          = {money(productPrice(line) * num(line, "quantity"))}
                        </small>
                      )}
                      {line.expiryDate && str(line, "expiryDate") < today() ? (
                        <p className="dangerText">
                          {t("Expired goods will be recorded as damaged.")}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
                {mutable && (
                  <Button
                    variant="outline"
                    type="button"
                    className="w-full border-dashed bg-white/80 text-primary shadow-none hover:border-primary/40 hover:bg-accent"
                    onClick={() =>
                      setLines([
                        ...lines,
                        {
                          _key: crypto.randomUUID(),
                          quantity: 1,
                          isActive: true,
                          safetyStock: 0,
                        },
                      ])
                    }
                  >
                    <Plus />
                    {t("Add line")}
                  </Button>
                )}
                {(purchase || sales) && (
                  <strong className="total">
                    {count(
                      totalUnits,
                      "1 unit · Total {total}",
                      "{n} units · Total {total}",
                      { total: money(totals) },
                    )}
                  </strong>
                )}
              </div>
            )}
          </fieldset>
          {review && (
            <output className="confirm review">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                {t(
                  "Check the details above. Nothing is saved until you confirm.",
                )}
              </span>
            </output>
          )}
          {!fields.length && !a.lines && !a.note && (
            <p className={a.danger ? "confirm confirmDanger" : "confirm"}>
              {a.danger
                ? t("This takes effect immediately.")
                : t("Ready to go?")}
            </p>
          )}
        </div>
        <div className="dialogActions">
          {/* Keys stop React turning the clicked button into the submit one. */}
          {leaving ? (
            <Fragment key="leave">
              <strong role="alert">{t("Discard your changes?")}</strong>
              <Button
                variant="outline"
                type="button"
                onClick={() => setLeaving(false)}
              >
                {t("Keep editing")}
              </Button>
              <Button
                variant="destructive"
                type="button"
                onClick={() => close()}
              >
                {t("Discard")}
              </Button>
            </Fragment>
          ) : (
            <Fragment key="save">
              <Button
                variant="outline"
                type="button"
                disabled={save.isPending}
                onClick={() => (review ? setReview(false) : leave())}
              >
                {review ? t("Back to edit") : a.repeat ? t("Done") : t("Close")}
              </Button>
              <Button
                type="submit"
                disabled={save.isPending}
                variant={a.danger ? "destructive" : "default"}
              >
                {save.isPending
                  ? t(a.checkout ? "Opening Stripe…" : "Saving…")
                  : a.repeat
                    ? t("Record scan")
                    : checked && !review
                      ? t("Review")
                      : a.name.startsWith("Edit ")
                        ? t("Save changes")
                        : t(a.name)}
              </Button>
            </Fragment>
          )}
        </div>
      </form>
    </Dialog>
  );
}

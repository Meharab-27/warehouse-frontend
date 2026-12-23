import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ScanBarcode, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ApiError, api, type Params } from "@/lib/apiClient";
import {
  at,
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
import { type Action, type Field, initialLines, lineFields } from "@/lib/forms";
import { payload } from "@/lib/validate";
import { Details, Dialog, Problem, useData, useWorkspace } from "./shared";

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
function optionLabel(r: Row, f: Field) {
  if (f.valueKey === "batchId")
    return `${str(r, "batch.batchNumber")} · ${str(r, "product.name")}`;
  if (f.valueKey === "locationId") return str(r, "location.code");
  if (r.type === "BIN")
    return `${r.code} · Capacity ${r.capacity ?? "unspecified"}`;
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
};
export function Input({ field: f, value, change, filter }: InputProps) {
  const options = useOptions(f.path || "", f.params, !f.disabled);
  const text = String(value ?? "");
  const name = f.label || title(f.key);
  const inputId = useId();
  const base = {
    id: inputId,
    required: f.required,
    disabled: f.disabled,
    "aria-label": name,
    "data-field": f.key,
  };
  const list = f.choices || options.data || [];
  const choices = new Map<string, { name: string; r?: Row }>();
  for (const val of f.options || [])
    choices.set(val, {
      name: val === "true" ? "Yes" : val === "false" ? "No" : title(val),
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
        <input
          type="checkbox"
          {...base}
          checked={!!value}
          onChange={(e) => change(e.target.checked)}
        />
        {name}
      </label>
    );
  return (
    <div
      className={
        ["lines", "area", "multi", "file"].includes(f.kind || "") ? "wide" : ""
      }
    >
      <label htmlFor={inputId}>
        {name}
        {f.required && <span className="star"> *</span>}
        {f.kind === "select" || f.kind === "multi" ? (
          <select
            {...base}
            multiple={f.kind === "multi"}
            value={
              f.kind === "multi" ? (Array.isArray(value) ? value : []) : text
            }
            onChange={(e) =>
              change(
                f.kind === "multi"
                  ? Array.from(e.target.selectedOptions, (o) => o.value)
                  : e.target.value,
                choices.get(e.target.value)?.r,
              )
            }
          >
            {f.kind !== "multi" && (
              <option value="">
                {options.isLoading
                  ? "Loading…"
                  : filter
                    ? "All"
                    : !choices.size
                      ? "No options available"
                      : "Select…"}
              </option>
            )}
            {Array.from(choices, ([v, o]) => (
              <option key={v} value={v}>
                {o.name}
              </option>
            ))}
          </select>
        ) : f.kind === "area" || f.kind === "lines" ? (
          <textarea
            {...base}
            value={lines}
            maxLength={f.max}
            rows={3}
            onChange={(e) => change(e.target.value)}
          />
        ) : f.kind === "file" ? (
          <input
            {...base}
            type="file"
            accept="image/*"
            onChange={(e) => change(e.target.files?.[0])}
          />
        ) : (
          <input
            {...base}
            type={
              number
                ? "number"
                : f.kind === "barcode" || f.kind === "uuid"
                  ? "text"
                  : f.kind || "text"
            }
            value={f.kind === "date" ? text.slice(0, 10) : text}
            inputMode={number ? "decimal" : undefined}
            min={f.future && f.kind === "date" ? today() : f.min}
            max={number ? f.max : undefined}
            maxLength={!number ? f.max : undefined}
            step={f.kind === "money" ? "0.01" : undefined}
            onChange={(e) => change(e.target.value)}
          />
        )}
      </label>
      {f.hint && <small>{f.hint}</small>}
      {options.error && (
        <Problem error={options.error} retry={() => options.refetch()} />
      )}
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
      Available here ·{" "}
      {result.data
        ? result.data.reduce((s, r) => s + num(r, "available"), 0)
        : "Checking…"}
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
  const errorRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [error]);

  const [key] = useState(() => crypto.randomUUID());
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
  const change = (k: string, v: unknown, selected?: Row) => {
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
      if (
        /\/(payments|dispatch|proof|reschedule|return)$/.test(a.path) &&
        !a.path.startsWith("/transfers/")
      ) {
        if (body instanceof FormData) body.append("idempotencyKey", key);
        else body.idempotencyKey = key;
      }
      const res = await api<unknown>(a.path, {
        method: a.method,
        body: a.method === "DELETE" ? undefined : body,
      });
      return res;
    },
    onSuccess: async (res) => {
      const feedback = emailFeedback(a.path, a.method, res.data, res.message);
      await client.invalidateQueries({ queryKey: ["data"] });
      if (a.path.startsWith("/users/") || a.path === "/company")
        await client.invalidateQueries({ queryKey: ["session"] });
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
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (save.isPending) return;
    setError(undefined);
    try {
      const body = payload(a, form, lines);
      if (!review && !a.repeat && (fields.length || a.lines)) {
        setReview(true);
        return;
      }
      save.mutate(body);
    } catch (e) {
      const err = e as Error;
      setError(err);
      const msg = err.message.toLowerCase();
      const targetKey = msg.includes("source and destination")
        ? "destinationWarehouseId"
        : msg.includes("other destination id")
          ? "destinationCode"
          : msg.includes("destination warehouse")
            ? "destinationWarehouseId"
            : msg.includes("transfer reason")
              ? "notes"
              : msg.includes("reason")
                ? "reason"
                : msg.includes("batch")
                  ? "batchId"
                  : msg.includes("quantity")
                    ? "quantity"
                    : msg.includes("product")
                      ? "productId"
                      : "";
      if (targetKey) {
        const el = formRef.current?.querySelector<HTMLElement>(
          `[data-field="${targetKey}"]`,
        );
        el?.focus({ preventScroll: false });
      }
    }
  };
  const mutable =
    !!a.lines &&
    ["sales", "purchase", "supplier", "transfer", "levels"].includes(a.lines);
  const totals = lines.reduce(
    (acc, l) => acc + num(l, "quantity") * productPrice(l),
    0,
  );
  return (
    <Dialog name={a.name} close={() => close()} busy={save.isPending}>
      <form ref={formRef} onSubmit={submit} noValidate>
        <div className="formBody">
          {error && (
            <div ref={errorRef}>
              <Problem error={error} />
            </div>
          )}
          {a.note && <p className="note">{a.note}</p>}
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
            <p className="inline">
              <ScanBarcode />
              Scan a product barcode or enter it below.
            </p>
          )}
          <fieldset disabled={save.isPending || review}>
            <div className="fieldGrid">
              {fields.map((f) => (
                <Input
                  key={f.key}
                  field={f}
                  value={form[f.key]}
                  change={(v, r) => change(f.key, v, r)}
                />
              ))}
            </div>
            {sameWarehouse && (
              <p className="dangerText" role="alert">
                Source and destination warehouses must be different.
              </p>
            )}
            {a.lines && (
              <div className="lines">
                {lines.map((line, i) => {
                  const update = (k: string, v: unknown, selected?: Row) => {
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
                    <div key={str(line, "_key")} className="line">
                      <div className="lineHeading">
                        <strong>
                          {mutable
                            ? `Line ${i + 1}`
                            : str(line, "product.name")}
                        </strong>
                        {!mutable && (
                          <small>
                            {a.lines === "grn"
                              ? `Remaining ${line.remaining}`
                              : a.lines === "putaway"
                                ? `Accepted ${line.acceptedQuantity} · Pending ${line.pendingQuantity ?? line.acceptedQuantity}`
                                : `Dispatched ${line.quantity}`}{" "}
                            {str(line, "batch.batchNumber") ||
                              str(line, "batchNumber")}
                          </small>
                        )}
                        {a.lines === "putaway" && (
                          <button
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
                            Split
                          </button>
                        )}
                        {((mutable &&
                          !(
                            a.lines === "levels" &&
                            line.warehouseId &&
                            line.id
                          )) ||
                          a.lines === "putaway" ||
                          a.lines === "grn") && (
                          <button
                            type="button"
                            className="icon"
                            aria-label="Remove line"
                            onClick={() =>
                              setLines(lines.filter((l) => l !== line))
                            }
                          >
                            <Trash2 />
                          </button>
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
                          Available in selected batch · {line.batchAvailable}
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
                          Expired goods will be recorded as damaged.
                        </p>
                      ) : null}
                    </div>
                  );
                })}
                {mutable && (
                  <button
                    type="button"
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
                    Add line
                  </button>
                )}
                {(purchase || sales) && (
                  <strong className="total">
                    {lines.reduce((s, l) => s + num(l, "quantity"), 0)} units ·
                    Total {money(totals)}
                  </strong>
                )}
              </div>
            )}
          </fieldset>
          {((!fields.length && !a.lines) || review) && (
            <p className="confirm">
              {review ? "Review the values above. " : ""}Confirm{" "}
              {a.name.toLowerCase()}?
            </p>
          )}
        </div>
        <div className="dialogActions">
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => {
              if (review) setReview(false);
              else close();
            }}
          >
            {review ? "Back" : "Cancel"}
          </button>
          <button
            type="submit"
            disabled={save.isPending}
            className={a.danger ? "danger" : "primary"}
          >
            {save.isPending
              ? "Saving…"
              : review || (!fields.length && !a.lines)
                ? "Confirm"
                : a.repeat
                  ? "Record scan"
                  : "Review"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

import { z } from "zod";
import { at, num, type Row, str, title, today } from "./domain";
import { type Action, type Field, lineFields } from "./forms";
import { t } from "./i18n";

/** A validation message tied to the input it belongs to. */
export class FieldError extends Error {
  constructor(
    message: string,
    public field = "",
    public line?: number,
  ) {
    super(message);
  }
}
function fail(message: string, field?: string): never {
  throw new FieldError(message, field);
}
function fieldsPayload(fields: Field[], values: Row) {
  const result: Row = {};
  for (const f of fields) {
    if (f.disabled) continue;
    const v = values[f.key],
      label = f.label ? t(f.label) : title(f.key).toLowerCase();
    if (f.kind === "check") {
      result[f.key] = !!v;
      continue;
    }
    if (f.kind === "multi") {
      result[f.key] = v || [];
      continue;
    }
    if (f.kind === "file") {
      if (
        !(v instanceof File) ||
        !v.type.startsWith("image/") ||
        !v.size ||
        v.size > 5 * 1024 * 1024
      )
        fail("Choose an image no larger than 5 MB.", f.key);
      result[f.key] = v;
      continue;
    }
    const raw = String(v ?? "").trim();
    if (f.kind === "lines") {
      const lines = Array.isArray(v)
        ? v
        : raw
            .split(/\r?\n/)
            .map((x) => x.trim())
            .filter(Boolean);
      if (lines.length > 20) fail("Use up to 20 lines.", f.key);
      if (
        f.key === "photos" &&
        lines.some(
          (l) =>
            !/^https?:\/\//i.test(l) ||
            !z.url().safeParse(l).success ||
            l.length > 2048,
        )
      )
        fail("Provide a valid photo URL on each line.", f.key);
      if (
        f.key === "deliveryAddresses" &&
        lines.some((l) => typeof l === "string" && l.length > 1000)
      )
        fail("Addresses must be at most 1,000 characters.", f.key);
      if (lines.length || v != null) result[f.key] = lines;
      continue;
    }
    if (!raw) {
      if (f.required)
        fail(t("Please complete {field}.", { field: label }), f.key);
      if (f.nullable) result[f.key] = null;
      continue;
    }
    if (f.kind === "number" || f.kind === "money") {
      const value = Number(raw);
      if (
        !Number.isFinite(value) ||
        (f.kind === "number" && !Number.isSafeInteger(value)) ||
        (f.min !== undefined && value < f.min) ||
        (f.max !== undefined && value > f.max)
      )
        fail(t("Check the amount for {field}.", { field: label }), f.key);
      if (f.kind === "money" && !/^\d+(\.\d{1,2})?$/.test(raw))
        fail("Use at most two decimal places.", f.key);
      result[f.key] = value;
      continue;
    }
    if (f.kind === "uuid" && !z.uuid().safeParse(raw).success)
      fail(t("Enter a valid ID for {field}.", { field: label }), f.key);
    if (f.kind === "email" && !z.email().safeParse(raw).success)
      fail("Enter a valid email address.", f.key);
    if (
      f.kind === "url" &&
      (!z.url().safeParse(raw).success || !/^https?:\/\//i.test(raw))
    )
      fail("Enter an HTTP or HTTPS address.", f.key);
    if (f.kind === "date") {
      const normalized = /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(raw)
        ? raw.slice(0, 10)
        : raw;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized))
        fail(
          t("Enter a valid date for {field} (YYYY-MM-DD).", { field: label }),
          f.key,
        );
      if (f.future && normalized < today())
        fail("Choose today or a future date.", f.key);
      result[f.key] = normalized;
      continue;
    }
    if (
      f.kind === "datetime-local" &&
      f.future &&
      new Date(raw).getTime() <= Date.now()
    )
      fail("Choose a future date and time.", f.key);
    if (f.max && raw.length > f.max)
      fail(
        t("Shorten {field} to {n} characters.", { field: label, n: f.max }),
        f.key,
      );
    if (f.options && !f.options.includes(raw))
      fail(t("Select a valid {field}.", { field: label }), f.key);
    result[f.key] =
      f.kind === "datetime-local" ? new Date(raw).toISOString() : raw;
  }
  return result;
}
export function payload(a: Action, form: Row, lines: Row[]) {
  const body: Row = {
    ...fieldsPayload(a.fields?.(form) || [], form),
    ...a.fixed,
  };
  if (body.quantityChange === 0)
    fail("Stock change must be nonzero.", "quantityChange");
  if (a.upload) {
    const data = new FormData();
    for (const [key, v] of Object.entries(body))
      if (v !== undefined) data.append(key, v instanceof File ? v : String(v));
    return data;
  }
  if (!a.lines) return body;
  if (a.lines === "transfer") {
    if (body.destinationCode && body.destinationWarehouseId)
      fail(
        "Choose either a destination warehouse or enter an Other destination ID, not both.",
        "destinationCode",
      );
    body.destinationWarehouseId ||= body.destinationCode;
    delete body.destinationCode;
    if (!body.destinationWarehouseId)
      fail(
        "Select a destination warehouse or enter an Other destination ID.",
        "destinationWarehouseId",
      );
    if (body.sourceWarehouseId === body.destinationWarehouseId)
      fail(
        "Source and destination warehouses must be different.",
        "destinationWarehouseId",
      );
  }
  if (a.lines === "sales" && body.warehouseCode) {
    body.warehouseId = body.warehouseCode;
    delete body.warehouseCode;
  }
  const seen = new Set<string>(),
    allocated = new Map<unknown, number>();
  const toItem = (line: Row) => {
    const item = fieldsPayload(lineFields(a, line, form), line);
    const sum = (...keys: string[]) =>
      keys.reduce((n, k) => n + num(item, k), 0);
    if (
      at(line, "product.isActive") === false &&
      ["purchase", "sales", "transfer"].includes(String(a.lines))
    )
      fail("Remove inactive products before submitting.", "productId");
    if (a.lines === "transfer") {
      if (
        typeof line.batchAvailable === "number" &&
        Number.isFinite(line.batchAvailable) &&
        num(item, "quantity") > line.batchAvailable
      )
        fail(
          t(
            "Requested quantity ({n}) exceeds available batch stock ({left}).",
            { n: num(item, "quantity"), left: line.batchAvailable },
          ),
          "quantity",
        );
    }
    if (a.lines === "grn") {
      item.productId = line.productId;
      const total = sum("acceptedQuantity", "damagedQuantity", "shortQuantity");
      if (!total || total > num(line, "remaining"))
        fail(
          "Each receipt line must be positive and within the remaining ordered quantity.",
          "acceptedQuantity",
        );
      if (
        item.manufactureDate &&
        str(item, "manufactureDate") > str(item, "expiryDate")
      )
        fail("Manufacture must precede expiry.", "manufactureDate");
    }
    if (a.lines === "putaway") {
      item.grnItemId = line.id;
      allocated.set(
        line.id,
        (allocated.get(line.id) ?? 0) + num(item, "quantity"),
      );
    }
    if (a.lines === "receive") {
      item.transferItemId = line.id;
      if (sum("receivedQuantity", "damagedQuantity") > num(line, "quantity"))
        fail(
          "The received and damaged total exceeds the dispatch.",
          "receivedQuantity",
        );
    }
    if (a.lines === "return") {
      item.salesOrderItemId = line.id;
      const total = sum("goodQuantity", "damagedQuantity");
      if (
        !total ||
        total >
          num(line, "quantity") -
            num(line, "returnedGoodQuantity") -
            num(line, "returnedDamagedQuantity")
      )
        fail(
          "Check the good and damaged quantity against the dispatched total.",
          "goodQuantity",
        );
    }
    const unique =
      String(item.productId || item.warehouseId || line.id) +
      String(item.batchId || item.locationId || "");
    if (seen.has(unique))
      fail(
        "Combine duplicate lines before submitting.",
        a.lines === "levels"
          ? "warehouseId"
          : a.lines === "putaway"
            ? "locationId"
            : "productId",
      );
    seen.add(unique);
    return item;
  };
  const items = lines.map((line, index) => {
    try {
      return toItem(line);
    } catch (e) {
      if (e instanceof FieldError) e.line = index;
      throw e;
    }
  });
  if (
    a.lines === "putaway" &&
    lines.some((l) => allocated.get(l.id) !== num(l, "acceptedQuantity"))
  )
    fail("Allocate exactly the accepted quantity across bins.");
  if (!items.length && a.lines !== "supplier") fail("Add at least one item.");
  body[
    a.lines === "supplier"
      ? "products"
      : a.lines === "putaway"
        ? "entries"
        : a.lines === "levels"
          ? "levels"
          : "items"
  ] = items;
  return body;
}

import { at, num, type Row, rows, str } from "./domain";

export type Line = {
  key: string;
  productId: string;
  name: string;
  sku: string;
  barcode: string;
  unit: string;
  quantity: number;
  picked: number;
  batchNumber: string;
  expiryDate: string;
};
export type Stop = { id: string; code: string; lines: Line[]; done: boolean };

/**
 * The bins to visit in walking order, with what to take from each. The API
 * counts picks per product, so they fill the first bins on the route.
 */
export function pickingStops(list: Row): Stop[] {
  const items = new Map(rows(list.items).map((i) => [str(i, "id"), i]));
  const counted = new Map<string, number>();
  const locations = new Map<string, string>();
  for (const item of items.values())
    for (const a of rows(item.allocations))
      locations.set(str(a, "locationId"), str(a, "location.code"));
  return rows(list.route).map((stop) => {
    const lines = rows(stop.items).flatMap((entry): Line[] => {
      const id = str(entry, "itemId"),
        item = items.get(id);
      if (!item) return [];
      const quantity = num(entry, "quantity"),
        used = counted.get(id) ?? 0;
      const picked = Math.min(
        quantity,
        Math.max(0, num(item, "pickedQuantity") - used),
      );
      counted.set(id, used + quantity);
      return [
        {
          key: [id, str(stop, "locationId"), str(entry, "batchNumber")].join(),
          productId: str(item, "productId"),
          name: str(item, "product.name"),
          sku: str(item, "product.sku"),
          barcode: str(item, "product.barcode"),
          unit: str(item, "product.unit.abbreviation"),
          quantity,
          picked,
          batchNumber: str(entry, "batchNumber"),
          expiryDate: str(entry, "expiryDate"),
        },
      ];
    });
    return {
      id: str(stop, "locationId"),
      code:
        locations.get(str(stop, "locationId")) || str(stop, "path.bin") || "—",
      lines,
      done: lines.every((l) => l.picked >= l.quantity),
    };
  });
}
export function pickingProgress(items: Row[]) {
  const total = items.reduce((n, i) => n + num(i, "quantity"), 0),
    picked = items.reduce((n, i) => n + num(i, "pickedQuantity"), 0);
  return { total, picked, left: total - picked };
}
export type Match =
  | { item: Row; left: number }
  | { problem: "unknown" | "complete"; item?: Row };
/** What a scanned code means for this order, before asking the API. */
export function matchCode(items: Row[], code: string): Match {
  const wanted = code.trim().toLowerCase();
  const same = items.filter((i) =>
    ["product.barcode", "product.sku"].some(
      (key) => String(at(i, key) ?? "").toLowerCase() === wanted,
    ),
  );
  if (!wanted || !same.length) return { problem: "unknown" };
  const item = same.find((i) => num(i, "pickedQuantity") < num(i, "quantity"));
  return item
    ? { item, left: num(item, "quantity") - num(item, "pickedQuantity") }
    : { problem: "complete", item: same[0] };
}

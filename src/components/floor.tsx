import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { assigned, num, type Row, rows, str } from "@/lib/domain";
import { t } from "@/lib/i18n";
import type { Bay, Pin } from "@/scene/floor";
import { useOptions } from "./forms";
import { useData, useWorkspace } from "./shared";

const most = 24,
  pinned = 3;
type Stock = Bay & {
  name: string;
  unit: string;
  available: number;
  level: number;
};

/** Combines products with their stock. Low products come first. */
function shelves(
  products: Row[],
  inventory: Row[],
  mine: (id: unknown) => boolean,
) {
  const totals = new Map<string, number>();
  for (const r of inventory) {
    const id = str(r, "productId") || str(r, "product.id");
    totals.set(id, (totals.get(id) ?? 0) + num(r, "available"));
  }
  return products
    .map((p): Stock => {
      const id = str(p, "id"),
        levels = rows(p.reorderLevels).filter((l) => mine(l.warehouseId));
      const level = levels.reduce((n, l) => n + num(l, "reorderLevel"), 0),
        available = totals.get(id) ?? 0;
      return {
        id,
        name: str(p, "name"),
        unit: str(p, "unit.abbreviation"),
        available,
        level,
        low: levels.some((l) => l.lowStockAlertActive === true),
        // A bay is full at four times the reorder level.
        fill: available
          ? Math.min(1, Math.max(0.06, available / (level * 4 || available)))
          : 0,
      };
    })
    .sort((a, b) => Number(b.low) - Number(a.low) || b.fill - a.fill);
}

/** Every product as a rack bay, filled to its real stock. */
export function StockFloor({ children }: { children: React.ReactNode }) {
  const { user } = useWorkspace();
  const router = useRouter();
  const products = useData("/products", { limit: 100, isActive: true });
  const inventory = useOptions("/inventory");
  const host = useRef<HTMLDivElement>(null),
    pins = useRef(new Map<string, HTMLAnchorElement>());
  const [over, setOver] = useState(""),
    [failed, setFailed] = useState(false);
  const stock =
    products.data && inventory.data
      ? shelves(products.data.data, inventory.data, (id) => assigned(user, id))
      : undefined;
  const shown = stock?.slice(0, most) ?? [];
  const low = shown.filter((s) => s.low);
  // The scene is rebuilt only when what it draws has changed.
  const drawing = JSON.stringify(
    shown.map(({ id, fill, low }) => ({ id, fill: +fill.toFixed(2), low })),
  );
  useEffect(() => {
    const element = host.current,
      bays: Bay[] = JSON.parse(drawing);
    if (!element || !bays.length) return;
    let floor: { dispose: () => void } | undefined,
      gone = false;
    const small = window.matchMedia("(max-width: 720px)");
    function place(points: Pin[]) {
      if (small.matches) {
        for (const pin of pins.current.values()) {
          pin.style.transform = "";
          pin.style.visibility = "visible";
        }
        return;
      }
      const width = element?.clientWidth ?? 0;
      const placed: { x: number; y: number; w: number }[] = [];
      for (const p of points) {
        const pin = pins.current.get(p.id);
        if (!pin) continue;
        const w = pin.offsetWidth;
        const x = Math.min(width - w - 8, Math.max(8, p.x - w / 2));
        const wanted = Math.max(p.y - 44, 62);
        const covers = (y: number) =>
          placed.some(
            (o) =>
              Math.abs(o.y - y) < 36 && x < o.x + o.w + 8 && o.x < x + w + 8,
          );
        // Move up to a free line, or down when the heading is in the way.
        const y =
          [0, -36, -72, 36, 72, 108]
            .map((step) => wanted + step)
            .find((line) => line >= 62 && !covers(line)) ?? wanted;
        placed.push({ x, y, w });
        pin.style.transform = `translate(${x}px, ${y}px)`;
        pin.style.visibility = "visible";
      }
    }
    import("@/scene/floor")
      .then(({ createFloor }) => {
        if (!gone)
          floor = createFloor(element, bays, {
            place,
            hover: setOver,
            open: (id) => router.push(`/products/${id}`),
          });
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      floor?.dispose();
    };
  }, [drawing, router]);
  const current = shown.find((s) => s.id === over);
  const error = products.error || inventory.error;
  return (
    <section className="floor" aria-label={t("Stock floor")}>
      <div className="floorTop">
        <div>
          <h2>{t("Stock floor")}</h2>
          <p>
            {stock && stock.length > most
              ? t("The {n} products that need the most attention.", { n: most })
              : t("One bay per product, filled to its current stock.")}
          </p>
        </div>
        <div className="floorKey">
          <span>
            <i className="bg-[#e6ae6e]" />
            {t("Stocked")}
          </span>
          <span>
            <i className="bg-[#ff7563]" />
            {t("Low")}
          </span>
        </div>
      </div>
      <div className="floorStage">
        <div className="floorView" ref={host} aria-hidden="true" />
        {(error || failed || stock?.length === 0) && (
          <p className="grid h-full place-items-center px-8 text-center text-[#b3c5e2]">
            {error
              ? error.message
              : failed
                ? t(
                    "This browser can’t draw the 3D floor. Your figures are below.",
                  )
                : t("Add products to see them on the floor.")}
          </p>
        )}
        {!failed && (
          <div className="floorPins">
            {low.slice(0, pinned).map((s) => (
              <Link
                key={s.id}
                href={`/products/${s.id}`}
                className="floorPin"
                ref={(node) => {
                  if (node) pins.current.set(s.id, node);
                  return () => {
                    pins.current.delete(s.id);
                  };
                }}
              >
                {s.name}
                <span>
                  {s.available.toLocaleString()} {s.unit}
                </span>
              </Link>
            ))}
          </div>
        )}
        {current && (
          <div className="floorCard">
            <strong>{current.name}</strong>
            <p>
              {t("{n} {unit} available", {
                n: current.available.toLocaleString(),
                unit: current.unit,
              })}
              {current.level > 0 &&
                t(", reorder at {n}", { n: current.level.toLocaleString() })}
            </p>
          </div>
        )}
        <ul className="sr-only">
          {shown.map((s) => (
            <li key={s.id}>
              {s.name}:{" "}
              {t("{n} {unit} available", { n: s.available, unit: s.unit })}
              {s.low && t(", low stock")}
            </li>
          ))}
        </ul>
      </div>
      {children}
    </section>
  );
}

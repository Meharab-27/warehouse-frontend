import { num, type Row, row, rows, str } from "./domain";

export type Place = {
  id: string;
  code: string;
  zone: string;
  rack: string;
  /** Middle of the bin's shelf space. The aisle runs along `aisle`. */
  x: number;
  y: number;
  z: number;
  aisle: number;
  fill: number;
  alert: "expired" | "low" | "";
};
export type RackPlace = {
  name: string;
  zone: string;
  x: number;
  z: number;
  bays: number;
  levels: number;
};
export type Floor = {
  bins: Place[];
  racks: RackPlace[];
  /** Left and right edges of each zone. People walk around these. */
  zones: Map<string, { left: number; right: number }>;
  width: number;
  depth: number;
  height: number;
};
export const cell = { width: 1.55, height: 1.12, depth: 1.15 };
const aisle = 3.1,
  between = 2.2,
  acrossZones = 3;
const natural = new Intl.Collator("en", { numeric: true }).compare;
const unique = (list: string[]) => [...new Set(list)].sort(natural);

/** Share of the bin that is used. Bins without a limit count as half full. */
export function fullness(bin: Row) {
  const used = num(bin, "used");
  if (used <= 0) return 0;
  return bin.capacity == null
    ? 0.5
    : Math.min(1, used / Math.max(1, num(bin, "capacity")));
}
/** Turns the zone, rack and shelf of each bin into a place on the floor. */
export function arrange(bins: Row[]): Floor {
  const places: Place[] = [],
    racks: RackPlace[] = [],
    zones: Floor["zones"] = new Map();
  const zoneOf = (b: Row) => str(b, "path.zone") || "—",
    rackOf = (b: Row) => str(b, "path.rack") || zoneOf(b);
  const names = unique(bins.map(zoneOf));
  let top = 0,
    left = 0,
    deepest = 0,
    width = 0,
    levels = 1;
  names.forEach((zone, n) => {
    if (n && n % acrossZones === 0) {
      top += deepest;
      left = 0;
      deepest = 0;
    }
    const inZone = bins.filter((b) => zoneOf(b) === zone);
    const rackNames = unique(inZone.map(rackOf));
    let widest = 1;
    rackNames.forEach((name, r) => {
      const inRack = inZone.filter((b) => rackOf(b) === name);
      const shelves = unique(inRack.map((b) => str(b, "path.shelf")));
      const z = -(top + r * aisle);
      let bays = 1;
      shelves.forEach((shelf, level) => {
        const row = inRack
          .filter((b) => str(b, "path.shelf") === shelf)
          .sort((a, b) => natural(str(a, "code"), str(b, "code")));
        bays = Math.max(bays, row.length);
        row.forEach((bin, i) => {
          const products = rows(bin.products);
          places.push({
            id: str(bin, "id"),
            code: str(bin, "code"),
            zone,
            rack: name,
            x: left + (i + 0.5) * cell.width,
            y: 0.2 + level * cell.height,
            z,
            aisle: z + aisle / 2,
            fill: fullness(bin),
            alert: products.some((p) => p.expired)
              ? "expired"
              : products.some((p) => p.lowStock)
                ? "low"
                : "",
          });
        });
      });
      levels = Math.max(levels, shelves.length);
      widest = Math.max(widest, bays);
      racks.push({ name, zone, x: left, z, bays, levels: shelves.length });
    });
    const right = left + widest * cell.width;
    zones.set(zone, { left, right });
    width = Math.max(width, right);
    left = right + between;
    deepest = Math.max(deepest, rackNames.length * aisle + between / 2);
  });
  const depth = top + deepest - between / 2 - aisle;
  // Centre everything on the origin.
  for (const p of [...places, ...racks]) {
    p.x -= width / 2;
    p.z += depth / 2;
    if ("aisle" in p) p.aisle += depth / 2;
  }
  for (const z of zones.values()) {
    z.left -= width / 2;
    z.right -= width / 2;
  }
  return {
    bins: places,
    racks,
    zones,
    width,
    depth,
    height: levels * cell.height,
  };
}
/**
 * How far the camera has to be for every rack to fit, seen from this side.
 * It looks at `target` from the direction (sin, lift, cos), as the scene does.
 */
export function viewDistance(
  floor: Pick<Floor, "width" | "depth" | "height">,
  view: { angle: number; lift: number; target: number },
  half: { across: number; up: number },
) {
  const sin = Math.sin(view.angle),
    cos = Math.cos(view.angle),
    length = Math.hypot(1, view.lift);
  // The names painted in front of the racks have to fit as well.
  const x = floor.width / 2 + 0.4,
    z = floor.depth / 2 + cell.depth / 2 + 0.9;
  let distance = 0;
  for (const px of [-x, x])
    for (const pz of [-z, z])
      for (const top of [0, floor.height + 0.4]) {
        const y = top - view.target,
          out = px * sin + pz * cos;
        const near = (out + y * view.lift) / length,
          right = Math.abs(px * cos - pz * sin),
          up = Math.abs((y - out * view.lift) / length);
        distance = Math.max(
          distance,
          near + right / half.across,
          near + up / half.up,
        );
      }
  return distance / length;
}
/** A walk along the aisles past each stop, going around the racks. */
export function walk(floor: Floor, stops: string[]): [number, number][] {
  const byId = new Map(floor.bins.map((b) => [b.id, b]));
  const path: [number, number][] = [];
  let last: Place | undefined;
  for (const id of stops) {
    const next = byId.get(id);
    if (!next) continue;
    if (last && last.aisle !== next.aisle) {
      const from = floor.zones.get(last.zone),
        to = floor.zones.get(next.zone);
      if (from && to) {
        const gap = between / 2;
        const side =
          to.left > from.right
            ? from.right + gap
            : to.right < from.left
              ? from.left - gap
              : last.x - from.left + (next.x - from.left) >
                  from.right - from.left
                ? from.right + gap
                : from.left - gap;
        path.push([side, last.aisle], [side, next.aisle]);
      }
    }
    path.push([next.x, next.aisle]);
    last = next;
  }
  return path;
}
/** The bins an order's picking list visits, in order. */
export const routeOf = (list: Row | undefined) =>
  rows(list?.route).map((stop) => str(row(stop), "locationId"));

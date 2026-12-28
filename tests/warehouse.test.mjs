import assert from "node:assert/strict";
import test from "node:test";
import { eventReader } from "../.next/test/apiClient.js";
import {
  arrange,
  fullness,
  routeOf,
  viewDistance,
  walk,
} from "../.next/test/bins.js";
import { evidence } from "../.next/test/evidence.js";
import { applyUnsent, canQueue } from "../.next/test/offline.js";
import {
  matchCode,
  pickingProgress,
  pickingStops,
} from "../.next/test/picking.js";
import { describe as describeTask } from "../.next/test/tasks.js";

const item = (id, quantity, pickedQuantity, extra = {}) => ({
  id,
  productId: `p-${id}`,
  quantity,
  pickedQuantity,
  product: { name: `Product ${id}`, sku: `SKU-${id}`, barcode: null },
  ...extra,
});

test("picks fill the first bins on the route", () => {
  const stops = pickingStops({
    items: [item("a", 10, 7), item("b", 2, 0)],
    route: [
      { locationId: "1", items: [{ itemId: "a", quantity: 6 }] },
      { locationId: "2", items: [{ itemId: "b", quantity: 2 }] },
      { locationId: "3", items: [{ itemId: "a", quantity: 4 }] },
    ],
  });
  assert.deepEqual(
    stops.map((s) => [s.id, s.lines[0].picked, s.done]),
    [
      ["1", 6, true],
      ["2", 0, false],
      ["3", 1, false],
    ],
  );
});
test("progress adds up every item", () => {
  assert.deepEqual(pickingProgress([item("a", 10, 7), item("b", 2, 0)]), {
    total: 12,
    picked: 7,
    left: 5,
  });
});
test("a scan matches barcode or SKU and refuses what isn’t needed", () => {
  const items = [
    item("a", 3, 1, { product: { sku: "TEA-1", barcode: "8941100500019" } }),
    item("b", 1, 1, { product: { sku: "SOAP", barcode: null } }),
  ];
  assert.equal(matchCode(items, " 8941100500019 ").left, 2);
  assert.equal(matchCode(items, "tea-1").item.id, "a");
  assert.equal(matchCode(items, "SOAP").problem, "complete");
  assert.equal(matchCode(items, "OTHER").problem, "unknown");
  assert.equal(matchCode(items, "").problem, "unknown");
});

const bin = (id, zone, rack, shelf, extra = {}) => ({
  id,
  code: id,
  path: { zone, rack, shelf },
  capacity: 10,
  used: 5,
  products: [],
  ...extra,
});
test("fullness stays between empty and full", () => {
  assert.equal(fullness({ capacity: 10, used: 0 }), 0);
  assert.equal(fullness({ capacity: 10, used: 25 }), 1);
  assert.equal(fullness({ capacity: null, used: 3 }), 0.5);
});
test("the floor places every bin once and stacks shelves", () => {
  const floor = arrange([
    bin("A1", "Z1", "Z1-R1", "S1"),
    bin("A2", "Z1", "Z1-R1", "S2", { products: [{ expired: true }] }),
    bin("B1", "Z2", "Z2-R1", "S1", { products: [{ lowStock: true }] }),
  ]);
  const [a1, a2, b1] = ["A1", "A2", "B1"].map((id) =>
    floor.bins.find((b) => b.id === id),
  );
  assert.equal(floor.bins.length, 3);
  assert.equal(a1.x, a2.x);
  assert.ok(a2.y > a1.y);
  assert.ok(b1.x > a1.x);
  assert.deepEqual([a1.alert, a2.alert, b1.alert], ["", "expired", "low"]);
});
test("a route goes around racks and ignores bins it doesn’t know", () => {
  const floor = arrange([
    bin("A1", "Z1", "Z1-R1", "S1"),
    bin("A2", "Z1", "Z1-R2", "S1"),
  ]);
  const path = walk(floor, ["A1", "gone", "A2"]);
  // Out of one aisle, along the side, into the next.
  assert.equal(path.length, 4);
  assert.equal(path[1][0], path[2][0]);
  assert.ok(Math.abs(path[1][0]) > floor.width / 2);
  assert.deepEqual(routeOf({ route: [{ locationId: "A1" }] }), ["A1"]);
  assert.deepEqual(routeOf(undefined), []);
});

test("the whole floor is in view from every side", () => {
  const half = { across: 0.4, up: 0.22 };
  const view = { lift: 0.775, target: 1 };
  for (const floor of [
    { width: 1.5, depth: 0, height: 1.1 },
    { width: 32, depth: 20, height: 5.6 },
    { width: 62, depth: 0, height: 2.2 },
  ])
    for (let angle = 0; angle < 6.3; angle += 0.3) {
      const far = viewDistance(floor, { ...view, angle }, half);
      const eye = [
        Math.sin(angle) * far,
        1 + 0.775 * far,
        Math.cos(angle) * far,
      ];
      const ahead = [-Math.sin(angle), -0.775, -Math.cos(angle)].map(
        (n) => n / Math.hypot(1, 0.775),
      );
      const right = [Math.cos(angle), 0, -Math.sin(angle)];
      const up = [
        right[1] * ahead[2] - right[2] * ahead[1],
        right[2] * ahead[0] - right[0] * ahead[2],
        right[0] * ahead[1] - right[1] * ahead[0],
      ];
      const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          for (const y of [0, floor.height]) {
            const to = [
              (x * floor.width) / 2 - eye[0],
              y - eye[1],
              (z * floor.depth) / 2 - eye[2],
            ];
            const deep = dot(to, ahead);
            assert.ok(deep > 0);
            assert.ok(Math.abs(dot(to, right)) <= deep * half.across + 1e-9);
            assert.ok(Math.abs(dot(to, up)) <= deep * half.up + 1e-9);
          }
    }
});

test("a waiting scan shows on the order and never passes the quantity", () => {
  const order = {
    status: "CONFIRMED",
    items: [item("a", 3, 2, { remainingToPick: 1 })],
  };
  const next = applyUnsent(
    "/sales-orders/1/pick-scan",
    { productId: "p-a", quantity: 5 },
    order,
  );
  assert.equal(next.status, "PICKING");
  assert.equal(next.items[0].pickedQuantity, 3);
  assert.equal(next.items[0].remainingToPick, 0);
  assert.equal(order.items[0].pickedQuantity, 2);
});
test("only picking and delivery steps can wait for a connection", () => {
  assert.equal(canQueue("/sales-orders/1/pick-scan"), true);
  assert.equal(canQueue("/shipments/1/status"), true);
  assert.equal(canQueue("/shipments/1/proof"), true);
  assert.equal(canQueue("/invoices/1/payments"), false);
  assert.equal(canQueue("/purchase-orders/1/approve"), false);
});

test("stream events survive being cut anywhere", () => {
  const text =
    'event: token\r\ndata: {"text":"Hi"}\r\n\r\nevent: done\ndata: {"ok":true}\n\n';
  for (let cut = 0; cut <= text.length; cut++) {
    const seen = [];
    const read = eventReader((e) => seen.push(e));
    read(text.slice(0, cut));
    read(text.slice(cut));
    assert.deepEqual(seen, [
      { event: "token", data: { text: "Hi" } },
      { event: "done", data: { ok: true } },
    ]);
  }
});

test("anomaly history reads oldest first and ends with this period", () => {
  const found = evidence({
    type: "SALES_SPIKE",
    windowStart: "2026-12-15T00:00:00.000Z",
    windowEnd: "2026-12-22T00:00:00.000Z",
    metrics: { history: [30, 10, 20], current: 90, windowDays: 7 },
  });
  assert.equal(found.usual, 20);
  assert.deepEqual(found.points, [
    { label: "2026-11-24", value: 20 },
    { label: "2026-12-01", value: 10 },
    { label: "2026-12-08", value: 30 },
    { label: "2026-12-15", value: 90 },
  ]);
  assert.equal(evidence({ metrics: {} }), undefined);
});

test("tasks say what to do and hide what the role can’t open", () => {
  const now = Date.parse("2026-12-26T10:00:00Z");
  const pick = {
    kind: "pick-order",
    id: "1",
    priority: 2,
    reference: "SO-1",
    party: "Mini Mart",
    count: 70,
    done: 4,
    since: "2026-12-24T09:00:00Z",
  };
  const job = describeTask(pick, "WAREHOUSE_STAFF", now);
  assert.equal(job.title, "Pick SO-1 for Mini Mart");
  assert.equal(job.detail, "4 of 70 units picked · Waiting 2 days");
  assert.equal(job.href, "/sales-orders/1?pick=1");
  assert.equal(describeTask(pick, "DRIVER", now), undefined);
  assert.equal(describeTask({ kind: "new", id: "1" }, "ADMIN", now), undefined);
});

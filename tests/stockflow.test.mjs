import assert from "node:assert/strict";
import test from "node:test";
import {
  api,
  normalizeError,
  sessionReady,
  url,
} from "../.next/test/apiClient.js";
import { allowed, balance, canView, roles } from "../.next/test/domain.js";
import { actions, editor, initialLines } from "../.next/test/forms.js";
import { payload } from "../.next/test/validate.js";

const user = (role) => ({
  id: "me",
  role,
  warehouses: [{ warehouseId: "local" }],
  customer: { id: "customer" },
  supplier: { id: "supplier" },
});
const action = (section, role, r, suffix) =>
  actions(section, user(role), { id: "record", ...r }).find((a) =>
    a.path.endsWith(`/${suffix}`),
  );
test("all roles have a workspace and account with restricted navigation", () => {
  assert.equal(roles.length, 8);
  for (const role of roles) {
    assert(allowed("profile", role) && allowed("dashboard", role));
    assert.equal(allowed("users", role), role === "ADMIN");
    assert.equal(
      allowed("inventory", role),
      !["DRIVER", "CUSTOMER", "SUPPLIER"].includes(role),
    );
    assert.equal(
      !!editor("inventory", user(role), ""),
      ["ADMIN", "WAREHOUSE_MANAGER"].includes(role),
    );
  }
  assert(!allowed("constructor", "ADMIN"));
});
test("ownership and warehouse checks fail closed", () => {
  assert(!canView(user("CUSTOMER"), "sales-orders", { customerId: "other" }));
  assert(
    !canView(user("SUPPLIER"), "purchase-orders", { supplierId: "other" }),
  );
  assert(!canView(user("DRIVER"), "shipments", { driverId: "other" }));
  assert(
    !canView(user("WAREHOUSE_MANAGER"), "inventory", { warehouseId: "other" }),
  );
  assert(
    canView(user("WAREHOUSE_STAFF"), "transfers", {
      destinationWarehouseId: "local",
    }),
  );
});
test("PO approval, rejection, rating and version checks", () => {
  const po = (status, extra = {}) => ({
    status,
    createdById: "other",
    version: 6,
    ...extra,
  });
  const transition = (r, suffix) =>
    action("purchase-orders", "ADMIN", r, suffix);
  assert(!transition(po("DRAFT", { createdById: "me" }), "approve"));
  assert.deepEqual(payload(transition(po("DRAFT"), "approve"), {}, []), {
    version: 6,
  });
  assert(!transition(po("DRAFT"), "reject"));
  assert.throws(() => payload(transition(po("APPROVED"), "reject"), {}, []));
  assert(!transition(po("SENT", { grns: [{}] }), "cancel"));
  assert(!transition(po("RECEIVED"), "rating"));
  assert(transition(po("CLOSED"), "rating"));
});
test("customer cancellation ends at picking and order prices stay server controlled", () => {
  const cancel = (status) =>
    action("sales-orders", "CUSTOMER", { status }, "cancel");
  assert(cancel("CONFIRMED"));
  assert(!cancel("PICKING"));
  assert(!action("sales-orders", "ADMIN", { status: "DISPATCHED" }, "cancel"));
  const a = editor("sales-orders", user("CUSTOMER"), "");
  const body = payload(a, { warehouseId: "w", customerId: "other" }, [
    { productId: "p", quantity: "1", unitPrice: 1 },
  ]);
  assert.deepEqual(body, {
    warehouseId: "w",
    items: [{ productId: "p", quantity: 1 }],
  });
  assert.throws(() =>
    payload(a, { warehouseId: "w" }, [...body.items, ...body.items]),
  );
});
test("receipts require batch details and include damaged and short counts in the limit", () => {
  const a = action(
    "purchase-orders",
    "WAREHOUSE_STAFF",
    {
      warehouseId: "local",
      status: "SENT",
      items: [
        {
          productId: "p",
          product: { trackBatches: true },
          quantity: 6,
          acceptedQuantity: 2,
        },
      ],
    },
    "grns",
  );
  const [line] = initialLines(a);
  line.acceptedQuantity = 3;
  assert.throws(() => payload(a, {}, [line]));
  Object.assign(line, {
    expiryDate: "2030-01-01",
    batchNumber: "B",
    shortQuantity: 1,
  });
  assert.equal(payload(a, {}, [line]).items[0].acceptedQuantity, 3);
  line.damagedQuantity = 1;
  assert.throws(() => payload(a, {}, [line]));
});
test("putaway enforces full allocations and allows split bins", () => {
  const a = action(
    "grns",
    "WAREHOUSE_MANAGER",
    { status: "REVIEWED", items: [{ id: "i", acceptedQuantity: 7 }] },
    "putaway",
  );
  const [line] = initialLines(a);
  const first = { ...line, quantity: 3, locationId: "a" };
  assert.throws(() => payload(a, {}, [first]));
  assert.equal(
    payload(a, {}, [first, { ...line, quantity: 4, locationId: "b" }]).entries
      .length,
    2,
  );
});
test("transfers need distinct warehouses and a reason for short receipt", () => {
  const create = editor("transfers", user("WAREHOUSE_MANAGER"), "");
  assert.throws(() =>
    payload(
      create,
      { sourceWarehouseId: "w", destinationWarehouseId: "w", notes: "needed" },
      [{ productId: "p", quantity: 1 }],
    ),
  );
  const receive = action(
    "transfers",
    "WAREHOUSE_STAFF",
    {
      destinationWarehouseId: "local",
      status: "IN_TRANSIT",
      items: [{ id: "i", quantity: 4 }],
    },
    "receive",
  );
  const [line] = initialLines(receive);
  assert.throws(() =>
    payload(receive, {}, [{ ...line, receivedQuantity: 2, locationId: "bin" }]),
  );
});
test("delivery requires a valid proof image and failed delivery requires a reason", () => {
  const r = { status: "OUT_FOR_DELIVERY", driverId: "me" };
  const proof = action("shipments", "DRIVER", r, "proof");
  assert(!action("shipments", "DRIVER", { ...r, driverId: "other" }, "proof"));
  assert.throws(() => payload(proof, { proofType: "PHOTO" }, []));
  const data = payload(
    proof,
    {
      proofType: "PHOTO",
      proof: new File(["test"], "image.png", { type: "image/png" }),
    },
    [],
  );
  assert.equal(data.get("proof").name, "image.png");
  assert.throws(() =>
    payload(action("shipments", "DRIVER", r, "status"), {}, []),
  );
});
test("manual payments enforce outstanding amounts and references", () => {
  const invoice = {
    status: "PARTIALLY_PAID",
    totalAmount: "19.99",
    paidAmount: "10.01",
  };
  const a = action("invoices", "SALES_OFFICER", invoice, "payments");
  assert.equal(balance(invoice), 9.98);
  assert(!action("invoices", "CUSTOMER", invoice, "payments"));
  assert.throws(() => payload(a, { method: "CASH", amount: "9.99" }, []));
  assert.throws(() =>
    payload(a, { method: "MOBILE_BANKING", amount: "9.98" }, []),
  );
  assert.equal(payload(a, { method: "CASH", amount: "9.98" }, []).amount, 9.98);
});
test("errors hide server internals and empty filter values are omitted", () => {
  assert(
    !normalizeError(500, { message: "database details" }).message.includes(
      "database",
    ),
  );
  assert(
    !normalizeError(403, { message: "private details" }).message.includes(
      "private",
    ),
  );
  assert(
    url("/notifications", { page: 1, isRead: false, type: "" }).endsWith(
      "?page=1&isRead=false",
    ),
  );
});
test("concurrent unauthorized responses share one refresh and retry once", async (t) => {
  sessionReady();
  let refresh = 0,
    requests = 0;
  t.mock.method(globalThis, "fetch", async (path, options) => {
    assert.equal(options.credentials, "include");
    if (path.endsWith("/refresh-token")) {
      refresh++;
      await new Promise((r) => setTimeout(r, 10));
      return Response.json({ success: true });
    }
    requests++;
    return requests <= 3
      ? Response.json({}, { status: 401 })
      : Response.json({ success: true, data: 1 });
  });
  await Promise.all([api("/users"), api("/inventory"), api("/dashboard")]);
  assert.equal(refresh, 1);
  assert.equal(requests, 6);
});
test("refresh failure ends a session without retry loops", async (t) => {
  sessionReady();
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({}, { status: 401 }),
  );
  await assert.rejects(api("/auth/me"));
  assert.equal(mock.mock.callCount(), 2);
  await assert.rejects(api("/auth/login", { method: "POST", public: true }));
  assert.equal(mock.mock.callCount(), 3);
});

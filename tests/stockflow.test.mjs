import assert from "node:assert/strict";
import test from "node:test";
import {
  api,
  chartPoints,
  normalizeError,
  sessionReady,
  url,
} from "../.next/test/apiClient.js";
import {
  allowed,
  balance,
  binSpace,
  canDispatch,
  canView,
  deliveryAddresses,
  destination,
  emailFeedback,
  isPoCreator,
  roles,
} from "../.next/test/domain.js";
import {
  actions,
  applyPutawaySuggestion,
  editor,
  initialLines,
} from "../.next/test/forms.js";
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
test("putaway suggestions fill split bins and bin space previews unlimited capacity", () => {
  const a = action(
    "grns",
    "WAREHOUSE_MANAGER",
    {
      warehouseId: "local",
      status: "REVIEWED",
      putawayStatus: "PENDING",
      pendingPutawayQuantity: 7,
      items: [{ id: "i", acceptedQuantity: 7 }],
    },
    "putaway",
  );
  const [line] = initialLines(a);
  const item = {
    grnItemId: "i",
    acceptedQuantity: 7,
    canFulfill: true,
    requiresSplit: true,
    unallocatedQuantity: 0,
    suggestions: [
      {
        locationId: "a",
        code: "BIN-A",
        capacity: 5,
        usedQuantity: 2,
        freeSpace: 3,
        suggestedQuantity: 3,
        reason: "SAME_PRODUCT_BATCH",
      },
      {
        locationId: "b",
        code: "BIN-B",
        capacity: null,
        usedQuantity: 1,
        freeSpace: null,
        suggestedQuantity: 4,
        reason: "EMPTY_BIN",
      },
    ],
  };
  let key = 0;
  const nextKey = () => `k${++key}`;
  const lines = applyPutawaySuggestion([line], item, nextKey);
  assert.equal(lines.length, 2);
  assert.deepEqual(
    lines.map((l) => ({
      locationId: l.locationId,
      quantity: l.quantity,
      code: l.location.code,
      capacity: l.location.capacity,
      freeSpace: l.location.freeSpace,
    })),
    [
      {
        locationId: "a",
        quantity: 3,
        code: "BIN-A",
        capacity: 5,
        freeSpace: 3,
      },
      {
        locationId: "b",
        quantity: 4,
        code: "BIN-B",
        capacity: null,
        freeSpace: null,
      },
    ],
  );
  assert.deepEqual(payload(a, {}, lines), {
    entries: [
      { grnItemId: "i", locationId: "a", quantity: 3 },
      { grnItemId: "i", locationId: "b", quantity: 4 },
    ],
  });
  assert.throws(
    () => payload(a, {}, [lines[0], { ...lines[0], _key: "dup", quantity: 4 }]),
    /Combine duplicate lines/,
  );
  const partial = applyPutawaySuggestion(
    [line],
    {
      ...item,
      canFulfill: false,
      unallocatedQuantity: 2,
      suggestions: [{ ...item.suggestions[0], suggestedQuantity: 5 }],
    },
    nextKey,
  );
  assert.throws(() => payload(a, {}, partial), /exactly the accepted/);
  const untouched = [line];
  assert.equal(
    applyPutawaySuggestion(untouched, { ...item, grnItemId: "other" }),
    untouched,
  );
  assert.equal(
    applyPutawaySuggestion(untouched, { ...item, suggestions: [] }),
    untouched,
  );

  assert.equal(
    binSpace({ capacity: 10, usedQuantity: 3, freeSpace: 7 }),
    "Capacity 10 \u00b7 Used 3 \u00b7 Free 7",
  );
  assert.equal(
    binSpace({ capacity: null, usedQuantity: 3, freeSpace: null }),
    "Capacity Unlimited \u00b7 Used 3 \u00b7 Free Unlimited",
  );
  assert.equal(
    binSpace({ capacity: 10, usedQuantity: 12 }),
    "Capacity 10 \u00b7 Used 12 \u00b7 Free 0",
  );
  assert.deepEqual(
    chartPoints({
      type: "line",
      labels: ["2026-12-01", "2026-12-02"],
      series: [
        { name: "In", data: [2, 3] },
        { name: "Out", data: [1] },
      ],
    }),
    [
      { label: "2026-12-01", s0: 2, s1: 1 },
      { label: "2026-12-02", s0: 3, s1: 0 },
    ],
  );
  assert.deepEqual(chartPoints({ type: "bar", labels: [], series: [] }), []);
});
test("putaway enforces full allocations and allows split bins", () => {
  const a = action(
    "grns",
    "WAREHOUSE_MANAGER",
    {
      warehouseId: "local",
      status: "REVIEWED",
      putawayStatus: "PENDING",
      pendingPutawayQuantity: 7,
      items: [{ id: "i", acceptedQuantity: 7 }],
    },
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
  assert.throws(
    () =>
      payload(
        create,
        {
          sourceWarehouseId: "w",
          destinationWarehouseId: "w",
          destinationCode: "",
          notes: "QA same warehouse validation test",
        },
        [{ productId: "p", quantity: 20 }],
      ),
    /Source and destination warehouses must be different\./,
  );
  assert.throws(
    () =>
      payload(
        create,
        {
          sourceWarehouseId: "11111111-1111-4111-8111-111111111111",
          destinationWarehouseId: "",
          destinationCode: "11111111-1111-4111-8111-111111111111",
          notes: "needed",
        },
        [{ productId: "p", quantity: 1 }],
      ),
    /Source and destination warehouses must be different\./,
  );
  assert.throws(
    () =>
      payload(
        create,
        {
          sourceWarehouseId: "w1",
          destinationWarehouseId: "",
          destinationCode: "",
          notes: "needed",
        },
        [{ productId: "p", quantity: 1 }],
      ),
    /Select a destination warehouse or enter an Other destination ID\./,
  );
  assert.throws(
    () =>
      payload(
        create,
        {
          sourceWarehouseId: "w1",
          destinationWarehouseId: "",
          destinationCode: "not-a-uuid",
          notes: "needed",
        },
        [{ productId: "p", quantity: 1 }],
      ),
    /Enter a valid ID for Other destination ID\./,
  );
  assert.throws(
    () =>
      payload(
        create,
        {
          sourceWarehouseId: "w1",
          destinationWarehouseId: "w2",
          destinationCode: "22222222-2222-4222-8222-222222222222",
          notes: "needed",
        },
        [{ productId: "p", quantity: 1 }],
      ),
    /not both/i,
  );
  assert.throws(
    () =>
      payload(
        create,
        {
          sourceWarehouseId: "w1",
          destinationWarehouseId: "w2",
          notes: "needed",
        },
        [{ productId: "p", quantity: 0 }],
      ),
    /Check the amount for quantity\./,
  );
  assert.throws(
    () =>
      payload(
        create,
        {
          sourceWarehouseId: "w1",
          destinationWarehouseId: "w2",
          notes: "needed",
        },
        [
          {
            productId: "p",
            product: { trackBatches: true },
            batchId: "b1",
            batchAvailable: 50,
            quantity: 60,
          },
        ],
      ),
    /exceeds available batch stock \(50\)/,
  );
  const valid = payload(
    create,
    {
      sourceWarehouseId: "w1",
      destinationWarehouseId: "w2",
      destinationCode: "",
      notes: "Rebalance",
    },
    [
      {
        productId: "p",
        product: { trackBatches: true },
        batchId: "b1",
        batchAvailable: 50,
        quantity: 20,
      },
    ],
  );
  assert.equal(valid.sourceWarehouseId, "w1");
  assert.equal(valid.destinationWarehouseId, "w2");
  assert.equal(valid.destinationCode, undefined);
  assert.equal(valid.items[0].quantity, 20);
  const validUuid = payload(
    create,
    {
      sourceWarehouseId: "11111111-1111-4111-8111-111111111111",
      destinationWarehouseId: "",
      destinationCode: "22222222-2222-4222-8222-222222222222",
      notes: "Rebalance",
    },
    [{ productId: "p", quantity: 5 }],
  );
  assert.equal(
    validUuid.destinationWarehouseId,
    "22222222-2222-4222-8222-222222222222",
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
  // Customers can only pay by card; the method is never theirs to choose.
  const online = action("invoices", "CUSTOMER", invoice, "payments");
  assert.deepEqual(
    payload(online, { ...online.initial, method: "CASH", reference: "x" }, []),
    { amount: 9.98, method: "STRIPE" },
  );
  assert.throws(() => payload(online, { amount: "9.99" }, []));
  assert(
    !action("invoices", "CUSTOMER", { ...invoice, status: "PAID" }, "payments"),
  );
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
test("PO role matrix, self-approval check, and close reason rules", () => {
  const po = (status, extra = {}) => ({
    id: "po-1",
    poNumber: "PO-20261223-F6AF34",
    warehouseId: "local",
    supplierId: "supplier",
    status,
    createdById: "other",
    version: 3,
    ...extra,
  });
  const names = (role, r) =>
    actions("purchase-orders", user(role), r).map((a) => a.name);

  // ADMIN and PURCHASE_MANAGER
  for (const role of ["ADMIN", "PURCHASE_MANAGER"]) {
    assert.equal(
      isPoCreator(user(role), po("DRAFT", { createdById: "me" })),
      true,
    );
    assert.equal(
      isPoCreator(
        user(role),
        po("DRAFT", { createdById: undefined, createdBy: { id: "me" } }),
      ),
      true,
    );
    assert.deepEqual(names(role, po("DRAFT", { createdById: "me" })), [
      "Edit purchase order",
      "Cancel order",
    ]);
    assert.deepEqual(names(role, po("DRAFT")), [
      "Edit purchase order",
      "Approve order",
      "Cancel order",
    ]);
    assert.deepEqual(names(role, po("APPROVED")), [
      "Send to supplier",
      "Reject approval",
      "Cancel order",
    ]);
    assert.deepEqual(names(role, po("SENT")), ["Cancel order"]);
    assert.deepEqual(names(role, po("SENT", { grns: [{}] })), []);
    assert.deepEqual(names(role, po("PARTIALLY_RECEIVED")), ["Close order"]);
    assert.deepEqual(names(role, po("RECEIVED")), ["Close order"]);
    assert.deepEqual(names(role, po("CLOSED")), ["Rate supplier"]);
    assert.deepEqual(names(role, po("CLOSED", { supplierRating: 5 })), []);
    assert.throws(() =>
      payload(
        action("purchase-orders", role, po("PARTIALLY_RECEIVED"), "close"),
        {},
        [],
      ),
    );
    assert.deepEqual(
      payload(action("purchase-orders", role, po("RECEIVED"), "close"), {}, []),
      { version: 3 },
    );
  }

  // WAREHOUSE_MANAGER and WAREHOUSE_STAFF
  for (const role of ["WAREHOUSE_MANAGER", "WAREHOUSE_STAFF"]) {
    assert.deepEqual(names(role, po("DRAFT")), []);
    assert.deepEqual(names(role, po("APPROVED")), []);
    assert.deepEqual(names(role, po("SENT")), ["Receive goods"]);
    assert.deepEqual(names(role, po("PARTIALLY_RECEIVED")), ["Receive goods"]);
    assert.deepEqual(names(role, po("RECEIVED")), []);
    assert.deepEqual(names(role, po("CLOSED")), []);
    assert.deepEqual(names(role, po("SENT", { warehouseId: "other" })), []);
  }

  // SUPPLIER
  assert.equal(canView(user("SUPPLIER"), "purchase-orders", po("DRAFT")), true);
  assert.equal(
    canView(
      user("SUPPLIER"),
      "purchase-orders",
      po("DRAFT", { supplierId: "other" }),
    ),
    false,
  );
  assert.deepEqual(names("SUPPLIER", po("DRAFT")), []);
  assert.deepEqual(names("SUPPLIER", po("APPROVED")), []);
  assert.deepEqual(names("SUPPLIER", po("SENT")), ["Confirm delivery date"]);
  assert.deepEqual(names("SUPPLIER", po("PARTIALLY_RECEIVED")), [
    "Confirm delivery date",
  ]);
  assert.deepEqual(names("SUPPLIER", po("RECEIVED")), []);
});
test("email delivery feedback warns when PO send or invite email fails", () => {
  const poFail = emailFeedback(
    "/purchase-orders/123/send",
    "POST",
    {
      emailSent: false,
      emailError: "SMTP timeout",
      emailErrorCode: "ETIMEDOUT",
    },
    "Purchase order sent",
  );
  assert.equal(poFail.tone, "warning");
  assert.match(poFail.message, /SMTP timeout/);
  assert.match(poFail.message, /ETIMEDOUT/);

  const poOk = emailFeedback(
    "/purchase-orders/123/send",
    "POST",
    { emailSent: true },
    "Purchase order sent",
  );
  assert.equal(poOk.tone, "success");

  for (const path of [
    "/users",
    "/suppliers",
    "/customers",
    "/users/123/resend-invite",
  ]) {
    const fail = emailFeedback(
      path,
      "POST",
      { emailSent: false, emailError: "Auth failed" },
      "Created",
    );
    assert.equal(fail.tone, "warning");
    assert.match(fail.message, /invitation email/i);
    assert.match(fail.message, /Auth failed/);
  }
});
test("GRN putaway visibility, payload, and optional inline bin rules", () => {
  const grn = (extra = {}) => ({
    id: "grn-1",
    grnNumber: "GRN-20261223-51FDE1",
    warehouseId: "local",
    status: "REVIEWED",
    requiresReview: true,
    putawayStatus: "PENDING",
    putawayCompleted: false,
    pendingPutawayQuantity: 60,
    items: [
      {
        id: "item-1",
        productId: "p-rice",
        batchNumber: "QA-BATCH-001",
        acceptedQuantity: 60,
      },
    ],
    ...extra,
  });
  const names = (role, r) => actions("grns", user(role), r).map((a) => a.name);

  // Eligible REVIEWED + PENDING GRN for assigned warehouse roles
  for (const role of ["WAREHOUSE_MANAGER", "WAREHOUSE_STAFF"]) {
    const act = action("grns", role, grn(), "putaway");
    assert.equal(act?.name, "Putaway to Bin");
    assert.equal(act?.warehouse, "local");
    const [line] = initialLines(act);
    assert.deepEqual(
      payload(act, {}, [{ ...line, locationId: "bin-qa-b01", quantity: 60 }]),
      {
        entries: [
          {
            grnItemId: "item-1",
            locationId: "bin-qa-b01",
            quantity: 60,
          },
        ],
      },
    );
  }

  // Clean non-review GRN with PENDING putaway is eligible
  assert(
    names(
      "WAREHOUSE_STAFF",
      grn({ status: "RECEIVED", requiresReview: false }),
    ).includes("Putaway to Bin"),
  );

  // Unreviewed problematic GRN cannot be put away
  assert(
    !names(
      "WAREHOUSE_MANAGER",
      grn({ status: "RECEIVED", requiresReview: true }),
    ).includes("Putaway to Bin"),
  );
  assert(
    !names(
      "WAREHOUSE_STAFF",
      grn({ status: "RECEIVED", requiresReview: true }),
    ).includes("Putaway to Bin"),
  );

  // Completed or NOT_REQUIRED cannot be put away
  assert(
    !names(
      "WAREHOUSE_MANAGER",
      grn({ putawayStatus: "COMPLETED", pendingPutawayQuantity: 0 }),
    ).includes("Putaway to Bin"),
  );
  assert(
    !names(
      "WAREHOUSE_MANAGER",
      grn({ putawayStatus: "NOT_REQUIRED", pendingPutawayQuantity: 0 }),
    ).includes("Putaway to Bin"),
  );

  // Unassigned warehouse and unauthorized roles cannot put away
  assert.deepEqual(
    names("WAREHOUSE_MANAGER", grn({ warehouseId: "other" })),
    [],
  );
  assert.deepEqual(names("WAREHOUSE_STAFF", grn({ warehouseId: "other" })), []);
  for (const role of [
    "ADMIN",
    "PURCHASE_MANAGER",
    "SALES_OFFICER",
    "DRIVER",
    "SUPPLIER",
    "CUSTOMER",
  ]) {
    assert.deepEqual(names(role, grn()), []);
  }

  // Optional inline bin on Receive goods: allowed only when clean
  const receive = action(
    "purchase-orders",
    "WAREHOUSE_MANAGER",
    {
      warehouseId: "local",
      status: "SENT",
      items: [{ productId: "p", quantity: 60, acceptedQuantity: 0 }],
    },
    "grns",
  );
  assert.equal(receive?.warehouse, "local");
  const [grnLine] = initialLines(receive);
  const cleanWithBin = payload(receive, {}, [
    { ...grnLine, acceptedQuantity: 60, locationId: "bin-qa-b01" },
  ]);
  assert.equal(cleanWithBin.items[0].locationId, "bin-qa-b01");
  const damagedWithBin = payload(receive, {}, [
    {
      ...grnLine,
      acceptedQuantity: 58,
      damagedQuantity: 2,
      locationId: "bin-qa-b01",
    },
  ]);
  assert.equal(damagedWithBin.items[0].locationId, undefined);
});
test("editing a DRAFT PO normalizes ISO expectedDate to YYYY-MM-DD without shifting", () => {
  const existing = {
    id: "po-d88466",
    poNumber: "PO-20261223-D88466",
    status: "DRAFT",
    supplierId: "supplier",
    warehouseId: "local",
    expectedDate: "2030-06-15T00:00:00.000Z",
    version: 1,
    items: [{ productId: "p-rice", quantity: 50, unitPrice: 900 }],
  };
  const edit = editor("purchase-orders", user("ADMIN"), "local", existing);
  assert.equal(edit.initial.expectedDate, "2030-06-15");

  // Unchanged expectedDate (even if raw ISO string is passed directly)
  const unchanged = payload(
    edit,
    { ...existing, expectedDate: "2030-06-15T00:00:00.000Z" },
    [{ productId: "p-rice", quantity: 80, unitPrice: 950 }],
  );
  assert.equal(unchanged.expectedDate, "2030-06-15");
  assert.equal(unchanged.items[0].quantity, 80);
  assert.equal(unchanged.items[0].unitPrice, 950);
  assert.equal(
    unchanged.items[0].quantity * unchanged.items[0].unitPrice,
    76000,
  );
  assert.equal(unchanged.version, 1);

  // Changed expectedDate
  const changed = payload(edit, { ...existing, expectedDate: "2030-07-01" }, [
    { productId: "p-rice", quantity: 80, unitPrice: 950 },
  ]);
  assert.equal(changed.expectedDate, "2030-07-01");

  // Cleared optional expectedDate
  const cleared = payload(edit, { ...existing, expectedDate: "" }, [
    { productId: "p-rice", quantity: 80, unitPrice: 950 },
  ]);
  assert.equal(cleared.expectedDate, null);
});
test("Assign Driver & Dispatch RBAC, status guards, and dedicated driver lookup", () => {
  const so = (extra = {}) => ({
    id: "so-id-1",
    orderNumber: "SO-20261223-A4844E",
    warehouseId: "local",
    status: "PACKED",
    version: 4,
    shipment: {
      id: "shp-id-1",
      shipmentNumber: "SHP-20261223-819191",
      status: "PACKED",
      version: 9,
    },
    ...extra,
  });

  // ADMIN and assigned WAREHOUSE_MANAGER can dispatch when both SO and shipment are PACKED
  assert.equal(canDispatch(user("ADMIN"), so(), so().shipment), true);
  assert.equal(
    canDispatch(user("WAREHOUSE_MANAGER"), so(), so().shipment),
    true,
  );

  // Unassigned WAREHOUSE_MANAGER cannot dispatch
  assert.equal(
    canDispatch(
      user("WAREHOUSE_MANAGER"),
      so({ warehouseId: "other" }),
      so().shipment,
    ),
    false,
  );

  // Unauthorized roles cannot dispatch
  for (const role of [
    "WAREHOUSE_STAFF",
    "SALES_OFFICER",
    "DRIVER",
    "PURCHASE_MANAGER",
    "SUPPLIER",
    "CUSTOMER",
  ]) {
    assert.equal(canDispatch(user(role), so(), so().shipment), false);
  }

  // Hidden after DISPATCHED or if shipment is not PACKED
  assert.equal(
    canDispatch(user("ADMIN"), so({ status: "DISPATCHED" }), so().shipment),
    false,
  );
  assert.equal(
    canDispatch(user("ADMIN"), so(), {
      ...so().shipment,
      status: "DISPATCHED",
    }),
    false,
  );
  assert.equal(canDispatch(user("ADMIN"), so({ status: "PICKING" })), false);

  // actions("sales-orders") uses /users/drivers (not /users) and sends salesOrder.version
  for (const role of ["ADMIN", "WAREHOUSE_MANAGER"]) {
    const dispatchAction = action("sales-orders", role, so(), "dispatch");
    assert.equal(dispatchAction?.name, "Assign Driver & Dispatch");
    assert.equal(dispatchAction?.path, "/sales-orders/so-id-1/dispatch");
    const [driverField] = dispatchAction.fields(so());
    assert.equal(driverField.path, "/users/drivers");
    assert.equal(driverField.params.warehouseId, "local");
    assert.deepEqual(payload(dispatchAction, { driverId: "drv-1" }, []), {
      driverId: "drv-1",
      version: 4,
    });
  }
  assert.equal(
    action(
      "sales-orders",
      "WAREHOUSE_MANAGER",
      so({ warehouseId: "other" }),
      "dispatch",
    ),
    undefined,
  );
});
test("deliveryAddresses normalizes null, empty, single, and multiple addresses", () => {
  assert.deepEqual(deliveryAddresses(null), []);
  assert.deepEqual(deliveryAddresses(undefined), []);
  assert.deepEqual(deliveryAddresses([]), []);
  assert.deepEqual(deliveryAddresses(["  Sonadanga, Khulna, Bangladesh  "]), [
    "Sonadanga, Khulna, Bangladesh",
  ]);
  assert.deepEqual(
    deliveryAddresses([
      "Sonadanga, Khulna, Bangladesh",
      "Khalishpur, Khulna, Bangladesh",
    ]),
    ["Sonadanga, Khulna, Bangladesh", "Khalishpur, Khulna, Bangladesh"],
  );
  assert.deepEqual(
    deliveryAddresses(["", "  ", { line1: "House 1", city: "Khulna" }]),
    ["House 1, Khulna"],
  );
  // DRIVER cannot read sales-orders directly, so Shipment Details must rely on shipment payload
  assert.equal(allowed("sales-orders", "DRIVER"), false);
  assert.equal(allowed("sales-orders", "ADMIN"), true);
  assert.equal(allowed("sales-orders", "WAREHOUSE_MANAGER"), true);
});
test("refunds cover settled card payments up to the amount left", () => {
  const paid = {
    method: "STRIPE",
    status: "PARTIALLY_REFUNDED",
    amount: "50.00",
    refundedAmount: "19.90",
  };
  const refund = action("payments", "SALES_OFFICER", paid, "refund");
  assert.equal(refund.initial.amount, "30.10");
  assert.throws(() => payload(refund, { amount: "30.11" }, []));
  assert.deepEqual(payload(refund, { amount: "30.10" }, []), { amount: 30.1 });
  for (const other of [
    { method: "CASH", status: "SUCCEEDED" },
    { status: "PENDING" },
    { status: "REFUNDED" },
  ])
    assert(!action("payments", "ADMIN", { ...paid, ...other }, "refund"));
});
test("validation errors name the input and line they belong to", () => {
  const order = editor("sales-orders", user("ADMIN"), "w");
  const caught = (form, lines) => {
    try {
      payload(order, form, lines);
    } catch (e) {
      return [e.field, e.line];
    }
  };
  const line = { productId: "p", quantity: "1" };
  assert.deepEqual(caught({ warehouseId: "w" }, [line]), [
    "customerId",
    undefined,
  ]);
  const form = { warehouseId: "w", customerId: "c" };
  assert.deepEqual(caught(form, [line, { productId: "q" }]), ["quantity", 1]);
  assert.deepEqual(caught(form, [line, line]), ["productId", 1]);
});
test("AI screens follow API roles and notifications link to them", () => {
  const id = "3f0c8a52-6f0b-4d0e-9a51-0f2f4f3b7c11";
  const access = (key) => roles.filter((r) => allowed(key, r));
  assert.deepEqual(access("restock"), ["ADMIN", "PURCHASE_MANAGER"]);
  assert.deepEqual(access("anomalies"), ["ADMIN", "WAREHOUSE_MANAGER"]);
  assert.equal(access("copilot").length, 5);
  assert.equal(destination({ anomalyId: id }, "ADMIN"), `/anomalies/${id}`);
  assert.equal(destination({ agentRunId: id }, "ADMIN"), `/restock/${id}`);
  assert.equal(destination({ anomalyId: id }, "SALES_OFFICER"), undefined);
});
test("invitations can be resent only while a partner is still invited", () => {
  const partner = (status) => ({ user: { status } });
  for (const section of ["suppliers", "customers"]) {
    assert(action(section, "ADMIN", partner("INVITED"), "resend-invite"));
    assert(!action(section, "ADMIN", partner("ACTIVE"), "resend-invite"));
  }
});
test("deliberate service messages are shown but server internals are not", () => {
  assert.match(
    normalizeError(503, { message: "AI service is not configured." }).message,
    /not configured/,
  );
  assert.match(
    normalizeError(500, { message: "relation missing" }).message,
    /try again later/,
  );
  assert.match(
    normalizeError(502, { message: "prisma.user failed" }).message,
    /try again later/,
  );
});
test("items without a barcode can be picked by product", () => {
  const items = [
    { productId: "done", quantity: 2, pickedQuantity: 2 },
    { productId: "left", quantity: 2, pickedQuantity: 1 },
  ];
  const find = (list) =>
    actions("sales-orders", user("WAREHOUSE_STAFF"), {
      id: "record",
      status: "PICKING",
      items: list,
    });
  const pick = find(items).find((a) => a.name === "Pick by product");
  assert.deepEqual(payload(pick, { ...pick.initial }, []), {
    productId: "left",
    quantity: 1,
  });
  assert.deepEqual(
    find([items[0]]).map((a) => a.name),
    ["Pack order"],
  );
});

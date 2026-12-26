import type { Method, Params } from "./apiClient";
import {
  admin,
  assigned,
  at,
  balance,
  buying,
  customer,
  driver,
  handling,
  isPoCreator,
  locationTypes,
  manager,
  methods,
  num,
  type Row,
  roles,
  row,
  rows,
  selling,
  staff,
  str,
  supervisors,
  supplier,
  today,
  type User,
} from "./domain";

export type Field = {
  key: string;
  label?: string;
  kind?:
    | "number"
    | "money"
    | "check"
    | "date"
    | "datetime-local"
    | "file"
    | "email"
    | "url"
    | "area"
    | "lines"
    | "uuid"
    | "select"
    | "multi"
    | "tel"
    | "barcode";
  required?: boolean;
  max?: number;
  min?: number;
  future?: boolean;
  nullable?: boolean;
  options?: readonly string[];
  choices?: Row[];
  path?: string;
  params?: Params;
  valueKey?: string;
  disabled?: boolean;
  hint?: string;
};
type Fields = (record: Row) => Field[];
export type Action = {
  name: string;
  path: string;
  method: Method;
  note?: string;
  danger?: boolean;
  initial?: Row;
  fixed?: Row;
  fields?: Fields;
  lines?:
    | "sales"
    | "purchase"
    | "transfer"
    | "supplier"
    | "receive"
    | "putaway"
    | "return"
    | "grn"
    | "levels";
  source?: Row[];
  warehouse?: string;
  upload?: boolean;
  repeat?: boolean;
  /** The response carries a Stripe checkout link to continue to. */
  checkout?: boolean;
  success?: (data: Row) => string;
};
export const text = (key: string, required = false, max = 255): Field => ({
  key,
  required,
  max,
});
const long = (key: string, required = false, max = 2000): Field => ({
  ...text(key, required, max),
  kind: "area",
});
export const choice = (
  key: string,
  options: string | readonly string[],
  required = true,
): Field => ({
  key,
  kind: "select",
  options: typeof options === "string" ? options.split(" ") : options,
  required,
});
export const lookup = (
  key: string,
  path: string,
  params: Params = {},
  required = true,
): Field => ({ key, path, params, kind: "select", required });
export const qty = (key: string, min = 0, max?: number): Field => ({
  key,
  kind: "number",
  required: true,
  min,
  max,
});
const check = (key: string): Field => ({ key, kind: "check" });
export const price = (key: string, required = true): Field => ({
  key,
  required,
  kind: "money",
  min: 0,
});
const future = (key: string, required = false): Field => ({
  key,
  kind: "date",
  future: true,
  required,
});
const image = (key: string): Field => ({
  key,
  kind: "file",
  required: true,
  hint: "Image up to 5 MB",
});
const addresses: Field = {
  key: "deliveryAddresses",
  kind: "lines",
  hint: "One address per line",
};
const photos: Field = {
  key: "photos",
  kind: "lines",
  label: "Damage photo URLs",
  hint: "One image URL per line, up to 20",
};
const reason = long("reason", true);
const notes = long("notes", false, 4000);
const name = text("name", true);
const email: Field = { key: "email", kind: "email", required: true };
const phone: Field = {
  ...text("phone", false, 30),
  kind: "tel",
  nullable: true,
};
const active = check("isActive");
const warehouses = lookup("warehouseId", "/warehouses", { isActive: true });
const bin = (warehouse: unknown) => ({
  ...lookup("locationId", `/warehouses/${warehouse}/locations`, {
    type: "BIN",
    isActive: true,
  }),
  label: "Destination bin",
});
const partyFields = (role: unknown): Field[] =>
  role === supplier
    ? [
        text("companyName", true),
        text("contactPerson"),
        long("address"),
        text("paymentTerms"),
      ]
    : role === customer
      ? [text("contactPerson"), long("billingAddress"), addresses]
      : role === driver
        ? [text("vehicleNumber", false, 50), text("licenceNumber", false, 100)]
        : [];
function account(r: Row): Row {
  return {
    ...row(r.supplier),
    ...row(r.customer),
    ...r,
    warehouseIds: rows(r.warehouses).map((w) => w.warehouseId),
  };
}
function action(
  name: string,
  path: string,
  method: Method,
  fields?: Field[],
  extra: Partial<Action> = {},
): Action {
  return { name, path, method, fields: () => fields || [], ...extra };
}
export function editor(
  section: string,
  user: User,
  warehouse: string,
  r: Row = {},
): Action | undefined {
  const role = user.role,
    edit = !!r.id;
  const path =
    (section === "locations" && !edit ? `/warehouses/${warehouse}` : "") +
    "/" +
    section +
    (edit ? `/${r.id}` : "");
  const initial: Row = {
    isActive: true,
    warehouseId: warehouse,
    sourceWarehouseId: warehouse,
    ...r,
  };
  const create = (
    label: string,
    fields: Field[],
    extra: Partial<Action> = {},
  ) =>
    action(
      (edit ? "Edit " : "Create ") + label,
      path,
      edit ? "PATCH" : "POST",
      fields,
      { initial, ...extra },
    );
  const version = edit ? { version: r.version } : {};
  switch (section) {
    case "company":
      if (role === admin)
        return action(
          edit ? "Edit company" : "Set up company",
          "/company",
          "PATCH",
          [
            name,
            long("address"),
            phone,
            { ...email, required: false },
            { key: "website", kind: "url" },
            { key: "logoUrl", kind: "url", max: 2048 },
            text("currency", false, 10),
            text("timezone", false, 64),
          ],
          { initial: r },
        );
      break;
    case "profile":
      return action(
        "Edit profile",
        "/users/me/profile",
        "PATCH",
        [name, phone, ...partyFields(role)],
        { initial: account(user) },
      );
    case "users":
      if (role === admin)
        return create("user", [], {
          name: edit ? "Edit user" : "Invite user",
          initial: account(r),
          fields: (v) => [
            name,
            email,
            phone,
            choice("role", roles),
            ...(v.role !== customer && v.role !== supplier
              ? [
                  text("employeeCode", false, 50),
                  {
                    ...lookup("warehouseIds", "/warehouses", {}, false),
                    kind: "multi" as const,
                    label: "Assigned warehouses",
                  },
                ]
              : []),
            ...partyFields(v.role),
          ],
        });
      break;
    case "warehouses":
      if (role === admin)
        return create("warehouse", [
          name,
          text("code", true, 50),
          text("city", false, 100),
          phone,
          long("address"),
          active,
        ]);
      break;
    case "locations":
      if (role === admin && warehouse)
        return create("location", [], {
          fields: (v) => {
            const parentType =
              locationTypes.split(" ")[
                locationTypes.split(" ").indexOf(str(v, "type")) - 1
              ];
            return [
              ...(edit ? [] : [choice("type", locationTypes)]),
              text("code", true, 50),
              ...(!edit && parentType
                ? [
                    {
                      ...lookup(
                        "parentId",
                        `/warehouses/${warehouse}/locations`,
                        { type: parentType },
                      ),
                      label: `Parent ${parentType.toLowerCase()}`,
                    },
                  ]
                : []),
              ...(v.type === "BIN"
                ? [{ ...qty("capacity", 1), required: false }]
                : []),
              active,
            ];
          },
        });
      break;
    case "categories":
      if (role === admin)
        return create("category", [
          text("name", true, 150),
          long("description"),
          active,
        ]);
      break;
    case "units":
      if (role === admin)
        return create("unit", [
          text("name", true, 100),
          text("abbreviation", true, 20),
          long("description"),
          active,
        ]);
      break;
    case "products":
      if (buying.includes(role))
        return create(
          "product",
          [
            name,
            text("sku", true, 100),
            { ...text("barcode", false, 100), nullable: true },
            lookup("categoryId", "/categories"),
            lookup("unitId", "/units"),
            price("salePrice"),
            { ...price("costPrice", false), nullable: true },
            { key: "imageUrl", kind: "url", max: 2048, nullable: true },
            long("description", false, 4000),
            check("trackBatches"),
            active,
          ],
          {
            note: edit
              ? "SKU, barcode and batch tracking are locked by the server after stock or document activity."
              : undefined,
          },
        );
      break;
    case "customers":
    case "suppliers": {
      const isSupplier = section === "suppliers";
      if ((isSupplier ? buying : selling).includes(role))
        return create(
          isSupplier ? "supplier" : "customer",
          [
            { ...name, required: !isSupplier },
            email,
            phone,
            ...partyFields(isSupplier ? supplier : customer),
            ...(edit ? [active] : []),
          ],
          {
            name:
              (edit ? "Edit " : "Invite ") +
              (isSupplier ? "supplier" : "customer"),
            initial: { ...row(r.user), ...r },
          },
        );
      break;
    }
    case "purchase-orders":
      if (buying.includes(role) && (!edit || r.status === "DRAFT"))
        return create(
          "purchase order",
          [
            lookup("supplierId", "/suppliers", { isActive: true }),
            warehouses,
            { ...future("expectedDate"), nullable: true },
            notes,
          ],
          {
            lines: "purchase",
            fixed: version,
            source: rows(r.items),
            initial: {
              ...initial,
              expectedDate:
                typeof r.expectedDate === "string"
                  ? r.expectedDate.slice(0, 10)
                  : r.expectedDate,
            },
          },
        );
      break;
    case "sales-orders":
      if (
        (selling.includes(role) || (!edit && role === customer)) &&
        (!edit || r.status === "PENDING")
      )
        return create("sales order", [], {
          fields: (v) => [
            ...(!edit && role !== customer
              ? [lookup("customerId", "/customers", { isActive: true })]
              : []),
            ...(role === customer
              ? [
                  {
                    ...warehouses,
                    path: undefined,
                    choices: rows(v._warehouses),
                    required: false,
                    label: "Fulfillment warehouse",
                  },
                  {
                    key: "warehouseCode",
                    kind: "uuid" as const,
                    label: "Warehouse ID",
                    hint: "Use an ID supplied by sales if your warehouse isn’t listed.",
                    required: !v.warehouseId,
                    disabled: !!v.warehouseId,
                  },
                ]
              : [warehouses]),
            notes,
          ],
          lines: "sales",
          fixed: version,
          source: rows(r.items),
          note: "Stock is reserved only after the order is confirmed.",
        });
      break;
    case "transfers":
      if (handling.includes(role) && !edit)
        return create(
          "transfer",
          [
            { ...warehouses, key: "sourceWarehouseId" },
            { ...warehouses, key: "destinationWarehouseId", required: false },
            {
              key: "destinationCode",
              kind: "uuid",
              required: false,
              label: "Other destination ID",
              hint: "For a destination outside your assigned list, request its ID from your administrator.",
            },
            { ...notes, label: "Transfer reason", required: true },
          ],
          { lines: "transfer" },
        );
      break;
    case "inventory":
      if (supervisors.includes(role))
        return action("Adjust stock", "/inventory/adjustments", "POST", [], {
          initial,
          danger: true,
          note: "Enter a signed change. Positive numbers add stock and negative numbers remove it.",
          fields: (v) => [
            ...(edit
              ? []
              : [
                  warehouses,
                  { ...bin(v.warehouseId), disabled: !v.warehouseId },
                  lookup("productId", "/products"),
                  {
                    key: "batchId",
                    kind: "uuid" as const,
                    required: !!at(v, "product.trackBatches"),
                    disabled: !at(v, "product.trackBatches"),
                    label: "Batch ID (tracked products)",
                  },
                ]),
            { ...qty("quantityChange"), min: undefined },
            long("reason", true, 1000),
            long("note"),
          ],
          fixed: edit
            ? {
                warehouseId: r.warehouseId,
                locationId: r.locationId,
                productId: r.productId,
                batchId: r.batchId,
              }
            : {},
        });
  }
}
export function actions(section: string, user: User, r: Row, warehouse = "") {
  const role = user.role,
    path = `/${section}/${r.id}`,
    s = str(r, "status"),
    items = rows(r.items),
    out: Action[] = [];
  const edit = editor(section, user, warehouse, r);
  if (edit) out.push(edit);
  const step = (
    name: string,
    suffix: string,
    fields: Field[] = [],
    extra: Partial<Action> = {},
    method: Method = "PATCH",
  ) =>
    out.push(
      action(name, `${path}/${suffix}`, method, fields, {
        fixed: { version: r.version },
        ...extra,
      }),
    );
  const cancel = () =>
    step("Cancel order", "cancel", [reason], { danger: true });
  if (section === "profile")
    out.push(
      action(
        "Upload photo",
        "/users/me/profile-image",
        "PATCH",
        [image("profileImage")],
        { upload: true },
      ),
    );
  if (section === "users" && role === admin) {
    if (s === "INVITED")
      step("Resend invitation", "resend-invite", [], { fixed: {} }, "POST");
    else if (r.id !== user.id)
      step(s === "ACTIVE" ? "Block user" : "Unblock user", "status", [], {
        danger: s === "ACTIVE",
        fixed: { status: s === "ACTIVE" ? "BLOCKED" : "ACTIVE" },
      });
  }
  if (
    section === "locations" &&
    role === admin &&
    !num(r, "_count.children") &&
    !num(r, "_count.inventories")
  )
    out.push(action("Delete location", path, "DELETE", [], { danger: true }));
  if (section === "products" && buying.includes(role)) {
    step(
      "Reorder levels",
      "reorder-levels",
      [],
      {
        lines: "levels",
        source: rows(r.reorderLevels),
        fixed: {},
        note: "Change thresholds for existing warehouses or add more warehouses.",
      },
      "PUT",
    );
    if (r.isActive)
      out.push(
        action("Deactivate product", path, "PATCH", [], {
          danger: true,
          fixed: { isActive: false },
        }),
      );
  }
  if (
    ((section === "suppliers" && buying.includes(role)) ||
      (section === "customers" && selling.includes(role))) &&
    at(r, "user.status") === "INVITED"
  )
    step("Resend invitation", "resend-invite", [], { fixed: {} }, "POST");
  if (section === "suppliers" && buying.includes(role))
    step(
      "Manage pricing",
      "products",
      [],
      {
        lines: "supplier",
        source: rows(r.products),
        fixed: {},
        note: "Review the full supplier catalog. Saving replaces the existing product list.",
      },
      "PUT",
    );
  if (section === "purchase-orders") {
    if (buying.includes(role)) {
      if (s === "DRAFT" && !isPoCreator(user, r))
        step("Approve order", "approve");
      if (s === "APPROVED") {
        step(
          "Send to supplier",
          "send",
          [],
          {
            fixed: {},
            note: "Marks the order as sent and emails a PDF purchase order to the supplier.",
          },
          "POST",
        );
        step("Reject approval", "reject", [reason], { danger: true });
      }
      if (["DRAFT", "APPROVED", "SENT"].includes(s) && !rows(r.grns).length)
        cancel();
      if (["RECEIVED", "PARTIALLY_RECEIVED"].includes(s))
        step("Close order", "close", [
          { ...reason, required: s !== "RECEIVED" },
        ]);
      if (s === "CLOSED" && !r.supplierRating)
        step(
          "Rate supplier",
          "rating",
          [qty("rating", 1, 5), long("comment")],
          { fixed: {} },
          "POST",
        );
    }
    if (["SENT", "PARTIALLY_RECEIVED"].includes(s)) {
      if (role === supplier)
        step(
          "Confirm delivery date",
          "confirm-date",
          [future("confirmedDeliveryDate", true)],
          { fixed: {} },
        );
      if (handling.includes(role) && assigned(user, r.warehouseId))
        out.push(
          action("Receive goods", "/grns", "POST", [photos], {
            fixed: { purchaseOrderId: r.id },
            warehouse: str(r, "warehouseId"),
            source: items.filter(
              (i) => num(i, "quantity") > num(i, "acceptedQuantity"),
            ),
            lines: "grn",
            note: "Record only the lines received. Expired units are recorded as damaged. Clean lines may optionally be put away directly into a bin.",
          }),
        );
    }
  }
  if (
    section === "grns" &&
    handling.includes(role) &&
    assigned(user, r.warehouseId)
  ) {
    if (role === manager && r.requiresReview && s !== "REVIEWED")
      step(
        "Review receipt",
        "review",
        [long("reviewNote", true, 4000), photos],
        { fixed: {}, initial: { photos: r.photos } },
      );
    const pending = items.filter(
      (i) => !i.putawayAt && !i.locationId && num(i, "acceptedQuantity") > 0,
    );
    const putawayEligible =
      (r.putawayStatus === "PENDING" ||
        (r.putawayStatus === undefined && pending.length > 0)) &&
      (!r.requiresReview || s === "REVIEWED") &&
      pending.length > 0;
    if (putawayEligible)
      step(
        "Putaway to Bin",
        "putaway",
        [],
        {
          lines: "putaway",
          warehouse: str(r, "warehouseId"),
          source: pending,
          fixed: {},
          note: "Allocate the full accepted quantity for each selected line into an active warehouse bin. Split a line across bins as needed.",
        },
        "POST",
      );
  }
  if (section === "transfers" && (handling.includes(role) || role === admin)) {
    if (assigned(user, r.sourceWarehouseId)) {
      if (s === "REQUESTED" && supervisors.includes(role)) {
        step("Approve transfer", "approve");
        step("Reject transfer", "reject", [reason], { danger: true });
      }
      if (["REQUESTED", "APPROVED"].includes(s))
        step("Cancel transfer", "cancel", [reason], { danger: true });
      if (s === "APPROVED" && handling.includes(role))
        step("Dispatch transfer", "dispatch");
    }
    if (
      s === "IN_TRANSIT" &&
      handling.includes(role) &&
      assigned(user, r.destinationWarehouseId)
    )
      step("Receive transfer", "receive", [], {
        lines: "receive",
        source: items,
        warehouse: str(r, "destinationWarehouseId"),
      });
  }
  if (section === "sales-orders") {
    if (s === "PENDING" && selling.includes(role))
      step("Confirm order", "confirm", [], {
        note: "Reserve all items together. If any item is short, the order will remain pending.",
      });
    if (
      (selling.includes(role) &&
        ["PENDING", "CONFIRMED", "PICKING", "PACKED"].includes(s)) ||
      (role === customer && ["PENDING", "CONFIRMED"].includes(s))
    )
      cancel();
    if (role === staff && ["CONFIRMED", "PICKING"].includes(s)) {
      const remaining = items.filter(
        (i) => num(i, "pickedQuantity") < num(i, "quantity"),
      );
      if (remaining.length) {
        step(
          "Scan barcode",
          "pick-scan",
          [
            { ...text("barcode", true, 100), kind: "barcode" },
            qty("quantity", 1),
          ],
          { repeat: true, fixed: {}, initial: { quantity: 1 } },
          "POST",
        );
        step(
          "Pick by product",
          "pick-scan",
          [
            {
              key: "productId",
              label: "Product",
              kind: "select",
              required: true,
              choices: remaining.map((i) => ({
                ...row(i.product),
                id: i.productId,
              })),
            },
            qty("quantity", 1),
          ],
          {
            fixed: {},
            initial: {
              productId: remaining.length === 1 ? remaining[0].productId : "",
              quantity: 1,
            },
            note: "For items with no barcode, or a label that won’t scan.",
          },
          "POST",
        );
      } else if (s === "PICKING") step("Pack order", "pack");
    }
    if (
      s === "PACKED" &&
      supervisors.includes(role) &&
      assigned(user, r.warehouseId) &&
      (!at(r, "shipment.status") || at(r, "shipment.status") === "PACKED")
    )
      step(
        "Assign Driver & Dispatch",
        "dispatch",
        [
          lookup("driverId", "/users/drivers", {
            warehouseId: str(r, "warehouseId"),
          }),
        ],
        { note: "Dispatch deducts stock and issues the invoice." },
        "POST",
      );
  }
  if (section === "shipments") {
    if (role === driver && user.id === r.driverId) {
      if (s === "DISPATCHED")
        step("Start transit", "status", [], {
          fixed: { status: "IN_TRANSIT" },
        });
      if (s === "IN_TRANSIT")
        step("Out for delivery", "status", [], {
          fixed: { status: "OUT_FOR_DELIVERY" },
        });
      if (s === "OUT_FOR_DELIVERY") {
        step(
          "Deliver with proof",
          "proof",
          [
            choice("proofType", "PHOTO SIGNATURE"),
            image("proof"),
            text("receivedByName"),
          ],
          { upload: true, fixed: {} },
          "POST",
        );
        step("Mark failed", "status", [reason], {
          danger: true,
          fixed: { status: "FAILED" },
        });
      }
    }
    if (s === "FAILED" && supervisors.includes(role)) {
      step(
        "Reschedule",
        "reschedule",
        [
          {
            key: "rescheduledFor",
            required: true,
            future: true,
            kind: "datetime-local",
          },
        ],
        { fixed: {} },
      );
      if (role === manager)
        step(
          "Inspect return",
          "return",
          [long("returnNote", false, 4000)],
          {
            source: rows(at(r, "salesOrder.items")),
            lines: "return",
            warehouse: str(r, "salesOrder.warehouseId"),
            fixed: {},
            danger: true,
            note: "Returning this shipment voids its invoice. Review all good and damaged quantities.",
          },
          "POST",
        );
    }
  }
  if (
    section === "invoices" &&
    selling.includes(role) &&
    ["UNPAID", "PARTIALLY_PAID"].includes(s) &&
    balance(r) > 0
  )
    step(
      "Record payment",
      "payments",
      [],
      {
        fixed: {},
        fields: (v) => [
          { ...price("amount"), min: 0.01, max: Math.min(1e9, balance(r)) },
          choice("method", methods),
          text("reference", v.method !== "CASH"),
          long("notes"),
        ],
        note: `Outstanding balance: ${balance(r).toFixed(2)}`,
      },
      "POST",
    );
  if (
    section === "invoices" &&
    role === customer &&
    ["UNPAID", "PARTIALLY_PAID"].includes(s) &&
    balance(r) > 0
  )
    step(
      "Pay online",
      "payments",
      [{ ...price("amount"), min: 0.01, max: balance(r) }],
      {
        fixed: { method: "STRIPE" },
        initial: { amount: balance(r).toFixed(2) },
        checkout: true,
        note: "You’ll continue to Stripe to pay by card, then return to this invoice.",
      },
      "POST",
    );
  if (
    section === "payments" &&
    selling.includes(role) &&
    r.method === "STRIPE" &&
    ["SUCCEEDED", "PARTIALLY_REFUNDED"].includes(s)
  ) {
    const refundable =
      Math.round((num(r, "amount") - num(r, "refundedAmount")) * 100) / 100;
    step(
      "Refund payment",
      "refund",
      [
        { ...price("amount"), min: 0.01, max: refundable },
        choice("reason", "requested_by_customer duplicate fraudulent", false),
        long("notes"),
      ],
      {
        fixed: {},
        danger: true,
        initial: { amount: refundable.toFixed(2) },
        note: `Returns money to the customer’s card. Up to ${refundable.toFixed(2)} can be refunded.`,
      },
      "POST",
    );
  }
  return out;
}
export const scanAnomalies: Action = action(
  "Run scan",
  "/ai/anomalies/scan",
  "POST",
  [
    {
      ...qty("windowDays", 1, 90),
      label: "Days to check",
      hint: "Compared with the 12 periods before it. 7 days suits most checks.",
    },
  ],
  {
    initial: { windowDays: 7 },
    success: (d) =>
      num(d, "created")
        ? `Scan finished. ${num(d, "created")} new to review.`
        : "Scan finished. Nothing new to review.",
  },
);
export const reviewAnomaly = (
  id: string,
  status: "CONFIRMED" | "FALSE_ALARM",
): Action =>
  action(
    status === "CONFIRMED" ? "Confirm anomaly" : "Mark as false alarm",
    `/ai/anomalies/${id}/review`,
    "PATCH",
    [{ ...long("note"), label: "What did you find?" }],
    {
      fixed: { status },
      note: "Your decision is final and is recorded with your name.",
    },
  );
export function lineFields(a: Action, line: Row, form: Row): Field[] {
  const product = {
    ...lookup("productId", "/products", { isActive: true }),
    label: "Product",
  };
  const quantity = qty("quantity", 1);
  const tracked = Boolean(at(line, "product.trackBatches"));
  const destination = bin(a.warehouse);
  switch (a.lines) {
    case "purchase":
      return [product, quantity, price("unitPrice")];
    case "sales":
      return [product, quantity];
    case "supplier":
      return [product, price("unitPrice"), qty("leadTimeDays"), active];
    case "levels":
      return [warehouses, qty("reorderLevel"), qty("safetyStock")];
    case "transfer":
      return [
        product,
        quantity,
        ...(tracked
          ? [
              {
                ...lookup("batchId", "/inventory", {
                  warehouseId: str(form, "sourceWarehouseId"),
                  productId: str(line, "productId"),
                }),
                valueKey: "batchId",
              },
            ]
          : []),
      ];
    case "putaway":
      return [destination, { ...quantity, max: num(line, "acceptedQuantity") }];
    case "grn": {
      const clean =
        num(line, "damagedQuantity") === 0 &&
        num(line, "shortQuantity") === 0 &&
        !(line.expiryDate && str(line, "expiryDate") < today());
      return [
        qty("acceptedQuantity"),
        qty("damagedQuantity"),
        qty("shortQuantity"),
        ...(tracked
          ? [
              text("batchNumber", true, 100),
              { key: "manufactureDate", kind: "date" as const },
              { key: "expiryDate", kind: "date" as const, required: true },
            ]
          : []),
        ...(clean && a.warehouse
          ? [
              {
                ...destination,
                label: "Destination bin (optional)",
                required: false,
                hint: "Leave blank to put away later, or select an active bin for immediate putaway.",
              },
            ]
          : []),
      ];
    }
    case "receive":
      return [
        qty("receivedQuantity"),
        qty("damagedQuantity"),
        {
          ...destination,
          required:
            num(line, "receivedQuantity") + num(line, "damagedQuantity") > 0,
        },
        long(
          "differenceReason",
          num(line, "receivedQuantity") + num(line, "damagedQuantity") !==
            num(line, "quantity"),
        ),
      ];
    case "return":
      return [
        qty("goodQuantity"),
        qty("damagedQuantity"),
        destination,
        ...(tracked
          ? [
              {
                key: "batchId",
                kind: "uuid" as const,
                required: true,
                hint: "Enter the original batch ID.",
              },
            ]
          : []),
      ];
    default:
      return [];
  }
}
export function initialLines(a: Action): Row[] {
  if (!a.lines) return [];
  if (!a.source?.length)
    return ["grn", "return", "putaway", "receive"].includes(a.lines)
      ? []
      : [{ quantity: 1, isActive: true, safetyStock: 0 }];
  return a.source.map((i) => {
    if (a.lines === "grn")
      return {
        ...i,
        remaining: num(i, "quantity") - num(i, "acceptedQuantity"),
        acceptedQuantity: 0,
        damagedQuantity: 0,
        shortQuantity: 0,
      };
    if (a.lines === "putaway") return { ...i, quantity: i.acceptedQuantity };
    if (a.lines === "receive")
      return { ...i, receivedQuantity: i.quantity, damagedQuantity: 0 };
    if (a.lines === "return")
      return { ...i, goodQuantity: i.quantity, damagedQuantity: 0 };
    return i;
  });
}
/** Replace a putaway item's lines with its suggested bin allocations, including splits. */
export function applyPutawaySuggestion(
  lines: Row[],
  item: Row,
  newKey: () => string = () => crypto.randomUUID(),
): Row[] {
  const grnItemId = str(item, "grnItemId");
  const suggestions = rows(item.suggestions).filter(
    (s) => str(s, "locationId") && num(s, "suggestedQuantity") > 0,
  );
  const first = lines.findIndex((line) => str(line, "id") === grnItemId);
  if (!grnItemId || first < 0 || !suggestions.length) return lines;
  const template = lines[first];
  const replacement = suggestions.map((s) => ({
    ...template,
    _key: newKey(),
    locationId: str(s, "locationId"),
    quantity: num(s, "suggestedQuantity"),
    location: {
      id: str(s, "locationId"),
      code: str(s, "code"),
      type: "BIN",
      capacity: s.capacity ?? null,
      usedQuantity: num(s, "usedQuantity"),
      freeSpace: s.freeSpace ?? null,
    },
  }));
  const before = lines
    .slice(0, first)
    .filter((line) => str(line, "id") !== grnItemId);
  const after = lines
    .slice(first + 1)
    .filter((line) => str(line, "id") !== grnItemId);
  return [...before, ...replacement, ...after];
}

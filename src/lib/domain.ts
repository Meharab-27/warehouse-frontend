import { t } from "./i18n";

export const roles = [
  "ADMIN",
  "PURCHASE_MANAGER",
  "WAREHOUSE_MANAGER",
  "WAREHOUSE_STAFF",
  "SALES_OFFICER",
  "DRIVER",
  "SUPPLIER",
  "CUSTOMER",
] as const;
export type Role = (typeof roles)[number];
export type Row = Record<string, unknown>;
export type User = Row & {
  id: string;
  name: string;
  email: string;
  role: Role;
  profileImage?: string;
  warehouses: {
    warehouseId: string;
    warehouse: { id: string; name: string; code: string; isActive: boolean };
  }[];
  supplier?: Row;
  customer?: Row;
};
export const [admin, buyer, manager, staff, sales, driver, supplier, customer] =
  roles;
export const buying: Role[] = [admin, buyer],
  handling: Role[] = [manager, staff],
  stock: Role[] = [admin, ...handling],
  supervisors: Role[] = [admin, manager],
  selling: Role[] = [admin, sales],
  internal: Role[] = [...stock, buyer, sales];
export const poStates =
  "DRAFT APPROVED SENT PARTIALLY_RECEIVED RECEIVED CLOSED CANCELLED";
export const soStates =
  "PENDING CONFIRMED PICKING PACKED DISPATCHED DELIVERED RETURNED CANCELLED";
export const movementTypes =
  "RECEIPT TRANSFER_OUT TRANSFER_IN DISPATCH RETURN ADJUSTMENT";
export const locationTypes = "ZONE RACK SHELF BIN";
export const methods = "CASH BANK_TRANSFER MOBILE_BANKING";
export const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
export function row(v: unknown): Row {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {};
}
export function rows(v: unknown): Row[] {
  return Array.isArray(v) ? v.map(row) : [];
}
export const at = (r: Row, key: string) =>
  key.split(".").reduce<unknown>((v, k) => row(v)[k], r);
export const str = (r: Row, key: string) => String(at(r, key) ?? "");
export const num = (r: Row, key: string) => Number(at(r, key) ?? 0);
export const money = (v: unknown) =>
  Number(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
/** Capacity, used quantity and free space for a bin row. */
export function binSpace(r: Row) {
  const used = num(r, "usedQuantity");
  const unlimited = r.capacity == null;
  const capacity = unlimited ? t("Unlimited") : r.capacity;
  const free = unlimited
    ? t("Unlimited")
    : r.freeSpace == null
      ? Math.max(0, Number(r.capacity) - used)
      : r.freeSpace;
  return t("Capacity {capacity} · Used {used} · Free {free}", {
    capacity: String(capacity),
    used,
    free: String(free),
  });
}
export const balance = (r: Row) =>
  r.status === "VOID"
    ? 0
    : Math.max(
        0,
        Math.round(num(r, "totalAmount") * 100) -
          Math.round(num(r, "paidAmount") * 100),
      ) / 100;
/** StockFlow shows every time in Dhaka time (UTC+6, no daylight saving). */
export const timeZone = "Asia/Dhaka";
/** Today's date in Dhaka as YYYY-MM-DD. */
export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
/** A `datetime-local` value ("YYYY-MM-DDTHH:mm"), read as Dhaka time. */
export const dhakaDateTime = (local: string) =>
  new Date(`${local.length === 16 ? `${local}:00` : local}+06:00`);
export const title = (key: string) => {
  const words = key
    .replace(/Id$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll(/[-_]/g, " ")
    .toLowerCase();
  return t(
    (words.charAt(0).toUpperCase() + words.slice(1)).replace(
      /\b(sku|po|grn|url|id|ai)\b/gi,
      (s) => s.toUpperCase(),
    ),
  );
};
export const label = (r: Row) =>
  [
    "poNumber",
    "orderNumber",
    "invoiceNumber",
    "transferNumber",
    "grnNumber",
    "shipmentNumber",
    "companyName",
    "name",
    "code",
    "productName",
    "product.name",
    "title",
    "reference",
    "invoice.invoiceNumber",
    "type",
  ]
    .map((key) => str(r, key))
    .find(Boolean) || "Details";
export function assigned(user: User, id: unknown) {
  return (
    !handling.includes(user.role) ||
    user.warehouses.some((w) => w.warehouseId === id)
  );
}
export function canView(user: User, key: string, r: Row) {
  if (
    user.role === customer &&
    ["invoices", "sales-orders", "shipments"].includes(key)
  )
    return (
      !!user.customer?.id &&
      (key === "shipments" ? at(r, "salesOrder.customerId") : r.customerId) ===
        user.customer.id
    );
  if (user.role === supplier && key === "purchase-orders")
    return !!user.supplier?.id && r.supplierId === user.supplier.id;
  if (user.role === driver && key === "shipments")
    return (
      r.driverId === user.id &&
      (!user.warehouses.length ||
        user.warehouses.some(
          (w) => w.warehouseId === at(r, "salesOrder.warehouseId"),
        ))
    );
  if (handling.includes(user.role)) {
    if (key === "transfers")
      return (
        assigned(user, r.sourceWarehouseId) ||
        assigned(user, r.destinationWarehouseId)
      );
    if (key === "shipments")
      return assigned(user, at(r, "salesOrder.warehouseId"));
    if (
      [
        "grns",
        "inventory",
        "movements",
        "sales-orders",
        "purchase-orders",
        "locations",
      ].includes(key)
    )
      return assigned(user, r.warehouseId);
    if (key === "warehouses") return assigned(user, r.id);
  }
  return true;
}
export type Section = {
  name: string;
  roles: readonly Role[];
  columns: string;
  sort?: string;
  filters?: string;
  states?: string;
  detail?: boolean;
  path?: string;
  group: string;
};
const section = (
  group: string,
  name: string,
  access: readonly Role[],
  columns = "",
  sort = "",
  filters = "",
  states = "",
  detail = false,
): Section => ({
  group,
  name,
  roles: access,
  columns,
  sort,
  filters,
  states,
  detail,
});
export const pages: Record<string, Section> = {
  dashboard: section("Workspace", "Overview", roles),
  tasks: section("Workspace", "My tasks", roles),
  products: section(
    "Workspace",
    "Products",
    [...internal, customer],
    "name sku category.name unit.abbreviation salePrice trackBatches isActive",
    "createdAt name sku salePrice",
    "categoryId isActive",
    "",
    true,
  ),
  inventory: section(
    "Workspace",
    "Inventory",
    internal,
    "product.name warehouse.name location.code batch.batchNumber quantityOnHand quantityReserved available quantityDamaged isExpired",
    "createdAt quantityOnHand quantityReserved",
    "warehouseId productId locationId batchId",
  ),
  floor: section("Workspace", "Warehouse floor", stock, "", "", "warehouseId"),
  movements: {
    ...section(
      "Workspace",
      "Stock movements",
      supervisors,
      "referenceNumber type product.name warehouse.name quantity createdAt",
      "createdAt quantity",
      "warehouseId productId type from to",
      movementTypes,
    ),
    path: "/inventory/movements",
  },
  suppliers: section(
    "Procurement",
    "Suppliers",
    buying,
    "companyName contactPerson user.email phone averageRating isActive",
    "createdAt companyName averageRating",
    "isActive",
    "",
    true,
  ),
  "purchase-orders": section(
    "Procurement",
    "Purchase orders",
    [...buying, ...handling, supplier],
    "poNumber supplier.companyName warehouse.name expectedDate totalAmount status",
    "createdAt poNumber totalAmount expectedDate",
    "status supplierId warehouseId from to",
    poStates,
    true,
  ),
  grns: section(
    "Procurement",
    "Goods receipts",
    [...buying, ...handling],
    "grnNumber purchaseOrder.poNumber warehouse.name createdAt requiresReview status putawayStatus pendingPutawayQuantity",
    "createdAt grnNumber status",
    "warehouseId purchaseOrderId from to",
    "",
    true,
  ),
  transfers: section(
    "Procurement",
    "Transfers",
    stock,
    "transferNumber sourceWarehouse.name destinationWarehouse.name createdAt status",
    "createdAt transferNumber status",
    "status sourceId destinationId from to",
    "REQUESTED APPROVED IN_TRANSIT RECEIVED REJECTED CANCELLED",
    true,
  ),
  customers: section(
    "Fulfillment",
    "Customers",
    selling,
    "name user.email contactPerson phone isActive",
    "createdAt name",
    "isActive",
    "",
    true,
  ),
  "sales-orders": section(
    "Fulfillment",
    "Sales orders",
    [...selling, ...handling, customer],
    "orderNumber customer.name warehouse.name createdAt totalAmount status",
    "createdAt orderNumber totalAmount",
    "status customerId warehouseId from to",
    soStates,
    true,
  ),
  shipments: section(
    "Fulfillment",
    "Shipments",
    [...selling, manager, driver, customer],
    "shipmentNumber salesOrder.orderNumber salesOrder.customer.name driver.name dispatchedAt status",
    "createdAt shipmentNumber status",
    "status driverId warehouseId",
    "PACKED DISPATCHED IN_TRANSIT OUT_FOR_DELIVERY DELIVERED FAILED RETURNED CANCELLED",
    true,
  ),
  invoices: section(
    "Fulfillment",
    "Invoices",
    [...selling, customer],
    "invoiceNumber customer.name issuedAt totalAmount paidAmount balance status",
    "issuedAt invoiceNumber totalAmount createdAt",
    "status customerId",
    "UNPAID PARTIALLY_PAID PAID VOID",
    true,
  ),
  payments: section(
    "Fulfillment",
    "Payments",
    selling,
    "invoice.invoiceNumber paidAt amount currency method reference status",
    "createdAt paidAt amount",
    "status method invoiceId customerId from to",
    "PENDING SUCCEEDED FAILED PARTIALLY_REFUNDED REFUNDED",
    true,
  ),
  reports: section("Insights", "Reports", [admin, buyer, manager]),
  copilot: section("Insights", "Ops Copilot", internal, "", "", "", "", true),
  restock: section(
    "Insights",
    "Restock agent",
    buying,
    "startedAt trigger status toolCalls finishedAt",
    "",
    "warehouseId",
    "",
    true,
  ),
  anomalies: section(
    "Insights",
    "Stock anomalies",
    supervisors,
    "title severity type valueAtStake detectedAt status",
    "",
    "warehouseId",
    "OPEN CONFIRMED FALSE_ALARM",
    true,
  ),
  forecasts: section(
    "Insights",
    "Forecasts",
    buying,
    "productName productSku warehouseName available incoming daysOfStock forecast change confidence suggestedOrder",
    "productName forecast suggestedOrder available",
    "warehouseId productId",
  ),
  warehouses: section(
    "Administration",
    "Warehouses",
    stock,
    "name code city phone isActive",
    "createdAt name code city",
    "isActive",
  ),
  locations: section(
    "Administration",
    "Locations",
    stock,
    "code type parent.code capacity usedQuantity freeSpace _count.children isActive",
    "code type createdAt",
    "type parentId isActive",
    locationTypes,
  ),
  categories: section(
    "Administration",
    "Categories",
    [admin],
    "name description isActive",
    "createdAt name",
    "isActive",
  ),
  units: section(
    "Administration",
    "Units",
    [admin],
    "name abbreviation description isActive",
    "createdAt name abbreviation",
    "isActive",
  ),
  users: section(
    "Administration",
    "Users",
    [admin],
    "name email role employeeCode status",
    "createdAt name email role status",
    "role status warehouseId",
    "INVITED ACTIVE BLOCKED",
    true,
  ),
  company: section("Administration", "Company", [admin]),
  audit: section(
    "Administration",
    "Activity log",
    [admin],
    "createdAt userName role action entity entityId",
    "",
    "userId entity",
    "auth users products inventory purchase-orders grns transfers sales-orders shipments invoices payments customers suppliers warehouses locations categories units company ai",
  ),
  usage: section("Administration", "AI usage", [admin]),
  notifications: section(
    "Account",
    "Notifications",
    roles,
    "title message type createdAt isRead",
    "",
    "isRead type",
    "STOCK EXPIRY PURCHASE TRANSFER SALES SHIPMENT SYSTEM",
  ),
  profile: section("Account", "My profile", roles),
  "change-password": section("Account", "Change password", roles),
};
export const reports: Record<string, Section> = {
  stock: section(
    "Reports",
    "Stock",
    supervisors,
    "warehouse productSku productName locationCode batchNumber expiryDate quantityOnHand quantityReserved quantityDamaged available",
    "",
    "warehouseId productId categoryId includeExpired",
  ),
  movements: section(
    "Reports",
    "Movements",
    supervisors,
    "createdAt type warehouse productSku productName quantity referenceNumber reason",
    "",
    "warehouseId productId type from to",
    movementTypes,
  ),
  "dead-stock": section(
    "Reports",
    "Dead stock",
    supervisors,
    "warehouse productSku productName quantityAvailable lastSaleAt daysSinceLastSale",
    "",
    "warehouseId days",
  ),
  expiry: section(
    "Reports",
    "Expiry",
    supervisors,
    "warehouse productName batchNumber expiryDate quantityOnHand available daysToExpiry status",
    "",
    "warehouseId productId days",
  ),
  purchases: section(
    "Reports",
    "Purchases",
    buying,
    "poNumber supplier warehouse status totalAmount expectedDate createdAt supplierRating",
    "",
    "warehouseId supplierId status from to",
    poStates,
  ),
  suppliers: section(
    "Reports",
    "Supplier performance",
    buying,
    "companyName contactPerson email totalOrders receivedOrders cancelledOrders totalPurchaseValue averageRating onTimeDeliveries lateDeliveries",
    "",
    "supplierId from to",
  ),
  sales: section(
    "Reports",
    "Sales",
    [admin],
    "orderNumber customer warehouse status totalAmount itemCount createdAt deliveredAt",
    "",
    "warehouseId customerId status from to",
    soStates,
  ),
};
export function allowed(key: string, role: Role) {
  return Object.hasOwn(pages, key) && pages[key].roles.includes(role);
}
export type NoticeTone = "success" | "warning" | "error";
export type DriverOption = {
  id: string;
  name: string;
  vehicleNumber?: string | null;
  licenceNumber?: string | null;
};
export function canDispatch(user: User, salesOrder: Row, shipment?: Row) {
  if (!supervisors.includes(user.role)) return false;
  if (salesOrder.status !== "PACKED") return false;
  const orderId = str(salesOrder, "id");
  const warehouseId = str(salesOrder, "warehouseId");
  if (!orderId || !warehouseId) return false;
  if (!assigned(user, warehouseId)) return false;
  const targetShipment =
    shipment ?? (salesOrder.shipment ? row(salesOrder.shipment) : undefined);
  if (targetShipment?.status && targetShipment.status !== "PACKED")
    return false;
  return true;
}
export function deliveryAddresses(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) =>
      typeof entry === "string"
        ? entry.trim()
        : Object.values(row(entry))
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim())
            .filter(Boolean)
            .join(", "),
    )
    .filter(Boolean);
}
export function isPoCreator(user: User, r: Row) {
  const creatorId = r.createdById ?? at(r, "createdBy.id");
  return creatorId !== undefined && creatorId !== null && creatorId === user.id;
}
export function emailFeedback(
  path: string,
  method: string,
  data: unknown,
  fallbackMessage?: string,
): { message: string; tone: NoticeTone } {
  const d = row(data);
  const isSendPo =
    method === "POST" && /^\/purchase-orders\/[^/]+\/send$/.test(path);
  const isInvite =
    method === "POST" &&
    (["/users", "/suppliers", "/customers"].includes(path) ||
      /^\/(?:users|suppliers|customers)\/[^/]+\/resend-invite$/.test(path));
  if (d.emailSent === false) {
    const errText = str(d, "emailError").trim();
    const errCode = str(d, "emailErrorCode").trim();
    const suffix =
      errText && errCode
        ? ` ${errText} (${errCode})`
        : errText || errCode
          ? ` ${errText || errCode}`
          : "";
    if (isSendPo)
      return {
        message:
          t(
            "Purchase order marked as sent, but the supplier email could not be delivered.",
          ) + suffix,
        tone: "warning",
      };
    if (isInvite)
      return {
        message:
          t("Record saved, but the invitation email could not be delivered.") +
          suffix,
        tone: "warning",
      };
    return {
      message: `${t(fallbackMessage || "Changes saved")}. ${t("The email could not be delivered.")}${suffix}`,
      tone: "warning",
    };
  }
  if (isSendPo && d.emailSent === true)
    return {
      message: fallbackMessage || "Purchase order sent to supplier by email.",
      tone: "success",
    };
  if (isInvite && d.emailSent === true)
    return {
      message: fallbackMessage || "Invitation sent by email.",
      tone: "success",
    };
  return { message: fallbackMessage || "Changes saved", tone: "success" };
}
export function destination(r: Row, role: Role) {
  for (const [field, key] of Object.entries({
    invoiceId: "invoices",
    shipmentId: "shipments",
    salesOrderId: "sales-orders",
    orderId: "sales-orders",
    purchaseOrderId: "purchase-orders",
    grnId: "grns",
    transferId: "transfers",
    productId: "products",
    paymentId: "payments",
    anomalyId: "anomalies",
    agentRunId: "restock",
  })) {
    const id = str(r, field);
    if (uuid.test(id) && allowed(key, role)) return `/${key}/${id}`;
  }
}

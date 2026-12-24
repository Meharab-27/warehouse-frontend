import fs from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { allowed, pages, roles } from "../.next/test/domain.js";
import {
  actions,
  editor,
  initialLines,
  lineFields,
} from "../.next/test/forms.js";
import { payload } from "../.next/test/validate.js";

if (!process.argv[2])
  throw new Error("Supply the path to the installed StockFlow API checkout.");
const backend = resolve(process.argv[2]);
const requireFromApi = createRequire(resolve(backend, "package.json"));
const { register } = await import(
  // require() resolves to the CommonJS build, which can't register ESM hooks.
  pathToFileURL(requireFromApi.resolve("tsx/esm/api").replace(/\.cjs$/, ".mjs"))
);
const unregister = register();
const root = `${resolve(backend, "src/app/module")}/`;
// Read validators and route definitions only. No server startup or HTTP mutations.
const registry = {},
  routes = [];
for (const dir of fs.readdirSync(root)) {
  const files = fs.readdirSync(root + dir);
  const schema = files.find((f) => f.endsWith(".validation.ts"));
  if (schema)
    Object.assign(
      registry,
      await import(pathToFileURL(`${root + dir}/${schema}`)),
    );
  const raw = fs
    .readFileSync(
      `${root + dir}/${files.find((f) => f.endsWith(".route.ts"))}`,
      "utf8",
    )
    .replace(/\s/g, "");
  const base =
    {
      warehouse: "warehouses",
      category: "categories",
      unit: "units",
      location: "locations",
    }[dir] || dir;
  for (const m of raw.matchAll(
    /router\.(get|post|patch|put|delete)\("([^"]+)",(.*?);/g,
  )) {
    const [, method, path, def] = m;
    const validate = def.match(/validateRequest\((\w+)\.(\w+)\)/);
    const access =
      def.match(/UserRole\.(\w+)/g)?.map((x) => x.slice(9)) || roles;
    routes.push({
      key: `${method.toUpperCase()} /${base}${path === "/" ? "" : path}`,
      access,
      validate,
    });
  }
}
const U = () => crypto.randomUUID(),
  id = U(),
  productId = U(),
  warehouseId = U(),
  destinationWarehouseId = U(),
  me = U(),
  passed = new Set(),
  errors = new Set();
function fill(fields, record) {
  for (const f of fields) {
    if (f.disabled) continue;
    const k = f.key;
    if (k === "destinationCode" || k === "warehouseCode" || k === "batchId")
      continue;
    if (f.kind === "file")
      record[k] = new File(["sample"], "qa.png", { type: "image/png" });
    else if (f.kind === "multi") record[k] = [warehouseId];
    else if (f.kind === "lines")
      record[k] =
        k === "photos" ? ["https://example.org/sample.png"] : ["test"];
    else if (f.kind === "check") record[k] = true;
    else if (f.kind === "uuid" || k.endsWith("Id"))
      record[k] =
        k === "destinationWarehouseId"
          ? destinationWarehouseId
          : k === "productId"
            ? productId
            : warehouseId;
    else if (f.kind === "email") record[k] = "test@example.org";
    else if (f.kind === "url") record[k] = "https://example.org";
    else if (f.kind === "date") record[k] = "2035-05-11";
    else if (f.kind === "datetime-local") record[k] = "2035-05-11T12:00";
    else if (f.kind === "money" || f.kind === "number")
      record[k] = ["shortQuantity", "damagedQuantity"].includes(k) ? 0 : 1;
    else if (f.options) record[k] = f.options[0];
    else record[k] = "test";
  }
}
function check(a, role) {
  const key = `${a.method} ${a.path.replaceAll(id, ":id").replaceAll(warehouseId, ":warehouseId")}`;
  const route = routes.find((r) => r.key === key);
  if (!route || !route.access.includes(role)) {
    errors.add(`${key} ${role} access mismatch`);
    return;
  }
  if (passed.has(`${key} ${role} ${a.name}`)) return;
  const v = route.validate;
  try {
    const form = { ...a.initial };
    fill(a.fields?.(form) || [], form);
    const lines = initialLines(a);
    for (const l of lines) fill(lineFields(a, l, form), l);
    const data = payload(a, form, lines);
    const body =
      data instanceof FormData
        ? Object.fromEntries(data.entries())
        : JSON.parse(JSON.stringify(data));
    delete body.proof;
    if (v) {
      const res = registry[v[1]][v[2]].safeParse({
        body,
        params: { id, warehouseId },
        query: {},
      });
      if (!res.success)
        throw Error(
          res.error.issues
            .map((e) => `${e.path.join(".")} ${e.message}`)
            .join(","),
        );
      for (const k in body)
        if (!(k in (res.data.body || {}))) throw Error(`dropped ${k}`);
    }
    passed.add(`${key} ${role} ${a.name}`);
  } catch (e) {
    errors.add(`${key} ${role} ${e.message}`);
  }
}
for (const role of roles) {
  const user = {
    id: me,
    role,
    warehouses: [{ warehouseId }, { warehouseId: destinationWarehouseId }],
  };
  for (const section of Object.keys(pages)) {
    if (!allowed(section, role)) continue;
    const create = editor(section, user, warehouseId);
    if (create) check(create, role);
    for (const status of [
      "DRAFT",
      "APPROVED",
      "SENT",
      "CLOSED",
      "INVITED",
      "ACTIVE",
      "BLOCKED",
      "REVIEWED",
      "SUBMITTED",
      "REQUESTED",
      "IN_TRANSIT",
      "PENDING",
      "CONFIRMED",
      "PICKING",
      "PACKED",
      "DISPATCHED",
      "OUT_FOR_DELIVERY",
      "FAILED",
      "UNPAID",
      "RECEIVED",
    ]) {
      const items = [
        {
          id: U(),
          productId,
          quantity: 1,
          pickedQuantity: status === "PICKING" ? 1 : 0,
          acceptedQuantity: status === "REVIEWED" ? 1 : 0,
        },
      ];
      for (const a of actions(
        section,
        user,
        {
          id,
          status,
          warehouseId,
          driverId: me,
          sourceWarehouseId: warehouseId,
          destinationWarehouseId,
          totalAmount: 12,
          requiresReview: true,
          productId,
          locationId: U(),
          batchId: null,
          items,
          salesOrder: { items, warehouseId },
          version: 2,
          isActive: true,
          role,
        },
        warehouseId,
      ))
        check(a, role);
    }
  }
}
console.log(
  "Validated action/role combinations",
  passed.size,
  "errors",
  errors.size,
  [...errors].slice(0, 15),
);
const used = new Set(
  [...passed].map((s) => s.split(" ").slice(0, 2).join(" ")),
);
console.log(
  "Unique methods and paths",
  used.size,
  "Excluded transitions",
  routes
    .filter((r) => !r.key.startsWith("GET") && !used.has(r.key))
    .map((r) => r.key),
);
unregister();
if (errors.size || used.size < 55) process.exitCode = 1;

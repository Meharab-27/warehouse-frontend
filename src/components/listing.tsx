import { useMutation } from "@tanstack/react-query";
import {
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";

import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { api, type Params } from "@/lib/apiClient";
import {
  admin,
  buying,
  canView,
  customer,
  driver,
  handling,
  methods,
  pages,
  type Role,
  type Row,
  reports,
  roles,
  type Section,
  selling,
  stock,
  str,
  supplier,
  uuid,
} from "@/lib/domain";
import {
  type Action,
  actions,
  choice,
  editor,
  type Field,
  lookup,
  qty,
} from "@/lib/forms";
import { useOrderRooms } from "@/lib/realtime";
import { FormDialog, Input, useOptions } from "./forms";
import { NotificationList, RecordDetails } from "./records";
import {
  Details,
  Dialog,
  DownloadButton,
  Header,
  Loading,
  Pagination,
  Problem,
  type Sort,
  SortSelect,
  Table,
  useData,
  useWorkspace,
} from "./shared";
import { Button } from "./ui/button";
import { Input as TextInput } from "./ui/input";
import { Skeleton } from "./ui/skeleton";

const ReportChart = dynamic(() => import("./report-chart"), {
  ssr: false,
  loading: () => (
    <div className="reportChart">
      <Skeleton className="h-[260px] w-full" />
    </div>
  ),
});

function filters(
  config: Section,
  role: Role,
  warehouse: string,
  params: Params,
) {
  const fields: Field[] = [];
  for (const key of config.filters?.split(" ") || []) {
    if (!key || key === "warehouseId") continue;
    if (
      role === customer &&
      ["customerId", "categoryId", "isActive", "driverId"].includes(key)
    )
      continue;
    if (role === supplier && key === "supplierId") continue;
    if (key === "driverId" && role !== admin) continue;
    if (
      ["supplierId", "customerId"].includes(key) &&
      !(key === "supplierId" ? buying : selling).includes(role)
    )
      continue;
    if (key === "parentId" && warehouse)
      fields.push(lookup(key, `/warehouses/${warehouse}/locations`));
    else if (key === "locationId") {
      if (warehouse && stock.includes(role))
        fields.push(
          lookup(key, `/warehouses/${warehouse}/locations`, {
            type: "BIN",
          }),
        );
      else
        fields.push({
          ...lookup(key, "/inventory", { warehouseId: warehouse }),
          valueKey: "locationId",
        });
    } else if (key === "batchId")
      fields.push({
        ...lookup(key, "/inventory", {
          warehouseId: warehouse,
          productId: params.productId,
        }),
        valueKey: "batchId",
      });
    else if (key === "days")
      fields.push(qty("days", config.name === "Expiry" ? 0 : 1, 3650));
    else if (key === "from" || key === "to") fields.push({ key, kind: "date" });
    else if (["status", "type"].includes(key))
      fields.push(choice(key, config.states || ""));
    else if (key === "method") fields.push(choice(key, `${methods} STRIPE`));
    else if (key === "role") fields.push(choice(key, roles));
    else if (key === "driverId")
      fields.push(lookup(key, "/users", { role: driver }));
    else if (key.endsWith("Id")) {
      const paths: Record<string, string> = {
        customerId: "customers",
        supplierId: "suppliers",
        categoryId: "categories",
        invoiceId: "invoices",
        purchaseOrderId: "purchase-orders",
        productId: "products",
        sourceId: "warehouses",
        destinationId: "warehouses",
      };
      if (paths[key]) fields.push(lookup(key, `/${paths[key]}`));
    } else fields.push(choice(key, "true false"));
  }
  // Sortable lists sort from their column headers instead.
  if (!config.sort)
    fields.push({
      ...choice("sortOrder", "desc asc"),
      label: "Order",
      choices: undefined,
    });
  return fields.map((f) => ({ ...f, required: false }));
}
function Barcode() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const find = useMutation({
    mutationFn: async () =>
      api<Row>(`/products/barcode/${encodeURIComponent(code.trim())}`),
    onSuccess: (res) => router.push(`/products/${res.data.id}`),
  });
  return (
    <form
      className="scan"
      onSubmit={(e) => {
        e.preventDefault();
        find.mutate();
      }}
    >
      <label className="inputIcon">
        <ScanBarcode />
        <TextInput
          required
          placeholder="Scan or type barcode"
          aria-label="Barcode"
          maxLength={100}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </label>
      <Button
        variant="outline"
        type="submit"
        disabled={find.isPending || !code.trim()}
      >
        Look up
      </Button>
      {find.error && <Problem error={find.error} />}
    </form>
  );
}
export function Listing({
  section,
  report,
  socket,
  places,
}: {
  section: string;
  report: string;
  socket?: Socket;
  places: Row[];
}) {
  const { user, warehouse, setWarehouse } = useWorkspace();
  const config = report ? reports[report] : pages[section];
  const params = useSearchParams();
  const location = section === "locations";
  const wh =
    location && places.some((r) => r.id === params.get("warehouseId"))
      ? String(params.get("warehouseId"))
      : warehouse;
  const path = location
    ? wh
      ? `/warehouses/${wh}/locations`
      : ""
    : report
      ? `/reports/${report}`
      : config.path || `/${section}`;
  const [page, setPage] = useState(1),
    [limit, setLimit] = useState(10);
  const [filter, setFilter] = useState<Params>(() => {
    const defaults: Params = {};
    if (section === "transfers" && wh) defaults.sourceId = wh;
    for (const key of config.filters?.split(" ") || []) {
      const value = params.get(key);
      if (
        value &&
        key !== "warehouseId" &&
        ((key.endsWith("Id") && uuid.test(value)) ||
          (key === "status" && config.states?.split(" ").includes(value)))
      )
        defaults[key] = value;
    }
    return defaults;
  });
  const [draft, setDraft] = useState(filter),
    [expanded, setExpanded] = useState(Object.keys(filter).length > 0);
  const [selected, setSelected] = useState<Row>(),
    [action, setAction] = useState<Action>();
  const [scan, setScan] = useState(false);
  const [receive, setReceive] = useState(false);
  const applied = {
    ...filter,
    ...(filter.to ? { to: `${filter.to}T23:59:59.999Z` } : {}),
    ...(wh && config.filters?.includes("warehouseId")
      ? { warehouseId: wh }
      : {}),
  };
  const result = useData(path, { ...applied, page, limit }, true, {
    keep: true,
  });
  const records = (result.data?.data || []).filter(
    (r) => report || canView(user, section, r),
  );
  const roomKey =
    section === "sales-orders"
      ? "id"
      : ["shipments", "invoices"].includes(section)
        ? "salesOrderId"
        : "";
  useOrderRooms(
    socket,
    roomKey ? records.map((r) => str(r, roomKey)).join(",") : "",
  );
  const total = result.data?.meta?.totalPages;
  useEffect(() => {
    // The last page can disappear when its records change or are removed.
    if (total && page > total) setPage(total);
  }, [total, page]);
  const sort: Sort | undefined = config.sort
    ? {
        keys: config.sort.split(" "),
        by: String(filter.sortBy || ""),
        order: String(filter.sortOrder || "desc"),
        change: (sortBy, sortOrder) => {
          const next = sortBy ? { sortBy, sortOrder } : {};
          const clear = ({ sortBy: _b, sortOrder: _o, ...rest }: Params) =>
            rest;
          setFilter({ ...clear(filter), ...next });
          setDraft({ ...clear(draft), ...next });
          setPage(1);
        },
      }
    : undefined;
  const filtering = Object.entries(filter).filter(
    ([k, v]) => v && !["searchTerm", "sortBy", "sortOrder"].includes(k),
  ).length;
  const narrowed = filtering > 0 || !!filter.searchTerm;
  const create = report ? undefined : editor(section, user, wh);
  const active = records.find((r) => r.id && r.id === selected?.id) ?? selected;
  const fields = filters(config, user.role, wh, draft);
  const invalidRange = !!(draft.from && draft.to && draft.from > draft.to);
  function apply(e: FormEvent) {
    e.preventDefault();
    if (invalidRange) return;
    setFilter({ ...draft, searchTerm: String(draft.searchTerm || "").trim() });
    setPage(1);
  }
  return (
    <>
      <Header
        name={
          section === "shipments" && user.role === driver
            ? "My deliveries"
            : pages[section].name
        }
        subtitle={
          section === "forecasts"
            ? "Average sales over the last three complete months. Suggested purchases account for safety stock, availability and incoming goods."
            : section === "inventory"
              ? "Inspect stock by product, location and batch."
              : section === "grns"
                ? "Receive purchase orders, review discrepancies and put away accepted stock."
                : undefined
        }
      >
        {report &&
          (["xlsx", "pdf"] as const).map((format) => (
            <DownloadButton
              key={format}
              path={`${path}/export`}
              params={{ ...applied, format }}
              name={`${report}.${format}`}
            >
              {format === "xlsx" ? "Excel" : "PDF"}
            </DownloadButton>
          ))}
        {section === "products" && stock.includes(user.role) && (
          <Button
            variant="outline"
            type="button"
            onClick={() => setScan(!scan)}
          >
            <ScanBarcode />
            Barcode
          </Button>
        )}
        {section === "grns" && handling.includes(user.role) && (
          <Button type="button" onClick={() => setReceive(true)}>
            <Plus />
            Receive goods
          </Button>
        )}
        {create && (
          <Button type="button" onClick={() => setAction(create)}>
            <Plus />
            {create.name}
          </Button>
        )}
      </Header>
      {scan && <Barcode />}
      {receive && (
        <ReceiptPicker
          warehouse={wh}
          close={() => setReceive(false)}
          select={(a) => {
            setReceive(false);
            setAction(a);
          }}
        />
      )}
      {report && (
        <div className="tabs">
          {Object.entries(reports)
            .filter(([, c]) => c.roles.includes(user.role))
            .map(([key, r]) => (
              <Link
                key={key}
                href={`/reports/${key}`}
                aria-current={report === key ? "page" : undefined}
              >
                {r.name}
              </Link>
            ))}
        </div>
      )}
      {location && !wh ? (
        <section className="panel pad">
          <h2>Select a warehouse to view locations</h2>
          <div className="actions">
            {places.map((r) => (
              <Button
                variant="outline"
                type="button"
                key={str(r, "id")}
                onClick={() => setWarehouse(str(r, "id"))}
              >
                {str(r, "name")}
              </Button>
            ))}
          </div>
        </section>
      ) : (
        <section className="panel" aria-busy={result.isFetching}>
          <form className="toolbar" onSubmit={apply}>
            {section !== "notifications" && (
              <label className="inputIcon">
                <Search />
                <TextInput
                  type="search"
                  aria-label="Search"
                  placeholder={`Search ${config.name.toLowerCase()}`}
                  value={String(draft.searchTerm || "")}
                  onChange={(e) =>
                    setDraft({ ...draft, searchTerm: e.target.value })
                  }
                />
              </label>
            )}
            <Button
              variant="outline"
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <SlidersHorizontal />
              Filters
              {filtering ? ` · ${filtering}` : ""}
            </Button>
            <Button
              variant="outline"
              type="submit"
              hidden={section === "notifications" && !expanded}
              disabled={invalidRange}
            >
              {expanded ? "Apply" : "Search"}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              type="button"
              title="Refresh"
              aria-label="Refresh"
              disabled={result.isFetching}
              onClick={() => result.refetch()}
            >
              <RefreshCw />
            </Button>
            {(narrowed || Object.values(draft).some(Boolean)) && (
              <Button
                variant="link"
                type="button"
                onClick={() => {
                  setDraft({});
                  setFilter({});
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
            {expanded && (
              <div className="filterGrid">
                {fields.map((f) => (
                  <Input
                    key={f.key}
                    field={f}
                    value={draft[f.key]}
                    filter
                    change={(v) =>
                      setDraft({
                        ...draft,
                        [f.key]: String(v),
                        ...(f.key === "productId" ? { batchId: "" } : {}),
                      })
                    }
                  />
                ))}
              </div>
            )}
            {invalidRange && (
              <p role="alert">Choose an end date on or after the start date.</p>
            )}
          </form>
          {result.error ? (
            <Problem error={result.error} retry={() => result.refetch()} />
          ) : result.isPending ? (
            <Loading />
          ) : section === "notifications" ? (
            <NotificationList records={records} />
          ) : (
            <>
              {result.data?.chart && (
                <ReportChart
                  chart={result.data.chart}
                  title={`${config.name} chart`}
                />
              )}
              {sort && <SortSelect sort={sort} />}
              <Table
                records={records}
                columns={config.columns}
                sort={sort}
                empty={
                  narrowed
                    ? "Nothing matches. Try a different search or reset the filters."
                    : `No ${config.name.toLowerCase()} yet`
                }
                href={config.detail ? (r) => `/${section}/${r.id}` : undefined}
                open={!config.detail ? (r) => setSelected(r) : undefined}
              />
            </>
          )}
          {result.data?.meta && (
            <Pagination
              meta={result.data.meta}
              change={(n, l) => {
                setPage(n);
                setLimit(l);
              }}
            />
          )}
        </section>
      )}
      {action && (
        <FormDialog action={action} close={() => setAction(undefined)} />
      )}
      {selected && active && (
        <Dialog name={config.name} close={() => setSelected(undefined)} drawer>
          {report ? (
            <div className="pad">
              <Details record={selected} fields={config.columns} />
            </div>
          ) : (
            <RecordDetails
              section={section}
              record={section === "forecasts" ? selected : active}
              close={() => setSelected(undefined)}
              socket={socket}
              warehouse={wh}
            />
          )}
        </Dialog>
      )}
    </>
  );
}

function ReceiptPicker({
  warehouse,
  close,
  select,
}: {
  warehouse: string;
  close: () => void;
  select: (action: Action) => void;
}) {
  const { user } = useWorkspace();
  const sent = useOptions("/purchase-orders", {
    warehouseId: warehouse,
    status: "SENT",
  });
  const partial = useOptions("/purchase-orders", {
    warehouseId: warehouse,
    status: "PARTIALLY_RECEIVED",
  });
  const eligible = [...(sent.data || []), ...(partial.data || [])].filter((r) =>
    canView(user, "purchase-orders", r),
  );
  return (
    <Dialog name="Choose a purchase order" close={close}>
      <div className="pad overflow-x-auto">
        {sent.error && (
          <Problem error={sent.error} retry={() => sent.refetch()} />
        )}
        {partial.error && (
          <Problem error={partial.error} retry={() => partial.refetch()} />
        )}
        {sent.isLoading || partial.isLoading ? (
          <Loading />
        ) : (
          <Table
            columns="poNumber supplier.companyName warehouse.name status"
            records={eligible}
            empty="No purchase orders awaiting receipt"
            open={(r) => {
              const receive = actions("purchase-orders", user, r).find(
                (a) => a.lines === "grn",
              );
              if (receive)
                select({ ...receive, name: `Receive ${r.poNumber}` });
            }}
          />
        )}
      </div>
    </Dialog>
  );
}

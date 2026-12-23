import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Truck } from "lucide-react";
import { type FormEvent, useId, useMemo, useState } from "react";
import { ApiError, api } from "@/lib/apiClient";
import { type DriverOption, num, type Row, row, rows, str } from "@/lib/domain";
import { useEligibleDrivers } from "@/lib/drivers";
import {
  Details,
  Dialog,
  Loading,
  Problem,
  useData,
  useWorkspace,
} from "./shared";

export function AssignDriverDispatchDialog({
  salesOrder: initialOrder,
  shipment: initialShipment,
  close,
}: {
  salesOrder: Row;
  shipment?: Row;
  close: (success?: boolean) => void;
}) {
  const { notify } = useWorkspace();
  const client = useQueryClient();
  const [driverId, setDriverId] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<Error>();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const selectId = useId();
  const searchId = useId();

  const salesOrderId = str(initialOrder, "id");
  const latestOrderQuery = useData<Row>(
    `/sales-orders/${salesOrderId}`,
    {},
    !!salesOrderId,
  );
  const order = latestOrderQuery.data?.data ?? initialOrder;
  const shipment =
    initialShipment ?? (order.shipment ? row(order.shipment) : undefined);
  const warehouseId = str(order, "warehouseId");

  const driversQuery = useEligibleDrivers(warehouseId, !!warehouseId);
  const drivers: DriverOption[] = driversQuery.data ?? [];

  const filteredDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter((d) =>
      [d.name, d.vehicleNumber, d.licenceNumber]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [drivers, search]);

  const selectedDriver = drivers.find((d) => d.id === driverId);
  const totalUnits = rows(order.items).reduce(
    (sum, item) => sum + num(item, "quantity"),
    0,
  );

  const orderVersion =
    typeof latestOrderQuery.data?.data?.version === "number"
      ? latestOrderQuery.data.data.version
      : undefined;

  const summary: Row = {
    orderNumber: str(order, "orderNumber") || "—",
    shipmentNumber:
      str(shipment ?? {}, "shipmentNumber") ||
      str(order, "shipment.shipmentNumber") ||
      "—",
    customerName: str(order, "customer.name") || "—",
    warehouseName: str(order, "warehouse.name") || "—",
    totalQuantity: totalUnits > 0 ? `${totalUnits} units` : "—",
  };

  const dispatch = useMutation({
    mutationFn: async () => {
      if (!selectedDriver)
        throw new Error("Select an active driver to continue.");
      if (orderVersion === undefined)
        throw new Error(
          "Order version is still loading. Wait a moment and try again.",
        );
      return api<Row>(`/sales-orders/${salesOrderId}/dispatch`, {
        method: "POST",
        body: {
          driverId: selectedDriver.id,
          version: orderVersion,
          idempotencyKey,
        },
      });
    },
    onSuccess: async (res) => {
      await client.invalidateQueries({ queryKey: ["data"] });
      const challan =
        str(row(res.data), "shipment.challanNumber") ||
        str(row(res.data), "challanNumber");
      const invoice = str(row(res.data), "invoice.invoiceNumber");
      const details = [
        challan ? `Challan ${challan}` : "",
        invoice ? `Invoice ${invoice}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      notify(
        details
          ? `Order dispatched successfully. ${details}`
          : res.message || "Order dispatched successfully.",
        "success",
      );
      close(true);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) {
        void client.invalidateQueries({ queryKey: ["data"] });
        void latestOrderQuery.refetch();
        setError(
          new Error(
            `${e.message} Order data has been refreshed. Please review before retrying.`,
          ),
        );
      } else {
        setError(
          e instanceof Error
            ? e
            : new Error("Dispatch failed. Please try again."),
        );
      }
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (dispatch.isPending) return;
    setError(undefined);
    dispatch.mutate();
  };

  const orderStatusOk = order.status === "PACKED";
  const shipmentStatusOk = !shipment?.status || shipment.status === "PACKED";
  const eligible = orderStatusOk && shipmentStatusOk;

  return (
    <Dialog
      name="Assign Driver & Dispatch"
      close={() => close()}
      busy={dispatch.isPending}
    >
      <form onSubmit={submit}>
        <div className="formBody stack">
          <Details
            record={summary}
            fields="orderNumber shipmentNumber customerName warehouseName totalQuantity"
          />

          {latestOrderQuery.error && (
            <Problem
              error={latestOrderQuery.error}
              retry={() => latestOrderQuery.refetch()}
            />
          )}

          {!eligible && (
            <div className="problem" role="alert">
              <span>
                This order or shipment is no longer in PACKED status (Order:{" "}
                {str(order, "status") || "unknown"}, Shipment:{" "}
                {str(shipment ?? {}, "status") || "unknown"}). Close and review
                the latest record.
              </span>
            </div>
          )}

          <fieldset disabled={dispatch.isPending || !eligible}>
            <div className="stack">
              <div>
                <label htmlFor={searchId}>Search active drivers</label>
                <div className="inputIcon">
                  <Search />
                  <input
                    id={searchId}
                    type="search"
                    placeholder="Filter by name, vehicle, or licence"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label htmlFor={selectId}>
                  Active driver <span className="star">*</span>
                </label>
                {driversQuery.error ? (
                  <Problem
                    error={driversQuery.error}
                    retry={() => driversQuery.refetch()}
                  />
                ) : driversQuery.isLoading ? (
                  <Loading />
                ) : !drivers.length ? (
                  <output className="notice">
                    No active drivers are assigned to{" "}
                    {str(order, "warehouse.name") || "this warehouse"}. Ask an
                    administrator to activate and assign a driver first.
                  </output>
                ) : (
                  <select
                    id={selectId}
                    required
                    value={driverId}
                    onChange={(e) => setDriverId(e.target.value)}
                  >
                    <option value="">Select an active driver…</option>
                    {filteredDrivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                        {d.vehicleNumber ? ` · ${d.vehicleNumber}` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {selectedDriver && (
                <div className="line">
                  <div className="lineHeading">
                    <strong className="inline">
                      <Truck />
                      {selectedDriver.name}
                    </strong>
                  </div>
                  <Details
                    record={{
                      vehicleNumber: selectedDriver.vehicleNumber || "—",
                      licenceNumber: selectedDriver.licenceNumber || "—",
                    }}
                    fields="vehicleNumber licenceNumber"
                  />
                </div>
              )}
            </div>
          </fieldset>

          <output className="notice">
            Confirming dispatch will:
            <ul>
              <li>Assign the selected driver to this shipment.</li>
              <li>Deduct the reserved stock from inventory.</li>
              <li>Release stock reservations for this order.</li>
              <li>Generate the delivery challan.</li>
              <li>Automatically generate an unpaid invoice.</li>
            </ul>
          </output>

          {error && <Problem error={error} />}
        </div>

        <div className="dialogActions">
          <button
            type="button"
            disabled={dispatch.isPending}
            onClick={() => close()}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="primary"
            disabled={
              dispatch.isPending ||
              !eligible ||
              !selectedDriver ||
              orderVersion === undefined ||
              latestOrderQuery.isFetching ||
              driversQuery.isLoading ||
              !!driversQuery.error
            }
          >
            {dispatch.isPending ? "Dispatching…" : "Confirm Dispatch"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

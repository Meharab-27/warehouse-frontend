import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Truck } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { ApiError, api } from "@/lib/apiClient";
import {
  type DriverOption,
  num,
  type Row,
  row,
  rows,
  str,
  uuid,
} from "@/lib/domain";
import { useEligibleDrivers } from "@/lib/drivers";
import { Picker } from "./picker";
import {
  Details,
  Dialog,
  Loading,
  Problem,
  useData,
  useWorkspace,
} from "./shared";
import { Button } from "./ui/button";
import { Input as TextInput } from "./ui/input";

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
  const [manualId, setManualId] = useState("");
  const [error, setError] = useState<Error>();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const selectId = useId();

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

  // Some API versions have no driver directory for managers. They can still
  // dispatch with an ID from an administrator; the server checks it.
  const noDirectory =
    driversQuery.error instanceof ApiError &&
    [400, 403, 404].includes(driversQuery.error.status);
  const selectedDriver: DriverOption | undefined = noDirectory
    ? uuid.test(manualId.trim())
      ? { id: manualId.trim(), name: "Driver from ID" }
      : undefined
    : drivers.find((d) => d.id === driverId);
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
      name="Assign driver and dispatch"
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
              <div className="field">
                <label htmlFor={selectId}>
                  Active driver <span className="star">*</span>
                </label>
                {noDirectory ? (
                  <>
                    <TextInput
                      id={selectId}
                      value={manualId}
                      placeholder="Driver ID"
                      autoComplete="off"
                      onChange={(e) => setManualId(e.target.value)}
                    />
                    <small>
                      The driver list isn’t available to your account. Ask an
                      administrator for the driver’s assignment ID, shown on
                      their user page.
                    </small>
                  </>
                ) : driversQuery.error ? (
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
                  <Picker
                    id={selectId}
                    field="driverId"
                    value={driverId}
                    change={setDriverId}
                    placeholder="Search by name, vehicle or licence…"
                    choices={drivers.map((d) => ({
                      value: d.id,
                      label: [d.name, d.vehicleNumber, d.licenceNumber]
                        .filter(Boolean)
                        .join(" · "),
                    }))}
                  />
                )}
              </div>

              {selectedDriver && !noDirectory && (
                <div className="line">
                  <div className="lineHeading">
                    <strong className="inlineRow">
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

          <output className="notice info">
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
          <Button
            variant="outline"
            type="button"
            disabled={dispatch.isPending}
            onClick={() => close()}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              dispatch.isPending ||
              !eligible ||
              !selectedDriver ||
              orderVersion === undefined ||
              latestOrderQuery.isFetching ||
              driversQuery.isLoading ||
              (!!driversQuery.error && !noDirectory)
            }
          >
            {dispatch.isPending ? "Dispatching…" : "Confirm dispatch"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

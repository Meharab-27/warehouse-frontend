import { MapPin, Navigation, NavigationOff } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { driver, num, type Row, row, str } from "@/lib/domain";
import { count, t } from "@/lib/i18n";
import { sharing } from "@/lib/sharing";
import type { Position } from "./driver-map";
import { useWorkspace } from "./shared";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";

const DriverMap = dynamic(() => import("./driver-map"), {
  ssr: false,
  loading: () => <Skeleton className="driverMap" />,
});
const active = ["DISPATCHED", "IN_TRANSIT", "OUT_FOR_DELIVERY"];
const words: Record<string, string> = {
  DISPATCHED: "Your order has left the warehouse",
  IN_TRANSIT: "Your order is on the way",
  OUT_FOR_DELIVERY: "Your order is arriving soon",
};
export const useSharing = () =>
  useSyncExternalStore(sharing.subscribe, sharing.now, sharing.none);

function ShareLocation({ shipment }: { shipment: Row }) {
  const id = str(shipment, "id");
  const state = useSharing();
  const mine = state?.shipmentId === id ? state : undefined;
  const on = !!mine && !["denied", "unavailable"].includes(mine.problem ?? "");
  return (
    <section className="panel pad shareLocation" data-on={on || undefined}>
      {on ? <Navigation /> : <MapPin />}
      <div>
        <h2>
          {on
            ? t("The customer can see where you are")
            : t("Share your live location")}
        </h2>
        <p>
          {mine?.problem === "denied"
            ? t(
                "Location access is off. Allow it in your browser’s site settings and try again.",
              )
            : mine?.problem === "unavailable"
              ? t("This device can’t share its location.")
              : mine?.problem === "waiting"
                ? t("Waiting for a signal. Sharing continues when it’s back.")
                : on
                  ? t(
                      "Keep StockFlow open. Sharing stops when the delivery is finished.",
                    )
                  : t(
                      "The customer and the office can follow this delivery on a map. Only while you share.",
                    )}
        </p>
      </div>
      <Button
        type="button"
        variant={on ? "outline" : "default"}
        onClick={() => (on ? sharing.stop() : sharing.start(id))}
      >
        {on ? <NavigationOff /> : <Navigation />}
        {on ? t("Stop sharing") : t("Share location")}
      </Button>
    </section>
  );
}
type Seen = Position & { at: string };
function LiveMap({ shipment }: { shipment: Row }) {
  const { user, socket } = useWorkspace();
  const id = str(shipment, "id");
  const saved: Seen | undefined =
    shipment.lastLatitude != null && shipment.lastLongitude != null
      ? {
          latitude: num(shipment, "lastLatitude"),
          longitude: num(shipment, "lastLongitude"),
          accuracy: num(shipment, "lastAccuracy"),
          at: str(shipment, "lastLocationAt"),
        }
      : undefined;
  const [seen, setSeen] = useState<Seen[]>([]),
    [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!socket) return;
    const moved = (data: unknown) => {
      const r = row(data);
      if (r.shipmentId !== id) return;
      setNow(Date.now());
      setSeen((list) => [
        ...list.slice(-300),
        {
          latitude: num(r, "latitude"),
          longitude: num(r, "longitude"),
          accuracy: num(r, "accuracy"),
          at: str(r, "at"),
        },
      ]);
    };
    socket.on("shipment:location", moved);
    return () => {
      socket.off("shipment:location", moved);
    };
  }, [socket, id]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(timer);
  }, []);
  const latest = seen.at(-1) ?? saved;
  const minutes = latest
    ? Math.max(0, Math.floor((now - Date.parse(latest.at)) / 60000))
    : 0;
  const customer = user.role === "CUSTOMER";
  if (!latest)
    return customer ? (
      <section className="panel pad">
        <h2>{t(words[str(shipment, "status")] ?? "Your delivery")}</h2>
        <p>
          {t("The map appears here when the driver shares their location.")}
        </p>
      </section>
    ) : null;
  return (
    <section className="panel">
      <div className="panelHead">
        <div>
          <h2>
            {customer
              ? t(words[str(shipment, "status")] ?? "Your delivery")
              : t("Driver’s location")}
          </h2>
          <small>
            {minutes < 1
              ? t("Updated just now")
              : count(
                  minutes,
                  "Updated 1 minute ago",
                  "Updated {n} minutes ago",
                )}
            {minutes >= 5 && ` · ${t("The driver may have no signal")}`}
          </small>
        </div>
      </div>
      <DriverMap
        position={latest}
        trail={[...(saved ? [saved] : []), ...seen].map((p) => [
          p.latitude,
          p.longitude,
        ])}
      />
    </section>
  );
}
/** Sharing for the driver, a live map for everyone else on the delivery. */
export function Tracking({ shipment }: { shipment: Row }) {
  const { user } = useWorkspace();
  const mine = user.role === driver && shipment.driverId === user.id;
  const open = active.includes(str(shipment, "status"));
  const id = str(shipment, "id");
  useEffect(() => {
    if (!open && sharing.now()?.shipmentId === id) sharing.stop();
  }, [open, id]);
  if (!open) return null;
  return mine ? (
    <ShareLocation shipment={shipment} />
  ) : (
    <LiveMap shipment={shipment} />
  );
}

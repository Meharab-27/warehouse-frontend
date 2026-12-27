import { ApiError, api } from "./apiClient";

/**
 * A driver's live location for one delivery. It lives outside the pages, so it
 * carries on while the driver looks at other screens.
 */
export type Sharing = {
  shipmentId: string;
  /** When the last position reached the server. */
  sentAt?: number;
  problem?: "denied" | "unavailable" | "waiting";
};
const every = 10000;
let state: Sharing | undefined;
let watch: number | undefined;
let lock: { release: () => Promise<void> } | undefined;
let last = 0;
const listeners = new Set<() => void>();
function set(next: Sharing | undefined) {
  state = next;
  for (const listener of listeners) listener();
}
async function keepAwake() {
  try {
    lock = await navigator.wakeLock?.request("screen");
  } catch {
    // The screen may still turn off. Positions resume when it's back on.
  }
}
const visible = () => {
  if (state && document.visibilityState === "visible") void keepAwake();
};
export const sharing = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  now: () => state,
  none: () => undefined,
  start(shipmentId: string) {
    sharing.stop();
    if (!navigator.geolocation)
      return set({ shipmentId, problem: "unavailable" });
    set({ shipmentId });
    last = 0;
    watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const now = Date.now();
        if (now - last < every) return;
        last = now;
        void api(`/shipments/${shipmentId}/location`, {
          method: "POST",
          body: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: Math.min(100000, Math.max(0, coords.accuracy)),
          },
          timeout: 9000,
        })
          .then(() => {
            if (state?.shipmentId === shipmentId)
              set({ shipmentId, sentAt: Date.now() });
          })
          .catch((e) => {
            if (state?.shipmentId !== shipmentId) return;
            // The delivery is finished or has gone to someone else.
            if (e instanceof ApiError && [403, 404, 409].includes(e.status))
              sharing.stop();
            else set({ ...state, problem: "waiting" });
          });
      },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) {
          sharing.stop();
          set({ shipmentId, problem: "denied" });
        } else if (state) set({ ...state, problem: "waiting" });
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );
    void keepAwake();
    document.addEventListener("visibilitychange", visible);
  },
  stop() {
    if (watch !== undefined) navigator.geolocation.clearWatch(watch);
    watch = undefined;
    void lock?.release().catch(() => {});
    lock = undefined;
    document.removeEventListener("visibilitychange", visible);
    if (state) set(undefined);
  },
};

import { useQueryClient } from "@tanstack/react-query";
import { CloudUpload, Trash2, WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { count, t } from "@/lib/i18n";
import {
  discardUnsent,
  fieldRoles,
  openOutbox,
  outbox,
  prepareOffline,
  sendUnsent,
} from "@/lib/offline";
import { renderValue, useWorkspace } from "./shared";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export const useUnsent = () =>
  useSyncExternalStore(outbox.subscribe, outbox.list, outbox.none);

/** Keeps unsent work moving and today's records on the device. */
export function useOfflineWork(online: boolean) {
  const { user } = useWorkspace();
  const client = useQueryClient();
  const waiting = useUnsent().length;
  useEffect(() => {
    void openOutbox(user.id).then(() => sendUnsent(client));
  }, [client, user.id]);
  useEffect(() => {
    if (!waiting) return;
    const send = () => void sendUnsent(client);
    if (online) send();
    window.addEventListener("online", send);
    const timer = setInterval(send, 15000);
    return () => {
      window.removeEventListener("online", send);
      clearInterval(timer);
    };
  }, [client, online, waiting]);
  useEffect(() => {
    if (!online || !fieldRoles.includes(user.role)) return;
    const prepare = () => void prepareOffline(client, user);
    const first = setTimeout(prepare, 2500),
      timer = setInterval(prepare, 240000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [client, online, user]);
}
/** Shown in the top bar while there is no connection or work is waiting. */
export function OfflineStatus({ online }: { online: boolean }) {
  const list = useUnsent();
  const client = useQueryClient();
  const [late, setLate] = useState(false);
  useEffect(() => {
    // A short drop reconnects by itself and isn't worth a warning.
    if (online) return setLate(false);
    const timer = setTimeout(() => setLate(true), 4000);
    return () => clearTimeout(timer);
  }, [online]);
  const failed = list.filter((e) => e.error).length;
  if (!list.length && !late) return null;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="offlineChip"
            data-failed={failed || undefined}
          />
        }
      >
        {late ? <WifiOff /> : <CloudUpload />}
        <span>
          {failed
            ? count(failed, "1 needs a look", "{n} need a look")
            : list.length
              ? count(list.length, "1 to send", "{n} to send")
              : t("Offline")}
        </span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(94vw,380px)] gap-0 p-0">
        <div className="panelHead">
          <div>
            <h2>{late ? t("You’re offline") : t("Sending your work")}</h2>
            <small>
              {late
                ? t(
                    "You can keep picking and delivering. Pages you’ve opened still work.",
                  )
                : t(
                    "These changes are saved on this device until they’re sent.",
                  )}
            </small>
          </div>
        </div>
        {!!list.length && (
          <ul className="unsent">
            {list.map((e) => (
              <li key={e.id}>
                <div>
                  <strong>{e.name}</strong>
                  <small>
                    {renderValue(
                      { createdAt: new Date(e.at).toISOString() },
                      "createdAt",
                    )}
                  </small>
                  {e.error && (
                    <small className="dangerText">{t(e.error)}</small>
                  )}
                </div>
                {e.error && (
                  <Button
                    variant="ghost"
                    size="icon"
                    type="button"
                    aria-label={t("Discard {name}", { name: e.name })}
                    onClick={() => void discardUnsent(e.id)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!!list.length && (
          <div className="p-4">
            <Button
              variant="outline"
              type="button"
              className="w-full"
              onClick={() => void sendUnsent(client, true)}
            >
              {t("Try again now")}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
/** Registers the service worker, so the app opens without a connection. */
export function useInstalledApp() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !navigator.serviceWorker)
      return;
    void navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        const files = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((name) => name.startsWith(location.origin));
        registration.active?.postMessage({ files });
      })
      .catch(() => {});
  }, []);
}

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Camera as CameraIcon,
  CameraOff,
  Check,
  Flashlight,
  Map as MapIcon,
  PackageCheck,
  ScanBarcode,
  X,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { api } from "@/lib/apiClient";
import { type Camera, openCamera, readySound, signal } from "@/lib/camera";
import {
  allowed,
  label,
  num,
  type Row,
  rows,
  staff,
  str,
  today,
} from "@/lib/domain";
import { count, t } from "@/lib/i18n";
import { sendOrQueue, showChange } from "@/lib/offline";
import {
  matchCode,
  pickingProgress,
  pickingStops,
  type Stop,
} from "@/lib/picking";
import { Loading, Problem, renderValue, useData, useWorkspace } from "./shared";
import { Button, buttonVariants } from "./ui/button";
import { DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Sheet, SheetContent } from "./ui/sheet";

function Ring({ value, total }: { value: number; total: number }) {
  const length = 2 * Math.PI * 42;
  return (
    <svg
      viewBox="0 0 100 100"
      className="pickRing"
      role="img"
      aria-label={t("{n} of {total} picked", { n: value, total })}
    >
      <circle cx="50" cy="50" r="42" />
      {value > 0 && (
        <circle
          cx="50"
          cy="50"
          r="42"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - value / Math.max(total, 1))}
        />
      )}
      <text x="50" y="48">
        {value}
      </text>
      <text x="50" y="65" className="pickRingSmall">
        {t("of {n}", { n: total })}
      </text>
    </svg>
  );
}
function Stops({ stops, next }: { stops: Stop[]; next?: string }) {
  return (
    <ol className="pickStops">
      {stops.map((stop) => (
        <li
          key={stop.id}
          data-done={stop.done || undefined}
          aria-current={stop.id === next ? "step" : undefined}
        >
          <strong className="pickBin">
            {stop.code}
            {stop.done && <Check aria-label={t("Done")} />}
          </strong>
          <ul>
            {stop.lines.map((line) => (
              <li key={line.key}>
                <span>
                  {line.name}
                  <small>
                    {[
                      line.sku,
                      line.batchNumber &&
                        t("Batch {n}", { n: line.batchNumber }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {line.expiryDate && (
                      <span
                        className={
                          line.expiryDate.slice(0, 10) < today()
                            ? "dangerText"
                            : ""
                        }
                      >
                        {" · "}
                        {t("Expires {date}", {
                          date: String(renderValue(line, "expiryDate")),
                        })}
                      </span>
                    )}
                  </small>
                </span>
                <b>
                  {line.picked}/{line.quantity}
                  <small>{line.unit}</small>
                </b>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
/** The picking list on an order, with bins in the order to walk them. */
export function Picking({ order, start }: { order: Row; start: () => void }) {
  const { user } = useWorkspace();
  const id = str(order, "id");
  const query = useData<Row>(`/sales-orders/${id}/picking-list`);
  if (query.error)
    return <Problem error={query.error} retry={() => query.refetch()} />;
  if (!query.data) return <Loading />;
  const list = query.data.data,
    stops = pickingStops(list),
    progress = pickingProgress(rows(list.items));
  return (
    <section className="panel pad">
      <div className="pickHead">
        <Ring value={progress.picked} total={progress.total} />
        <div>
          <h2>{t("Picking list")}</h2>
          <p>
            {progress.left
              ? count(
                  stops.filter((s) => !s.done).length,
                  "1 bin to visit, in walking order",
                  "{n} bins to visit, in walking order",
                )
              : t("Everything is picked. Pack the order next.")}
          </p>
          <div className="actions">
            {user.role === staff && progress.left > 0 && (
              <Button type="button" onClick={start}>
                <ScanBarcode />
                {progress.picked ? t("Continue picking") : t("Start picking")}
              </Button>
            )}
            {allowed("floor", user.role) && (
              <Link
                href={`/floor?order=${id}`}
                className={buttonVariants({ variant: "outline" })}
              >
                <MapIcon />
                {t("Show the route")}
              </Link>
            )}
          </div>
        </div>
      </div>
      <Stops stops={stops} next={stops.find((s) => !s.done)?.id} />
    </section>
  );
}
type Notice = { good: boolean; text: string; item?: Row; left?: number };
/** Full-screen picking: scan, hear the result, walk to the next bin. */
export function Scanner({ order, close }: { order: Row; close: () => void }) {
  const { user, notify } = useWorkspace();
  const client = useQueryClient();
  const id = str(order, "id");
  const query = useData<Row>(`/sales-orders/${id}/picking-list`);
  const list = query.data?.data;
  const items = rows(list?.items);
  // The panel opens after the first render, so the video arrives as state.
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const camera = useRef<Camera>(undefined);
  const [on, setOn] = useState(
      () => localStorage.getItem("scanner-camera") !== "off",
    ),
    [problem, setProblem] = useState(""),
    [lit, setLit] = useState<boolean>();
  const [code, setCode] = useState(""),
    [notice, setNotice] = useState<Notice>();
  const progress = pickingProgress(items);
  const stops = list ? pickingStops(list) : [];
  const next = stops.find((s) => !s.done);
  const path = `/sales-orders/${id}/pick-scan`,
    picks = ["picks", id];
  const reload = () =>
    client.invalidateQueries({
      queryKey: ["data", user.id],
      predicate: (q) => String(q.queryKey[3]).startsWith("/sales-orders"),
    });
  const scan = useMutation({
    mutationKey: picks,
    // Scans go one after another, so counts never race each other.
    scope: { id: `pick-${id}` },
    mutationFn: ({ item, quantity }: { item: Row; quantity: number }) =>
      sendOrQueue(client, user, {
        id: crypto.randomUUID(),
        name: t("Pick {n} × {product}", {
          n: quantity,
          product: str(item, "product.name"),
        }),
        path,
        method: "POST",
        body: { productId: item.productId, quantity },
        shown: true,
      }),
    onSuccess: async (reply) => {
      // The last of a burst fetches the confirmed counts.
      if (!reply.queued && client.isMutating({ mutationKey: picks }) === 1)
        await reload();
    },
    onError: (e) => {
      signal(false);
      setNotice({ good: false, text: e.message });
      void reload();
    },
  });
  const pack = useMutation({
    mutationFn: () =>
      api(`/sales-orders/${id}/pack`, { method: "PATCH", body: {} }),
    onSuccess: async () => {
      // A packed order has no picking list to fetch again.
      await client.invalidateQueries({
        queryKey: ["data"],
        predicate: (q) => !String(q.queryKey[3]).endsWith("/picking-list"),
      });
      notify(t("{ref} is packed", { ref: label(order) }));
      close();
    },
  });
  function take(item: Row, quantity: number, left: number) {
    signal(true);
    setNotice({
      good: true,
      text: str(item, "product.name"),
      item,
      left: left - quantity,
    });
    showChange(
      client,
      path,
      { productId: item.productId, quantity },
      user.role,
    );
    scan.mutate({ item, quantity });
  }
  function read(value: string) {
    if (!list) return;
    const match = matchCode(items, value);
    if ("problem" in match) {
      signal(false);
      setNotice({
        good: false,
        text:
          match.problem === "complete" && match.item
            ? t("{product} is already fully picked.", {
                product: str(match.item, "product.name"),
              })
            : t("{code} isn’t on this order. Put it back.", { code: value }),
      });
      return;
    }
    take(match.item, 1, match.left);
  }
  // The camera outlives renders, so it always calls the latest reader.
  const latest = useRef(read);
  useEffect(() => {
    latest.current = read;
  });
  useEffect(() => {
    if (!on || !video) return;
    let gone = false;
    setProblem("");
    openCamera(video, (value) => latest.current(value))
      .then((opened) => {
        if (gone) return opened.stop();
        camera.current = opened;
        setLit(opened.light ? false : undefined);
      })
      .catch((e: Error) => {
        if (gone) return;
        setProblem(
          e.name === "NotAllowedError"
            ? t(
                "Camera access is off. Allow it in your browser’s site settings, or type the code.",
              )
            : e.name === "NotFoundError"
              ? t("No camera found. Type the code or use a handheld scanner.")
              : t(e.message),
        );
      });
    return () => {
      gone = true;
      camera.current?.stop();
      camera.current = undefined;
      setLit(undefined);
    };
  }, [on, video]);
  function submit(e: FormEvent) {
    e.preventDefault();
    readySound();
    if (!code.trim()) return;
    read(code);
    setCode("");
  }
  const last = notice?.item
    ? items.find((i) => i.id === notice.item?.id)
    : undefined;
  const more = last ? num(last, "quantity") - num(last, "pickedQuantity") : 0;
  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="scanner gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[520px]"
        onPointerDown={readySound}
      >
        <div className="scannerTop">
          <DialogTitle>
            {t("Pick {ref}", { ref: str(order, "orderNumber") })}
          </DialogTitle>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label={t("Close")}
            onClick={close}
          >
            <X />
          </Button>
        </div>
        <div className="scannerView" data-on={(on && !problem) || undefined}>
          {on && (
            <video ref={setVideo} playsInline muted aria-label={t("Camera")} />
          )}
          {on && !problem && <i className="scannerAim" aria-hidden="true" />}
          {(!on || problem) && (
            <p>{problem || t("Camera off. Type or scan the code below.")}</p>
          )}
          <div className="scannerTools">
            {lit !== undefined && (
              <Button
                variant="glass"
                size="icon"
                type="button"
                aria-label={t("Light")}
                aria-pressed={lit}
                onClick={() => {
                  void camera.current?.light?.(!lit).then(() => setLit(!lit));
                }}
              >
                <Flashlight />
              </Button>
            )}
            <Button
              variant="glass"
              size="icon"
              type="button"
              aria-label={on ? t("Turn camera off") : t("Turn camera on")}
              onClick={() => {
                localStorage.setItem("scanner-camera", on ? "off" : "on");
                setOn(!on);
              }}
            >
              {on ? <CameraOff /> : <CameraIcon />}
            </Button>
          </div>
        </div>
        <form className="scannerCode" onSubmit={submit}>
          <Input
            aria-label={t("Barcode or SKU")}
            placeholder={t("Type or scan a barcode or SKU")}
            autoComplete="off"
            maxLength={100}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button variant="outline" type="submit" disabled={!code.trim()}>
            {t("Enter")}
          </Button>
        </form>
        <div className="scannerBody">
          <output
            className="scannerNotice"
            data-tone={notice ? (notice.good ? "good" : "bad") : undefined}
          >
            {notice ? (
              <>
                <strong>{notice.text}</strong>
                {notice.good &&
                  (more > 0
                    ? count(more, "{n} more to pick", "{n} more to pick")
                    : t("All picked"))}
              </>
            ) : next ? (
              <>
                {t("Go to")}
                <strong>{next.code}</strong>
              </>
            ) : null}
          </output>
          {notice?.good && last && more > 0 && (
            <Button
              variant="outline"
              type="button"
              onClick={() => take(last, more, more)}
            >
              {t("Take the other {n} too", { n: more })}
            </Button>
          )}
          {query.error ? (
            <Problem error={query.error} retry={() => query.refetch()} />
          ) : !list ? (
            <Loading />
          ) : (
            <>
              <div className="pickHead">
                <Ring value={progress.picked} total={progress.total} />
                <div>
                  <h2>
                    {progress.left
                      ? count(progress.left, "1 unit left", "{n} units left")
                      : t("Everything is picked")}
                  </h2>
                  {progress.left > 0 ? (
                    next &&
                    !!notice && (
                      <p>
                        {notice.good
                          ? t("Next bin: {code}", { code: next.code })
                          : t("Stay at {code}", { code: next.code })}
                      </p>
                    )
                  ) : (
                    <Button
                      type="button"
                      disabled={pack.isPending || scan.isPending}
                      onClick={() => pack.mutate()}
                    >
                      <PackageCheck />
                      {pack.isPending ? t("Packing…") : t("Pack order")}
                    </Button>
                  )}
                </div>
              </div>
              {pack.error && <Problem error={pack.error} />}
              <Stops stops={stops} next={next?.id} />
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

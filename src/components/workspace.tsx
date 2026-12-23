"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ContactRound,
  Factory,
  FileText,
  FolderTree,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  MapPin,
  Menu,
  Package,
  PackagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Ruler,
  ShieldAlert,
  ShoppingCart,
  Truck,
  UserRound,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError, api, endSession } from "@/lib/apiClient";
import {
  allowed,
  handling,
  internal,
  type NoticeTone,
  pages,
  reports,
  roles,
  str,
  title,
  type User,
  uuid,
} from "@/lib/domain";
import { useRealtime } from "@/lib/realtime";
import { Anomalies, Copilot, Restock } from "./ai";
import Auth, { authRoutes } from "./auth";
import { Dashboard } from "./dashboard";
import { useOptions } from "./forms";
import { Listing } from "./listing";
import { Account, NotificationList, RecordPage } from "./records";
import {
  Brand,
  Context,
  Dialog,
  Empty,
  Loading,
  Photo,
  Problem,
  Toast,
  useData,
  useWorkspace,
} from "./shared";

const icons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  products: Package,
  inventory: Boxes,
  movements: History,
  suppliers: Factory,
  "purchase-orders": ShoppingCart,
  grns: ClipboardCheck,
  transfers: ArrowLeftRight,
  customers: ContactRound,
  "sales-orders": ReceiptText,
  shipments: Truck,
  invoices: FileText,
  payments: ReceiptText,
  reports: BarChart3,
  copilot: Bot,
  restock: PackagePlus,
  anomalies: ShieldAlert,
  forecasts: ChartNoAxesCombined,
  warehouses: Warehouse,
  locations: MapPin,
  categories: FolderTree,
  units: Ruler,
  users: Users,
  company: Building2,
};
const me = async () => {
  const result = await api<User>("/auth/me");
  if (!roles.includes(result.data.role))
    throw Error("This account has an unsupported role.");
  return result.data;
};
export default function Workspace() {
  const router = useRouter(),
    path = usePathname(),
    client = useQueryClient();
  const [key = "dashboard", id = "", ...extra] = path
    .split("/")
    .filter(Boolean);
  const auth = authRoutes.includes(key);
  const [toast, setToast] = useState<{ text: string; tone: NoticeTone }>(),
    [warehouse, setWarehouse] = useState("");
  const notify = (text: string, tone: NoticeTone = "success") =>
    setToast({ text, tone });
  const session = useQuery({
    queryKey: ["session"],
    queryFn: me,
    enabled: !auth,
    staleTime: 15000,
    refetchOnWindowFocus: "always",
  });
  const user = session.data;
  useEffect(() => {
    function logout() {
      client.clear();
      setWarehouse("");
      window.location.replace("/login");
    }
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("stockflow:session");
    function changed() {
      if (!auth) {
        client.clear();
        window.location.reload();
      }
    }
    function announce() {
      channel?.postMessage("changed");
    }
    function invalidate() {
      announce();
      logout();
    }
    channel?.addEventListener("message", changed);
    window.addEventListener("stockflow:logout", invalidate);
    window.addEventListener("stockflow:login", announce);
    return () => {
      channel?.close();
      window.removeEventListener("stockflow:logout", invalidate);
      window.removeEventListener("stockflow:login", announce);
    };
  }, [client, auth]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(
      () => setToast(undefined),
      toast.tone === "success" ? 4000 : 8000,
    );
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (path === "/" && user) router.replace("/dashboard");
  }, [user, path, router]);
  if (auth)
    return (
      <Auth
        key={path}
        mode={key}
        onLogin={async () => {
          client.clear();
          client.setQueryData(["session"], await me());
        }}
      />
    );
  if (session.isError) {
    if (session.error instanceof ApiError && session.error.status === 401)
      return (
        <Auth
          mode="login"
          onLogin={async () => {
            client.setQueryData(["session"], await me());
          }}
        />
      );
    return (
      <div className="splash">
        <Brand />
        <Problem error={session.error} retry={() => session.refetch()} />
        <Link href="/login">Go to sign in</Link>
      </div>
    );
  }
  if (!user)
    return (
      <div className="splash">
        <Brand />
        <Loading />
      </div>
    );
  const access =
    allowed(key, user.role) &&
    !extra.length &&
    (!id ||
      (key === "reports"
        ? Object.hasOwn(reports, id) && reports[id].roles.includes(user.role)
        : pages[key].detail && uuid.test(id)));
  return (
    <Context.Provider value={{ user, notify, warehouse, setWarehouse }}>
      <Shell
        current={access ? key : ""}
        id={id}
        key={`${user.id}/${user.role}`}
      />
      {toast && <Toast message={toast.text} tone={toast.tone} />}
    </Context.Provider>
  );
}
function Shell({ current, id }: { current: string; id: string }) {
  const { user, warehouse, setWarehouse } = useWorkspace();
  const [mini, setMini] = useState(false),
    [mobile, setMobile] = useState(false),
    [menu, setMenu] = useState("");
  const warehouses = useOptions(
    "/warehouses",
    {},
    internal.includes(user.role),
  );
  const places = warehouses.data || [];
  const rooms = handling.includes(user.role)
    ? user.warehouses.map((w) => w.warehouseId)
    : internal.includes(user.role)
      ? places.map((r) => str(r, "id"))
      : [];
  const { socket, online } = useRealtime(
    user,
    [...new Set([...rooms, warehouse])].filter(Boolean).join(","),
  );
  const unread = useData("/notifications", { limit: 5, isRead: false });
  const total = unread.data?.meta?.unreadCount;
  const config = pages[current];
  const path = usePathname();
  const [menuPath, setMenuPath] = useState(path);
  if (menuPath !== path) {
    // Following a link closes whichever menu it was in.
    setMenuPath(path);
    setMenu("");
    setMobile(false);
  }
  const pageName = config?.name || "Page unavailable";
  useEffect(() => {
    document.title = `${pageName} | StockFlow`;
  }, [pageName]);
  const area = useRef<HTMLDivElement>(null);
  const [logoutError, setLogoutError] = useState<Error>(),
    [busy, setBusy] = useState(false);
  const params = useSearchParams();
  const locationId = current === "locations" ? params.get("warehouseId") : null;
  const router = useRouter();
  const selected =
    locationId && places.some((p) => p.id === locationId)
      ? locationId
      : warehouse;
  useEffect(() => {
    setMini(localStorage.getItem("sidebar") === "compact");
    function dismiss(e: PointerEvent) {
      if (!area.current?.contains(e.target as Node)) setMenu("");
    }
    function onEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setMenu("");
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);
  async function logout() {
    setBusy(true);
    setLogoutError(undefined);
    try {
      await api("/auth/logout", { method: "POST", public: true });
      endSession();
    } catch (e) {
      setLogoutError(e as Error);
    } finally {
      setBusy(false);
    }
  }
  const navigation = (
    <>
      <div className="sideTop">
        <Brand />
        <button
          type="button"
          className="icon mobileOnly"
          onClick={() => setMobile(false)}
          aria-label="Close navigation"
        >
          <X />
        </button>
      </div>
      <nav>
        {[
          "Workspace",
          "Procurement",
          "Fulfillment",
          "Insights",
          "Administration",
        ].map((group) => {
          const entries = Object.entries(pages).filter(
            ([, s]) => s.group === group && s.roles.includes(user.role),
          );
          return entries.length ? (
            <div className="navGroup" key={group}>
              <h3>{group}</h3>
              {entries.map(([key, s]) => {
                const Icon = icons[key];
                return (
                  <Link
                    key={key}
                    href={`/${key}`}
                    title={s.name}
                    aria-current={current === key ? "page" : undefined}
                    onClick={() => setMobile(false)}
                  >
                    <Icon />
                    <span>
                      {key === "shipments" && user.role === "DRIVER"
                        ? "My deliveries"
                        : s.name}
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : null;
        })}
      </nav>
      <div className="connection">
        <i className={online ? "connected" : ""} />
        <span>{online ? "Live updates" : "Reconnecting…"}</span>
      </div>
    </>
  );
  const activeReport =
    current === "reports"
      ? id ||
        Object.keys(reports).find((k) =>
          reports[k].roles.includes(user.role),
        ) ||
        ""
      : "";
  const showWarehouse =
    config &&
    ((activeReport ? reports[activeReport] : config).filters?.includes(
      "warehouseId",
    ) ||
      ["locations", "transfers"].includes(current)) &&
    internal.includes(user.role) &&
    (!id || !!activeReport);
  const actionable = total ? `${total} unread` : "none unread";
  let content: ReactNode;
  if (!config)
    content = (
      <Empty>
        This page is unavailable for your account.
        <Link className="textLink" href="/dashboard">
          Return to overview
        </Link>
      </Empty>
    );
  else if (current === "dashboard") content = <Dashboard />;
  else if (current === "change-password") content = <Auth mode={current} />;
  else if (["profile", "company"].includes(current))
    content = <Account section={current} />;
  else if (current === "copilot") content = <Copilot key={id} id={id} />;
  else if (current === "restock") content = <Restock key={id} id={id} />;
  else if (current === "anomalies")
    content = <Anomalies key={id || warehouse} id={id} />;
  else if (id && !activeReport)
    content = <RecordPage section={current} id={id} socket={socket} />;
  else
    content = (
      <Listing
        key={[current, activeReport, warehouse, params.toString()].join("/")}
        section={current}
        report={activeReport}
        socket={socket}
        places={places}
      />
    );
  return (
    <div className={`workspace${mini ? " mini" : ""}`}>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside className="sidebar">{navigation}</aside>
      {mobile && (
        <Dialog name="Navigation" drawer close={() => setMobile(false)}>
          <aside>{navigation}</aside>
        </Dialog>
      )}
      <div className="main">
        <header>
          <button
            type="button"
            className="icon mobileOnly"
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <button
            type="button"
            className="icon desktopOnly"
            aria-label="Toggle sidebar"
            onClick={() => {
              localStorage.setItem("sidebar", mini ? "full" : "compact");
              setMini(!mini);
            }}
          >
            {mini ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
          <div className="crumb">
            <span>{config?.group || "Workspace"}</span>
            <ChevronRight />
            {config?.name || "Unavailable"}
          </div>
          <div className="headerActions" ref={area}>
            {showWarehouse && (
              <label className="warehouse">
                <Warehouse />
                <select
                  aria-label="Warehouse"
                  value={selected}
                  onChange={(e) => {
                    setWarehouse(e.target.value);
                    if (locationId) router.replace("/locations");
                  }}
                >
                  <option value="">
                    {current === "locations"
                      ? "Select warehouse"
                      : "All warehouses"}
                  </option>
                  {places.map((w) => (
                    <option key={str(w, "id")} value={str(w, "id")}>
                      {str(w, "name")}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              aria-expanded={menu === "alerts"}
              className="icon bell"
              aria-label={`Notifications, ${actionable}`}
              onClick={() => setMenu(menu === "alerts" ? "" : "alerts")}
            >
              <Bell />
              {!!total && (
                <b aria-hidden="true">{total > 99 ? "99+" : total}</b>
              )}
            </button>
            <button
              type="button"
              aria-expanded={menu === "user"}
              className="profile"
              aria-label="Account menu"
              onClick={() => setMenu(menu === "user" ? "" : "user")}
            >
              {user.profileImage ? (
                <Photo src={user.profileImage} alt={user.name} />
              ) : (
                <span className="avatar">{user.name.slice(0, 1)}</span>
              )}
              <span>
                {user.name}
                <small>{title(user.role)}</small>
              </span>
              <ChevronDown />
            </button>
            {menu === "user" && (
              <div className="pop menu">
                <Link href="/profile">
                  <UserRound />
                  My profile
                </Link>
                <Link href="/change-password">
                  <KeyRound />
                  Change password
                </Link>
                <button type="button" disabled={busy} onClick={logout}>
                  <LogOut />
                  Sign out
                </button>
                {logoutError && <Problem error={logoutError} retry={logout} />}
              </div>
            )}
            {menu === "alerts" && (
              <div className="pop alerts">
                <h2>
                  Unread notifications {total !== undefined && `(${total})`}
                </h2>
                {unread.error ? (
                  <Problem
                    error={unread.error}
                    retry={() => unread.refetch()}
                  />
                ) : unread.data ? (
                  <NotificationList records={unread.data.data} compact />
                ) : (
                  <Loading />
                )}
                <Link
                  className="back"
                  href="/notifications"
                  onClick={() => setMenu("")}
                >
                  View all notifications
                </Link>
              </div>
            )}
          </div>
        </header>
        <main className="content" id="content" tabIndex={-1}>
          {showWarehouse && warehouses.error && (
            <Problem
              error={warehouses.error}
              retry={() => warehouses.refetch()}
            />
          )}
          {content}
        </main>
      </div>
    </div>
  );
}

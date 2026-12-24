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
  Search,
  ShieldAlert,
  ShoppingCart,
  Truck,
  UserRound,
  Users,
  Warehouse,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from "react";
import { toast } from "sonner";
import { ApiError, api, endSession } from "@/lib/apiClient";
import {
  allowed,
  handling,
  internal,
  type NoticeTone,
  pages,
  type Role,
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
  Empty,
  Loading,
  Photo,
  Problem,
  useData,
  useWorkspace,
} from "./shared";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Kbd } from "./ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";
import { Toaster } from "./ui/sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";

const Landing = dynamic(() => import("./landing"));
const Palette = dynamic(() => import("./palette").then((m) => m.Palette));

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
  notifications: Bell,
  profile: UserRound,
  "change-password": KeyRound,
};
/** The pages each role opens most, one tap away on a phone. */
const thumb: Record<Role, string[]> = {
  ADMIN: ["dashboard", "inventory", "sales-orders", "purchase-orders"],
  PURCHASE_MANAGER: ["dashboard", "restock", "purchase-orders", "products"],
  WAREHOUSE_MANAGER: ["dashboard", "inventory", "grns", "sales-orders"],
  WAREHOUSE_STAFF: ["dashboard", "sales-orders", "grns", "inventory"],
  SALES_OFFICER: ["dashboard", "sales-orders", "customers", "invoices"],
  DRIVER: ["dashboard", "shipments", "notifications"],
  SUPPLIER: ["dashboard", "purchase-orders", "notifications"],
  CUSTOMER: ["dashboard", "products", "sales-orders", "invoices"],
};
const thumbNames: Record<string, string> = {
  dashboard: "Overview",
  "sales-orders": "Orders",
  "purchase-orders": "Purchases",
  grns: "Receipts",
  restock: "Restock",
  shipments: "Deliveries",
  notifications: "Alerts",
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
  const [warehouse, setWarehouse] = useState("");
  const notify = (text: string, tone: NoticeTone = "success") =>
    toast[tone](text, { duration: tone === "success" ? 4000 : 9000 });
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
      // Visitors to the front page have no session to lose.
      if (window.location.pathname === "/") return;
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
  if (path === "/" && session.isError) return <Landing />;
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
        <span className="sr-only">Loading your workspace…</span>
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
      <TooltipProvider>
        <Shell
          current={access ? key : ""}
          id={id}
          key={`${user.id}/${user.role}`}
        />
        <Toaster
          position="bottom-right"
          mobileOffset={{ bottom: "calc(74px + env(safe-area-inset-bottom))" }}
          containerAriaLabel="Messages"
        />
      </TooltipProvider>
    </Context.Provider>
  );
}
function Shell({ current, id }: { current: string; id: string }) {
  const { user, notify, warehouse, setWarehouse } = useWorkspace();
  const [mini, setMini] = useState(false),
    [mobile, setMobile] = useState(false),
    [alerts, setAlerts] = useState(false),
    [search, setSearch] = useState(false);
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
    setAlerts(false);
    setMobile(false);
  }
  const pageName = config?.name || "Page unavailable";
  useEffect(() => {
    document.title = `${pageName} | StockFlow`;
    document
      .querySelector(".sidebar [aria-current]")
      ?.scrollIntoView({ block: "nearest" });
  }, [pageName]);
  const [busy, setBusy] = useState(false);
  const openSearch = useCallback((open: boolean) => setSearch(open), []);
  const params = useSearchParams();
  const locationId = current === "locations" ? params.get("warehouseId") : null;
  const router = useRouter();
  const selected =
    locationId && places.some((p) => p.id === locationId)
      ? locationId
      : warehouse;
  useEffect(() => {
    setMini(localStorage.getItem("sidebar") === "compact");
  }, []);
  async function logout() {
    setBusy(true);
    try {
      await api("/auth/logout", { method: "POST", public: true });
      endSession();
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }
  const nameOf = (key: string) =>
    key === "shipments" && user.role === "DRIVER"
      ? "My deliveries"
      : pages[key].name;
  const navigation = (compact: boolean) => (
    <>
      <div className="sideTop">
        <Brand />
      </div>
      <nav className="sideNav" aria-label="Main">
        {[
          "Workspace",
          "Procurement",
          "Fulfillment",
          "Insights",
          "Administration",
        ].map((group) => {
          const entries = Object.keys(pages).filter(
            (k) =>
              pages[k].group === group && pages[k].roles.includes(user.role),
          );
          return entries.length ? (
            <div className="navGroup" key={group}>
              <h3>{group}</h3>
              {entries.map((key) => {
                const Icon = icons[key];
                return (
                  <Hint key={key} text={compact ? nameOf(key) : ""}>
                    <Link
                      href={`/${key}`}
                      aria-label={compact ? nameOf(key) : undefined}
                      aria-current={current === key ? "page" : undefined}
                      onClick={() => setMobile(false)}
                    >
                      <Icon />
                      <span>{nameOf(key)}</span>
                    </Link>
                  </Hint>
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
  const everywhere =
    current === "locations" ? "Select warehouse" : "All warehouses";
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
      <aside className="sidebar">{navigation(mini)}</aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent
          side="left"
          className="sideSheet gap-0 border-0! bg-navy text-white data-[side=left]:w-[290px]"
          showCloseButton={false}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {navigation(false)}
        </SheetContent>
      </Sheet>
      <Palette open={search} setOpen={openSearch} icons={icons} />
      <div className="main">
        <header className="topbar">
          <Button
            variant="ghost"
            size="icon"
            className="desktopOnly"
            type="button"
            aria-label="Toggle sidebar"
            aria-pressed={mini}
            onClick={() => {
              localStorage.setItem("sidebar", mini ? "full" : "compact");
              setMini(!mini);
            }}
          >
            {mini ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
          <Link
            href="/dashboard"
            aria-label="StockFlow, overview"
            className="mark lg:hidden"
          />
          <Button
            variant="outline"
            type="button"
            className="desktopOnly w-[min(380px,34vw)] justify-start border-transparent bg-secondary font-normal text-muted-foreground shadow-none max-lg:hidden"
            onClick={() => setSearch(true)}
          >
            <Search />
            Search records, pages and actions
            <Kbd className="ml-auto bg-white">Ctrl K</Kbd>
          </Button>
          <div className="topActions">
            {showWarehouse && (
              <Select
                items={[
                  { value: "", label: everywhere },
                  ...places.map((w) => ({
                    value: str(w, "id"),
                    label: str(w, "name"),
                  })),
                ]}
                value={selected}
                onValueChange={(id) => {
                  setWarehouse(id ?? "");
                  if (locationId) router.replace("/locations");
                }}
              >
                <SelectTrigger
                  aria-label="Warehouse"
                  className="max-w-[210px] max-md:max-w-[38vw]"
                >
                  <Warehouse className="text-muted-foreground max-md:hidden" />
                  <SelectValue className="truncate" />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} align="end">
                  <SelectItem value="">{everywhere}</SelectItem>
                  {places.map((w) => (
                    <SelectItem key={str(w, "id")} value={str(w, "id")}>
                      {str(w, "name")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button
              variant="ghost"
              size="icon"
              type="button"
              className="lg:hidden"
              aria-label="Search"
              onClick={() => setSearch(true)}
            >
              <Search />
            </Button>
            <Popover open={alerts} onOpenChange={setAlerts}>
              <PopoverTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="bell"
                    aria-label={`Notifications, ${actionable}`}
                  />
                }
              >
                <Bell />
                {!!total && (
                  <b aria-hidden="true">{total > 99 ? "99+" : total}</b>
                )}
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="max-h-[70dvh] w-[min(94vw,390px)] gap-0 overflow-auto p-0"
              >
                <div className="panelHead">
                  <h2>Unread notifications</h2>
                  <Link className="textLink" href="/notifications">
                    View all
                  </Link>
                </div>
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
              </PopoverContent>
            </Popover>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    className="h-12 gap-2.5 px-1.5 text-left text-foreground md:h-12 md:px-2"
                    aria-label="Account menu"
                  />
                }
              >
                {user.profileImage ? (
                  <Photo src={user.profileImage} alt={user.name} />
                ) : (
                  <span className="avatar">{user.name.slice(0, 1)}</span>
                )}
                <span className="max-w-[160px] truncate leading-tight max-md:hidden">
                  {user.name}
                  <small className="font-normal">{title(user.role)}</small>
                </span>
                <ChevronDown className="text-muted-foreground max-md:hidden" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem
                  className="min-h-11"
                  render={<Link href="/profile" />}
                >
                  <UserRound />
                  My profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-11"
                  render={<Link href="/change-password" />}
                >
                  <KeyRound />
                  Change password
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-11"
                  disabled={busy}
                  onClick={logout}
                >
                  <LogOut />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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
      <nav className="tabbar" aria-label="Shortcuts">
        {thumb[user.role].map((key) => {
          const Icon = icons[key];
          return (
            <Link
              key={key}
              href={`/${key}`}
              aria-current={current === key ? "page" : undefined}
            >
              <Icon />
              {thumbNames[key] || pages[key].name}
            </Link>
          );
        })}
        <button
          type="button"
          aria-label="Open navigation"
          onClick={() => setMobile(true)}
        >
          <Menu />
          Menu
        </button>
      </nav>
    </div>
  );
}
/** Names an icon-only control. Without text it renders the control alone. */
function Hint({ text, children }: { text: string; children: ReactElement }) {
  if (!text) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right" sideOffset={10}>
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

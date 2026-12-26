import LocationMap from "./location-map-loader";
import {
  ClipboardList,
  Handshake,
  HardHat,
  type LucideIcon,
  Menu,
  ScanSearch,
  Settings2,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Warehouse,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Scene, type Story } from "./scene";
import { Brand } from "./shared";
import { Badge } from "./ui/badge";
import { buttonVariants } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { StockFlowAlertsAndReports, StockFlowFaq, StockFlowForecastAndBins, StockFlowInventorySimulator, StockFlowMetricsStrip } from "./stockflow-additions";

/** The hero, then the five stops one carton makes. */
const steps: { stop: string; name: string; text: string }[] = [
  {
    stop: "Receive",
    name: "Check it in at the dock",
    text: "Staff receive each delivery against its purchase order. Short, damaged and expired goods are recorded on the spot, so a disputed delivery has a record.",
  },
  {
    stop: "Put away",
    name: "Give it a home",
    text: "Accepted cartons get a bin, a batch and an expiry date. Stock counts once itÃ¢â‚¬â„¢s on a shelf someone can find.",
  },
  {
    stop: "Pick",
    name: "Pick what was promised",
    text: "Confirming an order reserves its stock. Staff follow a picking list bin by bin and scan each item as it leaves the shelf.",
  },
  {
    stop: "Pack",
    name: "Pack it once, bill it once",
    text: "Assign a driver and dispatch. The delivery challan, the invoice and the stock deduction are done in the same step.",
  },
  {
    stop: "Deliver",
    name: "Know that it arrived",
    text: "Drivers update each delivery from their phone and attach proof. Customers follow the order and can pay the invoice online.",
  },
];
const links = [
  ["#journey", "How it works"],
  ["#assistants", "AI assistants"],
  ["#roles", "For your team"],
];

function Journey() {
  const track = useRef<HTMLElement>(null),
    story = useRef<Story>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    let frame = 0;
    function read() {
      frame = 0;
      const box = track.current?.getBoundingClientRect();
      if (!box) return;
      const at = Math.max(0, -box.top / (box.height / (steps.length + 1)));
      story.current?.seek(Math.min(at, steps.length + 0.3));
      setStep(Math.min(steps.length, Math.round(at)));
      // On phones the words scroll up into the scene, so fade them on the way.
      const narrow = window.innerWidth < 768;
      track.current
        ?.querySelectorAll<HTMLElement>("[data-words]")
        .forEach((words, i) => {
          const left = 1 - (at - i - 0.08) / 0.2;
          words.style.opacity = narrow
            ? String(Math.min(1, Math.max(0, left)))
            : "";
        });
    }
    function onScroll() {
      frame ||= requestAnimationFrame(read);
    }
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);
  return (
    <section ref={track} id="journey" className="relative">
      <div className="sticky top-0 h-svh overflow-hidden bg-[radial-gradient(70%_60%_at_66%_58%,#1b4988_0%,transparent_75%)]">
        <Scene
          ready={(s) => {
            story.current = s;
            window.dispatchEvent(new Event("scroll"));
          }}
        />
        {/* Keeps the words readable over the busiest part of the scene. */}
        <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-night from-22% via-night/50 via-42% to-transparent to-60% md:bg-linear-to-r md:from-night/85 md:from-10% md:via-night/45 md:via-38%" />
        <nav
          aria-label="Journey"
          className={`absolute inset-x-0 bottom-0 z-10 transition-opacity duration-300 ${step ? "" : "pointer-events-none opacity-0"}`}
        >
          <ol className="mx-auto grid max-w-[1240px] grid-cols-5 gap-2 px-5 pb-5 md:gap-4 md:px-10 md:pb-8">
            {steps.map((s, i) => (
              <li key={s.stop}>
                <a
                  href={`#step-${i + 1}`}
                  tabIndex={step ? undefined : -1}
                  aria-current={step === i + 1 ? "step" : undefined}
                  className={`block border-t-2 pt-2.5 pb-1 text-[12px] transition-colors md:text-sm ${
                    step > i
                      ? "border-mint text-white"
                      : "border-white/25 text-white/65 hover:text-white"
                  } ${step === i + 1 ? "font-semibold" : ""}`}
                >
                  {s.stop}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>
      <div className="pointer-events-none relative -mt-[100svh]">
        <Block>
          <h1 className="text-[clamp(44px,6vw,92px)] leading-[0.98] font-[560] tracking-[-0.05em] text-balance">
            Know where every carton is
          </h1>
          <p className="mt-6 max-w-[42ch] text-[17px] leading-relaxed text-[#c6d5ec] md:text-[19px]">
            StockFlow runs receiving, inventory, purchasing and delivery across
            your warehouses, and shows everyone the same live picture.
          </p>
          <div className="pointer-events-auto mt-8 flex flex-wrap gap-3">
            <Link href="/login" className={buttonVariants({ size: "lg" })}>
              Sign in
            </Link>
            <a
              href="#step-1"
              className={buttonVariants({ size: "lg", variant: "glass" })}
            >
              Follow a carton
            </a>
          </div>
        </Block>
        {steps.map((s, i) => (
          <Block key={s.stop} id={`step-${i + 1}`}>
            <h2 className="text-[clamp(34px,4.5vw,66px)] leading-[1.03] font-[560] tracking-[-0.042em] text-balance">
              {s.name}
            </h2>
            <p className="mt-5 max-w-[42ch] text-[16px] leading-relaxed text-[#c6d5ec] md:text-[18px]">
              {s.text}
            </p>
          </Block>
        ))}
      </div>
    </section>
  );
}
function Block({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <div
      id={id}
      className="mx-auto flex h-[120svh] max-w-[1240px] items-end px-5 pb-[33svh] first:pb-[25svh] md:items-center md:px-10 md:pb-[14svh]! md:first:pb-[16svh]!"
    >
      <div data-words className="w-full md:max-w-[min(560px,44vw)]">
        {children}
      </div>
    </div>
  );
}

const assistants: {
  key: string;
  question: string;
  text: string;
  sample: ReactNode;
}[] = [
  {
    key: "restock",
    question: "What should we reorder?",
    text: "The restock agent compares stock, demand and suppliers, then drafts the purchase orders. A second person approves each one before itÃ¢â‚¬â„¢s sent.",
    sample: (
      <>
        <SampleHead name="Northfield Supplies" side="Draft order">
          Deliver to Central Warehouse
        </SampleHead>
        <Lines
          rows={[
            ["Packing tape, 48 mm", "240 rolls", "Runs out in 6 days"],
            ["Carton, medium", "600 pcs", "Below reorder level"],
            ["Stretch film", "80 rolls", "Order takes 9 days"],
          ]}
        />
        <p className="border-t px-5 py-4 text-sm text-muted-foreground">
          Chosen over two other suppliers for its shorter lead time and higher
          fill rate.
        </p>
      </>
    ),
  },
  {
    key: "anomalies",
    question: "Did anything go missing?",
    text: "A nightly scan compares each warehouse with its own history and flags what doesnÃ¢â‚¬â„¢t fit. You decide whether itÃ¢â‚¬â„¢s a real problem.",
    sample: (
      <>
        <SampleHead
          name="31 of 260 units didnÃ¢â‚¬â„¢t arrive"
          side={<Badge variant="destructive">High</Badge>}
        >
          Transfer from Central to Riverside
        </SampleHead>
        <div className="border-t px-5 py-5">
          <div className="flex h-3 gap-0.5" aria-hidden="true">
            <span className="rounded-l bg-primary" style={{ width: "88%" }} />
            <span className="flex-1 rounded-r bg-[#e0903a]" />
          </div>
          <div className="mt-2.5 flex justify-between text-sm text-muted-foreground">
            <span>229 received</span>
            <span>31 missing</span>
          </div>
        </div>
        <Lines
          rows={[
            ["Usual loss on this route", "Under 1%"],
            ["Loss on this transfer", "12%"],
            ["Reason given", "None"],
          ]}
        />
      </>
    ),
  },
  {
    key: "copilot",
    question: "What expires this month?",
    text: "Ask the copilot in plain English or Bangla. It looks up the answer in your live data and canÃ¢â‚¬â„¢t change anything.",
    sample: (
      <div className="grid gap-4 p-5">
        <p className="ml-auto w-fit rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-white">
          What expires in the next 30 days?
        </p>
        <div className="max-w-[46ch]">
          <p>
            Two batches expire within 30 days. The hand sanitiser needs
            attention first: at the current rate, about 60 units wonÃ¢â‚¬â„¢t sell in
            time.
          </p>
          <div className="mt-3 overflow-hidden rounded-xl border">
            <Lines
              first
              rows={[
                ["Hand sanitiser, 500 ml", "140 units", "In 12 days"],
                ["Cable gel, 1 kg", "36 units", "In 27 days"],
              ]}
            />
          </div>
        </div>
      </div>
    ),
  },
];
function SampleHead({
  name,
  side,
  children,
}: {
  name: string;
  side: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-5">
      <div>
        <h3 className="text-lg">{name}</h3>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
      <span className="shrink-0 text-sm text-muted-foreground">{side}</span>
    </div>
  );
}
function Lines({ rows, first = false }: { rows: string[][]; first?: boolean }) {
  return (
    <ul className={first ? "-mt-px" : ""}>
      {rows.map(([name, value, note]) => (
        <li
          key={name}
          className="flex flex-wrap items-baseline justify-between gap-x-4 border-t px-5 py-3"
        >
          <span className="font-medium">{name}</span>
          <span className="text-sm text-muted-foreground tabular-nums">
            {value}
            {note && <span className="ml-4 text-foreground">{note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
function Assistants() {
  return (
    <section
      id="assistants"
      className="scroll-mt-16 bg-background text-foreground"
    >
      <div className="mx-auto max-w-[1240px] px-5 py-24 md:px-10 md:py-36">
        <h2 className="max-w-[17ch] text-[clamp(32px,4.3vw,60px)] leading-[1.05] font-[560] tracking-[-0.042em]">
          Three assistants that read your stock
        </h2>
        <Tabs
          defaultValue="restock"
          orientation="vertical"
          className="mt-12 gap-10 max-md:flex-col md:mt-16 lg:gap-20"
        >
          <TabsList
            variant="line"
            aria-label="Assistants"
            className="w-full items-stretch gap-0 p-0! md:w-[42%]"
          >
            {assistants.map((a) => (
              <TabsTrigger
                key={a.key}
                value={a.key}
                className="group/q h-auto flex-none flex-col items-start gap-2 rounded-none border-0! border-t! border-t-border! px-0! py-6! text-left whitespace-normal shadow-none! after:hidden"
              >
                <span className="text-[22px] leading-tight font-[560] tracking-[-0.025em] md:text-[26px]">
                  {a.question}
                </span>
                <span className="hidden max-w-[46ch] text-[15px] leading-relaxed font-normal text-muted-foreground group-data-active/q:block">
                  {a.text}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          {assistants.map((a) => (
            <TabsContent
              key={a.key}
              value={a.key}
              className="min-w-0 text-[15px] md:pt-6"
            >
              <figure>
                <div className="overflow-hidden rounded-3xl border bg-card shadow-(--lift)">
                  {a.sample}
                </div>
                <figcaption className="mt-3 text-sm text-muted-foreground">
                  Example with sample data
                </figcaption>
              </figure>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
}

const team: {
  key: string;
  name: string;
  icon: LucideIcon;
  text: string;
}[] = [
  {
    key: "warehouse-staff",
    name: "Warehouse staff",
    icon: HardHat,
    text: "Receive, put away and pick with a phone or a scanner.",
  },
  {
    key: "warehouse-manager",
    name: "Warehouse managers",
    icon: Warehouse,
    text: "Review deliveries, approve transfers and dispatch drivers.",
  },
  {
    key: "purchase-manager",
    name: "Purchase managers",
    icon: ShoppingCart,
    text: "See whatÃ¢â‚¬â„¢s running low and order it from the right supplier.",
  },
  {
    key: "sales-officer",
    name: "Sales officers",
    icon: ClipboardList,
    text: "Confirm orders against real stock and record payments.",
  },
  {
    key: "driver",
    name: "Drivers",
    icon: Truck,
    text: "Open todayÃ¢â‚¬â„¢s deliveries, call the customer and attach proof.",
  },
  {
    key: "customer",
    name: "Customers",
    icon: ShoppingBag,
    text: "Place orders, follow deliveries and pay invoices online.",
  },
  {
    key: "supplier",
    name: "Suppliers",
    icon: Handshake,
    text: "Confirm purchase orders and delivery dates in one place.",
  },
  {
    key: "admin",
    name: "Administrators",
    icon: Settings2,
    text: "Set up warehouses and people, and see the whole company.",
  },
];
function Team() {
  const [role, setRole] = useState(team[0].key);
  return (
    <section id="roles" className="scroll-mt-16 bg-white text-foreground">
      <div className="mx-auto max-w-[1240px] px-5 py-24 md:px-10 md:py-36">
        <Tabs
          value={role}
          onValueChange={(v) => setRole(String(v))}
          orientation="vertical"
          className="gap-12 max-md:flex-col md:items-center md:justify-between"
        >
          <div className="min-w-0 md:max-w-[600px] md:flex-1">
            <h2 className="text-[clamp(32px,4.3vw,60px)] leading-[1.05] font-[560] tracking-[-0.042em] text-balance">
              Each person sees their own job
            </h2>
            <TabsList
              variant="line"
              aria-label="Roles"
              className="mt-10 grid! w-full grid-cols-2 gap-1.5 p-0!"
            >
              {team.map((t) => (
                <TabsTrigger
                  key={t.key}
                  value={t.key}
                  className="h-13 gap-3 rounded-xl px-3! text-[15px] whitespace-normal after:hidden hover:bg-secondary data-active:bg-accent!"
                >
                  <t.icon />
                  <span className="text-left leading-tight">{t.name}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {team.map((t) => (
            <TabsContent
              key={t.key}
              value={t.key}
              className="mx-auto w-full max-w-[330px] flex-none md:mx-0"
            >
              <div className="overflow-hidden rounded-[40px] border-[9px] border-navy bg-navy shadow-[0_40px_70px_-30px_#0d204180]">
                <Image
                  src={`/roles/${t.key}.webp`}
                  alt={`StockFlow on a phone for ${t.name.toLowerCase()}`}
                  width={780}
                  height={1560}
                  sizes="312px"
                  className="block w-full rounded-[30px]"
                />
              </div>
              <p className="mt-6 text-center text-[16px] text-balance text-muted-foreground">
                {t.text}
              </p>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
}

export default function Landing() {
  useEffect(() => {
    document.title = "StockFlow | Warehouse management";
  }, []);
  return (
    <div className="bg-night text-white">
      <a className="skip" href="#journey">
        Skip to content
      </a>
      <header className="fixed inset-x-0 top-0 z-30 border-b border-white/10 bg-night/92 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-8 px-5 md:px-10">
          <Brand />
          <nav
            aria-label="Main"
            className="ml-auto hidden items-center gap-7 text-[15px] text-[#c6d5ec] md:flex"
          >
            {links.map(([href, name]) => (
              <a key={href} href={href} className="hover:text-white">
                {name}
              </a>
            ))}
          </nav>
          <Link
            href="/login"
            className={buttonVariants({
              variant: "glass",
              className: "max-md:ml-auto",
            })}
          >
            Sign in
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Menu"
              className="-mx-5 grid size-11 place-items-center rounded-lg md:hidden"
            >
              <Menu />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {links.map(([href, name]) => (
                <DropdownMenuItem
                  key={href}
                  className="min-h-11"
                  render={<a href={href}>{name}</a>}
                />
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <main>
        <Journey />
        <Assistants />
        <Team />
        <section className="mx-auto max-w-[1240px] px-5 py-24 md:px-10 md:py-36">
          <ScanSearch className="size-9! text-mint" />
          <h2 className="mt-6 max-w-[15ch] text-[clamp(36px,5.4vw,80px)] leading-[1.01] font-[560] tracking-[-0.048em]">
            See your own warehouse in it
          </h2>
          <p className="mt-6 max-w-[48ch] text-[17px] leading-relaxed text-[#c6d5ec]">
            Accounts are by invitation. If your company uses StockFlow, your
            administrator can send you one.
          </p>
          <Link
            href="/login"
            className={buttonVariants({ size: "lg", className: "mt-8" })}
          >
            Sign in
          </Link>
        </section>
      </main>
      
        <StockFlowMetricsStrip />
        <StockFlowInventorySimulator />
        <StockFlowForecastAndBins />
        <StockFlowAlertsAndReports />
        <StockFlowFaq />
<footer className="border-t border-white/10 bg-[#0b1726]">
  <div className="mx-auto max-w-[1240px] px-5 md:px-10">

    <LocationMap />

    <div className="grid gap-8 border-t border-white/10 py-8 sm:grid-cols-2 lg:grid-cols-4">

      <div>
        <Brand />

        <p className="mt-4 text-sm leading-7 text-[#a9bcda]">
          A smart warehouse and supply chain management
          platform built to simplify inventory, procurement
          and logistics.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">

          <span title="Facebook - coming soon" aria-label="Facebook - coming soon"
            className="flex size-9 items-center justify-center rounded-full bg-white/10 font-bold text-white">
            f
          </span>

          <span title="LinkedIn - coming soon" aria-label="LinkedIn - coming soon"
            className="flex size-9 items-center justify-center rounded-full bg-white/10 text-sm font-bold text-white">
            in
          </span>

          <span title="Twitter - coming soon" aria-label="Twitter - coming soon"
            className="flex size-9 items-center justify-center rounded-full bg-white/10 font-medium text-white">
            X
          </span>

          <span title="Email - coming soon" aria-label="Email - coming soon"
            className="flex size-9 items-center justify-center rounded-full bg-white/10 text-white">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>
          </span>

        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold tracking-[0.2em] text-white">
          OUR SOLUTIONS
        </h3>

        <ul className="mt-5 space-y-3 text-sm text-[#a9bcda]">
          <li>Warehouse Management</li>
          <li>Inventory Management</li>
          <li>Purchase &amp; Procurement</li>
          <li>Sales &amp; Distribution</li>
          <li>Supply Chain Operations</li>
          <li>AI-powered Insights</li>
        </ul>
      </div>

      <div>
        <h3 className="text-xs font-semibold tracking-[0.2em] text-white">
          COMPANY
        </h3>

        <ul className="mt-5 space-y-3 text-sm text-[#a9bcda]">
          <li>About StockFlow</li>
          <li>Warehouse Operations</li>
          <li>Business Solutions</li>
          <li>Supplier Management</li>
          <li>Customer Support</li>
        </ul>
      </div>

      <div>
        <h3 className="text-xs font-semibold tracking-[0.2em] text-white">
          STAY CONNECTED
        </h3>

        <p className="mt-5 text-sm font-semibold text-white">
          StockFlow
        </p>

        <div className="mt-3 flex items-start gap-3 text-sm leading-6 text-[#a9bcda]">

          <svg className="mt-1 shrink-0 text-[#79dbc9]" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>

          <p>
            Khulna New Market,
            New Market Road,
            Khulna, Bangladesh.
          </p>

        </div>

        <p className="mt-4 text-sm text-[#a9bcda]">
          Account access and warehouse assistance.
        </p>

      </div>

    </div>

    <div className="flex flex-col gap-3 border-t border-white/10 py-5 text-xs text-[#a9bcda] sm:flex-row sm:items-center sm:justify-between">

      <p>
        &copy; 2026 StockFlow. All rights reserved.
      </p>

      <p>
        Warehouse &amp; Supply Chain Management System
      </p>

    </div>

  </div>
</footer>
    </div>
  );
}


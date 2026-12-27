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
import { t } from "@/lib/i18n";
import { LanguageSwitch } from "./language";
import LocationMap from "./location-map-loader";
import { Scene, type Story } from "./scene";
import { Brand } from "./shared";
import {
  StockFlowAlertsAndReports,
  StockFlowFaq,
  StockFlowForecastAndBins,
  StockFlowInventorySimulator,
  StockFlowMetricsStrip,
} from "./stockflow-additions";
import { Badge } from "./ui/badge";
import { buttonVariants } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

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
    text: "Accepted cartons get a bin, a batch and an expiry date. Stock counts once it’s on a shelf someone can find.",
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
          aria-label={t("Journey")}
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
                  {t(s.stop)}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>
      <div className="pointer-events-none relative -mt-[100svh]">
        <Block>
          <h1 className="text-[clamp(44px,6vw,92px)] leading-[0.98] font-[560] tracking-[-0.05em] text-balance">
            {t("Know where every carton is")}
          </h1>
          <p className="mt-6 max-w-[42ch] text-[17px] leading-relaxed text-[#c6d5ec] md:text-[19px]">
            {t(
              "StockFlow runs receiving, inventory, purchasing and delivery across your warehouses, and shows everyone the same live picture.",
            )}
          </p>
          <div className="pointer-events-auto mt-8 flex flex-wrap gap-3">
            <Link href="/login" className={buttonVariants({ size: "lg" })}>
              {t("Sign in")}
            </Link>
            <a
              href="#step-1"
              className={buttonVariants({ size: "lg", variant: "glass" })}
            >
              {t("Follow a carton")}
            </a>
          </div>
        </Block>
        {steps.map((s, i) => (
          <Block key={s.stop} id={`step-${i + 1}`}>
            <h2 className="text-[clamp(34px,4.5vw,66px)] leading-[1.03] font-[560] tracking-[-0.042em] text-balance">
              {t(s.name)}
            </h2>
            <p className="mt-5 max-w-[42ch] text-[16px] leading-relaxed text-[#c6d5ec] md:text-[18px]">
              {t(s.text)}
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
    text: "The restock agent compares stock, demand and suppliers, then drafts the purchase orders. A second person approves each one before it’s sent.",
    sample: (
      <>
        <SampleHead name={t("Northfield Supplies")} side={t("Draft order")}>
          {t("Deliver to Central Warehouse")}
        </SampleHead>
        <Lines
          rows={[
            ["Packing tape, 48 mm", "240 rolls", "Runs out in 6 days"],
            ["Carton, medium", "600 pcs", "Below reorder level"],
            ["Stretch film", "80 rolls", "Order takes 9 days"],
          ]}
        />
        <p className="border-t px-5 py-4 text-sm text-muted-foreground">
          {t(
            "Chosen over two other suppliers for its shorter lead time and higher fill rate.",
          )}
        </p>
      </>
    ),
  },
  {
    key: "anomalies",
    question: "Did anything go missing?",
    text: "A nightly scan compares each warehouse with its own history and flags what doesn’t fit. You decide whether it’s a real problem.",
    sample: (
      <>
        <SampleHead
          name="31 of 260 units didn’t arrive"
          side={<Badge variant="destructive">{t("High")}</Badge>}
        >
          {t("Transfer from Central to Riverside")}
        </SampleHead>
        <div className="border-t px-5 py-5">
          <div className="flex h-3 gap-0.5" aria-hidden="true">
            <span className="rounded-l bg-primary" style={{ width: "88%" }} />
            <span className="flex-1 rounded-r bg-[#e0903a]" />
          </div>
          <div className="mt-2.5 flex justify-between text-sm text-muted-foreground">
            <span>{t("{n} received", { n: 229 })}</span>
            <span>{t("{n} missing", { n: 31 })}</span>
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
    text: "Ask the copilot in plain English or Bangla. It looks up the answer in your live data and can’t change anything.",
    sample: (
      <div className="grid gap-4 p-5">
        <p className="ml-auto w-fit rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-white">
          {t("What expires in the next 30 days?")}
        </p>
        <div className="max-w-[46ch]">
          <p>
            {t(
              "Two batches expire within 30 days. The hand sanitiser needs attention first: at the current rate, about 60 units won’t sell in time.",
            )}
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
          <span className="font-medium">{t(name)}</span>
          <span className="text-sm text-muted-foreground tabular-nums">
            {t(value)}
            {note && <span className="ml-4 text-foreground">{t(note)}</span>}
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
          {t("Three assistants that read your stock")}
        </h2>
        <Tabs
          defaultValue="restock"
          orientation="vertical"
          className="mt-12 gap-10 max-md:flex-col md:mt-16 lg:gap-20"
        >
          <TabsList
            variant="line"
            aria-label={t("Assistants")}
            className="w-full items-stretch gap-0 p-0! md:w-[42%]"
          >
            {assistants.map((a) => (
              <TabsTrigger
                key={a.key}
                value={a.key}
                className="group/q h-auto flex-none flex-col items-start gap-2 rounded-none border-0! border-t! border-t-border! px-0! py-6! text-left whitespace-normal shadow-none! after:hidden"
              >
                <span className="text-[22px] leading-tight font-[560] tracking-[-0.025em] md:text-[26px]">
                  {t(a.question)}
                </span>
                <span className="hidden max-w-[46ch] text-[15px] leading-relaxed font-normal text-muted-foreground group-data-active/q:block">
                  {t(a.text)}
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
                  {t("Example with sample data")}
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
    text: "See what’s running low and order it from the right supplier.",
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
    text: "Open today’s deliveries, call the customer and attach proof.",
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
              {t("Each person sees their own job")}
            </h2>
            <TabsList
              variant="line"
              aria-label={t("Roles")}
              className="mt-10 grid! w-full grid-cols-2 gap-1.5 p-0!"
            >
              {team.map((person) => (
                <TabsTrigger
                  key={person.key}
                  value={person.key}
                  className="h-13 gap-3 rounded-xl px-3! text-[15px] whitespace-normal after:hidden hover:bg-secondary data-active:bg-accent!"
                >
                  <person.icon />
                  <span className="text-left leading-tight">
                    {t(person.name)}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {team.map((person) => (
            <TabsContent
              key={person.key}
              value={person.key}
              className="mx-auto w-full max-w-[330px] flex-none md:mx-0"
            >
              <div className="overflow-hidden rounded-[40px] border-[9px] border-navy bg-navy shadow-[0_40px_70px_-30px_#0d204180]">
                <Image
                  src={`/roles/${person.key}.webp`}
                  alt={t("StockFlow on a phone for {role}", {
                    role: t(person.name).toLowerCase(),
                  })}
                  width={780}
                  height={1560}
                  sizes="312px"
                  className="block w-full rounded-[30px]"
                />
              </div>
              <p className="mt-6 text-center text-[16px] text-balance text-muted-foreground">
                {t(person.text)}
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
        {t("Skip to content")}
      </a>
      <header className="fixed inset-x-0 top-0 z-30 border-b border-white/10 bg-night/92 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-1 px-4 md:gap-8 md:px-10">
          <Brand />
          <nav
            aria-label={t("Main")}
            className="ml-auto hidden items-center gap-7 text-[15px] text-[#c6d5ec] md:flex"
          >
            {links.map(([href, name]) => (
              <a key={href} href={href} className="hover:text-white">
                {t(name)}
              </a>
            ))}
          </nav>
          <LanguageSwitch className="text-[#c6d5ec] hover:bg-white/10 hover:text-white max-md:ml-auto max-md:px-2 max-md:[&_svg]:hidden" />
          <Link
            href="/login"
            className={buttonVariants({
              variant: "glass",
              className: "max-md:px-3 max-[389px]:hidden",
            })}
          >
            {t("Sign in")}
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("Menu")}
              className="-mr-3 grid size-11 place-items-center rounded-lg md:hidden"
            >
              <Menu />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {links.map(([href, name]) => (
                <DropdownMenuItem
                  key={href}
                  className="min-h-11"
                  render={<a href={href}>{t(name)}</a>}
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
            {t("See your own warehouse in it")}
          </h2>
          <p className="mt-6 max-w-[48ch] text-[17px] leading-relaxed text-[#c6d5ec]">
            {t(
              "Accounts are by invitation. If your company uses StockFlow, your administrator can send you one.",
            )}
          </p>
          <Link
            href="/login"
            className={buttonVariants({ size: "lg", className: "mt-8" })}
          >
            {t("Sign in")}
          </Link>
        </section>
      </main>
      <StockFlowMetricsStrip />
      <StockFlowInventorySimulator />
      <StockFlowForecastAndBins />
      <StockFlowAlertsAndReports />
      <StockFlowFaq />
      <Footer />
    </div>
  );
}
const footer: { name: string; links: [string, string][] }[] = [
  {
    name: "Product",
    links: [
      ["#step-1", "Receiving"],
      ["#step-3", "Picking and packing"],
      ["#step-5", "Delivery"],
      ["#assistants", "AI assistants"],
    ],
  },
  {
    name: "For your team",
    links: [
      ["#roles", "Who uses StockFlow"],
      ["/login", "Sign in"],
      ["/forgot-password", "Forgot your password?"],
    ],
  },
];
function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#0b1726]">
      <div className="mx-auto max-w-[1240px] px-5 md:px-10">
        <LocationMap />
        <div className="grid gap-10 border-t border-white/10 py-10 sm:grid-cols-[2fr_1fr_1fr]">
          <div>
            <Brand />
            <p className="mt-4 max-w-[38ch] text-[15px] leading-relaxed text-[#a9bcda]">
              {t(
                "Receiving, inventory, purchasing and delivery for growing warehouses.",
              )}
            </p>
          </div>
          {footer.map((group) => (
            <nav key={group.name} aria-label={t(group.name)}>
              <h3 className="text-[15px]">{t(group.name)}</h3>
              <ul className="mt-2 text-[15px] text-[#a9bcda]">
                {group.links.map(([href, name]) => (
                  <li key={name}>
                    <a
                      href={href}
                      className="inline-flex min-h-11 items-center hover:text-white md:min-h-9"
                    >
                      {t(name)}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="border-t border-white/10 py-6 text-[13px] text-[#a9bcda]">
          {t("© 2026 StockFlow")}
        </p>
      </div>
    </footer>
  );
}

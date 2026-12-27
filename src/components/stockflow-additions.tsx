"use client";

import {
  AlertTriangle,
  BarChart3,
  Bot,
  Boxes,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Lock,
  Radio,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { Badge } from "./ui/badge";
import { buttonVariants } from "./ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

const STOCKFLOW_METRICS = [
  { label: "User Roles", value: "8", note: "Scoped warehouse access" },
  { label: "Movement Types", value: "6", note: "Receipt to adjustment" },
  { label: "Expiry Alert Window", value: "30d", note: "FEFO batch priority" },
  { label: "Audit Trail", value: "100%", note: "Immutable stock log" },
];

const BIN_ZONES = [
  {
    code: "BIN-A01",
    zone: "Zone A · Dry Goods",
    sku: "RICE-SACK-50KG",
    capacityPct: 82,
    expiry: "In 48 days",
    status: "Healthy",
  },
  {
    code: "BIN-B04",
    zone: "Zone B · Packaging",
    sku: "CARTON-MED-600",
    capacityPct: 94,
    expiry: "No expiry",
    status: "Near Full",
  },
  {
    code: "BIN-C02",
    zone: "Zone C · Medical/Gel",
    sku: "SANITISER-500ML",
    capacityPct: 61,
    expiry: "In 12 days",
    status: "FEFO Priority",
  },
];

const LIVE_ALERTS = [
  {
    type: "STOCK",
    title: "Dhaka Warehouse low-stock alert",
    detail: "Available fell below reorder level after transfer approval.",
    time: "Asia/Dhaka · Live",
  },
  {
    type: "EXPIRY",
    title: "Batch expiring within 30 days",
    detail: "Expired batches are blocked from reservation automatically.",
    time: "FEFO Rule",
  },
  {
    type: "PURCHASE",
    title: "GRN damaged review pending",
    detail: "Warehouse Manager review required before putaway close.",
    time: "PO-2026-041",
  },
  {
    type: "SHIPMENT",
    title: "Proof of delivery uploaded",
    detail: "Invoice and challan reconciled against dispatch.",
    time: "Socket.IO",
  },
];

const REPORT_EXPORTS = [
  {
    name: "Current Stock & Bin Snapshot",
    scope: "On hand, reserved, available, incoming, in transit",
    formats: "XLSX · PDF",
  },
  {
    name: "Dead Stock (90 Days)",
    scope: "Items with zero sales over the last 90 days",
    formats: "XLSX · PDF",
  },
  {
    name: "Supplier Performance & Ratings",
    scope: "Lead time, fill rate, and closed PO ratings (1-5)",
    formats: "XLSX · PDF",
  },
];

const STOCKFLOW_FAQS = [
  {
    q: "Why is there no public sign-up on StockFlow?",
    a: "Accounts are invitation-only. Administrators, Purchase Managers, or Sales Officers provision access with role and warehouse scope.",
  },
  {
    q: "How does StockFlow prevent overselling during concurrent orders?",
    a: "Reservations validate available stock inside a single database transaction and reject over-commitments with a conflict response.",
  },
  {
    q: "Does the AI assistant place purchase orders on its own?",
    a: "No. Forecast and restock suggestions draft orders for human review; approval and sending remain explicit.",
  },
];

export function StockFlowMetricsStrip() {
  return (
    <section
      aria-label={t("Platform highlights")}
      className="border-y border-white/10 bg-[#0d1b2e] text-white"
    >
      <div className="mx-auto grid max-w-[1240px] grid-cols-2 gap-6 px-5 py-10 md:grid-cols-4 md:px-10">
        {STOCKFLOW_METRICS.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
          >
            <div className="text-3xl font-[560] tracking-tight text-mint tabular-nums">
              {item.value}
            </div>
            <div className="mt-1 text-sm font-medium text-white">
              {t(item.label)}
            </div>
            <div className="mt-1 text-xs text-[#a9bcda]">{t(item.note)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function StockFlowInventorySimulator() {
  const [onHand] = useState(135);
  const [reserved, setReserved] = useState(80);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

  const available = Math.max(0, onHand - reserved);

  function reserveBatch(units: number) {
    if (units > available) {
      setConflictNotice(
        t(
          "409 Conflict: Requested {units}, but only {available} units are available after reservation.",
          { units, available },
        ),
      );
      return;
    }
    setConflictNotice(null);
    setReserved((prev) => prev + units);
  }

  function resetSimulation() {
    setReserved(80);
    setConflictNotice(null);
  }

  return (
    <section className="border-t border-white/10 bg-night py-20 text-white md:py-28">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-5 md:grid-cols-12 md:px-10">
        <div className="md:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-mint">
            <Boxes className="size-3.5" />
            {t("Transactional Stock Model")}
          </div>
          <h2 className="mt-4 text-[clamp(30px,3.8vw,48px)] leading-[1.08] font-[560] tracking-[-0.035em]">
            {t("Available stock updates before overselling happens")}
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-[#c6d5ec]">
            {t(
              "Test how confirmed sales orders and transfer approvals reserve units from on-hand inventory without letting available stock go negative.",
            )}
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => reserveBatch(25)}
              className={buttonVariants({ size: "sm" })}
            >
              {t("Reserve 25 units")}
            </button>
            <button
              type="button"
              onClick={() => reserveBatch(60)}
              className={buttonVariants({ size: "sm", variant: "glass" })}
            >
              {t("Test 60-unit conflict")}
            </button>
            <button
              type="button"
              onClick={resetSimulation}
              className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#c6d5ec] hover:text-white"
            >
              {t("Reset")}
            </button>
          </div>
          {conflictNotice && (
            <p className="mt-4 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              {conflictNotice}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3 md:col-span-7 md:items-center">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
            <div className="text-xs uppercase tracking-wider text-[#a9bcda]">
              {t("On Hand")}
            </div>
            <div className="mt-2 text-4xl font-[560] tabular-nums">
              {onHand}
            </div>
            <p className="mt-2 text-xs text-[#a9bcda]">
              {t("Physical cartons in warehouse")}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
            <div className="text-xs uppercase tracking-wider text-[#a9bcda]">
              {t("Reserved")}
            </div>
            <div className="mt-2 text-4xl font-[560] text-amber-300 tabular-nums">
              {reserved}
            </div>
            <p className="mt-2 text-xs text-[#a9bcda]">
              {t("Held for orders & transfers")}
            </p>
          </div>
          <div className="rounded-2xl border border-mint/30 bg-mint/10 p-6">
            <div className="text-xs uppercase tracking-wider text-mint">
              {t("Available")}
            </div>
            <div className="mt-2 text-4xl font-[560] text-white tabular-nums">
              {available}
            </div>
            <p className="mt-2 text-xs text-[#c6d5ec]">
              {t("Safe to promise right now")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function StockFlowForecastAndBins() {
  const [m1, setM1] = useState(100);
  const [m2, setM2] = useState(120);
  const [m3, setM3] = useState(140);
  const [safetyStock, setSafetyStock] = useState(30);
  const [availableStock, setAvailableStock] = useState(25);
  const [incomingStock, setIncomingStock] = useState(0);
  const [selectedBin, setSelectedBin] = useState(BIN_ZONES[0]);

  const forecast = Math.round((m1 + m2 + m3) / 3);
  const suggestedOrder = Math.max(
    0,
    forecast + safetyStock - availableStock - incomingStock,
  );

  return (
    <section className="bg-background py-20 text-foreground md:py-28">
      <div className="mx-auto max-w-[1240px] px-5 md:px-10">
        <Tabs defaultValue="forecast" className="gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Sparkles className="size-4 text-primary" />
                {t("Interactive AI & Bin Workspace")}
              </div>
              <h2 className="mt-2 text-[clamp(28px,3.6vw,46px)] leading-[1.08] font-[560] tracking-[-0.035em]">
                {t("Forecast orders and inspect bin capacity")}
              </h2>
            </div>
            <TabsList className="max-md:h-auto! max-md:w-full max-md:flex-col max-md:[&_button]:min-h-11 max-md:[&_button]:w-full">
              <TabsTrigger value="forecast">
                <Bot className="mr-1.5 size-4" />
                {t("AI Forecast Calculator")}
              </TabsTrigger>
              <TabsTrigger value="bins">
                <Radio className="mr-1.5 size-4" />
                {t("Bin & FEFO Explorer")}
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="forecast" className="grid gap-6 md:grid-cols-12">
            <div className="grid gap-4 rounded-3xl border bg-card p-6 md:col-span-7 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm">
                <span className="text-muted-foreground">
                  {t("Month 1 sales")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={m1}
                  onChange={(e) =>
                    setM1(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="rounded-lg border bg-background px-3 py-2 tabular-nums"
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="text-muted-foreground">
                  {t("Month 2 sales")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={m2}
                  onChange={(e) =>
                    setM2(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="rounded-lg border bg-background px-3 py-2 tabular-nums"
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="text-muted-foreground">
                  {t("Month 3 sales")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={m3}
                  onChange={(e) =>
                    setM3(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="rounded-lg border bg-background px-3 py-2 tabular-nums"
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="text-muted-foreground">
                  {t("Safety stock")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={safetyStock}
                  onChange={(e) =>
                    setSafetyStock(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="rounded-lg border bg-background px-3 py-2 tabular-nums"
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="text-muted-foreground">
                  {t("Available stock")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={availableStock}
                  onChange={(e) =>
                    setAvailableStock(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="rounded-lg border bg-background px-3 py-2 tabular-nums"
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="text-muted-foreground">
                  {t("Incoming PO units")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={incomingStock}
                  onChange={(e) =>
                    setIncomingStock(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="rounded-lg border bg-background px-3 py-2 tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border bg-card p-6 md:col-span-5">
              <div>
                <Badge variant="secondary">
                  {t("Draft Recommendation Only")}
                </Badge>
                <div className="mt-4 text-sm text-muted-foreground">
                  {t("3-month average forecast")}
                </div>
                <div className="text-3xl font-[560] tabular-nums">
                  {t("{n} units", { n: forecast })}
                </div>
                <div className="mt-5 text-sm text-muted-foreground">
                  {t("Suggested purchase order")}
                </div>
                <div className="text-5xl font-[560] text-primary tabular-nums">
                  {suggestedOrder}
                </div>
              </div>
              <p className="mt-6 border-t pt-4 text-xs text-muted-foreground">
                {t(
                  "Formula: max(0, forecast + safety stock - available - incoming). Approvers still review before sending.",
                )}
              </p>
            </div>
          </TabsContent>

          <TabsContent value="bins" className="grid gap-6 md:grid-cols-12">
            <div className="grid gap-3 md:col-span-6">
              {BIN_ZONES.map((bin) => (
                <button
                  key={bin.code}
                  type="button"
                  onClick={() => setSelectedBin(bin)}
                  className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
                    selectedBin.code === bin.code
                      ? "border-primary bg-accent/50"
                      : "bg-card hover:bg-accent/30"
                  }`}
                >
                  <div>
                    <div className="font-medium">{bin.code}</div>
                    <div className="text-xs text-muted-foreground">
                      {t(bin.zone)}
                    </div>
                  </div>
                  <Badge variant="outline">{t(bin.status)}</Badge>
                </button>
              ))}
            </div>
            <div className="rounded-3xl border bg-card p-6 md:col-span-6">
              <div className="text-xs text-muted-foreground">
                {t(selectedBin.zone)}
              </div>
              <h3 className="mt-1 text-2xl font-[560]">{selectedBin.code}</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("SKU")}:{" "}
                <span className="font-medium text-foreground">
                  {selectedBin.sku}
                </span>
              </p>
              <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${selectedBin.capacityPct}%` }}
                />
              </div>
              <div className="mt-3 flex justify-between text-xs text-muted-foreground">
                <span>
                  {t("Fill level: {n}%", { n: selectedBin.capacityPct })}
                </span>
                <span>
                  {t("Batch expiry: {when}", { when: t(selectedBin.expiry) })}
                </span>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
}

export function StockFlowAlertsAndReports() {
  return (
    <section className="border-t border-white/10 bg-[#0d1b2e] py-20 text-white md:py-28">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-5 md:grid-cols-12 md:px-10">
        <div className="md:col-span-7">
          <div className="flex items-center gap-2 text-sm font-medium text-mint">
            <AlertTriangle className="size-4" />
            {t("Real-Time Alerts & Notifications")}
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {LIVE_ALERTS.map((alert) => (
              <div
                key={alert.title}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold tracking-wider text-mint">
                    {t(alert.type)}
                  </span>
                  <span className="text-[11px] text-[#a9bcda]">
                    {t(alert.time)}
                  </span>
                </div>
                <div className="mt-2 text-sm font-medium">{t(alert.title)}</div>
                <p className="mt-1 text-xs leading-relaxed text-[#a9bcda]">
                  {t(alert.detail)}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 md:col-span-5">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <BarChart3 className="size-4 text-mint" />
            {t("Audit & Export Ready Reports")}
          </div>
          <ul className="mt-5 space-y-4">
            {REPORT_EXPORTS.map((rep) => (
              <li
                key={rep.name}
                className="flex items-start justify-between gap-3 border-b border-white/10 pb-4 last:border-b-0 last:pb-0"
              >
                <div>
                  <div className="text-sm font-medium">{t(rep.name)}</div>
                  <div className="mt-0.5 text-xs text-[#a9bcda]">
                    {t(rep.scope)}
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-[#c6d5ec]">
                  <FileSpreadsheet className="size-3" />
                  {rep.formats}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function StockFlowFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="border-t border-white/10 bg-night py-20 text-white md:py-24">
      <div className="mx-auto max-w-[1240px] px-5 md:px-10">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-mint">
          <ShieldCheck className="size-4" />
          {t("Governance & Security Rules")}
        </div>
        <h2 className="mt-3 text-[clamp(28px,3.4vw,44px)] font-[560] tracking-[-0.035em]">
          {t("Common questions about StockFlow")}
        </h2>
        <div className="mt-8 divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.02]">
          {STOCKFLOW_FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-sm font-medium md:text-base"
                >
                  <span className="flex items-center gap-3">
                    {idx === 0 ? (
                      <Lock className="size-4 shrink-0 text-mint" />
                    ) : (
                      <CheckCircle2 className="size-4 shrink-0 text-mint" />
                    )}
                    {t(item.q)}
                  </span>
                  <ChevronDown
                    className={`size-4 shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-6 pb-5 pl-13 text-sm leading-relaxed text-[#c6d5ec]">
                    {t(item.a)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

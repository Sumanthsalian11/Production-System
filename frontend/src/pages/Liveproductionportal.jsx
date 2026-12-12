import React, { useState, useMemo, useEffect, useRef, useDeferredValue, useLayoutEffect, createContext, useContext } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { useOutletContext } from "react-router-dom";
import {
  LineChart, Line, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import {
  Factory, Search, LayoutDashboard, ClipboardList, Route,
  Gauge, Cpu, CheckCircle2, Users, Scroll, FileStack, X, Layers,
  TrendingUp, TrendingDown, ArrowUpDown, PackageCheck, RefreshCw, AlertTriangle,
  ShieldCheck, ChevronDown, Download, CalendarCheck, Maximize2,
} from "lucide-react";
import BASE_URL from "../config/api";

/* ------------------------------------------------------------------ */
/* Design tokens                                                      */
/* ------------------------------------------------------------------ */
const COLORS = {
  ink: "#0f172a",
  steel: "#334155",
  slate: "#64748b",
  mist: "#f1f5f9",
  paper: "#f8fafc",
  line: "#e2e8f0",
  indigo: "#0284c7",
  indigoDeep: "#0369a1",
  teal: "#0d9488",
  amber: "#f59e0b",
  rose: "#f43f5e",
  green: "#10b981",
  violet: "#6366f1",
};
const MILL_COLORS = [COLORS.indigo, COLORS.green, COLORS.amber, COLORS.violet, COLORS.rose, COLORS.steel];
const UNIQUE_COLORS = [
  "#0284c7", "#10b981", "#f59e0b", "#6366f1", "#f43f5e", "#0d9488",
  "#a855f7", "#ea580c", "#84cc16", "#06b6d4", "#db2777", "#475569",
  "#ca8a04", "#7c3aed", "#16a34a", "#dc2626", "#0ea5e9", "#be185d",
];
const uniqueColor = (i) =>
  i < UNIQUE_COLORS.length ? UNIQUE_COLORS[i] : `hsl(${Math.round((i * 137.508) % 360)}, 65%, 50%)`;

const ACCENTS = {
  blue: { cls: "blue", grad: "linear-gradient(135deg, #0284c7, #38bdf8)" },
  purple: { cls: "purple", grad: "linear-gradient(135deg, #6366f1, #a855f7)" },
  emerald: { cls: "emerald", grad: "linear-gradient(135deg, #10b981, #34d399)" },
  rose: { cls: "rose", grad: "linear-gradient(135deg, #f43f5e, #fb7185)" },
  amber: { cls: "amber", grad: "linear-gradient(135deg, #f59e0b, #fbbf24)" },
};

const fmt = (n) => {
  if (n === null || n === undefined || isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (abs >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (abs >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return n.toLocaleString("en-IN");
};
const fmtFull = (n) => (n === null || n === undefined ? "—" : Math.round(n).toLocaleString("en-IN"));
const fmtPct = (n) => (n === null || n === undefined || isNaN(n) ? "—" : `${n.toFixed(2)}%`);
const toNum = (v) => (isNaN(Number(v)) ? 0 : Number(v));
const pct = (part, whole) => (whole > 0 ? Number(((part / whole) * 100).toFixed(2)) : 0);
const normWO = (s) => String(s || "").trim().replace(/^WO\s*#?\s*/i, "");

/* ---- dynamic machine-status helpers ---- */
const statusNorm = (s) => String(s || "").toUpperCase().replace(/[^A-Z]/g, "");
// Production -> "production"; every other status -> "st_<NAME>".
// The prefix match keeps spelling variants (Maintainance, Break Down...) in one column.
const statusKeyFor = (s) => {
  const n = statusNorm(s);
  if (!n) return "";
  if (n.startsWith("PRODUC")) return "production";
  if (n.startsWith("IDLE")) return "st_IDLE";
  if (n.startsWith("MAKE") && n.includes("READY")) return "st_MAKEREADY";
  if (n.startsWith("BREAK")) return "st_BREAKDOWN";
  if (n.startsWith("MAINT")) return "st_MAINTENANCE";
  return `st_${n}`;
};
const statusColor = (label, i) => {
  const n = statusNorm(label);
  if (n.startsWith("IDLE")) return "#cbd5e1";
  if (n.startsWith("MAKE")) return COLORS.amber;
  if (n.startsWith("BREAK")) return COLORS.rose;
  if (n.startsWith("MAINT")) return COLORS.steel;
  return uniqueColor(i + 5);
};
// who entered the record: tries the common field names
const userOf = (r) => {
  const u = r?.productionUser ?? r?.enteredBy ?? r?.user ?? r?.createdBy ?? r?.userName ?? r?.username
    ?? r?.addedBy ?? r?.updatedBy ?? r?.operator ?? r?.name ?? "";
  return typeof u === "object" && u ? (u.name || u.username || u.email || "") : String(u || "");
};

/* ------------------------------------------------------------------ */
/* LIVE DATA AGGREGATION                                               */
/* ------------------------------------------------------------------ */

// Local-date (not UTC) so IST midnight timestamps don't shift a day back.
const dateOnly = (d) => {
  if (!d) return null;
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return null;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

const monthKey = (dStr) => {
  const dt = new Date(dStr);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
};

const monthLabel = (dStr) => {
  const dt = new Date(dStr);
  return dt.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
};

const dayLabel = (dStr) => {
  const dt = new Date(dStr);
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

const hoursBetween = (dStr, fromTime, toTime) => {
  if (!dStr || !fromTime || !toTime) return 0;
  const start = new Date(`${dStr}T${fromTime}`);
  const end = String(toTime).startsWith("24")
    ? new Date(`${dStr}T00:00`)
    : new Date(`${dStr}T${toTime}`);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
  if (end <= start) end.setDate(end.getDate() + 1);
  return (end - start) / (1000 * 60 * 60);
};

// 5.5 hours -> "5:30"
const fmtHM = (h) => {
  const m = Math.round((Number(h) || 0) * 60);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};

const lastWeekRange = () => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 6);
  return { from: dateOnly(start), to: dateOnly(end) };
};

function buildDashboardData(realRows, reelRows, masterStatuses = [], itemStages = []) {
  const safeReal = Array.isArray(realRows) ? realRows : [];
  const safeReel = Array.isArray(reelRows) ? reelRows : [];

  // dynamic Machine Utilization columns = every status in the master (except Production)
  // + any extra status found in the production log
  const statusLabelMap = new Map();
  const addStatus = (name) => {
    const k = statusKeyFor(name);
    const lbl = String(name || "").trim();
    if (k && k !== "production" && !statusLabelMap.has(k)) statusLabelMap.set(k, lbl);
  };
  (masterStatuses || []).forEach((s) => addStatus(s?.statusName ?? s));
  safeReal.forEach((r) => addStatus(r.machineStatus));
  const statusColumns = Array.from(statusLabelMap, ([key, label], i) => ({ key, label, color: statusColor(label, i) }));

  const trendByDay = false; // always group the trend by month

  const woMap = new Map();
  const custMap = new Map();
  const machMap = new Map();
  const stageMap = new Map();
  const monthMap = new Map();
  const stageTrackerRaw = {};      // Stage Tracker tab: every stage/machine leg, any status
  const stageTrackerProdRaw = {};  // Open details drawer: PRODUCTION legs only

  // A "production entry" = an entry whose machine status is Production.
  // (Idle / Make Ready / Breakdown / Maintenance entries carry no output.)
  const isProductionEntry = (item) =>
    String(item.machineStatus || "").toUpperCase().replace(/[^A-Z]/g, "").startsWith("PRODUC");

  // ---- Job Performance logic: final-stage production per work order ----
  const stageRankByType = new Map();
  (Array.isArray(itemStages) ? itemStages : []).forEach((rec) => {
    const key = String(rec.itemName || "").trim().toUpperCase();
    if (!key || !rec.stages?.length) return;
    const rank = new Map();
    [...rec.stages].sort((a, b) => a.order - b.order).forEach((s, idx) => {
      const id = String(s.activityId?._id || s.activityId || "");
      if (id) rank.set(id, idx);
    });
    stageRankByType.set(key, rank);
  });

  const woAgg = new Map();
  safeReal.forEach((item) => {
    const wo = String(item.workOrder ?? "").trim();
    if (!wo || !isProductionEntry(item)) return;
    let e = woAgg.get(wo);
    if (!e) {
      e = { productType: item.productType || "", latestTime: -Infinity, latestProd: 0, latestWaste: 0, byActivity: {} };
      woAgg.set(wo, e);
    }
    const t = new Date(item.createdAt || 0).getTime();
    const p = toNum(item.productionQty);
    const w = toNum(item.wastageQty);
    if (t >= e.latestTime) {
      e.latestTime = t; e.latestProd = p; e.latestWaste = w;
      if (item.productType) e.productType = item.productType;
    }
    (item.machiness || []).forEach((pair) => {
      const act = String(pair.activityId?._id || pair.activityId || "");
      if (!act) return;
      const machine = pair.machineId?.machineName || "Unassigned";
      const byM = e.byActivity[act] || (e.byActivity[act] = {});
      const m = byM[machine] || (byM[machine] = { prod: 0, waste: 0 });
      m.prod += p; m.waste += w;
    });
  });

  // work order -> { prod, waste } from the LAST stage; else its latest entry
  const finalByWO = new Map();
  woAgg.forEach((e, wo) => {
    const rank = stageRankByType.get(String(e.productType || "").trim().toUpperCase());
    let lastAct = null;
    if (rank) {
      let best = -1;
      Object.keys(e.byActivity).forEach((a) => {
        const r = rank.get(a);
        if (r !== undefined && r > best) { best = r; lastAct = a; }
      });
    }
    if (lastAct) {
      let prod = 0, waste = 0;
      Object.values(e.byActivity[lastAct]).forEach((m) => { prod += m.prod; waste += m.waste; });
      finalByWO.set(wo, { prod, waste });
    } else {
      finalByWO.set(wo, { prod: e.latestProd, waste: e.latestWaste });
    }
  });

  // Stage / machine "leg" bookkeeping. Hours and logged events are summed over
  // every entry (machine logic unchanged); the output / waste shown on a leg is
  // the quantity of that leg's latest PRODUCTION entry only.
  const touchLeg = (store, wo, activityName, machineName, dStr, status, hours, events, isProd, createdTs, prodQty, wasteQty, entryTs) => {
    if (!store[wo]) store[wo] = new Map();
    const legKey = `${activityName}__${machineName}`;
    if (!store[wo].has(legKey)) {
      store[wo].set(legKey, {
        stage: activityName, machine: machineName,
        from: dStr, to: dStr, hours: 0, events: 0,
        status, prodQty: 0, wasteQty: 0, qtyTs: -1, lastTs: -1, lastCreated: -1,
      });
    }
    const leg = store[wo].get(legKey);
    leg.hours += hours;
    leg.events += events;
    // most recent entry of this leg: production date + start time, then saved time
    if (entryTs > leg.lastTs || (entryTs === leg.lastTs && createdTs > leg.lastCreated)) {
      leg.lastTs = entryTs;
      leg.lastCreated = createdTs;
    }
    if (isProd) {
      leg.prodQty += prodQty;
      leg.wasteQty += wasteQty;
    }
    leg.status = status || leg.status;
    if (dStr) {
      if (!leg.from || dStr < leg.from) leg.from = dStr;
      if (!leg.to || dStr > leg.to) leg.to = dStr;
    }
  };

  safeReal.forEach((item) => {
    const wo = String(item.workOrder ?? "").trim();
    if (!wo) return;

    const prodQty = toNum(item.productionQty);
    const wasteQty = toNum(item.wastageQty);
    const dStr = dateOnly(item.productionDate);
    const hours = hoursBetween(dStr, item.productionFromTime, item.productionToTime);
    const status = String(item.machineStatus || "").toUpperCase();
    const orderQty = toNum(item.liveOrderQty ?? item.orderQty);
    const isProd = isProductionEntry(item);
    const createdTs = new Date(item.createdAt || 0).getTime();

    // when this entry happened (production date + start time); falls back to saved time
    const entryTs = (() => {
      if (!dStr) return createdTs;
      const t = new Date(`${dStr}T${item.productionFromTime || "00:00"}`).getTime();
      return isNaN(t) ? createdTs : t;
    })();

    if (!woMap.has(wo)) {
      woMap.set(wo, {
        wo,
        customer: item.customerName || "-",
        job: item.jobDescription || "-",
        type: item.productType || "-",
        orderQty,
        totalProdQty: (finalByWO.get(wo) || { prod: 0 }).prod,
        totalWasteQty: (finalByWO.get(wo) || { waste: 0 }).waste,
        stages: new Set(),
        machines: new Set(),
        events: 0,
        startDate: dStr,
        endDate: dStr,
        userLocations: new Set(),
        users: new Set(),
      });
    }
    const woEntry = woMap.get(wo);
    (Array.isArray(item.userLocations) ? item.userLocations : []).forEach((l) => { if (l) woEntry.userLocations.add(l); });
    const entryUser = userOf(item);
    if (entryUser) woEntry.users.add(entryUser);

    woEntry.events += 1;
    if (orderQty > 0) woEntry.orderQty = orderQty;
    if (dStr) {
      if (!woEntry.startDate || dStr < woEntry.startDate) woEntry.startDate = dStr;
      if (!woEntry.endDate || dStr > woEntry.endDate) woEntry.endDate = dStr;
    }

    const custKey = item.customerName || "";
    if (!custMap.has(custKey)) {
      custMap.set(custKey, { Customer: custKey, prodQty: 0, wasteQty: 0, woSet: new Set() });
    }
    const custEntry = custMap.get(custKey);
    // each work order's final-stage figure is added once per customer
    if (!custEntry.woSet.has(wo)) {
      const f = finalByWO.get(wo) || { prod: 0, waste: 0 };
      custEntry.prodQty += f.prod;
      custEntry.wasteQty += f.waste;
    }
    custEntry.woSet.add(wo);

    if (dStr) {
      const mk = trendByDay ? dStr : monthKey(dStr);
      if (!monthMap.has(mk)) {
        monthMap.set(mk, { Month: trendByDay ? dayLabel(dStr) : monthLabel(dStr), sortKey: mk, prodQty: 0, wasteQty: 0 });
      }
      const m = monthMap.get(mk);
      m.prodQty += prodQty;
      m.wasteQty += wasteQty;
    }

    const pairs = item.machiness?.length ? item.machiness : [{ activityId: null, machineId: null }];
    const legShare = pairs.length > 0 ? 1 / pairs.length : 1;

    pairs.forEach((pair) => {
      const activityName = pair.activityId?.activityName || "Unassigned";
      const machineName = pair.machineId?.machineName || "Unassigned";
      woEntry.stages.add(activityName);
      woEntry.machines.add(machineName);

      if (!machMap.has(machineName)) {
        machMap.set(machineName, {
          machine: machineName,
          production: 0, hoursBy: {}, imp: 0,
          prodQty: 0, wasteQty: 0, events: 0,
        });
      }
      const mEntry = machMap.get(machineName);
      const legHours = hours * legShare;

      // Match on a short, stable prefix rather than the full word — this
      // survives spelling variants (Maintainance, Maintainence, Maintanence,
      // Breakdown, Break Down, etc.) since typos almost always happen in the
      // tail of the word, not the first few letters.
      const sk = statusKeyFor(status);
      if (sk === "production") mEntry.production += legHours;
      else if (sk) mEntry.hoursBy[sk] = (mEntry.hoursBy[sk] || 0) + legHours;

      mEntry.prodQty += prodQty * legShare;
      if (isProd) mEntry.imp += toNum(item.productionImpression) * legShare;
      mEntry.wasteQty += wasteQty * legShare;
      mEntry.events += 1;

      if (!stageMap.has(activityName)) stageMap.set(activityName, { Stage: activityName, prodQty: 0 });
      stageMap.get(activityName).prodQty += prodQty * legShare;

      // Stage Tracker tab: every leg, whatever the status
      touchLeg(stageTrackerRaw, wo, activityName, machineName, dStr, status, legHours, 1, isProd, createdTs, prodQty, wasteQty, entryTs);
      // Open details drawer: production legs only
      if (isProd) {
        touchLeg(stageTrackerProdRaw, wo, activityName, machineName, dStr, status, legHours, 1, true, createdTs, prodQty, wasteQty, entryTs);
      }
    });
  });

  const ledger = Array.from(woMap.values()).map((w) => {
    const completionPct = w.orderQty > 0 ? Number(((w.totalProdQty / w.orderQty) * 100).toFixed(1)) : 0;
    let status = "N/A";
    if (w.orderQty > 0) {
      if (completionPct > 100.5) status = "Over";
      else if (completionPct < 99.5) status = "Under";
      else status = "Exact";
    }
    return {
      wo: w.wo,
      customer: w.customer,
      job: w.job,
      type: w.type,
      orderQty: Math.round(w.orderQty),
      finalOutputQty: Math.round(w.totalProdQty),
      completionPct,
      status,
      totalProdQty: Math.round(w.totalProdQty),
      totalWasteQty: Math.round(w.totalWasteQty),
      wastePct: pct(w.totalWasteQty, w.totalProdQty),
      stages: Array.from(w.stages),
      machines: Array.from(w.machines),
      events: w.events,
      startDate: w.startDate,
      endDate: w.endDate,
      userLocations: Array.from(w.userLocations).join(", "),
      users: Array.from(w.users).join(", "),
    };
  });

  const finishLegs = (raw) => {
    const out = {};
    Object.entries(raw).forEach(([wo, legMap]) => {
      out[wo] = Array.from(legMap.values()).map(({ qtyTs, ...leg }) => ({
        ...leg,
        hours: Number(leg.hours.toFixed(1)),
        prodQty: Math.round(leg.prodQty),
        wasteQty: Math.round(leg.wasteQty),
      }));
    });
    return out;
  };
  const stageTracker = finishLegs(stageTrackerRaw);
  const stageTrackerProd = finishLegs(stageTrackerProdRaw);

  const totalOrderQty = ledger.reduce((s, r) => s + r.orderQty, 0);
  const totalProductionQty = ledger.reduce((s, r) => s + r.totalProdQty, 0);
  const totalWasteQty = ledger.reduce((s, r) => s + r.totalWasteQty, 0);
  const avgWastePct = pct(totalWasteQty, totalProductionQty);

  const topCustomers = Array.from(custMap.values())
    .map((c) => ({ name: c.Customer, qty: Math.round(c.prodQty) }))
    .sort((a, b) => b.qty - a.qty);

  const topMachines = Array.from(machMap.values())
    .map((m) => ({ name: m.machine, qty: Math.round(m.prodQty) }))
    .sort((a, b) => b.qty - a.qty);

  const jobCompletion = ledger.reduce(
    (acc, r) => {
      if (r.status === "Under") acc.under++;
      else if (r.status === "Exact") acc.exact++;
      else if (r.status === "Over") acc.over++;
      return acc;
    },
    { under: 0, exact: 0, over: 0 }
  );

  const highWasteMachines = Array.from(machMap.values())
    .filter((m) => m.prodQty > 0)
    .map((m) => ({ Machine: m.machine, wastePct: pct(m.wasteQty, m.prodQty) }))
    .sort((a, b) => b.wastePct - a.wastePct);

  let minDate = "", maxDate = "";
  for (let i = 0; i < safeReal.length; i++) {
    const d = dateOnly(safeReal[i].productionDate);
    if (!d) continue;
    if (!minDate || d < minDate) minDate = d;
    if (!maxDate || d > maxDate) maxDate = d;
  }

  const dateRange = {
    start: minDate || "-",
    end: maxDate || "-",
  };

  const overview = {
    totalWorkOrders: ledger.length,
    totalOrderQty,
    totalProductionQty,
    totalWasteQty,
    avgWastePct,
    topCustomers,
    topMachines,
    jobCompletion,
    highWasteMachines,
    dateRange,
    uniqueCustomers: custMap.size,
    uniqueMachines: machMap.size,
  };

  // every month of every year present in the data (empty months show as 0)
  const trend = (() => {
    const keys = Array.from(monthMap.keys()).sort();
    if (!keys.length) return [];
    const startYear = Number(keys[0].slice(0, 4));
    const endYear = Number(keys[keys.length - 1].slice(0, 4));
    const lastKey = keys[keys.length - 1]; // last month that has data
    const out = [];
    for (let y = startYear; y <= endYear; y++) {
      for (let mth = 1; mth <= 12; mth++) {
        const k = `${y}-${String(mth).padStart(2, "0")}`;
        if (k > lastKey) break; // don't add months after the last data month
        const m = monthMap.get(k);
        out.push({
          Month: new Date(y, mth - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
          prodQty: m ? Math.round(m.prodQty) : 0,
          wasteQty: m ? Math.round(m.wasteQty) : 0,
          wastePct: m ? pct(m.wasteQty, m.prodQty) : 0,
        });
      }
    }
    return out.reverse(); // newest month first
  })();

  const machineUtilization = Array.from(machMap.values())
    .map((m) => {
      const totalHours = m.production + Object.values(m.hoursBy).reduce((a, b) => a + b, 0);
      const byStatus = {};
      statusColumns.forEach((s) => { byStatus[s.key] = Number((m.hoursBy[s.key] || 0).toFixed(1)); });
      return {
        machine: m.machine,
        production: Number(m.production.toFixed(1)),
        ...byStatus,
        impression: Math.round(m.imp),
        totalHours: Number(totalHours.toFixed(1)),
        utilizationPct: totalHours > 0 ? Number(((m.production / totalHours) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.totalHours - a.totalHours);

  const machineProdWaste = Array.from(machMap.values())
    .map((m) => ({
      Machine: m.machine,
      prodQty: Math.round(m.prodQty),
      wasteQty: Math.round(m.wasteQty),
      wastePct: pct(m.wasteQty, m.prodQty),
      events: m.events,
    }))
    .sort((a, b) => b.prodQty - a.prodQty);

  const stages = Array.from(stageMap.values())
    .map((s) => ({ Stage: s.Stage, prodQty: Math.round(s.prodQty) }))
    .sort((a, b) => b.prodQty - a.prodQty);

  const customers = Array.from(custMap.values())
    .map((c) => ({
      Customer: c.Customer,
      prodQty: Math.round(c.prodQty),
      wasteQty: Math.round(c.wasteQty),
      wastePct: pct(c.wasteQty, c.prodQty),
      woCount: c.woSet.size,
    }))
    .sort((a, b) => b.prodQty - a.prodQty);

  const totalPages = safeReal.reduce((s, r) => s + (toNum(r.pages) > 0 ? toNum(r.pages) : 0), 0);
  const perso = {
    kpi: {
      totalWO: ledger.length,
      totalPages: Math.round(totalPages),
      totalWastage: Math.round(totalWasteQty),
      avgWastePct,
    },
    activity: stages.slice(0, 10).map((s) => ({ Activity: s.Stage, totalPages: s.prodQty })),
    utilization: machineUtilization.slice(0, 10).map((m) => ({
      machine: m.machine, production: m.production, idle: m.st_IDLE || 0, breakdown: m.st_BREAKDOWN || 0,
    })),
  };

  /* ---------------- Reel register ---------------- */
  const reelCustMap = new Map();
  const reelMillMap = new Map();
  const reelWoMap = new Map();
  let totalNetWeight = 0;
  let totalReelWaste = 0;

  const reelRecords = safeReel.map((r) => {
    const wo = String(r.efiWoNumber ?? "").trim();
    const net = toNum(r.actualNetWeight);
    const waste = toNum(
      r.totalWaste ?? (toNum(r.mattWaste) + toNum(r.printWaste) + toNum(r.realEndWaste) + toNum(r.coreWeight))
    );
    totalNetWeight += net;
    totalReelWaste += waste;

    const custKey = r.customerName || "Unknown";
    if (!reelCustMap.has(custKey)) reelCustMap.set(custKey, { Customer: custKey, netWeight: 0, waste: 0 });
    const rc = reelCustMap.get(custKey);
    rc.netWeight += net;
    rc.waste += waste;

    const millKey = r.mill || "Unknown";
    if (!reelMillMap.has(millKey)) reelMillMap.set(millKey, { Mill: millKey, netWeight: 0, waste: 0, reels: 0 });
    const rm = reelMillMap.get(millKey);
    rm.netWeight += net;
    rm.waste += waste;
    rm.reels += 1;

    if (wo) {
      if (!reelWoMap.has(wo)) {
        reelWoMap.set(wo, { WO: wo, customer: r.customerName || "-", plannedQty: toNum(r.liveOrderQty), output: 0, netWeight: 0, waste: 0 });
      }
      const rw = reelWoMap.get(wo);
      rw.output += toNum(r.productionOutput);
      rw.netWeight += net;
      rw.waste += waste;
      if (toNum(r.liveOrderQty) > 0) rw.plannedQty = toNum(r.liveOrderQty);
    }

    return {
      wo,
      customer: r.customerName || "-",
      mill: r.mill || "-",
      reelNo: r.reelNo || "-",
      actualNet: Number(net.toFixed(2)),
      totalWaste: Number(waste.toFixed(2)),
      wastePct: pct(waste, net),
      gsm: r.actualGsm ?? "-",
    };
  });

  const reelCustomers = Array.from(reelCustMap.values())
    .map((c) => ({
      Customer: c.Customer,
      netWeight: Number(c.netWeight.toFixed(1)),
      waste: Number(c.waste.toFixed(1)),
      wastePct: pct(c.waste, c.netWeight),
    }))
    .sort((a, b) => b.netWeight - a.netWeight);

  const reelMills = Array.from(reelMillMap.values())
    .map((m) => ({
      Mill: m.Mill,
      netWeight: Number(m.netWeight.toFixed(1)),
      waste: Number(m.waste.toFixed(1)),
      wastePct: pct(m.waste, m.netWeight),
      share: totalNetWeight > 0 ? Number(((m.netWeight / totalNetWeight) * 100).toFixed(1)) : 0,
      reels: m.reels,
    }))
    .sort((a, b) => b.netWeight - a.netWeight);

  const reelWOs = Array.from(reelWoMap.values())
    .map((w) => ({
      WO: w.WO,
      customer: w.customer,
      netWeight: Number(w.netWeight.toFixed(1)),
      waste: Number(w.waste.toFixed(1)),
      wastePct: pct(w.waste, w.netWeight),
      plannedQty: Math.round(w.plannedQty),
      output: Math.round(w.output),
      completionPct: pct(w.output, w.plannedQty),
    }))
    .sort((a, b) => b.netWeight - a.netWeight);

  const reel = {
    kpi: {
      totalNetWeight: Number(totalNetWeight.toFixed(1)),
      reelCount: safeReel.length,
      totalWaste: Number(totalReelWaste.toFixed(1)),
      overallWastePct: pct(totalReelWaste, totalNetWeight),
      activeWO: reelWOs.length,
      millCount: reelMills.length,
    },
    customers: reelCustomers,
    byCustomer: reelCustomers,
    mills: reelMills,
    wos: reelWOs,
    byWO: [...reelWOs].sort((a, b) => b.output - a.output),
    wasteByWO: reelWOs.filter((w) => w.netWeight > 0).slice(0, 12).map((w) => ({ WO: `WO ${w.WO}`, woNo: w.WO, wastePct: w.wastePct })),
    records: reelRecords,
  };

  // Waste % of each work order = average waste % (same calculation as the WO details drawer):
  // each stage's waste % (same stage on several machines merged) + the reel waste %,
  // divided by the number of stages.
  const reelByWO = new Map();
  reelWOs.forEach((w) => {
    const k = normWO(w.WO);
    const a = reelByWO.get(k) || { weight: 0, waste: 0 };
    a.weight += w.netWeight;
    a.waste += w.waste;
    reelByWO.set(k, a);
  });
  ledger.forEach((r) => {
    const byStage = new Map();
    (stageTrackerProd[r.wo] || []).forEach((e) => {
      const g = byStage.get(e.stage) || { prod: 0, waste: 0 };
      g.prod += e.prodQty;
      g.waste += e.wasteQty;
      byStage.set(e.stage, g);
    });
    if (byStage.size === 0) return; // no production stages: keep the old value
    let sum = 0;
    byStage.forEach((g) => { sum += pct(g.waste, g.prod); });
    const reel = reelByWO.get(normWO(r.wo));
    if (reel) sum += pct(reel.waste, reel.weight);
    r.wastePct = Number((sum / byStage.size).toFixed(2));
  });

  return { overview, ledger, stageTracker, stageTrackerProd, trend, machineUtilization, machineProdWaste, stages, customers, perso, reel, statusColumns };
}



/* ------------------------------------------------------------------ */
/* Global styling                                                      */
/* ------------------------------------------------------------------ */
function GlobalStyles() {
  return (
    <style>{`
      .portal-universe {
        min-height: 100vh;
        padding: 24px;
        background: radial-gradient(circle at 10% 20%, rgba(224, 242, 254, 0.5) 0%, rgba(243, 232, 255, 0.4) 40%, #f8fafc 100%);
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        color: #0f172a;
        box-sizing: border-box;
      }
      .lp-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
      .lp-scroll::-webkit-scrollbar-track { background: #f1f5f9; }
      .lp-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
      .lp-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }

      .portal-header-3d {
        background: rgba(255, 255, 255, 0.94);
        backdrop-filter: blur(16px);
        border-radius: 18px;
        border: 1px solid rgba(255, 255, 255, 0.9);
        box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.08), inset 0 2px 0 rgba(255, 255, 255, 1);
        padding: 12px 18px;
        margin-bottom: 16px;
      }
      .header-top-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding-bottom: 10px; border-bottom: 1.5px solid #f1f5f9; }
      .brand-group { display: flex; align-items: center; gap: 10px; }
      .brand-emblem-3d {
        width: 38px; height: 38px; border-radius: 12px;
        background: linear-gradient(135deg, #0284c7 0%, #6366f1 100%);
        display: flex; align-items: center; justify-content: center; color: #ffffff;
        box-shadow: 0 8px 20px rgba(2, 132, 199, 0.35), inset 0 2px 2px rgba(255, 255, 255, 0.6);
      }
      .brand-titles h1 { font-size: 16px; font-weight: 900; margin: 0; color: #0f172a; letter-spacing: -0.3px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .live-badge {
        display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 20px;
        background: #ecfdf5; color: #059669; border: 1.5px solid #a7f3d0; font-size: 11px; font-weight: 800; letter-spacing: 0.5px;
      }
      .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 10px #10b981; animation: pulseDot 2s infinite; }
      @keyframes pulseDot { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.4); opacity: 0.6; } }
      .brand-titles p { margin: 2px 0 0 0; font-size: 11px; font-weight: 600; color: #64748b; }
      .controls-group { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .search-container { position: relative; min-width: 180px; }
      .search-container input {
        width: 100%; padding: 6px 10px 6px 30px; border-radius: 9px; border: 1.5px solid #cbd5e1;
        background: #ffffff; font-size: 11.5px; font-weight: 700; color: #0f172a; outline: none; box-sizing: border-box;
        box-shadow: inset 0 2px 4px rgba(15, 23, 42, 0.05);
      }
      .search-container input:focus { border-color: #0284c7; box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.15); }

      .btn-3d { display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; border-radius: 12px; font-size: 13px; font-weight: 800; cursor: pointer; border: none; transition: all 0.12s; }
      .btn-3d:disabled { opacity: 0.35; cursor: not-allowed; }
      .btn-3d-primary { background: linear-gradient(180deg, #0284c7 0%, #0369a1 100%); color: #ffffff; box-shadow: 0 2px 6px rgba(2, 132, 199, 0.25); }
      .btn-3d-primary:active:not(:disabled) { background: #0369a1; }
      .btn-3d-secondary { background: linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%); color: #334155; border: 1.5px solid #cbd5e1; box-shadow: none; }
      .btn-3d-secondary:active:not(:disabled) { background: #e2e8f0; }
      .btn-3d-sm { padding: 6px 12px; font-size: 11px; border-radius: 9px; }

      .nav-tabs-3d { display: flex; align-items: center; gap: 3px; flex-wrap: wrap; overflow-x: visible; padding-top: 10px; }
      .tab-btn-3d { display: inline-flex; align-items: center; gap: 5px; padding: 6px 9px; border-radius: 10px; font-size: 10.5px; font-weight: 800; cursor: pointer; border: none; transition: all 0.2s; white-space: nowrap; }
      .tab-btn-3d.active { background: linear-gradient(135deg, #0284c7 0%, #4f46e5 100%); color: #ffffff; box-shadow: 0 6px 16px rgba(2, 132, 199, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.6); }
      .tab-btn-3d.inactive { background: transparent; color: #64748b; }
      .tab-btn-3d.inactive:hover { background: rgba(241, 245, 249, 0.8); color: #0f172a; }
      .tab-check { display: inline-flex; align-items: center; gap: 6px; padding: 6px 9px; border-radius: 10px; font-size: 10.5px; font-weight: 800; cursor: pointer; user-select: none; white-space: nowrap; transition: all 0.2s; }
      .tab-check input { margin: 0; width: 13px; height: 13px; cursor: pointer; accent-color: #0284c7; }
      .tab-check.active { background: linear-gradient(135deg, #0284c7 0%, #4f46e5 100%); color: #ffffff; box-shadow: 0 3px 8px rgba(2, 132, 199, 0.3); }
      .tab-check.active input { accent-color: #ffffff; }
      .tab-check.inactive { background: transparent; color: #64748b; }
      .tab-check.inactive:hover { background: rgba(241, 245, 249, 0.8); color: #0f172a; }

      .chip-3d { padding: 7px 14px; font-size: 11.5px; font-weight: 800; border-radius: 999px; border: 1.5px solid #cbd5e1; background: #ffffff; color: #475569; cursor: pointer; transition: all .15s; white-space: nowrap; }
      .chip-3d.active { background: linear-gradient(180deg, #0284c7, #0369a1); color: #fff; border-color: #0369a1; box-shadow: 0 4px 10px rgba(2,132,199,.3); }
      .chip-3d:not(.active):hover { background: #f8fafc; }

      .select-3d { padding: 5px 8px; border-radius: 8px; border: 1.5px solid #cbd5e1; font-weight: 700; font-size: 11px; color: #0f172a; background: #fff; outline: none; }
      .select-3d:focus { border-color: #0284c7; }

      .ms-dropdown { position: relative; }
      .ms-trigger { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; text-align: left; }
      .ms-trigger-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ms-panel { position: fixed; z-index: 11000; max-height: 320px; overflow-y: auto; background: #ffffff; border-radius: 14px; border: 1.5px solid #cbd5e1; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.24); padding: 10px; }
      .filters-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); align-items: end; gap: 10px; padding-top: 10px; margin-top: 0; border-top: none; }
      .filters-row .date-range-group { display: contents; }
      .filter-field { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .filter-label { font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; padding-left: 2px; line-height: 1; }
      .filters-row .select-3d { height: 32px; box-sizing: border-box; }
      .filters-row .ms-dropdown { width: 100% !important; }
      .filters-row .search-container { min-width: 0; width: 100%; }
      .filters-row .search-container input { height: 32px; }
      .filters-row .date-range-group input.select-3d { width: 100%; min-width: 0; }
      .ms-search { display: flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 10px; border: 1.5px solid #e2e8f0; margin-bottom: 8px; }
      .ms-search input { border: none; outline: none; font-size: 12.5px; font-weight: 600; width: 100%; }
      .ms-actions { display: flex; justify-content: space-between; margin-bottom: 8px; }
      .ms-actions button { background: none; border: none; color: #0284c7; font-size: 11px; font-weight: 800; cursor: pointer; padding: 2px 4px; }
      .ms-options { display: flex; flex-direction: column; gap: 2px; }
      .ms-option { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; font-size: 12.5px; font-weight: 600; color: #1e293b; cursor: pointer; }
      .ms-option:hover { background: #f0f9ff; }
      .ms-empty { padding: 10px; text-align: center; font-size: 12px; color: #94a3b8; }
      .ss-option-selected { background: #e0f2fe; color: #0369a1; font-weight: 800; }
      .date-range-group { display: flex; align-items: flex-end; gap: 6px; }
      .date-range-group .date-sep { padding-bottom: 9px; }

      .kpi-grid-5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 16px; margin-bottom: 24px; }
      @media (max-width: 1280px) { .kpi-grid-5 { grid-template-columns: repeat(3, 1fr); } }
      @media (max-width: 768px) { .kpi-grid-5 { grid-template-columns: 1fr; } }
      .kpi-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px; }
      @media (max-width: 1280px) { .kpi-grid-4 { grid-template-columns: repeat(2, 1fr); } }
      @media (max-width: 640px) { .kpi-grid-4 { grid-template-columns: 1fr; } }
      .kpi-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
      @media (max-width: 960px) { .kpi-grid-3 { grid-template-columns: 1fr; } }

      .kpi-card-3d {
        background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); border-radius: 20px; padding: 22px;
        border: 1px solid rgba(226, 232, 240, 0.9); box-shadow: 0 10px 24px -4px rgba(15, 23, 42, 0.06), inset 0 2px 0 #ffffff;
        position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; min-height: 140px; box-sizing: border-box;
      }
      .kpi-card-3d::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 5px; }
      .kpi-card-3d.blue::before { background: linear-gradient(90deg, #0284c7, #38bdf8); }
      .kpi-card-3d.purple::before { background: linear-gradient(90deg, #6366f1, #a855f7); }
      .kpi-card-3d.emerald::before { background: linear-gradient(90deg, #10b981, #34d399); }
      .kpi-card-3d.rose::before { background: linear-gradient(90deg, #f43f5e, #fb7185); }
      .kpi-card-3d.amber::before { background: linear-gradient(90deg, #f59e0b, #fbbf24); }
      .kpi-top-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
      .kpi-label { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #64748b; }
      .kpi-medallion-3d { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #ffffff; box-shadow: 0 6px 14px rgba(0,0,0,0.15), inset 0 1px 1px rgba(255,255,255,0.6); }
      .kpi-value { font-size: 28px; font-weight: 900; color: #0f172a; letter-spacing: -0.5px; line-height: 1; }
      .kpi-sub { font-size: 12px; font-weight: 700; color: #64748b; margin-top: 8px; display: flex; align-items: center; gap: 5px; }

      .panel-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-bottom: 24px; }
      .panel-grid-3 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 20px; margin-bottom: 24px; }
      @media (max-width: 960px) { .panel-grid-2, .panel-grid-3 { grid-template-columns: minmax(0, 1fr); } }

      .panel-3d {
        background: linear-gradient(180deg, #ffffff 0%, #fcfdfe 100%); border-radius: 22px; padding: 24px;
        border: 1px solid rgba(226, 232, 240, 0.9); box-shadow: 0 10px 25px -4px rgba(15, 23, 42, 0.06), inset 0 1px 0 #ffffff;
        margin-bottom: 24px; box-sizing: border-box; min-width: 0;
      }
      .panel-header-3d { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; padding-bottom: 14px; border-bottom: 1.5px solid #f1f5f9; flex-wrap: wrap; gap: 12px; }
      .panel-title-wrap { display: flex; align-items: center; gap: 12px; }
      .panel-icon-badge { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #ffffff; flex-shrink: 0; }
      .panel-title-text h3 { font-size: 16px; font-weight: 800; color: #0f172a; margin: 0; }
      .panel-title-text p { font-size: 12px; font-weight: 600; color: #64748b; margin: 2px 0 0 0; }
      .panel-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

      .badge-pill { font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 999px; white-space: nowrap; }

      .table-scroll-3d { overflow-x: auto; border-radius: 16px; border: 1.5px solid #cbd5e1; box-shadow: 0 6px 18px rgba(15, 23, 42, 0.04); background: #ffffff; }
      .table-3d { width: 100%; border-collapse: collapse; font-size: 12.5px; min-width: 900px; }
      .table-3d thead th { background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%); color: #f8fafc; padding: 12px 14px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; text-align: left; white-space: nowrap; user-select: none; }
      .table-3d thead th.sortable { cursor: pointer; }
      .table-3d thead th .sort-wrap { display: inline-flex; align-items: center; gap: 5px; }
      .table-3d tbody td { padding: 11px 14px; border-bottom: 1px solid #e2e8f0; color: #1e293b; font-weight: 600; white-space: nowrap; }
      .table-3d tbody tr:hover td { background: #f0f9ff; }
      .table-3d tbody tr.clickable { cursor: pointer; }

      .pagination-row { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; font-size: 12px; font-weight: 700; color: #64748b; }
      .pagination-btns { display: flex; align-items: center; gap: 8px; }
      .pagination-btn { padding: 6px 12px; border-radius: 9px; border: 1.5px solid #cbd5e1; background: #fff; font-weight: 800; font-size: 11.5px; cursor: pointer; color: #334155; }
      .pagination-btn:disabled { opacity: 0.35; cursor: not-allowed; }

      .pipeline-scroll { display: flex; gap: 16px; overflow-x: auto; padding: 10px 0 20px 0; position: relative; }
      .pipeline-card { min-width: 230px; background: #ffffff; border-radius: 16px; border: 1.5px solid #e2e8f0; padding: 16px; box-shadow: 0 8px 18px rgba(15, 23, 42, 0.06); box-sizing: border-box; }

      .mini-stat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
      @media (max-width: 768px) { .mini-stat-grid { grid-template-columns: repeat(2, 1fr); } }
      .mini-stat-box { border-radius: 14px; padding: 12px 14px; background: #f8fafc; border: 1.5px solid #e2e8f0; }
      .mini-stat-box .lbl { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #64748b; letter-spacing: .4px; }
      .mini-stat-box .val { font-size: 17px; font-weight: 900; color: #0f172a; margin-top: 4px; display: flex; align-items: center; gap: 8px; }

      .timeline-3d { position: relative; padding-left: 22px; border-left: 2.5px solid #e2e8f0; display: flex; flex-direction: column; gap: 14px; }
      .timeline-item-3d { position: relative; }
      .timeline-dot-3d { position: absolute; left: -28.5px; top: 4px; width: 12px; height: 12px; border-radius: 50%; border: 2.5px solid #fff; box-shadow: 0 0 0 2px currentColor; }
      .timeline-card-3d { border-radius: 12px; border: 1.5px solid #e2e8f0; padding: 12px 14px; background: #fff; }

      .drawer-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(4px); z-index: 9999; display: flex; justify-content: flex-end; }
      .drawer-content { width: 100%; max-width: 680px; height: 100%; background: #ffffff; overflow-y: auto; box-shadow: -10px 0 35px rgba(0, 0, 0, 0.25); padding: 0; box-sizing: border-box; }
      .drawer-head { position: sticky; top: 0; background: #fff; border-bottom: 1.5px solid #f1f5f9; padding: 22px 24px; display: flex; align-items: flex-start; justify-content: space-between; z-index: 2; }
      .drawer-body { padding: 22px 24px; }
      .drawer-close-btn { background: #f1f5f9; border: none; border-radius: 10px; padding: 8px; cursor: pointer; display: flex; }

      .drill-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(4px); z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 24px; box-sizing: border-box; }
      .drill-panel { width: 100%; max-width: 1180px; max-height: 100%; overflow-y: auto; background: #ffffff; border-radius: 18px; box-shadow: 0 25px 60px rgba(0, 0, 0, 0.3); box-sizing: border-box; }
      .drill-head { position: sticky; top: 0; background: #fff; border-bottom: 1.5px solid #f1f5f9; padding: 20px 24px; display: flex; align-items: flex-start; justify-content: space-between; z-index: 2; }
      .drill-body { padding: 20px 24px 24px; }
      .drill-filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin-bottom: 14px; }
      .drill-filters .filter-field { min-width: 0; }
      .drill-filters .search-container { min-width: 200px; }
      .drill-filters .search-container input { height: 32px; }
      .drill-filters .select-3d { height: 32px; box-sizing: border-box; }
      .drill-filters input.select-3d { width: 132px; }
      .drill-filter-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; }

      /* ================= PAGE + CHART ANIMATIONS ================= */
      @keyframes lpvDrop   { from { opacity: 0; transform: translateY(-18px); } to { opacity: 1; transform: none; } }
      @keyframes lpvRise   { from { opacity: 0; transform: translateY(26px) scale(0.985); } to { opacity: 1; transform: none; } }
      @keyframes lpvPop    { from { opacity: 0; transform: translateY(14px) scale(0.9); } to { opacity: 1; transform: none; } }
      @keyframes lpvSlideX { from { opacity: 0; transform: translateX(30px); } to { opacity: 1; transform: none; } }
      @keyframes lpvMedal  { from { opacity: 0; transform: scale(0) rotate(-180deg); } to { opacity: 1; transform: none; } }
      @keyframes lpvValue  { from { opacity: 0; transform: translateY(10px); filter: blur(4px); } to { opacity: 1; transform: none; filter: blur(0); } }
      @keyframes lpvGrowX  { from { transform: scaleX(0); } to { transform: scaleX(1); } }
      @keyframes lpvSheen  { from { left: -60%; } to { left: 140%; } }
      @keyframes lpvRow    { from { opacity: 0; transform: translateX(-12px); } to { opacity: 1; transform: none; } }
      @keyframes lpvFade   { from { opacity: 0; } to { opacity: 1; } }
      @keyframes lpvBarUp  { from { transform: scaleY(0); opacity: 0.2; } to { transform: scaleY(1); opacity: 1; } }
      @keyframes lpvLineGrow { from { transform: scaleX(0); opacity: 0; } to { transform: scaleX(1); opacity: 1; } }
      @keyframes lpvReveal {
        from { clip-path: inset(-20% 100% -20% -2%); }
        to   { clip-path: inset(-20% -2% -20% -2%); }
      }
      @keyframes lpvDot    { from { opacity: 0; transform: scale(0); } to { opacity: 1; transform: scale(1); } }
      @keyframes lpvSlice  { from { opacity: 0; transform: rotate(-120deg) scale(0.4); } to { opacity: 1; transform: none; } }
      @keyframes lpvDrawerIn { from { transform: translateX(100%); } to { transform: none; } }
      @keyframes lpvDrillIn  { from { opacity: 0; transform: translateY(24px) scale(0.96); } to { opacity: 1; transform: none; } }

      /* ---- header + filters ---- */
      .portal-header-3d { animation: lpvDrop 0.6s cubic-bezier(0.22, 0.8, 0.3, 1) backwards; }
      .filters-row .filter-field { animation: lpvDrop 0.5s cubic-bezier(0.22, 0.8, 0.3, 1) 0.35s backwards; }
      .filters-row > .filter-field:nth-child(1) { animation-delay: 0.10s; }
      .filters-row > .filter-field:nth-child(2) { animation-delay: 0.16s; }
      .filters-row > .filter-field:nth-child(3) { animation-delay: 0.22s; }
      .filters-row > .filter-field:nth-child(4) { animation-delay: 0.28s; }
      .filters-row > .filter-field:nth-child(5) { animation-delay: 0.34s; }
      .filters-row > .filter-field:nth-child(6) { animation-delay: 0.40s; }
      .tab-btn-3d { animation: lpvPop 0.4s cubic-bezier(0.22, 0.8, 0.3, 1) 0.2s backwards; }
      .tab-btn-3d:nth-child(2) { animation-delay: 0.26s; }
      .tab-btn-3d:nth-child(3) { animation-delay: 0.32s; }
      .tab-btn-3d:nth-child(4) { animation-delay: 0.38s; }
      .tab-btn-3d:nth-child(n+5) { animation-delay: 0.44s; }

      /* ---- KPI cards: pop in, accent bar grows, icon spins in, sheen sweeps across ---- */
      .kpi-card-3d { animation: lpvPop 0.6s cubic-bezier(0.22, 0.8, 0.3, 1) backwards; }
      .kpi-card-3d:nth-child(1) { animation-delay: 0.15s; }
      .kpi-card-3d:nth-child(2) { animation-delay: 0.24s; }
      .kpi-card-3d:nth-child(3) { animation-delay: 0.33s; }
      .kpi-card-3d:nth-child(4) { animation-delay: 0.42s; }
      .kpi-card-3d:nth-child(5) { animation-delay: 0.51s; }
      .kpi-card-3d::before { transform-origin: left; animation: lpvGrowX 0.9s cubic-bezier(0.22, 0.8, 0.3, 1) 0.5s backwards; }
      .kpi-card-3d::after {
        content: ''; position: absolute; top: 0; left: -60%; width: 40%; height: 100%;
        background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.75), transparent);
        transform: skewX(-20deg); pointer-events: none;
        animation: lpvSheen 1.2s ease-out 0.7s backwards;
      }
      .kpi-medallion-3d { animation: lpvMedal 0.7s cubic-bezier(0.34, 1.56, 0.64, 1) 0.4s backwards; }
      .kpi-value { animation: lpvValue 0.65s ease-out 0.5s backwards; }

      /* ---- panels rise one after another (replays whenever you switch section) ---- */
      .panel-3d { animation: lpvRise 0.65s cubic-bezier(0.22, 0.8, 0.3, 1) 0.2s backwards; }
      .panel-grid-2 > .panel-3d:nth-child(1), .panel-grid-3 > .panel-3d:nth-child(1) { animation-delay: 0.20s; }
      .panel-grid-2 > .panel-3d:nth-child(2), .panel-grid-3 > .panel-3d:nth-child(2) { animation-delay: 0.32s; }
      .panel-grid-2 > .panel-3d:nth-child(3) { animation-delay: 0.44s; }
      .panel-grid-2 > .panel-3d:nth-child(4) { animation-delay: 0.56s; }
      .panel-icon-badge { animation: lpvMedal 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) 0.45s backwards; }

      /* ---- small cards + table rows ---- */
      .mini-stat-box { animation: lpvPop 0.5s cubic-bezier(0.22, 0.8, 0.3, 1) 0.3s backwards; }
      .mini-stat-box:nth-child(2) { animation-delay: 0.38s; }
      .mini-stat-box:nth-child(3) { animation-delay: 0.46s; }
      .mini-stat-box:nth-child(4) { animation-delay: 0.54s; }
      .pipeline-card { animation: lpvSlideX 0.55s cubic-bezier(0.22, 0.8, 0.3, 1) 0.4s backwards; }
      .pipeline-card:nth-child(2) { animation-delay: 0.48s; }
      .pipeline-card:nth-child(3) { animation-delay: 0.56s; }
      .pipeline-card:nth-child(4) { animation-delay: 0.64s; }
      .pipeline-card:nth-child(n+5) { animation-delay: 0.72s; }
      .table-3d tbody tr { animation: lpvRow 0.45s ease-out 0.4s backwards; }
      .table-3d tbody tr:nth-child(2)  { animation-delay: 0.44s; }
      .table-3d tbody tr:nth-child(3)  { animation-delay: 0.48s; }
      .table-3d tbody tr:nth-child(4)  { animation-delay: 0.52s; }
      .table-3d tbody tr:nth-child(5)  { animation-delay: 0.56s; }
      .table-3d tbody tr:nth-child(6)  { animation-delay: 0.60s; }
      .table-3d tbody tr:nth-child(7)  { animation-delay: 0.64s; }
      .table-3d tbody tr:nth-child(8)  { animation-delay: 0.68s; }
      .table-3d tbody tr:nth-child(n+9) { animation-delay: 0.72s; }

      /* ---- drawers / drill-down pop-ups ---- */
      .drawer-overlay, .drill-overlay { animation: lpvFade 0.25s ease-out backwards; }
      .drawer-content { animation: lpvDrawerIn 0.4s cubic-bezier(0.22, 0.8, 0.3, 1) backwards; }
      .drill-panel { animation: lpvDrillIn 0.4s cubic-bezier(0.22, 0.8, 0.3, 1) backwards; }

      /* ========== CHARTS (targets the chart SVGs by structure; icons are excluded) ========== */

      /* grid lines + baseline draw across */
      .panel-3d svg:not([viewBox="0 0 24 24"]) > line:not([stroke-dasharray]),
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > line {
        transform-box: fill-box; transform-origin: 0 50%;
        animation: lpvLineGrow 0.8s ease-out 0.15s backwards;
      }

      /* axis + category labels fade in */
      .panel-3d svg:not([viewBox="0 0 24 24"]) text {
        animation: lpvFade 0.6s ease-out 0.5s backwards;
      }

      /* BAR CHARTS: every bar grows up from the baseline, left to right */
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > g > rect {
        transform-box: fill-box; transform-origin: 50% 100%;
        animation: lpvBarUp 0.9s cubic-bezier(0.3, 1.25, 0.5, 1) 0.95s backwards;
      }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(1)  > g > rect { animation-delay: 0.35s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(2)  > g > rect { animation-delay: 0.41s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(3)  > g > rect { animation-delay: 0.47s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(4)  > g > rect { animation-delay: 0.53s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(5)  > g > rect { animation-delay: 0.59s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(6)  > g > rect { animation-delay: 0.65s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(7)  > g > rect { animation-delay: 0.71s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(8)  > g > rect { animation-delay: 0.77s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(9)  > g > rect { animation-delay: 0.83s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(10) > g > rect { animation-delay: 0.89s; }

      /* DONUT CHARTS: slices spin + scale in around the donut centre, one by one */
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > path:not([fill="none"]) {
        transform-box: view-box; transform-origin: 50% 50%;
        animation: lpvSlice 0.9s cubic-bezier(0.22, 0.9, 0.3, 1) 0.3s backwards;
      }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(2) > path:not([fill="none"]) { animation-delay: 0.42s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(3) > path:not([fill="none"]) { animation-delay: 0.54s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(4) > path:not([fill="none"]) { animation-delay: 0.66s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(5) > path:not([fill="none"]) { animation-delay: 0.78s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g:nth-of-type(n+6) > path:not([fill="none"]) { animation-delay: 0.9s; }

      /* LINE / AREA CHARTS: the line (and its area fill) is drawn left to right,
         then the data points pop in along it */
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > path[fill="none"],
      .panel-3d svg:not([viewBox="0 0 24 24"]) > path {
        animation: lpvReveal 1.4s cubic-bezier(0.4, 0, 0.2, 1) 0.35s backwards;
      }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle {
        transform-box: fill-box; transform-origin: center;
        animation: lpvDot 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) 1.6s backwards;
      }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(1)  { animation-delay: 0.45s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(2)  { animation-delay: 0.55s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(3)  { animation-delay: 0.65s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(4)  { animation-delay: 0.75s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(5)  { animation-delay: 0.85s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(6)  { animation-delay: 0.95s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(7)  { animation-delay: 1.05s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(8)  { animation-delay: 1.15s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(9)  { animation-delay: 1.25s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(10) { animation-delay: 1.35s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(11) { animation-delay: 1.45s; }
      .panel-3d svg:not([viewBox="0 0 24 24"]) > g > circle:nth-of-type(12) { animation-delay: 1.55s; }

      /* ---- Full view of a chart panel ---- */
      .fv-overlay { position: fixed; inset: 0; z-index: 9500; background: #ffffff; display: flex; align-items: stretch; justify-content: stretch; padding: 0; box-sizing: border-box; animation: lpvFade 0.2s ease-out backwards; }
      .fv-panel { width: 100%; height: 100%; overflow: auto; background: #ffffff; border-radius: 0; padding: 22px 32px 28px; box-sizing: border-box; animation: lpvDrillIn 0.35s cubic-bezier(0.22, 0.8, 0.3, 1) backwards; }

      /* ---- respect reduced motion + keep print clean ---- */
      @media (prefers-reduced-motion: reduce) {
        .portal-universe *, .portal-universe *::before, .portal-universe *::after,
        .drill-overlay, .drill-panel { animation: none !important; }
      }
      @media print {
        .portal-universe *, .portal-universe *::before, .portal-universe *::after { animation: none !important; }
        .no-print { display: none !important; }
      }
    `}</style>
  );
}

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */
function KpiCard({ label, value, sub, icon: Icon, accent = "blue", trend, onDrill }) {
  const a = ACCENTS[accent] || ACCENTS.blue;
  return (
    <div
      className={`kpi-card-3d ${a.cls}`}
      onDoubleClick={onDrill}
      title={onDrill ? "Double-click to view records" : undefined}
      style={onDrill ? { cursor: "pointer", userSelect: "none" } : undefined}
    >
      <div className="kpi-top-row">
        <span className="kpi-label">{label}</span>
        {Icon && (
          <div className="kpi-medallion-3d" style={{ background: a.grad }}>
            <Icon size={18} />
          </div>
        )}
      </div>
      <div>
        <div className="kpi-value">{value}</div>
        {sub && (
          <div className="kpi-sub">
            {trend === "up" && <TrendingUp size={12} color={COLORS.rose} />}
            {trend === "down" && <TrendingDown size={12} color={COLORS.green} />}
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}

// scale applied to chart heights while a panel is open in Full view (1 = normal)
const FullViewContext = createContext(1);
const useFullScale = () => useContext(FullViewContext);

// Normal view: the height the chart asked for.
// Full view: fills the screen (minus header + legend), so no scrolling.
const useChartHeight = (base) => {
  const scale = useFullScale();
  const [vh, setVh] = useState(() => window.innerHeight);
  useEffect(() => {
    if (scale <= 1) return;
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [scale]);
  return scale > 1 ? Math.max(base, vh - 220) : base;
};

function Panel({ title, sub, tag, icon: Icon, iconGrad, children, className = "", actions }) {
  const rootRef = useRef(null);
  const [hasChart, setHasChart] = useState(false);
  const [full, setFull] = useState(false);

  // the Full view button appears only on panels that contain a chart (icons are ignored)
  useLayoutEffect(() => {
    const found = Boolean(rootRef.current?.querySelector('svg:not([viewBox="0 0 24 24"])'));
    setHasChart((prev) => (prev === found ? prev : found));
  });

  useEffect(() => {
    if (!full) return;
    const onKey = (e) => { if (e.key === "Escape") setFull(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [full]);

  return (
    <div ref={rootRef} className={`panel-3d ${className}`}>
      {(title || tag || actions) && (
        <div className="panel-header-3d">
          <div className="panel-title-wrap">
            {Icon && (
              <div className="panel-icon-badge" style={{ background: iconGrad || ACCENTS.blue.grad }}>
                <Icon size={17} />
              </div>
            )}
            <div className="panel-title-text">
              {title && <h3>{title}</h3>}
              {sub && <p>{sub}</p>}
            </div>
          </div>
          {(tag || actions || hasChart) && (
            <div className="panel-actions">
              {tag && <span className="badge-pill" style={{ background: COLORS.mist, color: COLORS.slate }}>{tag}</span>}
              {actions}
              {hasChart && (
                <button
                  type="button"
                  onClick={() => setFull(true)}
                  className="btn-3d btn-3d-secondary btn-3d-sm no-print"
                  title="Open full view"
                >
                  <Maximize2 size={13} /> Full view
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {children}

      {full && createPortal(
        <div className="fv-overlay no-print" onClick={() => setFull(false)}>
          <div className="fv-panel lp-scroll" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header-3d">
              <div className="panel-title-wrap">
                {Icon && (
                  <div className="panel-icon-badge" style={{ background: iconGrad || ACCENTS.blue.grad }}>
                    <Icon size={17} />
                  </div>
                )}
                <div className="panel-title-text">
                  {title && <h3>{title}</h3>}
                  {sub && <p>{sub}</p>}
                </div>
              </div>
              <div className="panel-actions">
                {tag && <span className="badge-pill" style={{ background: COLORS.mist, color: COLORS.slate }}>{tag}</span>}
                <button onClick={() => setFull(false)} className="drawer-close-btn" title="Close (Esc)"><X size={18} /></button>
              </div>
            </div>
            <FullViewContext.Provider value={2}>{children}</FullViewContext.Provider>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function Tag({ bg, fg, children }) {
  return <span className="badge-pill" style={{ backgroundColor: bg, color: fg }}>{children}</span>;
}

function StatusPill({ status }) {
  const map = {
    Over: { bg: "#e0f2fe", fg: "#0369a1" },
    Exact: { bg: "#d1fae5", fg: "#047857" },
    Under: { bg: "#fef3c7", fg: "#b45309" },
    "N/A": { bg: COLORS.mist, fg: COLORS.slate },
  };
  const c = map[status] || map["N/A"];
  return <Tag bg={c.bg} fg={c.fg}>{status}</Tag>;
}

const wasteColor = (p, warn = 3, bad = 5) => (p >= bad ? "#e11d48" : p >= warn ? "#d97706" : "#059669");
const statusDot = (s) => (s === "PRODUCTION" ? COLORS.green : s === "BREAKDOWN" ? COLORS.rose : s === "IDLE" ? COLORS.slate : COLORS.amber);

function Chip({ active, onClick, children }) {
  return (
    <button onClick={onClick} className={`chip-3d ${active ? "active" : ""}`}>
      {children}
    </button>
  );
}

// Controlled from the parent (isOpen/onToggle) so only one filter dropdown can
// be open at a time, and the panel is portaled to document.body with a fixed
// position computed from the trigger's own bounding box. That means it always
// floats above every element on the page — nav tabs, KPI cards, everything —
// instead of being confined to whatever stacking context the header creates
// (portal-header-3d's backdrop-filter creates one of its own, which is why a
// bumped z-index alone couldn't lift the old absolutely-positioned panel
// above the header's own children).
function MultiSelectDropdown({ label, options, selected, onChange, width = 200, isOpen, onToggle, emptyText }) {
  const [query, setQuery] = useState("");
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width });

  // useLayoutEffect (not useEffect) so the panel's real position is computed
  // and applied BEFORE the browser paints. useEffect runs after paint, which
  // is why the panel would flash once at its {0,0} default — top-left of the
  // page, overlapping the sidebar — before snapping to the right spot a frame
  // later. That flash-then-jump was the "blink" seen near the sidebar.
  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const panelWidth = Math.max(rect.width, 240);
    const maxLeft = window.innerWidth - panelWidth - 16;
    setCoords({ top: rect.bottom + 6, left: Math.min(rect.left, Math.max(maxLeft, 16)), width: panelWidth });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleClick(e) {
      if (triggerRef.current?.contains(e.target)) return;
      if (panelRef.current?.contains(e.target)) return;
      onToggle(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [isOpen, onToggle]);

  const filteredOptions = useMemo(
    () => options.filter((o) => o.toLowerCase().includes(query.trim().toLowerCase())),
    [options, query]
  );

  const toggleOption = (opt) => {
    onChange(selected.includes(opt) ? selected.filter((s) => s !== opt) : [...selected, opt]);
  };

  const summary =
    selected.length === 0 ? (emptyText || `All ${label}`) :
    selected.length === 1 ? selected[0] :
    `${selected.length} ${label} selected`;

  return (
    <div ref={triggerRef} className="ms-dropdown" style={{ width }}>
      <button type="button" className="select-3d ms-trigger" onClick={() => onToggle(!isOpen)}>
        <span className="ms-trigger-text">{summary}</span>
        <ChevronDown size={13} />
      </button>
      {isOpen && createPortal(
        <div ref={panelRef} className="ms-panel lp-scroll" style={{ top: coords.top, left: coords.left, width: coords.width }}>
          <div className="ms-search">
            <Search size={12} color="#94a3b8" />
            <input
              id={`ms-search-${label.toLowerCase()}`}
              name={`msSearch${label}`}
              autoComplete="off"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${label.toLowerCase()}...`}
            />
          </div>
          <div className="ms-actions">
            <button type="button" onClick={() => onChange([])}>Clear</button>
            <button type="button" onClick={() => onChange(options)}>Select all</button>
          </div>
          <div className="ms-options">
            {filteredOptions.map((opt) => (
              <label key={opt} className="ms-option">
                <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggleOption(opt)} />
                <span>{opt}</span>
              </label>
            ))}
            {filteredOptions.length === 0 && <div className="ms-empty">No matches</div>}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// Same floating, portaled, searchable panel as MultiSelectDropdown, but for a
// single choice: clicking a row selects it and closes the panel immediately —
// no checkboxes, no Clear/Select all, no isOpen prop from a parent since only
// one of these ever needs to be open at a time (there's just one per tab).
function SingleSelectDropdown({ options, value, onChange, width = 280, placeholder = "Select..." }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width });

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const panelWidth = Math.max(rect.width, 260);
    const maxLeft = window.innerWidth - panelWidth - 16;
    setCoords({ top: rect.bottom + 6, left: Math.min(rect.left, Math.max(maxLeft, 16)), width: panelWidth });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleClick(e) {
      if (triggerRef.current?.contains(e.target)) return;
      if (panelRef.current?.contains(e.target)) return;
      setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [isOpen]);

  useEffect(() => { if (!isOpen) setQuery(""); }, [isOpen]);

  const filteredOptions = useMemo(
    () => options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase())),
    [options, query]
  );

  const selectedOption = options.find((o) => o.value === value);

  const selectOption = (opt) => {
    onChange(opt.value);
    setIsOpen(false);
  };

  return (
    <div ref={triggerRef} className="ms-dropdown" style={{ width }}>
      <button type="button" className="select-3d ms-trigger" onClick={() => setIsOpen((o) => !o)}>
        <span className="ms-trigger-text">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown size={13} />
      </button>
      {isOpen && createPortal(
        <div ref={panelRef} className="ms-panel lp-scroll" style={{ top: coords.top, left: coords.left, width: coords.width }}>
          <div className="ms-search">
            <Search size={12} color="#94a3b8" />
            <input
              id="ss-search-wo"
              name="ssSearchWo"
              autoComplete="off"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search work orders..."
            />
          </div>
          <div className="ms-options">
            {filteredOptions.map((opt) => (
              <div
                key={opt.value}
                className={`ms-option ${opt.value === value ? "ss-option-selected" : ""}`}
                onClick={() => selectOption(opt)}
              >
                <span>{opt.label}</span>
              </div>
            ))}
            {filteredOptions.length === 0 && <div className="ms-empty">No matches</div>}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// text shown inside a table cell (used by Export Excel)
const nodeText = (n) => {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (Array.isArray(n)) return n.map(nodeText).join("");
  if (typeof n === "object") return nodeText(n.props?.children);
  return String(n);
};

function exportTableXlsx(title, columns, rows) {
  const cols = columns.filter((c) => c.key !== "track"); // skip the button column
  const data = rows.map((r) => Object.fromEntries(cols.map((c) => {
    const text = String((c.render && nodeText(c.render(r))) || (r[c.key] ?? ""));
    const isNumber = text.length <= 15 && /^-?(0|[1-9][\d,]*)(\.\d+)?$/.test(text);
    return [c.key, isNumber ? Number(text.replace(/,/g, "")) : text];
  })));
  const name = String(title || "Table").replace(/[^\w\- ]+/g, " ").replace(/\s+/g, " ").trim() || "Table";
  downloadXlsx({ fileName: `${name} ${new Date().toISOString().slice(0, 10)}.xlsx`, sheetName: name, columns: cols, rows: data });
}

function DataTable({ columns, rows, pageSize = 12, onRowClick, onRowDoubleClick, initialSort, noExport = false }) {
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(0);
  const inFullView = useFullScale() > 1; // true only while a chart is open in Full view

  useEffect(() => { setPage(0); }, [rows]);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const { key, dir } = sort;
    return [...rows].sort((a, b) => {
      const av = a[key], bv = b[key];
      if (typeof av === "number" && typeof bv === "number") return dir === "asc" ? av - bv : bv - av;
      return dir === "asc" ? String(av).localeCompare(String(bv), undefined, { numeric: true }) : String(bv).localeCompare(String(av), undefined, { numeric: true });
    });
  }, [rows, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const pageRows = sorted.slice(page * pageSize, page * pageSize + pageSize);

  const toggleSort = (key) => {
    setPage(0);
    setSort((s) => (s && s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
  };

  if (inFullView) return null; // tables are hidden in the maximized chart view

  return (
    <div>
      <div className="table-scroll-3d lp-scroll">
        <table className="table-3d">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} onClick={() => c.sortable !== false && toggleSort(c.key)} className={c.sortable !== false ? "sortable" : ""}>
                  <span className="sort-wrap">
                    {c.label}
                    {c.sortable !== false && <ArrowUpDown size={10} style={{ opacity: sort?.key === c.key ? 1 : 0.4 }} />}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r, i) => (
              <tr key={i} onClick={() => onRowClick && onRowClick(r)} onDoubleClick={() => onRowDoubleClick && onRowDoubleClick(r)} className={onRowClick || onRowDoubleClick ? "clickable" : ""}>
                {columns.map((c) => (
                  <td key={c.key}>{c.render ? c.render(r) : r[c.key]}</td>
                ))}
              </tr>
            ))}
            {pageRows.length === 0 && (
              <tr><td colSpan={columns.length} style={{ textAlign: "center", padding: "28px 14px", color: COLORS.slate }}>No matching records.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="pagination-row no-print">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span>{sorted.length.toLocaleString("en-IN")} records</span>
          {!noExport && (
            <button type="button" className="btn-3d btn-3d-primary btn-3d-sm" disabled={!sorted.length}
              onClick={(e) => exportTableXlsx(e.currentTarget.closest(".panel-3d")?.querySelector("h3")?.textContent, columns, sorted)}>
              <Download size={13} /> Export Excel
            </button>
          )}
        </div>
        <div className="pagination-btns">
          <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="pagination-btn">Prev</button>
          <span>Page {page + 1} / {totalPages}</span>
          <button disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)} className="pagination-btn">Next</button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Clickable legend filtering — click a legend entry to toggle it       */
/* ------------------------------------------------------------------ */
function useSeriesFilter() {
  const [hidden, setHidden] = useState(() => new Set());
  const toggle = (key) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  return { hidden, toggle };
}

// Used only by the two Recharts line/area charts still in the dashboard.
function FilterableLegend({ hidden, toggle }) {
  return (props) => {
    const { payload } = props;
    if (!payload) return null;
    return (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, justifyContent: "center", paddingTop: 8 }}>
        {payload.map((entry, i) => {
          const key = entry.dataKey ?? entry.value;
          const isHidden = hidden.has(key);
          return (
            <span
              key={i}
              onClick={() => toggle(key)}
              style={{
                cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6,
                fontSize: 11, fontWeight: 700, userSelect: "none",
                color: isHidden ? "#94a3b8" : "#334155",
              }}
            >
              <span style={{ width: 10, height: 10, borderRadius: 3, background: isHidden ? "#cbd5e1" : entry.color }} />
              {entry.value}
            </span>
          );
        })}
      </div>
    );
  };
}

/* Standalone clickable legend for the bar/donut charts below — plain
   React JSX, not routed through Recharts, so clicks are never swallowed by
   an SVG hit-area or an absolute-positioned legend wrapper. Used both for
   donut slices and for bar-chart series. */
function PieLegend({ items, hidden, toggle }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14, justifyContent: "center", paddingTop: 8 }}>
      {items.map((entry, i) => {
        const key = entry.dataKey ?? entry.name;
        const isHidden = hidden.has(key);
        return (
          <span
            key={i}
            onClick={() => toggle(key)}
            style={{
              cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6,
              fontSize: 11, fontWeight: 700, userSelect: "none",
              color: isHidden ? "#94a3b8" : "#334155",
            }}
          >
            <span style={{ width: 10, height: 10, borderRadius: 3, background: isHidden ? "#cbd5e1" : entry.color }} />
            {entry.name}
          </span>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chart primitives — plain SVG, flat                                   */
/* Double-click a bar / slice / point to open its records in a table.   */
/* ------------------------------------------------------------------ */
function niceCeil(value) {
  if (!value || value <= 0) return 1;
  const exp = Math.floor(Math.log10(value));
  const base = Math.pow(10, exp);
  const frac = value / base;
  let niceFrac;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 5) niceFrac = 5;
  else niceFrac = 10;
  return niceFrac * base;
}

/* Styled floating tooltip box (white rounded card, bold title, colored value
   rows). Positioned with a left % (so it tracks correctly even though the SVG
   scales non-uniformly) and a top px (1:1 with the SVG's own pixel height). */
function ChartTooltip({ hover }) {
  if (!hover) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: `${hover.leftPct}%`,
        top: hover.topPx,
        transform: "translate(-50%, -100%) translateY(-10px)",
        background: "#ffffff",
        borderRadius: 10,
        border: "1px solid #e2e8f0",
        boxShadow: "0 10px 28px rgba(15, 23, 42, 0.18)",
        padding: "10px 14px",
        pointerEvents: "none",
        whiteSpace: "nowrap",
        zIndex: 30,
      }}
    >
      <div style={{ fontSize: 12.5, fontWeight: 800, color: "#0f172a", marginBottom: hover.rows.length ? 5 : 0 }}>{hover.title}</div>
      {hover.rows.map((row, i) => (
        <div key={i} style={{ fontSize: 12, fontWeight: 700, color: "#334155", display: "flex", alignItems: "center", gap: 7, marginTop: i ? 3 : 0 }}>
          <span style={{ width: 9, height: 9, borderRadius: 3, background: row.color, flexShrink: 0 }} />
          {row.name} : {row.value}
        </div>
      ))}
      {hover.hint && <div style={{ fontSize: 10.5, fontWeight: 700, color: "#64748b", marginTop: 6 }}>{hover.hint}</div>}
    </div>
  );
}

const DRILL_HINT = "Double-click to view records";

/* Flat bar/column chart — grouped or stacked. Hovering a category shows a
   light highlight band plus a floating tooltip card listing every visible
   series' value for that category. Double-clicking a bar calls
   onDrill(row, seriesKey); double-clicking the band calls onDrill(row, null). */
function BarsChart({ data, categoryKey, series, stacked = false, overlay = false, height: heightProp = 280, unit = "", valueFormatter, rotateLabels = -25, categoryColors, maxLabelChars = 10, onDrill, askOnDrill = false }) {
  const height = useChartHeight(heightProp);
  const inFull = useFullScale() > 1;
  const containerRef = useRef(null);
  const menuRef = useRef(null);
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !menuRef.current?.contains(e.target)) setMenu(null);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);
  const [hover, setHover] = useState(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [expandedLabels, setExpandedLabels] = useState(() => new Set());
  const toggleLabel = (key) =>
    setExpandedLabels((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w) setContainerWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!data || data.length === 0 || !series || series.length === 0) {
    return (
      <div style={{ height, display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b", fontSize: 13, fontWeight: 600 }}>
        No data to display.
      </div>
    );
  }

  const fmtValue = valueFormatter || ((v) => String(Math.round(v * 100) / 100));
  const n = data.length;
  const seriesCount = Math.max(series.length, 1);
  const VISIBLE_BARS = 5;
  const AXIS_W = (() => {
    let mx = 0;
    data.forEach((row) => {
      if (stacked) {
        const sum = series.reduce((s, sr) => s + (Number(row[sr.key]) || 0), 0);
        if (sum > mx) mx = sum;
      } else {
        series.forEach((sr) => { const v = Number(row[sr.key]) || 0; if (v > mx) mx = v; });
      }
    });
    const longest = `${fmtValue(niceCeil(mx))}${unit}`.length;
    return Math.max(54, longest * 7 + 14);
  })();
  const margin = { top: 22, right: 16, bottom: rotateLabels ? 76 : 40, left: 0 };
  // Available width for the SCROLLING plot area is the container width minus
  // the fixed axis strip (the axis no longer eats into the scrolling SVG).
  const scrollAreaW = Math.max((containerWidth || 1000) - AXIS_W, 100);
  const fallbackPlotW = scrollAreaW - margin.right;
  const plotWForVisible = fallbackPlotW;
  const barUnit = Math.max(plotWForVisible / VISIBLE_BARS, 30);
  const needsScroll = n > VISIBLE_BARS && !inFull;
  const VBW = needsScroll ? n * barUnit + margin.right : scrollAreaW;
  const plotW = VBW - margin.right;
  const plotH = Math.max(height - margin.top - margin.bottom, 40);
  const baseline = margin.top + plotH;

  let overallMax = 0;
  data.forEach((row) => {
    if (stacked) {
      const sum = series.reduce((s, sr) => s + (Number(row[sr.key]) || 0), 0);
      if (sum > overallMax) overallMax = sum;
    } else {
      series.forEach((sr) => {
        const v = Number(row[sr.key]) || 0;
        if (v > overallMax) overallMax = v;
      });
    }
  });
  const niceMax = niceCeil(overallMax);
  const yScale = (v) => (v / niceMax) * plotH;

  const bandW = plotW / n;
const labelChars = inFull ? Math.max(maxLabelChars, Math.min(24, Math.floor(bandW / 7))) : maxLabelChars;
  const groupW = bandW * 0.62;
  const barW = (stacked || overlay) ? groupW : groupW / seriesCount;

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * niceMax);

  const showHover = (e, ci, row) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const leftPct = ((e.clientX - rect.left) / rect.width) * 100;
    const topPx = e.clientY - rect.top;
    const rows = series.map((sr) => ({
      name: sr.name,
      color: categoryColors ? categoryColors[ci] : sr.color,
      value: `${fmtValue(Number(row[sr.key]) || 0)}${unit}`,
    }));
    setHover({ leftPct, topPx, title: String(row[categoryKey]), rows, hint: onDrill ? DRILL_HINT : null });
  };
  const hideHover = () => setHover(null);

  return (
    <div ref={containerRef} style={{ width: "100%", position: "relative", display: "flex", userSelect: "none" }}>
      {/* Fixed axis strip — never scrolls, so values stay visible while bars scroll underneath */}
      <svg
        width={AXIS_W}
        height={height}
        style={{ display: "block", flexShrink: 0, overflow: "visible" }}
      >
        {gridTicks.map((t, i) => {
          const y = baseline - yScale(t);
          return (
            <text key={i} x={AXIS_W - 8} y={y + 4} textAnchor="end" fontSize={11} fill="#64748b" fontWeight={600}>
              {fmtValue(t)}{unit}
            </text>
          );
        })}
      </svg>

      <div
        className={needsScroll ? "lp-scroll" : undefined}
        style={{ width: "100%", position: "relative", overflowX: needsScroll ? "auto" : "visible", minWidth: 0 }}
      >
        <svg
          viewBox={`0 0 ${VBW} ${height}`}
          width={needsScroll ? VBW : "100%"}
          height={height}
          preserveAspectRatio={needsScroll ? undefined : "none"}
          style={{ display: "block", overflow: "visible" }}
        >
          {gridTicks.map((t, i) => {
            const y = baseline - yScale(t);
            return (
              <line key={i} x1={0} x2={plotW} y1={y} y2={y} stroke="#e2e8f0" strokeWidth={1} />
            );
          })}
          <line x1={0} x2={plotW} y1={baseline} y2={baseline} stroke="#cbd5e1" strokeWidth={1.5} />

          {data.map((row, ci) => {
            const bandX = ci * bandW + (bandW - groupW) / 2;
            const isHovered = hover && hover.title === String(row[categoryKey]);
            let cumulative = 0;
            return (
              <g
                key={ci}
                onMouseEnter={(e) => showHover(e, ci, row)}
                onMouseMove={(e) => showHover(e, ci, row)}
                onMouseLeave={hideHover}
                onDoubleClick={(e) => {
                  if (!onDrill) return;
                  if (askOnDrill && series.length > 1) {
                    const r = containerRef.current.getBoundingClientRect();
                    setHover(null);
                    setMenu({ row, x: e.clientX - r.left, y: e.clientY - r.top });
                  } else {
                    onDrill(row, null);
                  }
                }}
                style={{ cursor: "pointer" }}
              >
                <rect x={bandX - bandW * 0.19} y={margin.top} width={groupW + bandW * 0.38} height={plotH} fill="#94a3b8" opacity={isHovered ? 0.16 : 0} rx={6} />
                {series.map((sr, si) => {
                  const raw = Number(row[sr.key]) || 0;
                  const h = yScale(raw);
                  if (h <= 0) return null;
                  const ovInset = 0;
                  const x0 = overlay ? bandX + ovInset : stacked ? bandX : bandX + si * barW;
                  const yTop = stacked ? baseline - yScale(cumulative + raw) : baseline - h;
                  const yBase = stacked ? baseline - yScale(cumulative) : baseline;
                  cumulative += raw;
                  const color = categoryColors ? categoryColors[ci] : sr.color;
                  return (
                    <g key={sr.key}>
                      <rect x={x0} y={yTop} width={overlay ? barW - ovInset * 2 : barW} height={Math.max(yBase - yTop, 0)} fill={color} />
                    </g>
                  );
                })}
                <text
                  x={bandX + groupW / 2}
                  y={baseline + 18}
                  textAnchor={rotateLabels ? "end" : "middle"}
                  fontSize={10.5}
                  fill="#475569"
                  fontWeight={600}
                  transform={rotateLabels ? `rotate(${rotateLabels}, ${bandX + groupW / 2}, ${baseline + 18})` : undefined}
                  onClick={() => toggleLabel(String(row[categoryKey]))}
                  style={{ cursor: String(row[categoryKey]).length > labelChars ? "pointer" : "default" }}
                >
                  {(() => {
                    const full = String(row[categoryKey]);
                    if (full.length <= labelChars || expandedLabels.has(full)) return full;
                    return full.slice(0, labelChars).trimEnd() + "…";
                  })()}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <ChartTooltip hover={hover} />
      {menu && (
        <div
          ref={menuRef}
          style={{
            position: "absolute",
            left: Math.max(0, Math.min(menu.x, (containerWidth || 400) - 220)),
            top: menu.y,
            zIndex: 40,
            minWidth: 200,
            background: "#fff",
            border: "1px solid #e2e8f0",
            borderRadius: 12,
            boxShadow: "0 12px 30px rgba(15, 23, 42, 0.22)",
            padding: 8,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, color: "#64748b", padding: "4px 8px 6px", textTransform: "uppercase" }}>
            {String(menu.row[categoryKey])} — view records for
          </div>
          <button
            type="button"
            className="ms-option"
            style={{ width: "100%", border: "none", background: "none", textAlign: "left" }}
            onClick={() => { const r = menu.row; setMenu(null); onDrill(r, null); }}
          >
            <b>All records</b>
          </button>
          {series.map((sr) => (
            <button
              key={sr.key}
              type="button"
              className="ms-option"
              style={{ width: "100%", border: "none", background: "none", textAlign: "left", justifyContent: "space-between" }}
              onClick={() => { const r = menu.row; setMenu(null); onDrill(r, sr.key); }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: sr.color }} />
                {sr.name}
              </span>
              <span style={{ color: "#64748b" }}>{fmtValue(Number(menu.row[sr.key]) || 0)}{unit}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* Flat donut — percentage label on larger slices. Legend and click-to-filter
   stay in <PieLegend />, driven externally. Hovering a slice shows the same
   floating tooltip card as BarsChart; double-clicking a slice calls
   onDrill({ name, value, color }). */
function DonutChart({ data, height: heightProp = 220, innerRatio = 0.55, onDrill }) {
  const height = useChartHeight(heightProp);
  const inFull = useFullScale() > 1;
  const containerRef = useRef(null);
  const [hover, setHover] = useState(null);

  const total = (data || []).reduce((s, d) => s + (Number(d.value) || 0), 0);
  if (!data || data.length === 0 || total <= 0) {
    return (
      <div style={{ height, display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b", fontSize: 13, fontWeight: 600 }}>
        No data to display.
      </div>
    );
  }

  const VBW = inFull ? height : 300;
  const cx = VBW / 2;
  const cy = height / 2;
  const outerR = Math.max(Math.min(VBW / 2 - 30, height / 2 - 26), 40);
  const innerR = outerR * innerRatio;
  const gapDeg = data.length > 1 ? 2.5 : 0;

  const rad = (deg) => (deg * Math.PI) / 180;
  const pt = (r, deg) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];

  let cursor = -90;
  const slices = data.map((d) => {
    const value = Number(d.value) || 0;
    const sweep = (value / total) * 360;
    const start = cursor + gapDeg / 2;
    let end = cursor + sweep - gapDeg / 2;
    cursor += sweep;
    end = Math.min(end, start + 359.99); // prevent a 360° slice from collapsing to a zero-length arc
    return { name: d.name, color: d.color || "#64748b", value, pct: (value / total) * 100, start, end: Math.max(end, start + 0.01) };
  });

  function sectorPath(r1, r2, a1, a2) {
    const large = a2 - a1 > 180 ? 1 : 0;
    const [x1, y1] = pt(r2, a1);
    const [x2, y2] = pt(r2, a2);
    const [x3, y3] = pt(r1, a2);
    const [x4, y4] = pt(r1, a1);
    return `M ${x1} ${y1} A ${r2} ${r2} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${r1} ${r1} 0 ${large} 0 ${x4} ${y4} Z`;
  }

  const showHover = (e, s) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const leftPct = ((e.clientX - rect.left) / rect.width) * 100;
    const topPx = e.clientY - rect.top;
    setHover({
      leftPct,
      topPx,
      title: s.name,
      rows: [{ name: "Value", color: s.color, value: `${fmtFull(s.value)} (${s.pct.toFixed(1)}%)` }],
      hint: onDrill ? DRILL_HINT : null,
    });
  };
  const hideHover = () => setHover(null);

  return (
    <div ref={containerRef} style={{ width: "100%", position: "relative", userSelect: "none" }}>
      <svg viewBox={`0 0 ${VBW} ${height}`} width="100%" height={height} style={{ display: "block", overflow: "visible" }}>
        {slices.map((s, i) => {
          const [lx, ly] = pt((innerR + outerR) / 2, (s.start + s.end) / 2);
          return (
            <g
              key={`top-${i}`}
              onMouseEnter={(e) => showHover(e, s)}
              onMouseMove={(e) => showHover(e, s)}
              onMouseLeave={hideHover}
              onDoubleClick={() => onDrill && onDrill({ name: s.name, value: s.value, color: s.color })}
              style={{ cursor: "pointer" }}
            >
              <path d={sectorPath(innerR, outerR, s.start, s.end)} fill={s.color} stroke="#ffffff" strokeWidth={2} />
              {s.pct >= 6 && (
                <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={800} fill="#ffffff" style={{ pointerEvents: "none" }}>
                  {s.pct.toFixed(0)}%
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <ChartTooltip hover={hover} />
    </div>
  );
}

/* Flat line/area chart — hovering anywhere over the plot snaps to the nearest
   category and shows the same floating tooltip card; double-clicking calls
   onDrill(row) for the nearest category. Supports a second (right) y-axis for
   a dual-axis trend line. */
function LinesChart({ data, categoryKey, series, height: heightProp = 260, area = false, rotateLabels = 0, rightUnit = "%", onDrill }) {
  const height = useChartHeight(heightProp);
  const inFull = useFullScale() > 1;
  const containerRef = useRef(null);
  const [hoverIdx, setHoverIdx] = useState(null);
  const [containerWidth, setContainerWidth] = useState(0);
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w) setContainerWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [hoverPos, setHoverPos] = useState(null);
  const [expandedLabels, setExpandedLabels] = useState(() => new Set());
  const toggleLabel = (key) =>
    setExpandedLabels((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (!data || data.length === 0 || !series || series.length === 0) {
    return (
      <div style={{ height, display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b", fontSize: 13, fontWeight: 600 }}>
        No data to display.
      </div>
    );
  }

  const leftSeries = series.filter((s) => (s.axis || "left") === "left");
  const rightSeries = series.filter((s) => s.axis === "right");
  const hasRight = rightSeries.length > 0;
  const hasBars = series.some((s) => s.type === "bar");

  const nPts = data.length;
  const needsScroll = nPts > 8 && !inFull;
  let earlyMax = 0;
  data.forEach((row) => (leftSeries.length ? leftSeries : series).forEach((s) => {
    const v = Number(row[s.key]) || 0;
    if (v > earlyMax) earlyMax = v;
  }));
  const leftLabelLen = fmtFull(niceCeil(earlyMax)).length;
  const margin = { top: 20, right: hasRight ? 50 : 18, bottom: rotateLabels ? 66 : 34, left: Math.max(54, leftLabelLen * 7 + 14) };
  const VBW = needsScroll
  ? Math.max(nPts * 60 + margin.left + margin.right, containerWidth || 1000)
  : (inFull && containerWidth ? containerWidth : 1000);
  const plotW = VBW - margin.left - margin.right;
  const plotH = Math.max(height - margin.top - margin.bottom, 40);
  const baseline = margin.top + plotH;
  const n = data.length;
  const xAt = (i) =>
    hasBars ? margin.left + ((i + 0.5) / n) * plotW
    : n <= 1 ? margin.left + plotW / 2
    : margin.left + (i / (n - 1)) * plotW;

  const axisMax = (list) => {
    let max = 0;
    data.forEach((row) => list.forEach((s) => { const v = Number(row[s.key]) || 0; if (v > max) max = v; }));
    return niceCeil(max);
  };
  const leftMax = axisMax(leftSeries.length ? leftSeries : series);
  const rightMax = hasRight ? axisMax(rightSeries) : leftMax;
  const yForSeries = (s) => {
    const max = s.axis === "right" ? rightMax : leftMax;
    return (v) => baseline - (v / max) * plotH;
  };

  const buildLine = (s) => {
    const yScale = yForSeries(s);
    return data.map((row, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(2)} ${yScale(Number(row[s.key]) || 0).toFixed(2)}`).join(" ");
  };
  const buildArea = (s) => {
    const yScale = yForSeries(s);
    const top = data.map((row, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(2)} ${yScale(Number(row[s.key]) || 0).toFixed(2)}`).join(" ");
    return `${top} L ${xAt(n - 1).toFixed(2)} ${baseline.toFixed(2)} L ${xAt(0).toFixed(2)} ${baseline.toFixed(2)} Z`;
  };

  const gridFracs = [0, 0.25, 0.5, 0.75, 1];

  const nearestIdx = (e) => {
    const pr = e.currentTarget.getBoundingClientRect();
    const relX = margin.left + ((e.clientX - pr.left) / (pr.width || 1)) * plotW;
    let idx = 0, best = Infinity;
    data.forEach((_, i) => { const d = Math.abs(xAt(i) - relX); if (d < best) { best = d; idx = i; } });
    return idx;
  };

  const updateHover = (e) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    setHoverIdx(nearestIdx(e));
    setHoverPos({ leftPct: ((e.clientX - rect.left) / rect.width) * 100, topPx: e.clientY - rect.top });
  };
  const clearHover = () => { setHoverIdx(null); setHoverPos(null); };

  const hover = hoverIdx !== null && hoverPos
    ? {
        leftPct: hoverPos.leftPct,
        topPx: hoverPos.topPx,
        title: String(data[hoverIdx][categoryKey]),
        rows: series.map((s) => ({
          name: s.name,
          color: s.color,
          value: s.format ? s.format(Number(data[hoverIdx][s.key]) || 0) : fmtFull(Number(data[hoverIdx][s.key]) || 0),
        })),
        hint: onDrill ? DRILL_HINT : null,
      }
    : null;

  return (
    <div ref={containerRef} style={{ width: "100%", position: "relative", userSelect: "none" }}>
      <div className={needsScroll ? "lp-scroll" : undefined} style={{ width: "100%", overflowX: needsScroll ? "auto" : "visible" }}>
      <svg viewBox={`0 0 ${VBW} ${height}`} width={needsScroll ? VBW : "100%"} height={height} preserveAspectRatio={needsScroll ? undefined : "none"} style={{ display: "block", overflow: "visible" }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={`lines-grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.38} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>

        {gridFracs.map((f, i) => {
          const y = margin.top + f * plotH;
          const leftVal = leftMax * (1 - f);
          return (
            <g key={i}>
              <line x1={margin.left} x2={margin.left + plotW} y1={y} y2={y} stroke="#e2e8f0" strokeWidth={1} />
              <text x={margin.left - 8} y={y + 4} textAnchor="end" fontSize={11} fill="#64748b" fontWeight={600}>
                {fmtFull(leftVal)}
              </text>
              {hasRight && (
                <text x={margin.left + plotW + 8} y={y + 4} textAnchor="start" fontSize={11} fill="#64748b" fontWeight={600}>
                  {(rightMax * (1 - f)).toFixed(rightMax < 5 ? 2 : rightMax < 10 ? 1 : 0)}{rightUnit}
                </text>
              )}
            </g>
          );
        })}
        <line x1={margin.left} x2={margin.left + plotW} y1={baseline} y2={baseline} stroke="#cbd5e1" strokeWidth={1.5} />

        {hoverIdx !== null && (
          <line x1={xAt(hoverIdx)} x2={xAt(hoverIdx)} y1={margin.top} y2={baseline} stroke="#94a3b8" strokeWidth={1.2} strokeDasharray="4 4" />
        )}

        {area && series.map((s, si) => (
          <path key={`area-${si}`} d={buildArea(s)} fill={`url(#lines-grad-${s.key})`} stroke="none" />
        ))}

        {series.filter((s) => s.type === "bar").map((s) => {
          const yScale = yForSeries(s);
          const bw = Math.min((plotW / n) * 0.5, 80);
          return (
            <g key={`bar-${s.key}`}>
              {data.map((row, i) => {
                const y = yScale(Number(row[s.key]) || 0);
                return (
                  <rect key={i} x={xAt(i) - bw / 2} y={y} width={bw}
                    height={Math.max(baseline - y, 0)} fill={s.color}
                    opacity={hoverIdx === i ? 1 : 0.85} rx={4} />
                );
              })}
            </g>
          );
        })}

        {series.filter((s) => s.type !== "bar").map((s, si) => (
          <g key={`line-${si}`}>
            <path d={buildLine(s)} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            {data.map((row, i) => {
              const yScale = yForSeries(s);
              const cx = xAt(i);
              const cy = yScale(Number(row[s.key]) || 0);
              const isHovered = hoverIdx === i;
              return (
                <circle key={i} cx={cx} cy={cy} r={isHovered ? 5.5 : 3.5} fill="#ffffff" stroke={s.color} strokeWidth={2.4} />
              );
            })}
          </g>
        ))}

        {data.map((row, i) => (
          <text
            key={i}
            x={xAt(i)}
            y={baseline + 18}
            textAnchor={rotateLabels ? "end" : "middle"}
            fontSize={10.5}
            fill="#475569"
            fontWeight={600}
            transform={rotateLabels ? `rotate(${rotateLabels}, ${xAt(i)}, ${baseline + 18})` : undefined}
            onClick={() => toggleLabel(String(row[categoryKey]))}
            style={{ cursor: String(row[categoryKey]).length > 10 ? "pointer" : "default" }}
          >
            {(() => {
              const full = String(row[categoryKey]);
              if (full.length <= 10 || expandedLabels.has(full)) return full;
              return full.slice(0, 10).trimEnd() + "…";
            })()}
          </text>
        ))}

        <rect
          x={margin.left}
          y={margin.top}
          width={plotW}
          height={plotH}
          fill="transparent"
          onMouseMove={updateHover}
          onMouseEnter={updateHover}
          onMouseLeave={clearHover}
          onDoubleClick={(e) => onDrill && onDrill(data[nearestIdx(e)])}
          style={{ cursor: "crosshair" }}
        />
      </svg>
      </div>
      <ChartTooltip hover={hover} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared KPI banner (visible on every tab)                            */
/* ------------------------------------------------------------------ */
function KpiBanner({ data }) {
  const openDrill = useDrill();
  const o = data.overview;
  const ok = o.avgWastePct < 3;
  return (
    <div className="kpi-grid-5">
      <KpiCard onDrill={() => openDrill({ kind: "ledgerAll", title: "All work orders", sort: { key: "orderQty", dir: "desc" } })} label="Work Orders" value={o.totalWorkOrders.toLocaleString("en-IN")} icon={ClipboardList} accent="blue"
        sub={`${o.dateRange.start} → ${o.dateRange.end}`} />
      <KpiCard onDrill={() => openDrill({ kind: "ledgerAll", title: "Order Qty by work order", sort: { key: "orderQty", dir: "desc" } })} label="Order Qty" value={fmt(o.totalOrderQty)} icon={PackageCheck} accent="purple" sub={`${fmtFull(o.totalOrderQty)} units booked`} />
      <KpiCard onDrill={() => openDrill({ kind: "ledgerAll", title: "Production Qty by work order", sort: { key: "finalOutputQty", dir: "desc" } })} label="Production Qty" value={fmt(o.totalProductionQty)} icon={Factory} accent="emerald" sub={`${fmtFull(o.totalProductionQty)} units produced`} />
      <KpiCard onDrill={() => openDrill({ kind: "ledgerAll", title: "Wastage by work order", onlyWaste: true, sort: { key: "totalWasteQty", dir: "desc" } })} label="Total Wastage" value={fmt(o.totalWasteQty)} icon={TrendingDown} accent="rose" sub={`${fmtFull(o.totalWasteQty)} wastage units`} />
      <KpiCard onDrill={() => openDrill({ kind: "ledgerAll", title: "Waste rate by work order", sort: { key: "wastePct", dir: "desc" } })} label="Avg Waste Rate" value={fmtPct(o.avgWastePct)} icon={Gauge} accent="amber"
        sub={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: ok ? "#059669" : "#e11d48" }}>
            {ok ? <ShieldCheck size={12} /> : <AlertTriangle size={12} />}
            {ok ? "Controlled wastage margin" : "Above 3% threshold"}
          </span>
        } />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stage drilldown drawer                                              */
/* ------------------------------------------------------------------ */
function StageDrawer({ wo, data, onClose, onTrack }) {
  if (!wo) return null;
  const ledgerRow = data.ledger.find((r) => r.wo === wo);
  // Open details: production legs only, most recent entry first
  const events = [...(data.stageTrackerProd[wo] || [])]
    .map((e, idx) => ({ ...e, idx }))
    .sort((a, b) => (b.lastTs - a.lastTs) || (b.lastCreated - a.lastCreated) || (b.idx - a.idx));
  // one card per activity: machines merged, qty / hours / events summed
  const routingEvents = (() => {
    const m = new Map();
    events.forEach((e) => {
      if (!m.has(e.stage)) {
        m.set(e.stage, { ...e, machineSet: new Set(), prodQty: 0, wasteQty: 0, hours: 0, events: 0 });
      }
      const g = m.get(e.stage);
      g.machineSet.add(e.machine);
      g.prodQty += e.prodQty;
      g.wasteQty += e.wasteQty;
      g.hours += e.hours;
      g.events += e.events;
      if (e.from && (!g.from || e.from < g.from)) g.from = e.from;
      if (e.to && (!g.to || e.to > g.to)) g.to = e.to;
    });
    return Array.from(m.values()).map((g) => ({
      ...g,
      machine: Array.from(g.machineSet).join(", "),
      hours: Number(g.hours.toFixed(1)),
    }));
  })();
  const reelRows = data.reel.records.filter((r) => r.wo === wo);
  const woSummaryRows = data.reel.wos.filter((w) => normWO(w.WO) === normWO(wo));
  const woSummaryTotal = woSummaryRows.reduce(
    (acc, w) => { acc.weight += w.netWeight; acc.waste += w.waste; return acc; },
    { weight: 0, waste: 0 }
  );
  const woPct = (waste, weight) => (weight > 0 ? ((waste / weight) * 100).toFixed(2) : "0.00");

  // Waste % grid: same activity on different machines -> ONE row (qty summed, waste % recalculated)
  const gridRows = (() => {
    const m = new Map();
    [...events]
      .sort((a, b) => String(a.from || "").localeCompare(String(b.from || "")))
      .forEach((e) => {
        if (!m.has(e.stage)) m.set(e.stage, { stage: e.stage, machines: new Set(), prodQty: 0, wasteQty: 0 });
        const g = m.get(e.stage);
        g.machines.add(e.machine);
        g.prodQty += e.prodQty;
        g.wasteQty += e.wasteQty;
      });
    const rows = Array.from(m.values()).map((g) => ({
      stage: g.stage,
      machines: Array.from(g.machines).join(", "),
      prodQty: g.prodQty,
      wasteQty: g.wasteQty,
      wastePct: pct(g.wasteQty, g.prodQty),
    }));
    return rows;
  })();

  // reel waste % from the Work Order Summary: added to the sum, NOT counted as a stage
  const reelRow = woSummaryRows.length > 0
    ? {
        stage: "Reel (Work Order Summary)",
        machines: "—",
        prodQty: woSummaryTotal.weight,
        wasteQty: woSummaryTotal.waste,
        wastePct: pct(woSummaryTotal.waste, woSummaryTotal.weight),
      }
    : null;
  const stageCount = gridRows.length;
  const wasteSum = gridRows.reduce((s, r) => s + r.wastePct, 0) + (reelRow ? reelRow.wastePct : 0);
  const avgWastePct = stageCount ? wasteSum / stageCount : 0;

  return (
    <div className="drawer-overlay no-print" onClick={onClose}>
      <div className="drawer-content lp-scroll" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <p style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: COLORS.indigo, margin: 0 }}>Work Order</p>
            <h2 style={{ fontSize: 21, fontWeight: 900, margin: "4px 0 0 0", color: COLORS.ink }}>WO #{wo}</h2>
            {ledgerRow && <p style={{ fontSize: 12, marginTop: 4, color: COLORS.slate }}>{ledgerRow.customer} — {ledgerRow.job}</p>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button onClick={() => onTrack(wo)} className="btn-3d btn-3d-secondary btn-3d-sm">Track sequence</button>
            <button onClick={onClose} className="drawer-close-btn"><X size={18} /></button>
          </div>
        </div>

        <div className="drawer-body">
          {ledgerRow && (
            <div className="mini-stat-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
              <div className="mini-stat-box">
                <p className="lbl">Order Qty</p>
                <p className="val">{fmtFull(ledgerRow.orderQty)}</p>
              </div>
              <div className="mini-stat-box">
                <p className="lbl">Final Output</p>
                <p className="val">{fmtFull(ledgerRow.finalOutputQty)}</p>
              </div>
              <div className="mini-stat-box">
                <p className="lbl">Avg Waste %</p>
                <p className="val" style={{ color: wasteColor(avgWastePct, 3, 5) }}>
                  {stageCount > 0 ? fmtPct(avgWastePct) : "—"}
                </p>
              </div>
              <div className="mini-stat-box">
                <p className="lbl">Completion</p>
                <p className="val">{ledgerRow.completionPct}% <StatusPill status={ledgerRow.status} /></p>
              </div>
            </div>
          )}

          <h3 style={{ fontSize: 14, fontWeight: 800, margin: "4px 0 14px 0", display: "flex", alignItems: "center", gap: 8, color: COLORS.ink }}>
            <Route size={15} color={COLORS.indigo} /> Stage Routing ({routingEvents.length} stages)
          </h3>
          <div className="timeline-3d">
            {routingEvents.map((e, i) => (
              <div key={i} className="timeline-item-3d">
                <div className="timeline-dot-3d" style={{ color: statusDot(e.status), background: "#fff" }} />
                <div className="timeline-card-3d">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: COLORS.ink }}>{e.stage}</span>
                    <span className="badge-pill" style={{ background: COLORS.mist, color: COLORS.slate }}>{e.status || "—"}</span>
                  </div>
                  <p style={{ fontSize: 11.5, marginTop: 4, color: COLORS.slate }}>{e.machine} · {e.from}{e.to !== e.from ? ` → ${e.to}` : ""} · {e.hours}h · {e.events} logged event{e.events > 1 ? "s" : ""}</p>
                  {e.prodQty > 0 && (
                    <p style={{ fontSize: 12, marginTop: 6, color: COLORS.ink, fontWeight: 700 }}>
                      Output {fmtFull(e.prodQty)} &nbsp;·&nbsp; Waste {fmtFull(e.wasteQty)} ({fmtPct(pct(e.wasteQty, e.prodQty))})
                    </p>
                  )}
                </div>
              </div>
            ))}
            {routingEvents.length === 0 && <p style={{ fontSize: 12, color: COLORS.slate }}>No stage-level events logged for this work order.</p>}
          </div>

          {woSummaryRows.length > 0 && (
            <div style={{ marginTop: 26 }}>
              <h3 style={{ fontSize: 14, fontWeight: 800, marginBottom: 12, display: "flex", alignItems: "center", gap: 8, color: COLORS.ink }}>
                <Scroll size={15} color={COLORS.indigo} /> Work Order Summary
              </h3>
              <button type="button" className="btn-3d btn-3d-primary btn-3d-sm" style={{ marginBottom: 10 }}
                onClick={() => exportTableXlsx("Work Order Summary", [{ key: "WO", label: "Work Order" }, { key: "customer", label: "Customer" }, { key: "netWeight", label: "Actual Net Weight" }, { key: "waste", label: "Total Waste" }, { key: "wastePct", label: "Waste %" }], woSummaryRows.map((w) => ({ ...w, wastePct: `${woPct(w.waste, w.netWeight)}%` })))}>
                <Download size={13} /> Export Excel
              </button>
              <div className="table-scroll-3d">
                <table className="table-3d" style={{ minWidth: 0, fontSize: 11.5, textAlign: "center" }}>
                  <thead><tr>
                    {["Work Order", "Customer", "Actual Net Weight", "Total Waste", "Waste %"].map((h) => <th key={h} style={{ textAlign: "center" }}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {woSummaryRows.map((w, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 800 }}>#{w.WO}</td>
                        <td style={{ fontWeight: 600 }}>{w.customer}</td>
                        <td>{w.netWeight.toFixed(2)}</td>
                        <td style={{ color: "#dc2626", fontWeight: 700 }}>{w.waste.toFixed(2)}</td>
                        <td style={{ fontWeight: 800 }}>{woPct(w.waste, w.netWeight)}%</td>
                      </tr>
                    ))}
                    <tr style={{ background: "#eef7f9", fontWeight: 800 }}>
                      <td>TOTAL</td>
                      <td>--</td>
                      <td>{woSummaryTotal.weight.toFixed(2)}</td>
                      <td style={{ color: "#dc2626" }}>{woSummaryTotal.waste.toFixed(2)}</td>
                      <td>{woPct(woSummaryTotal.waste, woSummaryTotal.weight)}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {reelRows.length > 0 && (
            <div style={{ marginTop: 26 }}>
              <h3 style={{ fontSize: 14, fontWeight: 800, marginBottom: 12, display: "flex", alignItems: "center", gap: 8, color: COLORS.ink }}>
                <Scroll size={15} color={COLORS.indigo} /> Reels Consumed
              </h3>
              <button type="button" className="btn-3d btn-3d-primary btn-3d-sm" style={{ marginBottom: 10 }}
                onClick={() => exportTableXlsx("Reels Consumed", [{ key: "reelNo", label: "Reel No" }, { key: "mill", label: "Mill" }, { key: "gsm", label: "GSM" }, { key: "actualNet", label: "Net (kg)" }, { key: "totalWaste", label: "Waste (kg)" }, { key: "wastePct", label: "Waste %" }], reelRows.map((r) => ({ ...r, wastePct: `${r.wastePct}%` })))}>
                <Download size={13} /> Export Excel
              </button>
              <div className="table-scroll-3d">
                <table className="table-3d" style={{ minWidth: 0, fontSize: 11.5 }}>
                  <thead><tr>
                    {["Reel No", "Mill", "GSM", "Net (kg)", "Waste (kg)", "Waste %"].map((h) => <th key={h}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {reelRows.map((r, i) => (
                      <tr key={i}>
                        <td>{r.reelNo}</td>
                        <td>{r.mill}</td>
                        <td>{r.gsm}</td>
                        <td>{r.actualNet}</td>
                        <td>{r.totalWaste}</td>
                        <td>{r.wastePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Double-click drill-down — the records behind a chart bar/slice/point */
/* ------------------------------------------------------------------ */
const DrillContext = createContext(() => {});
const useDrill = () => useContext(DrillContext);

const completionStatusOf = (name) => {
  const n = String(name || "").toLowerCase();
  if (n.startsWith("under")) return "Under";
  if (n.startsWith("exact")) return "Exact";
  return "Over";
};

const ORDER_TYPES = [
  { name: "Inhouse", color: COLORS.indigo },
  { name: "Out Source", color: COLORS.amber },
  { name: "PMS", color: COLORS.violet },
];
const orderTypeOf = (t) => {
  const s = String(t || "").toUpperCase().replace(/[^A-Z]/g, "");
  if (s.startsWith("INHOUSE")) return "Inhouse";
  if (s.startsWith("OUTSOURCE")) return "Out Source";
  if (s === "PMS") return "PMS";
  return null;
};

// Same status matching the dashboard builder uses (prefix based, typo tolerant).
const statusKeyOf = statusKeyFor;
const statusLabelOf = (data, key) =>
  key === "production" ? "Production" : (data.statusColumns || []).find((s) => s.key === key)?.label || key;

// One normalised record per production-log entry, read the same way
// buildDashboardData reads each row.
function buildEntries(realRows) {
  const safe = Array.isArray(realRows) ? realRows : [];
  const out = [];
  safe.forEach((item) => {
    const wo = String(item.workOrder ?? "").trim();
    if (!wo) return;
    const dStr = dateOnly(item.productionDate);
    const pairsRaw = item.machiness?.length ? item.machiness : [{ activityId: null, machineId: null }];
    out.push({
      wo,
      customerKey: item.customerName || "",
      customer: item.customerName || "-",
      job: item.jobDescription || "-",
      userLocations: Array.isArray(item.userLocations) ? item.userLocations.filter(Boolean) : [],
      user: userOf(item),
      dStr,
      date: dStr || "-",
      from: item.productionFromTime || "",
      to: item.productionToTime || "",
      status: item.machineStatus || "-",
      statusKey: statusKeyOf(item.machineStatus),
      hours: hoursBetween(dStr, item.productionFromTime, item.productionToTime),
      orderQty: toNum(item.liveOrderQty ?? item.orderQty),
      prodQty: toNum(item.productionQty),
      wasteQty: toNum(item.wastageQty),
      remarks: String(item.remarks || "").trim(),
      pairs: pairsRaw.map((p) => ({
        stage: p.activityId?.activityName || "Unassigned",
        machine: p.machineId?.machineName || "Unassigned",
      })),
    });
  });
  return out;
}

const uniqJoin = (arr) => Array.from(new Set(arr)).join(", ");

/* ---- Excel (.xlsx) export — dependency-free: a minimal OOXML workbook in an uncompressed zip ---- */
const CRC_TABLE = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function zipStore(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  files.forEach((f) => {
    const nameB = enc.encode(f.name);
    const data = enc.encode(f.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameB.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x21, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameB.length, true);
    local.set(nameB, 30);
    chunks.push(local, data);

    const cen = new Uint8Array(46 + nameB.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameB.length, true);
    cv.setUint32(42, offset, true);
    cen.set(nameB, 46);
    central.push(cen);
    offset += local.length + data.length;
  });
  const cenSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cenSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

const xmlEsc = (s) =>
  String(s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const xlsxColName = (i) => {
  let n = i + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

function downloadXlsx({ fileName, sheetName, columns, rows }) {
  const cellVal = (r, c) => {
    const v = r[c.key];
    if (typeof v === "number" && isFinite(v)) return Number.isInteger(v) ? v : Number(v.toFixed(2));
    return v === null || v === undefined ? "" : v;
  };
  const headerRow = `<row r="1">${columns.map((c, i) => `<c r="${xlsxColName(i)}1" s="1" t="inlineStr"><is><t>${xmlEsc(c.label)}</t></is></c>`).join("")}</row>`;
  const bodyRows = rows.map((r, ri) => {
    const rn = ri + 2;
    const cells = columns.map((c, ci) => {
      const v = cellVal(r, c);
      const ref = `${xlsxColName(ci)}${rn}`;
      return typeof v === "number"
        ? `<c r="${ref}"><v>${v}</v></c>`
        : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
    });
    return `<row r="${rn}">${cells.join("")}</row>`;
  });
  const widths = columns.map((c) => {
    let w = String(c.label).length;
    rows.slice(0, 500).forEach((r) => { w = Math.max(w, String(cellVal(r, c)).length); });
    return Math.min(Math.max(w + 2, 10), 50);
  });
  const lastRef = `${xlsxColName(columns.length - 1)}${rows.length + 1}`;
  const sheet =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${headerRow}${bodyRows.join("")}</sheetData>` +
    `<autoFilter ref="A1:${lastRef}"/>` +
    `</worksheet>`;
  const styles =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFE0F2FE"/><bgColor indexed="64"/></patternFill></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`;
  const safeSheet = (String(sheetName || "Records").replace(/[\[\]:*?/\\]/g, " ").trim() || "Records").slice(0, 31);
  const files = [
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(safeSheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", data: styles },
    { name: "xl/worksheets/sheet1.xml", data: sheet },
  ];
  const blob = zipStore(files);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildDrill(spec, data, realRows, reelRows) {
  const { kind, value } = spec;

  /* ---- Work-order level (completion buckets) ---- */
  if (kind === "completion" || kind === "ledgerAll") {
    const isAll = kind === "ledgerAll";
    const label = isAll
      ? (spec.title || "All work orders")
      : { Under: "Under-completed", Exact: "Exact (100%)", Over: "Over-completed" }[value] || value;
    const rows = isAll
      ? (spec.rows || (spec.onlyWaste ? data.ledger.filter((r) => r.totalWasteQty > 0) : data.ledger))
      : data.ledger.filter((r) => r.status === value);
    return {
      eyebrow: "Work orders",
      title: label,
      sub: isAll ? "Work orders in the current view" : "Work orders in this completion bucket",
      stats: (rs) => {
        const sum = (k) => rs.reduce((s, r) => s + (r[k] || 0), 0);
        return [
          ["Work Orders", rs.length.toLocaleString("en-IN")],
          ["Order Qty", fmtFull(sum("orderQty"))],
          ["Production Qty", fmtFull(sum("finalOutputQty"))],
          ["Wastage Qty", fmtFull(sum("totalWasteQty"))],
        ];
      },
      fields: [
        { key: "customer", label: "Customers" },
        { key: "job", label: "Jobs" },
        { key: "type", label: "Types" },
        { key: "users", label: "Users", split: true, alwaysShow: true },
        { key: "userLocations", label: "User Locations", split: true, alwaysShow: true },
      ],
      dateKey: null,
      columns: [
        { key: "wo", label: "WO #", render: (r) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>WO {r.wo}</span> },
        { key: "customer", label: "Customer" },
        { key: "job", label: "Job Description" },
        { key: "type", label: "Product Type" },
        { key: "userLocations", label: "User Location(s)", render: (r) => r.userLocations || "-" },
        { key: "orderQty", label: "Order Qty", render: (r) => fmtFull(r.orderQty) },
        { key: "finalOutputQty", label: "Production Qty", render: (r) => fmtFull(r.finalOutputQty) },
        { key: "totalWasteQty", label: "Wastage Qty", render: (r) => fmtFull(r.totalWasteQty) },
        { key: "completionPct", label: "Completion", render: (r) => `${r.completionPct}%` },
        { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
        { key: "wastePct", label: "Waste %", render: (r) => fmtPct(r.wastePct) },
        { key: "events", label: "Events" },
        { key: "startDate", label: "Start" },
        { key: "endDate", label: "End" },
        { key: "users", label: "User(s)", render: (r) => r.users || "-" },
      ],
      rows,
      sort: spec.sort || { key: "completionPct", dir: "asc" },
      note: null,
    };
  }

  /* ---- Reel register ---- */
  if (kind === "reelCustomer" || kind === "reelMill" || kind === "reelWO" || kind === "reelAll") {
    const recs = data.reel.records; // same order as the reel rows they were built from
    const rows = [];
    const woLocs = new Map();
    (Array.isArray(realRows) ? realRows : []).forEach((x) => {
      const w = String(x.workOrder ?? "").trim();
      if (!w) return;
      if (!woLocs.has(w)) woLocs.set(w, new Set());
      (Array.isArray(x.userLocations) ? x.userLocations : []).forEach((l) => { if (l) woLocs.get(w).add(l); });
    });
    reelRows.forEach((r, i) => {
      const match =
        kind === "reelAll" ? true :
        kind === "reelCustomer" ? (r.customerName || "Unknown") === value :
        kind === "reelMill" ? (r.mill || "Unknown") === value :
        String(r.efiWoNumber ?? "").trim() === value;
      if (!match || !recs[i]) return;
      rows.push({ ...recs[i], user: userOf(r), output: toNum(r.productionOutput), plannedQty: toNum(r.liveOrderQty), userLocations: Array.from(woLocs.get(recs[i].wo) || []).join(", ") });
    });
    const what = kind === "reelCustomer" ? "Customer" : kind === "reelMill" ? "Mill" : "Work Order";
    return {
      eyebrow: "Reel Register",
      title: kind === "reelAll" ? (spec.title || "All reels") : `${what} — ${kind === "reelWO" ? `WO #${value}` : value}`,
      sub: "Reel records",
      stats: (rs) => {
        const net = rs.reduce((s, r) => s + r.actualNet, 0);
        const waste = rs.reduce((s, r) => s + r.totalWaste, 0);
        return [
          ["Reels", rs.length.toLocaleString("en-IN")],
          ["Net Weight", `${fmt(Number(net.toFixed(1)))} kg`],
          ["Waste", `${fmt(Number(waste.toFixed(1)))} kg`],
          ["Waste %", fmtPct(pct(waste, net))],
        ];
      },
      fields: [
        { key: "customer", label: "Customers" },
        { key: "mill", label: "Mills" },
        { key: "wo", label: "Work Orders" },
        { key: "user", label: "Users", alwaysShow: true },
        { key: "userLocations", label: "User Locations", split: true, alwaysShow: true },
      ],
      dateKey: null,
      columns: [
        { key: "wo", label: "WO #" },
        { key: "customer", label: "Customer" },
        { key: "mill", label: "Mill" },
        { key: "reelNo", label: "Reel No" },
        { key: "gsm", label: "GSM" },
        { key: "actualNet", label: "Net (kg)" },
        { key: "totalWaste", label: "Waste (kg)" },
        { key: "wastePct", label: "Waste %", render: (r) => <span style={{ fontWeight: 700, color: wasteColor(r.wastePct, 3, 5) }}>{fmtPct(r.wastePct)}</span> },
        { key: "output", label: "Production Output", render: (r) => fmtFull(r.output) },
        { key: "plannedQty", label: "Planned Qty", render: (r) => fmtFull(r.plannedQty) },
        { key: "userLocations", label: "User Location(s)", render: (r) => r.userLocations || "-" },
        { key: "user", label: "User", render: (r) => r.user || "-" },
      ],
      rows,
      sort: { key: "actualNet", dir: "desc" },
      note: null,
    };
  }

  /* ---- Master work orders (all-time) ---- */
  if (kind === "masterWO") {
    return {
      eyebrow: "Master Work Orders",
      title: spec.title || "Master work orders",
      sub: "Work orders",
      stats: (rs) => [
        ["Work Orders", rs.length.toLocaleString("en-IN")],
        ["Customers", new Set(rs.map((r) => r.customer)).size.toLocaleString("en-IN")],
        ["Order Qty", fmtFull(rs.reduce((s, r) => s + r.orderQty, 0))],
        ["Total IMP", fmtFull(rs.reduce((s, r) => s + r.imp, 0))],
      ],
      fields: [
        { key: "customer", label: "Customers" },
        { key: "status", label: "Status" },
        { key: "priority", label: "Priority" },
        { key: "machines", label: "Machines", split: true },
        { key: "activities", label: "Activities", split: true },
        { key: "location", label: "Locations" },
        { key: "userLocations", label: "User Locations", split: true, alwaysShow: true },
      ],
      dateKey: "woDate",
      columns: [
        { key: "wo", label: "WO #", render: (r) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>WO {r.wo}</span> },
        { key: "woDate", label: "WO Date" },
        { key: "customer", label: "Customer" },
        { key: "job", label: "Job Description" },
        { key: "machines", label: "Machine(s)" },
        { key: "activities", label: "Activity(ies)" },
        { key: "orderQty", label: "Order Qty", render: (r) => fmtFull(r.orderQty) },
        { key: "imp", label: "Total IMP", render: (r) => fmtFull(r.imp) },
        { key: "status", label: "Status" },
        { key: "priority", label: "Priority" },
        { key: "location", label: "Location" },
        { key: "userLocations", label: "User Location(s)", render: (r) => r.userLocations || "-" },
      ],
      rows: spec.rows || [],
      sort: { key: "woDate", dir: "desc" },
      note: null,
    };
  }

  /* ---- Plant booking (scheduler entries) ---- */
  if (kind === "booking") {
    return {
      eyebrow: "Plant Booking",
      title: spec.title || "Scheduled work orders",
      sub: "Scheduled entries",
      stats: (rs) => {
        const byWO = new Map();
        rs.forEach((r) => byWO.set(r.wo, r.orderQty));
        return [
          ["Entries", rs.length.toLocaleString("en-IN")],
          ["Work Orders", byWO.size.toLocaleString("en-IN")],
          ["Order Qty", fmtFull(Array.from(byWO.values()).reduce((s, v) => s + v, 0))],
          ["Total IMP", fmtFull(rs.reduce((s, r) => s + r.imp, 0))],
        ];
      },
      fields: [
        { key: "customer", label: "Customers" },
        { key: "machine", label: "Machines" },
        { key: "activity", label: "Activities", split: true },
        { key: "priority", label: "Priority" },
        { key: "userLocations", label: "User Locations", split: true, alwaysShow: true },
      ],
      dateKey: "startDate",
      columns: [
        { key: "wo", label: "WO #", render: (r) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>WO {r.wo}</span> },
        { key: "customer", label: "Customer" },
        { key: "activity", label: "Activity" },
        { key: "machine", label: "Machine" },
        { key: "orderQty", label: "Order Qty", render: (r) => fmtFull(r.orderQty) },
        { key: "imp", label: "Total IMP", render: (r) => fmtFull(r.imp) },
        { key: "start", label: "Start", sortable: false },
        { key: "end", label: "End", sortable: false },
        { key: "hours", label: "Hours" },
        { key: "priority", label: "Priority" },
        { key: "location", label: "Location" },
        { key: "slNo", label: "SL No" },
        { key: "woDate", label: "WO Date" },
        { key: "productType", label: "Product Type" },
        { key: "job", label: "Job Description" },
        { key: "colorFront", label: "Color Front" },
        { key: "colorBack", label: "Color Back" },
        { key: "inches", label: "Inches" },
        { key: "slit", label: "Paper Slit" },
        { key: "paperDesc", label: "Paper Description" },
        { key: "paperGroup", label: "Paper Group Description" },
        { key: "mill", label: "Mill" },
        { key: "gsm", label: "GSM" },
        { key: "paperSize", label: "Paper Size" },
        { key: "paperQty", label: "Paper Qty" },
        { key: "wastePct", label: "Waste %" },
        { key: "jobSize", label: "Job Size" },
        { key: "impFront", label: "IMP Front" },
        { key: "impBack", label: "IMP Back" },
        { key: "remarks", label: "Remarks" },
        { key: "duration", label: "Duration", sortable: false },
        { key: "status", label: "Status" },
        { key: "userLocations", label: "User Location(s)", render: (r) => r.userLocations || "-" },
        { key: "user", label: "Planning User" },
      ],
      rows: spec.rows || [],
      sort: { key: "startDate", dir: "desc" },
      note: null,
    };
  }

  /* ---- Customer orders by order type ---- */
  if (kind === "orderType") {
    const rows = (spec.rows || []).map((o) => ({
      ticketNo: o.ticketNo || "-",
      poNo: o.purchaseOrderNo || "-",
      poDate: dateOnly(o.poDate) || "-",
      expDate: dateOnly(o.expectedDeliveryDate) || "-",
      productCode: o.productCode || "-",
      productType: o.materialType || "-",
      description: o.description || "-",
      customer: o.customerName || "-",
      quantity: toNum(o.quantity),
          location: o.location?.locationName || "-",
      userLocations: Array.isArray(o.userLocations) ? o.userLocations.filter(Boolean).join(", ") : String(o.userLocations || ""),
      orderType: orderTypeOf(o.orderType) || o.orderType || "-",
      supplier: o.remarks || "-",
      user: o.user || "System",
      status: o.status || "-",
    }));
    return {
      eyebrow: "Customer orders",
      title: spec.title || `Order Type — ${value}`,
      sub: "Customer orders",
      stats: (rs) => [
        ["Orders", rs.length.toLocaleString("en-IN")],
        ["Total Qty", fmtFull(rs.reduce((s, r) => s + r.quantity, 0))],
        ["Customers", new Set(rs.map((r) => r.customer)).size.toLocaleString("en-IN")],
        ["Locations", new Set(rs.map((r) => r.location)).size.toLocaleString("en-IN")],
      ],
      fields: [
        { key: "customer", label: "Customers" },
        { key: "location", label: "Locations", alwaysShow: true },
        { key: "userLocations", label: "User Locations", split: true, alwaysShow: true },
        { key: "productType", label: "Product Types" },
        { key: "user", label: "Users" },
      ],
      dateKey: "poDate",
      columns: [
        { key: "ticketNo", label: "Ticket No" },
        { key: "poNo", label: "PO No", render: (r) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>{r.poNo}</span> },
        { key: "poDate", label: "PO Date" },
        { key: "expDate", label: "Expected Date" },
        { key: "productCode", label: "Product Code" },
        { key: "productType", label: "Product Type" },
        { key: "description", label: "Description" },
        { key: "customer", label: "Customer" },
        { key: "quantity", label: "Order Qty", render: (r) => fmtFull(r.quantity) },
        { key: "location", label: "Location" },
        { key: "userLocations", label: "User Location(s)", render: (r) => r.userLocations || "-" },
        { key: "orderType", label: "Order Type" },
        { key: "supplier", label: "Supplier Name" },
        { key: "status", label: "Status" },
        { key: "user", label: "User" },
      ],
      rows,
      sort: { key: "poDate", dir: "desc" },
      note: null,
    };
  }

  /* ---- Production-log entries ---- */
  const entries = buildEntries(realRows);
  let picked = [];
  let title = "";
  let note = "";
  const metric = spec.metric === "hours" ? "hours" : "qty";

  if (kind === "customer") {
    title = `Customer — ${value || "(no customer)"}`;
    note = "Every entry is listed. The chart counts each work order's final-stage production.";
    picked = entries.filter((e) => e.customerKey === value).map((e) => ({ ...e, cHours: 0 }));
  } else if (kind === "machine") {
    const sk = spec.statusKey || null;
    title = `Machine — ${value}${sk ? ` · ${statusLabelOf(data, sk)}` : ""}`;
    note = metric === "hours"
      ? "Total Hours is each entry's duration, split evenly across the machines/stages that entry lists."
      : "Every entry is listed with its full quantity. The chart splits an entry's quantity evenly across the machines/stages it lists.";
    entries.forEach((e) => {
      const cnt = e.pairs.filter((p) => p.machine === value).length;
      if (!cnt) return;
      if (sk && e.statusKey !== sk) return;
      picked.push({ ...e, cHours: (e.hours / e.pairs.length) * cnt });
    });
  } else if (kind === "stage") {
    title = `Stage — ${value}`;
    note = "Every entry is listed with its full quantity. The chart splits an entry's quantity evenly across the machines/stages it lists.";
    picked = entries.filter((e) => e.pairs.some((p) => p.stage === value)).map((e) => ({ ...e, cHours: 0 }));
  } else if (kind === "legStage") {
    title = `WO #${spec.wo} — Stage ${value}`;
    note = "Every entry is listed. The chart counts only the latest production entry of each stage/machine step.";
    picked = entries.filter((e) => e.wo === spec.wo && e.pairs.some((p) => p.stage === value)).map((e) => ({ ...e, cHours: 0 }));
  } else if (kind === "month") {
    title = `Month — ${value}`;
    picked = entries.filter((e) => e.dStr && (monthLabel(e.dStr) === value || dayLabel(e.dStr) === value)).map((e) => ({ ...e, cHours: 0 }));
  }

  const rows = picked.map((e) => ({
    date: e.date,
    wo: e.wo,
    customer: e.customer,
    job: e.job,
    status: e.status,
    machines: uniqJoin(e.pairs.map((p) => p.machine)),
    stages: uniqJoin(e.pairs.map((p) => p.stage)),
    userLocations: uniqJoin(e.userLocations),
    user: e.user || "",
    time: e.from || e.to ? `${e.from || "—"} – ${e.to || "—"}` : "-",
    hours: fmtHM(e.hours),
    orderQty: Math.round(e.orderQty),
    prodQty: Math.round(e.prodQty),
    wasteQty: Math.round(e.wasteQty),
    cHours: e.cHours,
    remarks: e.remarks || "",
  }));

  const stats = (rs) => {
    const sum = (k) => rs.reduce((s, r) => s + r[k], 0);
    return metric === "hours"
      ? [
          ["Entries", rs.length.toLocaleString("en-IN")],
          ["Total Hours", `${fmtHM(sum("cHours"))} h`],
          ["Production Qty", fmtFull(sum("prodQty"))],
          ["Wastage Qty", fmtFull(sum("wasteQty"))],
        ]
      : [
          ["Entries", rs.length.toLocaleString("en-IN")],
          ["Production Qty", fmtFull(sum("prodQty"))],
          ["Wastage Qty", fmtFull(sum("wasteQty"))],
          ["Waste %", fmtPct(pct(sum("wasteQty"), sum("prodQty")))],
        ];
  };

  const columns = [
    { key: "date", label: "Date" },
    { key: "wo", label: "WO #", render: (r) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>WO {r.wo}</span> },
    { key: "customer", label: "Customer" },
    { key: "job", label: "Job Description" },
    { key: "status", label: "Machine Status" },
    { key: "machines", label: "Machine(s)" },
    { key: "stages", label: "Stage(s)" },
    { key: "userLocations", label: "User Location(s)", render: (r) => r.userLocations || "-" },
    { key: "time", label: "Time", sortable: false },
    { key: "hours", label: "Hours" },
    { key: "orderQty", label: "Order Qty", render: (r) => fmtFull(r.orderQty) },
    { key: "prodQty", label: "Production Qty", render: (r) => fmtFull(r.prodQty) },
    { key: "wasteQty", label: "Wastage Qty", render: (r) => fmtFull(r.wasteQty) },
  ];
  if (metric === "hours") {
    columns.push({
      key: "remarks",
      label: "Remarks",
      render: (r) => (
        <span title={r.remarks} style={{ display: "inline-block", maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", verticalAlign: "bottom" }}>
          {r.remarks || "-"}
        </span>
      ),
    });
  }
  columns.push({ key: "user", label: "User", render: (r) => r.user || "-" });

  return {
    eyebrow: "Production log",
    title,
    sub: "Production-log entries",
    stats,
    fields: [
      { key: "customer", label: "Customers" },
      { key: "wo", label: "Work Orders" },
      { key: "job", label: "Jobs" },
      { key: "status", label: "Statuses" },
      { key: "machines", label: "Machines", split: true },
      { key: "stages", label: "Stages", split: true },
      { key: "user", label: "Users", alwaysShow: true },
      { key: "userLocations", label: "User Locations", split: true, alwaysShow: true },
    ],
    dateKey: "date",
    columns,
    rows,
    sort: { key: "date", dir: "desc" },
    note,
  };
}

const fieldValues = (row, f) => (f.split ? String(row[f.key] ?? "").split(", ") : [String(row[f.key] ?? "")]);

function DrillModal({ spec, data, realRows, reelRows, onClose }) {
  const built = useMemo(() => buildDrill(spec, data, realRows, reelRows), [spec, data, realRows, reelRows]);
  const [search, setSearch] = useState("");
  const [sel, setSel] = useState({});
  const [dFrom, setDFrom] = useState("");
  const [dTo, setDTo] = useState("");
  const [openFilter, setOpenFilter] = useState(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Only offer a dropdown when it can actually narrow something (2+ distinct values).
  const fields = useMemo(
    () =>
      built.fields
        .map((f) => {
          const set = new Set();
          built.rows.forEach((r) => fieldValues(r, f).forEach((v) => { if (v !== "") set.add(v); }));
          return { ...f, options: Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) };
        })
        .filter((f) => f.options.length > 1 || f.alwaysShow),
    [built]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return built.rows.filter((r) => {
      for (const f of fields) {
        const chosen = sel[f.key] || [];
        if (chosen.length && !fieldValues(r, f).some((v) => chosen.includes(v))) return false;
      }
      if (built.dateKey && (dFrom || dTo)) {
        const d = r[built.dateKey];
        if (!d || d === "-") return false;
        if (dFrom && d < dFrom) return false;
        if (dTo && d > dTo) return false;
      }
      if (q) {
        const hay = built.columns.map((c) => String(r[c.key] ?? "")).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [built, fields, sel, search, dFrom, dTo]);

  const hasFilters = Boolean(search) || Boolean(dFrom) || Boolean(dTo) || Object.values(sel).some((v) => v && v.length);
  const clearFilters = () => { setSearch(""); setSel({}); setDFrom(""); setDTo(""); };

  const exportExcel = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const base = built.title.replace(/[^\w\- ]+/g, "_").replace(/\s+/g, " ").trim() || "records";
    downloadXlsx({ fileName: `${base} ${stamp}.xlsx`, sheetName: built.title, columns: built.columns, rows: filteredRows });
  };

  return createPortal(
    <div className="drill-overlay no-print" onClick={onClose}>
      <div className="drill-panel lp-scroll" onClick={(e) => e.stopPropagation()}>
        <div className="drill-head">
          <div>
            <p style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: COLORS.indigo, margin: 0 }}>{built.eyebrow}</p>
            <h2 style={{ fontSize: 20, fontWeight: 900, margin: "4px 0 0 0", color: COLORS.ink }}>{built.title}</h2>
            <p style={{ fontSize: 12, marginTop: 4, color: COLORS.slate }}>
              {filteredRows.length.toLocaleString("en-IN")} of {built.rows.length.toLocaleString("en-IN")} {built.sub.toLowerCase()}
            </p>
          </div>
          <button onClick={onClose} className="drawer-close-btn" title="Close (Esc)"><X size={18} /></button>
        </div>
        <div className="drill-body">
          <div className="mini-stat-grid">
            {built.stats(filteredRows).map(([l, v]) => (
              <div key={l} className="mini-stat-box">
                <p className="lbl">{l}</p>
                <p className="val" style={{ color: COLORS.indigoDeep }}>{v}</p>
              </div>
            ))}
          </div>

          <div className="drill-filters">
            <div className="filter-field">
              <label className="filter-label" htmlFor="drill-search">Search</label>
              <div className="search-container">
                <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#020408" }} />
                <input id="drill-search" name="drillSearch" autoComplete="off" type="text" placeholder="Search records" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
            {fields.map((f) => (
              <div key={f.key} className="filter-field">
                <span className="filter-label">{f.label}</span>
                <MultiSelectDropdown
                  label={f.label}
                  options={f.options}
                  selected={sel[f.key] || []}
                  onChange={(v) => setSel((s) => ({ ...s, [f.key]: v }))}
                  width={170}
                  isOpen={openFilter === f.key}
                  onToggle={(o) => setOpenFilter(o ? f.key : null)}
                />
              </div>
            ))}
            {built.dateKey && (
              <>
                <div className="filter-field">
                  <label className="filter-label" htmlFor="drill-date-from">From Date</label>
                  <input id="drill-date-from" name="drillDateFrom" type="date" value={dFrom} onChange={(e) => setDFrom(e.target.value)} className="select-3d" />
                </div>
                <div className="filter-field">
                  <label className="filter-label" htmlFor="drill-date-to">To Date</label>
                  <input id="drill-date-to" name="drillDateTo" type="date" value={dTo} onChange={(e) => setDTo(e.target.value)} className="select-3d" />
                </div>
              </>
            )}
            <div className="drill-filter-actions">
              {hasFilters && (
                <button type="button" onClick={clearFilters} className="btn-3d btn-3d-secondary btn-3d-sm">
                  <X size={13} /> Clear filters
                </button>
              )}
              <button type="button" onClick={exportExcel} disabled={filteredRows.length === 0} className="btn-3d btn-3d-primary btn-3d-sm">
                <Download size={13} /> Export Excel
              </button>
            </div>
          </div>

          <DataTable columns={built.columns} rows={filteredRows} pageSize={10} initialSort={built.sort} noExport />
          {built.note && <p style={{ fontSize: 11.5, color: COLORS.slate, marginTop: 10 }}>{built.note}</p>}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                 */
/* ------------------------------------------------------------------ */
function OverviewTab({ data }) {
  const openDrill = useDrill();
  const o = data.overview;
  const jc = o.jobCompletion;
  const jcData = [
    { name: "Under-completed", value: jc.under, color: COLORS.amber },
    { name: "Exact", value: jc.exact, color: COLORS.green },
    { name: "Over-completed", value: jc.over, color: COLORS.indigo },
  ];
  const jcFilter = useSeriesFilter();
  const jcVisible = jcData.filter((d) => !jcFilter.hidden.has(d.name));
  const trendFilter = useSeriesFilter();

  return (
    <div>
      <div className="panel-grid-2">
        <Panel title="Top Volume Customers" icon={Users} iconGrad={ACCENTS.blue.grad} sub="Production output by client account (units)">
          <BarsChart
            data={o.topCustomers}
            onDrill={(row) => openDrill({ kind: "customer", value: row.name })}
            categoryKey="name"
            series={[{ key: "qty", name: "Units", color: COLORS.indigo }]}
            height={280}
            valueFormatter={fmtFull}
          />
        </Panel>
        <Panel title="Highest Volume Machinery" icon={Cpu} iconGrad={ACCENTS.emerald.grad} sub="Leading machines by total produced units">
          <BarsChart
            data={o.topMachines}
            onDrill={(row) => openDrill({ kind: "machine", value: row.name })}
            categoryKey="name"
            series={[{ key: "qty", name: "Units", color: COLORS.teal }]}
            height={280}
            valueFormatter={fmtFull}
          />
        </Panel>
      </div>

      <div className="panel-grid-3">
        <Panel title="Job Completion Profile" icon={CheckCircle2} iconGrad={ACCENTS.amber.grad} sub={`Target compliance across ${o.totalWorkOrders.toLocaleString("en-IN")} work orders`}>
          <DonutChart data={jcVisible} height={220} onDrill={(s) => openDrill({ kind: "completion", value: completionStatusOf(s.name) })} />
          <PieLegend items={jcData.map((d) => ({ name: d.name, color: d.color, dataKey: d.name }))} hidden={jcFilter.hidden} toggle={jcFilter.toggle} />
        </Panel>
        <Panel title="High Waste Machine Comparison" icon={TrendingUp} iconGrad={ACCENTS.rose.grad} sub="Machines ranked by waste rate (%)">
          <BarsChart
            data={o.highWasteMachines}
            onDrill={(row) => openDrill({ kind: "machine", value: row.Machine })}
            categoryKey="Machine"
            series={[{ key: "wastePct", name: "Waste %", color: COLORS.rose }]}
            height={220}
            unit="%"
            rotateLabels={-20}
            valueFormatter={(v) => v.toFixed(1)}
          />
        </Panel>
      </div>

      <Panel title="Production vs Waste — Monthly Trend" icon={TrendingUp} iconGrad={ACCENTS.blue.grad} sub="Output volume and wastage rate across the dataset period">
        <BarsChart
          data={data.trend}
          onDrill={(row) => openDrill({ kind: "month", value: row.Month })}
          categoryKey="Month"
          series={[
            { key: "prodQty", name: "Production Qty", color: COLORS.indigo },
            { key: "wasteQty", name: "Waste Qty", color: COLORS.rose },
          ].filter((s) => !trendFilter.hidden.has(s.key))}
          height={260}
          rotateLabels={0}
          valueFormatter={fmtFull}
        />
        <PieLegend
          items={[
            { name: "Production Qty", color: COLORS.indigo, dataKey: "prodQty" },
            { name: "Waste Qty", color: COLORS.rose, dataKey: "wasteQty" },
          ]}
          hidden={trendFilter.hidden}
          toggle={trendFilter.toggle}
        />
      </Panel>
    </div>
  );
}

function StageTrackerTab({ data, wo, setWo, openWO }) {
  const openDrill = useDrill();
  // latest work order first: the one with the most recently saved production entry
  const options = useMemo(() => {
    const lastSaved = (w) =>
      (data.stageTracker[w] || []).reduce((m, l) => Math.max(m, l.lastCreated || 0), 0);
    return [...data.ledger]
      .map((r) => ({ r, ts: lastSaved(r.wo) }))
      .sort((a, b) => (b.ts - a.ts) || ((Number(b.r.wo) || 0) - (Number(a.r.wo) || 0)))
      .map((x) => x.r);
  }, [data.ledger, data.stageTracker]);
  const current = data.ledger.some((r) => r.wo === wo) ? wo : options[0]?.wo;
  const row = data.ledger.find((r) => r.wo === current);

  const legs = useMemo(
    () => [...(data.stageTracker[current] || [])].sort((a, b) => String(a.from || "").localeCompare(String(b.from || ""))),
    [data.stageTracker, current]
  );
  // same stage appearing more than once → one bar, values summed
const chartData = useMemo(() => {
  const byStage = new Map();
  legs.forEach((l) => {
    if (!byStage.has(l.stage)) byStage.set(l.stage, { stage: l.stage, output: 0, wastage: 0 });
    const e = byStage.get(l.stage);
    e.output += l.prodQty;
    e.wastage += l.wasteQty;
  });
  return Array.from(byStage.values()).map((e, i) => ({
    name: `${i + 1}. ${e.stage}`,
    stage: e.stage,
    output: e.output,
    wastage: e.wastage,
  }));
}, [legs]);
  // cards: latest entry first (stage numbers keep their sequence order)
  const legsLatestFirst = useMemo(
    () => legs
      .map((l, i) => ({ ...l, stageNo: i + 1 }))
      .sort((a, b) => (b.lastTs - a.lastTs) || (b.lastCreated - a.lastCreated) || (b.stageNo - a.stageNo)),
    [legs]
  );
  const stageFilter = useSeriesFilter();

  if (!row) {
    return <Panel title="Stage Progress Tracker" icon={Route} iconGrad={ACCENTS.blue.grad}><p style={{ fontSize: 13, color: COLORS.slate }}>No work orders found in the production log.</p></Panel>;
  }

  return (
    <div>
      <Panel>
        <div className="panel-header-3d">
          <div>
            <span className="live-badge" style={{ marginBottom: 10 }}>Stage Progress Tracker</span>
            <h2 style={{ fontSize: 17, fontWeight: 900, margin: "8px 0 0 0", color: COLORS.ink }}>Work Order Sequence: #{current} — {row.customer}</h2>
            <p style={{ fontSize: 12, marginTop: 4, color: COLORS.slate }}>{row.job} · {row.startDate || "-"} → {row.endDate || "-"}</p>
          </div>
          <div className="panel-actions no-print">
            <SingleSelectDropdown
              options={options.map((o) => ({ value: o.wo, label: `WO ${o.wo} — ${o.customer}` }))}
              value={current}
              onChange={setWo}
              width={280}
            />
            <button onClick={() => openWO(current)} className="btn-3d btn-3d-secondary btn-3d-sm">Open details</button>
          </div>
        </div>

        <div className="mini-stat-grid">
          {[
            ["Target Order Qty", fmtFull(row.orderQty)],
            ["Final Output", fmtFull(row.finalOutputQty)],
            ["Waste", `${fmtFull(row.totalWasteQty)} (${fmtPct(row.wastePct)})`],
          ].map(([l, v]) => (
            <div key={l} className="mini-stat-box">
              <p className="lbl">{l}</p>
              <p className="val" style={{ color: COLORS.indigoDeep }}>{v}</p>
            </div>
          ))}
          <div className="mini-stat-box">
            <p className="lbl">Completion</p>
            <p className="val">{row.completionPct}% <StatusPill status={row.status} /></p>
          </div>
        </div>

        {legs.length === 0 ? (
          <p style={{ fontSize: 13, color: COLORS.slate }}>No stage-level events logged for this work order.</p>
        ) : (
          <div className="pipeline-scroll lp-scroll">
            {legsLatestFirst.map((l, i) => (
              <div key={i} className="pipeline-card">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
                  <span className="badge-pill" style={{ background: "#e0f2fe", color: "#0369a1", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 165 }}>
                    Stage {l.stageNo}: {l.stage}
                  </span>
                  <span title={l.status} style={{ width: 10, height: 10, borderRadius: "50%", background: statusDot(l.status), flexShrink: 0 }} />
                </div>
                <p style={{ fontSize: 13, fontWeight: 800, color: COLORS.ink, margin: 0 }}>{l.machine}</p>
                <p style={{ fontSize: 11, color: COLORS.slate, marginTop: 3 }}>{l.from}{l.to !== l.from ? ` → ${l.to}` : ""} · {l.hours}h</p>
                <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${COLORS.mist}`, fontSize: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: COLORS.slate }}>Output</span><span style={{ fontWeight: 800, color: COLORS.ink }}>{fmtFull(l.prodQty)}</span></div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}><span style={{ color: COLORS.slate }}>wastage</span><span style={{ fontWeight: 700, color: "#e11d48" }}>{fmtFull(l.wasteQty)}</span></div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}><span style={{ color: COLORS.slate }}>Waste %</span><span style={{ fontWeight: 700, color: wasteColor(pct(l.wasteQty, l.prodQty)) }}>{fmtPct(pct(l.wasteQty, l.prodQty))}</span></div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {legs.length > 0 && (
        <Panel title="Stage Output vs wastage" icon={Layers} iconGrad={ACCENTS.blue.grad} tag="Stage comparison" sub={`WO #${current} across ${chartData.length} stages`}>
          <BarsChart
            data={chartData}
            onDrill={(row) => openDrill({ kind: "legStage", wo: current, value: row.stage })}
            categoryKey="name"
            series={[
              { key: "output", name: "Good output", color: COLORS.indigo },
              { key: "wastage", name: "wastage", color: COLORS.rose },
            ].filter((s) => !stageFilter.hidden.has(s.key))}
            height={290}
            rotateLabels={-20}
            valueFormatter={fmtFull}
          />
          <PieLegend
            items={[
              { name: "Good output", color: COLORS.indigo, dataKey: "output" },
              { name: "wastage", color: COLORS.rose, dataKey: "wastage" },
            ]}
            hidden={stageFilter.hidden}
            toggle={stageFilter.toggle}
          />
        </Panel>
      )}
    </div>
  );
}

function LedgerTab({ data, search, openWO, trackWO, customerOrders = [], realRows = [] }) {
  const openDrill = useDrill();
  const otFilter = useSeriesFilter();
  const orderTypeData = useMemo(() => {
    const groups = { Inhouse: [], "Out Source": [], PMS: [] };
    customerOrders.forEach((o) => {
      const t = orderTypeOf(o.orderType);
      if (t) groups[t].push(o);
    });
    return ORDER_TYPES.map((t) => ({ name: t.name, value: groups[t.name].length, color: t.color, rows: groups[t.name] }));
  }, [customerOrders]);
  const orderTypeVisible = orderTypeData.filter((d) => !otFilter.hidden.has(d.name));
    const ihFilter = useSeriesFilter();
  const inhouseStatusData = useMemo(() => {
    const received = [];
    const converted = [];
    customerOrders.forEach((o) => {
      if (orderTypeOf(o.orderType) !== "Inhouse") return;
      if (String(o.status || "").toUpperCase() === "ORDER_RECEIVED") received.push(o);
      else converted.push(o);
    });
    return [
      { name: "Order Received", value: received.length, color: COLORS.amber, rows: received },
      { name: "Converted to WO", value: converted.length, color: COLORS.green, rows: converted },
    ];
  }, [customerOrders]);
  const inhouseStatusVisible = inhouseStatusData.filter((d) => !ihFilter.hidden.has(d.name));

  const ptFilter = useSeriesFilter();
  const productTypeData = useMemo(() => {
    const map = new Map();
    data.ledger.forEach((r) => {
      const name = r.type && r.type !== "-" ? r.type : "Not specified";
      if (!map.has(name)) map.set(name, { name, value: 0, rows: [] });
      const e = map.get(name);
      e.value += r.totalProdQty;
      e.rows.push(r);
    });
    return Array.from(map.values())
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value)
      .map((d, i) => ({ ...d, color: uniqueColor(i) }));
  }, [data.ledger]);
  const productTypeVisible = productTypeData.filter((d) => !ptFilter.hidden.has(d.name));

  const materialWasteData = useMemo(() => {
    const map = new Map();
    (Array.isArray(realRows) ? realRows : []).forEach((item) => {
      if (statusKeyFor(item.machineStatus) !== "production") return;
      const prod = toNum(item.productionQty);
      if (prod <= 0) return;
      const name = String(item.materials?.[0]?.materialGroupDescription || "").trim();
      if (!name || name === "-") return;
      if (!map.has(name)) map.set(name, { name, prod: 0, waste: 0, wos: new Set() });
      const e = map.get(name);
      e.prod += prod;
      e.waste += toNum(item.wastageQty);
      e.wos.add(String(item.workOrder ?? "").trim());
    });
    return Array.from(map.values())
      .map((e) => ({
        name: e.name,
        wastePct: pct(e.waste, e.prod),
        rows: data.ledger.filter((r) => e.wos.has(r.wo)),
      }))
      .sort((a, b) => b.wastePct - a.wastePct);
  }, [realRows, data.ledger]);
  const materialWasteColors = materialWasteData.map((d) =>
    d.wastePct >= 5 ? COLORS.rose : d.wastePct >= 3 ? COLORS.amber : COLORS.green
  );
  const [woQ, setWoQ] = useState("");
  const [custSel, setCustSel] = useState([]);
  const [jobSel, setJobSel] = useState([]);
  const [typeSel, setTypeSel] = useState([]);
  const [statusSel, setStatusSel] = useState([]);
  const [openFilter, setOpenFilter] = useState(null);

  const uniqSorted = (key) =>
    Array.from(new Set(data.ledger.map((r) => r[key]).filter((v) => v && v !== "-"))).sort((a, b) => String(a).localeCompare(String(b)));
  const customerOpts = useMemo(() => uniqSorted("customer"), [data.ledger]);
  const jobOpts = useMemo(() => uniqSorted("job"), [data.ledger]);
  const typeOpts = useMemo(() => uniqSorted("type"), [data.ledger]);
  const statusOpts = ["Under", "Exact", "Over", "N/A"];

  const hasLedgerFilters = Boolean(woQ) || custSel.length > 0 || jobSel.length > 0 || typeSel.length > 0 || statusSel.length > 0;
  const clearLedgerFilters = () => { setWoQ(""); setCustSel([]); setJobSel([]); setTypeSel([]); setStatusSel([]); };

  const filtered = useMemo(() => {
    const q = normWO(search).toLowerCase();
    const wq = normWO(woQ).toLowerCase();
    return data.ledger.filter((r) => {
      if (q && !r.wo.toLowerCase().includes(q) && !r.customer.toLowerCase().includes(q) && !r.job.toLowerCase().includes(q)) return false;
      if (wq && !r.wo.toLowerCase().includes(wq)) return false;
      if (custSel.length && !custSel.includes(r.customer)) return false;
      if (jobSel.length && !jobSel.includes(r.job)) return false;
      if (typeSel.length && !typeSel.includes(r.type)) return false;
      if (statusSel.length && !statusSel.includes(r.status)) return false;
      return true;
    });
  }, [data.ledger, search, woQ, custSel, jobSel, typeSel, statusSel]);

  const columns = [
    { key: "wo", label: "WO #", render: (r) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>WO {r.wo}</span> },
    { key: "customer", label: "Customer" },
    { key: "job", label: "Job Description" },
    { key: "type", label: "Product Type", render: (r) => r.type || "-" },
    { key: "orderQty", label: "Order Qty", render: (r) => fmtFull(r.orderQty) },
    { key: "finalOutputQty", label: "Final Output", render: (r) => fmtFull(r.finalOutputQty) },
    { key: "completionPct", label: "Completion", render: (r) => `${r.completionPct}%` },
    { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
    { key: "wastePct", label: "Waste %", render: (r) => <span style={{ fontWeight: 800, color: wasteColor(r.wastePct, 3, 10) }}>{fmtPct(r.wastePct)}</span> },
    { key: "events", label: "Events" },
    {
      key: "track", label: "Action", sortable: false,
      render: (r) => (
        <button onClick={(e) => { e.stopPropagation(); trackWO(r.wo); }} className="btn-3d btn-3d-primary btn-3d-sm no-print">
          Track sequence
        </button>
      ),
    },
  ];

  const exportPlanning = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadXlsx({
      fileName: `Planning ${stamp}.xlsx`,
      sheetName: "Planning",
      columns: [
        { key: "wo", label: "WO #" },
        { key: "customer", label: "Customer" },
        { key: "job", label: "Job Description" },
        { key: "type", label: "Product Type" },
        { key: "orderQty", label: "Order Qty" },
        { key: "finalOutputQty", label: "Final Output" },
        { key: "completionPct", label: "Completion %" },
        { key: "status", label: "Status" },
        { key: "totalWasteQty", label: "Wastage Qty" },
        { key: "wastePct", label: "Waste %" },
        { key: "events", label: "Events" },
        { key: "startDate", label: "Start" },
        { key: "endDate", label: "End" },
      ],
      rows: filtered,
    });
  };

  return (
    <div>
      <div className="panel-grid-2">
        <Panel title="Orders by Order Type" icon={PackageCheck} iconGrad={ACCENTS.purple.grad}
          sub={`${orderTypeData.reduce((s, d) => s + d.value, 0).toLocaleString("en-IN")} customer orders — Inhouse / Out Source / PMS`}>
          <DonutChart
            data={orderTypeVisible.map((d) => ({ name: d.name, value: d.value, color: d.color }))}
            height={240}
            onDrill={(s) => openDrill({ kind: "orderType", value: s.name, rows: orderTypeData.find((d) => d.name === s.name)?.rows || [] })}
          />
          <PieLegend items={orderTypeData.map((d) => ({ name: d.name, color: d.color, dataKey: d.name }))} hidden={otFilter.hidden} toggle={otFilter.toggle} />
        </Panel>

        <Panel title="Inhouse Orders — Received vs Converted" icon={ClipboardList} iconGrad={ACCENTS.emerald.grad}
          sub={`${inhouseStatusData.reduce((s, d) => s + d.value, 0).toLocaleString("en-IN")} Inhouse orders — Order Received / Converted to WO`}>
          <DonutChart
            data={inhouseStatusVisible.map((d) => ({ name: d.name, value: d.value, color: d.color }))}
            height={240}
            onDrill={(s) => openDrill({ kind: "orderType", value: s.name, title: `Inhouse — ${s.name}`, rows: inhouseStatusData.find((d) => d.name === s.name)?.rows || [] })}
          />
          <PieLegend items={inhouseStatusData.map((d) => ({ name: d.name, color: d.color, dataKey: d.name }))} hidden={ihFilter.hidden} toggle={ihFilter.toggle} />
        </Panel>

        <Panel title="Product Type Mix" icon={Layers} iconGrad={ACCENTS.amber.grad}
          sub={`${fmtFull(productTypeData.reduce((s, d) => s + d.value, 0))} units produced — by product type`}>
          <DonutChart
            data={productTypeVisible.map((d) => ({ name: d.name, value: d.value, color: d.color }))}
            height={240}
            onDrill={(s) => openDrill({
              kind: "ledgerAll",
              title: `Product Type — ${s.name}`,
              rows: productTypeData.find((d) => d.name === s.name)?.rows || [],
              sort: { key: "finalOutputQty", dir: "desc" },
            })}
          />
          <PieLegend items={productTypeData.map((d) => ({ name: d.name, color: d.color, dataKey: d.name }))} hidden={ptFilter.hidden} toggle={ptFilter.toggle} />
        </Panel>

        <Panel title="Wastage Rate % by Material Group" icon={TrendingDown} iconGrad={ACCENTS.rose.grad}
          tag="Green <3% · Amber 3–5% · Red ≥5%"
          sub="Waste % of production, grouped by material group">
          <BarsChart
            data={materialWasteData}
            categoryKey="name"
            series={[{ key: "wastePct", name: "Waste %", color: COLORS.rose }]}
            categoryColors={materialWasteColors}
            height={260}
            unit="%"
            rotateLabels={-20}
            valueFormatter={(v) => v.toFixed(1)}
            onDrill={(row) => openDrill({
              kind: "ledgerAll",
              title: `Material Group — ${row.name}`,
              rows: row.rows,
              sort: { key: "wastePct", dir: "desc" },
            })}
          />
        </Panel>
      </div>
      <Panel
        title="Planning — Work Orders"
        icon={ClipboardList}
        iconGrad={ACCENTS.blue.grad}
        sub={`${filtered.length.toLocaleString("en-IN")} work orders`}
        actions={
          <button
            type="button"
            onClick={exportPlanning}
            disabled={filtered.length === 0}
            className="btn-3d btn-3d-primary btn-3d-sm no-print"
          >
            <Download size={13} /> Export Excel
          </button>
        }
      >
        <div className="filters-row no-print" style={{ paddingTop: 0, marginBottom: 14 }}>
          <div className="filter-field">
            <label className="filter-label" htmlFor="planning-wo-filter">WO Number</label>
            <div className="search-container">
              <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#020408" }} />
              <input id="planning-wo-filter" name="planningWoFilter" autoComplete="off" type="text" placeholder="Search WO#" value={woQ} onChange={(e) => setWoQ(e.target.value)} />
            </div>
          </div>
          <div className="filter-field">
            <span className="filter-label">Customer Name</span>
            <MultiSelectDropdown label="Customers" options={customerOpts} selected={custSel} onChange={setCustSel}
              isOpen={openFilter === "pCust"} onToggle={(o) => setOpenFilter(o ? "pCust" : null)} />
          </div>
          <div className="filter-field">
            <span className="filter-label">Job Description</span>
            <MultiSelectDropdown label="Jobs" options={jobOpts} selected={jobSel} onChange={setJobSel}
              isOpen={openFilter === "pJob"} onToggle={(o) => setOpenFilter(o ? "pJob" : null)} />
          </div>
          <div className="filter-field">
            <span className="filter-label">Product Type</span>
            <MultiSelectDropdown label="Product Types" options={typeOpts} selected={typeSel} onChange={setTypeSel}
              isOpen={openFilter === "pType"} onToggle={(o) => setOpenFilter(o ? "pType" : null)} />
          </div>
          <div className="filter-field">
            <span className="filter-label">Status</span>
            <MultiSelectDropdown label="Status" options={statusOpts} selected={statusSel} onChange={setStatusSel}
              isOpen={openFilter === "pStatus"} onToggle={(o) => setOpenFilter(o ? "pStatus" : null)} />
          </div>
          {hasLedgerFilters && (
            <div className="filter-field">
              <span className="filter-label">&nbsp;</span>
              <button type="button" onClick={clearLedgerFilters} className="btn-3d btn-3d-secondary btn-3d-sm" style={{ height: 32 }}>
                <X size={13} /> Clear
              </button>
            </div>
          )}
        </div>

        <DataTable columns={columns} rows={filtered} pageSize={14} onRowClick={(r) => openWO(r.wo)} initialSort={{ key: "orderQty", dir: "desc" }} noExport />
      </Panel>
      <p style={{ fontSize: 12, color: COLORS.slate }}>Click a row for the routing drawer, or Track sequence to open it in the Stage Tracker.</p>
    </div>
  );
}

function UtilizationTab({ data, realRows = [], dateFrom = "", dateTo = "" }) {
  const openDrill = useDrill();
  const rows = data.machineUtilization;
  const chartRows = rows;

  // machine capacity (per hour) from Admin → Machine Capacity
  const [capById, setCapById] = useState({});
  const [machineList, setMachineList] = useState([]);
  useEffect(() => {
    (async () => {
      try {
        const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
        const [capRes, machRes] = await Promise.all([
          axios.get(`${BASE_URL}/api/capacity`),
          axios.get(`${BASE_URL}/api/master/machines`, { headers }),
        ]);
        const map = {};
        (capRes.data || []).forEach((c) => { map[String(c.machineId)] = Number(c.capacityPerHour) || 0; });
        setCapById(map);
        setMachineList(Array.isArray(machRes.data) ? machRes.data : []);
      } catch (err) {
        console.error("Error loading machine capacity:", err);
      }
    })();
  }, []);

  const capFilter = useSeriesFilter();
  const [capFrom, setCapFrom] = useState("");
  const [capTo, setCapTo] = useState("");
  // period used for capacity: this panel's own dates, else the page filter dates,
  // else the first-to-last production date found in the loaded data
  const dataSpan = useMemo(() => {
    let min = "", max = "";
    (Array.isArray(realRows) ? realRows : []).forEach((item) => {
      const d = dateOnly(item.productionDate);
      if (!d) return;
      if (!min || d < min) min = d;
      if (!max || d > max) max = d;
    });
    return { min, max };
  }, [realRows]);
  const effFrom = capFrom || dateFrom || dataSpan.min;
  const effTo = capTo || dateTo || dataSpan.max;
  const capDays = effFrom && effTo
    ? Math.max(1, Math.round((new Date(effTo) - new Date(effFrom)) / 86400000) + 1)
    : 1;
  const capacityRows = useMemo(() => {
    const idByName = new Map(machineList.map((m) => [m.machineName, String(m._id)]));
    const impByMachine = new Map();
    (Array.isArray(realRows) ? realRows : []).forEach((item) => {
      if (statusKeyFor(item.machineStatus) !== "production") return;
      const d = dateOnly(item.productionDate);
      if (capFrom && (!d || d < capFrom)) return;
      if (capTo && (!d || d > capTo)) return;
      const pairs = item.machiness?.length ? item.machiness : [{}];
      pairs.forEach((p) => {
        const name = p.machineId?.machineName || "Unassigned";
        impByMachine.set(name, (impByMachine.get(name) || 0) + toNum(item.productionImpression) / pairs.length);
      });
    });
    return rows.map((r) => {
      const perHour = capById[idByName.get(r.machine)] || 0;
      return { machine: r.machine, capacity: perHour * 24 * capDays, impression: Math.round(impByMachine.get(r.machine) || 0) };
    });
  }, [rows, machineList, capById, realRows, capFrom, capTo, capDays]);

  const capacityTableRows = useMemo(() => {
    const idByName = new Map(machineList.map((m) => [m.machineName, String(m._id)]));
    return capacityRows.map((r) => {
      const perHour = capById[idByName.get(r.machine)] || 0;
      return {
        machine: r.machine,
        capacityPerHour: perHour,
        capacity24: r.capacity,
        impression: r.impression,
        ratio: r.impression > 0 ? r.capacity / r.impression : 0,
        efficiency: r.capacity > 0 ? (r.impression / r.capacity) * 100 : 0,
      };
    });
  }, [capacityRows, machineList, capById]);

  const capacityTableColumns = [
    { key: "machine", label: "Machine Name" },
    { key: "capacityPerHour", label: "Capacity (per hour)", render: (r) => fmtFull(r.capacityPerHour) },
    { key: "capacity24", label: `Capacity × ${capDays * 24} h`, render: (r) => fmtFull(r.capacity24) },
    { key: "impression", label: "Production Impression", render: (r) => fmtFull(r.impression) },
    {
      key: "ratio",
      label: `Capacity × ${capDays * 24} h ÷ Production Impression`,
      render: (r) => (r.impression > 0 ? r.ratio.toFixed(2) : "—"),
    },
    {
      key: "efficiency",
      label: "Machine Efficiency",
      render: (r) => (r.capacity24 > 0 ? `${r.efficiency.toFixed(2)}%` : "—"),
    },
  ];
  const columns = [
    { key: "machine", label: "Machine" },
    { key: "utilizationPct", label: "Utilization %", render: (r) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>{r.utilizationPct}%</span> },
    { key: "production", label: "Production (h)", render: (r) => fmtHM(r.production) },
    ...data.statusColumns.map((s) => ({ key: s.key, label: `${s.label} (h)`, render: (r) => fmtHM(r[s.key]) })),
    { key: "totalHours", label: "Total (h)", render: (r) => fmtHM(r.totalHours) },
    {
      key: "tag", label: "Status", sortable: false,
      render: (r) => r.utilizationPct >= 55
        ? <Tag bg="#d1fae5" fg="#065f46">Optimal</Tag>
        : r.utilizationPct >= 40 ? <Tag bg="#fef3c7" fg="#92400e">Moderate</Tag>
        : <Tag bg="#ffe4e6" fg="#9f1239">Low</Tag>,
    },
  ];
  const utilFilter = useSeriesFilter();
  return (
    <div>
      <Panel title="Machine Time Allocation" icon={Gauge} iconGrad={ACCENTS.blue.grad} sub="Top 10 machines by logged hours — Production / Idle / Make-Ready / Breakdown / Maintenance">
        <BarsChart
          data={chartRows}
          onDrill={(row, key) => openDrill({ kind: "machine", value: row.machine, metric: "hours", statusKey: key })}
          askOnDrill
          categoryKey="machine"
          stacked
          series={[
            { key: "production", name: "Production", color: COLORS.indigo },
            ...data.statusColumns.map((s) => ({ key: s.key, name: s.label, color: s.color })),
          ].filter((s) => !utilFilter.hidden.has(s.key))}
          height={320}
          unit="h"
          rotateLabels={-25}
          valueFormatter={fmtHM}
        />
        <PieLegend
          items={[
            { name: "Production", color: COLORS.indigo, dataKey: "production" },
            ...data.statusColumns.map((s) => ({ name: s.label, color: s.color, dataKey: s.key })),
          ]}
          hidden={utilFilter.hidden}
          toggle={utilFilter.toggle}
        />
      </Panel>
      <Panel title="Machine Capacity vs Production Impression" icon={Cpu} iconGrad={ACCENTS.emerald.grad} sub={`Capacity per hour × 24 h × ${capDays} day${capDays > 1 ? "s" : ""} (${effFrom || "—"} → ${effTo || "—"}) vs total production impression of each machine`}
        actions={
          <div className="no-print" style={{ display: "flex", alignItems: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <div className="filter-field">
              <label className="filter-label" htmlFor="cap-date-from">From Date</label>
              <input id="cap-date-from" name="capDateFrom" type="date" value={capFrom} onChange={(e) => setCapFrom(e.target.value)} className="select-3d" />
            </div>
            <div className="filter-field">
              <label className="filter-label" htmlFor="cap-date-to">To Date</label>
              <input id="cap-date-to" name="capDateTo" type="date" value={capTo} onChange={(e) => setCapTo(e.target.value)} className="select-3d" />
            </div>
            {(capFrom || capTo) && (
              <button type="button" onClick={() => { setCapFrom(""); setCapTo(""); }} className="btn-3d btn-3d-secondary btn-3d-sm">
                <X size={13} /> Clear
              </button>
            )}
          </div>
        }>
        <BarsChart
          data={capacityRows}
          onDrill={(row) => openDrill({ kind: "machine", value: row.machine, metric: "hours" })}
          categoryKey="machine"
          overlay
          series={[
            { key: "capacity", name: `Capacity (× ${capDays * 24} h)`, color: COLORS.slate },
            { key: "impression", name: "Production Impression", color: COLORS.indigo },
          ].filter((s) => !capFilter.hidden.has(s.key))}
          height={320}
          rotateLabels={-25}
          valueFormatter={fmtFull}
        />
        <PieLegend
          items={[
            { name: `Capacity (× ${capDays * 24} h)`, color: COLORS.slate, dataKey: "capacity" },
            { name: "Production Impression", color: COLORS.indigo, dataKey: "impression" },
          ]}
          hidden={capFilter.hidden}
          toggle={capFilter.toggle}
        />
        <div style={{ marginTop: 18 }}>
          <DataTable columns={capacityTableColumns} rows={capacityTableRows} pageSize={14} initialSort={{ key: "capacity24", dir: "desc" }} />
        </div>
      </Panel>

      <Panel title="All Machines — Utilization Detail" icon={ClipboardList} iconGrad={ACCENTS.emerald.grad} sub={`${rows.length} machines with logged activity`}>
        <DataTable columns={columns} rows={rows} pageSize={14} initialSort={{ key: "utilizationPct", dir: "desc" }} />
      </Panel>
    </div>
  );
}

function ProdWasteTab({ data }) {
  const openDrill = useDrill();
  const rows = data.machineProdWaste;
  const chartRows = rows;
  const columns = [
    { key: "Machine", label: "Machine" },
    { key: "prodQty", label: "Production Qty", render: (r) => fmtFull(r.prodQty) },
    { key: "wasteQty", label: "Waste Qty", render: (r) => fmtFull(r.wasteQty) },
    { key: "wastePct", label: "Waste %", render: (r) => fmtPct(r.wastePct) },
    { key: "events", label: "Logged Events" },
  ];
  const pwFilter = useSeriesFilter();
  return (
    <div>
      <div className="panel-grid-2">
        <Panel title="Production vs wastage by Machine" icon={Cpu} iconGrad={ACCENTS.blue.grad} sub="Top 10 machines by output volume">
          <BarsChart
            data={chartRows}
            onDrill={(row) => openDrill({ kind: "machine", value: row.Machine })}
            categoryKey="Machine"
            series={[
              { key: "prodQty", name: "Production", color: COLORS.indigo },
              { key: "wasteQty", name: "wastage", color: COLORS.rose },
            ].filter((s) => !pwFilter.hidden.has(s.key))}
            height={280}
            rotateLabels={-25}
            valueFormatter={fmtFull}
          />
          <PieLegend
            items={[
              { name: "Production", color: COLORS.indigo, dataKey: "prodQty" },
              { name: "wastage", color: COLORS.rose, dataKey: "wasteQty" },
            ]}
            hidden={pwFilter.hidden}
            toggle={pwFilter.toggle}
          />
        </Panel>
        <Panel title="Highest Machine Waste Rates" icon={TrendingUp} iconGrad={ACCENTS.rose.grad} sub="Machines triggering the highest wastage rates (%)">
          <LinesChart
            data={data.overview.highWasteMachines}
            onDrill={(row) => openDrill({ kind: "machine", value: row.Machine })}
            categoryKey="Machine"
            series={[{ key: "wastePct", name: "Waste %", color: COLORS.rose, format: (v) => `${v.toFixed(2)}%` }]}
            height={280}
            area
            rotateLabels={-25}
          />
        </Panel>
      </div>
      <Panel title="Output by Production Stage" icon={Route} iconGrad={ACCENTS.emerald.grad} sub="Across all logged process stages">
        <BarsChart
          data={data.stages}
          onDrill={(row) => openDrill({ kind: "stage", value: row.Stage })}
          categoryKey="Stage"
          series={[{ key: "prodQty", name: "Output", color: COLORS.teal }]}
          height={280}
          rotateLabels={-25}
          valueFormatter={fmtFull}
        />
      </Panel>
      <Panel title="All Machines — Production & Waste Detail" icon={ClipboardList} iconGrad={ACCENTS.blue.grad} sub={`${rows.length} machines`}>
        <DataTable columns={columns} rows={rows} pageSize={14} initialSort={{ key: "prodQty", dir: "desc" }} />
      </Panel>
    </div>
  );
}

function JobCompletionTab({ data, openWO }) {
  const openDrill = useDrill();
  const [statusFilter, setStatusFilter] = useState("Under");
  const jc = data.overview.jobCompletion;
  const total = jc.under + jc.exact + jc.over;
  const share = (n) => (total > 0 ? ((n / total) * 100).toFixed(1) : "0.0");
  const barData = [
    { name: "Under-Completed", value: jc.under, fill: COLORS.amber },
    { name: "Exact 100%", value: jc.exact, fill: COLORS.green },
    { name: "Over-Completed", value: jc.over, fill: COLORS.indigo },
  ];
  const rows = data.ledger
    .filter((r) => r.status === statusFilter)
    .sort((a, b) => Math.abs(100 - b.completionPct) - Math.abs(100 - a.completionPct));
  const columns = [
    { key: "wo", label: "WO #" },
    { key: "customer", label: "Customer" },
    { key: "orderQty", label: "Order Qty", render: (r) => fmtFull(r.orderQty) },
    { key: "finalOutputQty", label: "Final Output", render: (r) => fmtFull(r.finalOutputQty) },
    { key: "completionPct", label: "Completion", render: (r) => `${r.completionPct}%` },
  ];
  const jpFilter = useSeriesFilter();
  const barVisible = barData.filter((d) => !jpFilter.hidden.has(d.name));
  return (
    <div>
      <div className="kpi-grid-3">
        <KpiCard onDrill={() => openDrill({ kind: "completion", value: "Under" })} label="Under-completed (<100%)" value={jc.under.toLocaleString("en-IN")} accent="amber" sub={`${share(jc.under)}% of work orders`} />
        <KpiCard onDrill={() => openDrill({ kind: "completion", value: "Exact" })} label="Exact completion (=100%)" value={jc.exact.toLocaleString("en-IN")} accent="emerald" sub={`${share(jc.exact)}% of work orders`} />
        <KpiCard onDrill={() => openDrill({ kind: "completion", value: "Over" })} label="Over-completed (>100%)" value={jc.over.toLocaleString("en-IN")} accent="blue" sub={`${share(jc.over)}% of work orders`} />
      </div>
      <div className="panel-grid-3">
        <Panel title="Completion Profile" icon={CheckCircle2} iconGrad={ACCENTS.amber.grad}>
          <DonutChart data={barVisible.map((d) => ({ name: d.name, value: d.value, color: d.fill }))} height={220} onDrill={(s) => openDrill({ kind: "completion", value: completionStatusOf(s.name) })} />
          <PieLegend items={barData.map((d) => ({ name: d.name, color: d.fill, dataKey: d.name }))} hidden={jpFilter.hidden} toggle={jpFilter.toggle} />
        </Panel>
        <Panel title="Work Orders by Completion Bucket" icon={ClipboardList} iconGrad={ACCENTS.blue.grad}>
          <BarsChart
            data={barData}
            onDrill={(row) => openDrill({ kind: "completion", value: completionStatusOf(row.name) })}
            categoryKey="name"
            series={[{ key: "value", name: "Work orders", color: COLORS.indigo }]}
            categoryColors={barData.map((d) => d.fill)}
            height={220}
            rotateLabels={0}
            valueFormatter={(v) => v.toLocaleString("en-IN")}
          />
        </Panel>
      </div>
      <Panel>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          {["Under", "Exact", "Over"].map((s) => (
            <Chip key={s} active={statusFilter === s} onClick={() => setStatusFilter(s)}>
              {s}-Completed ({jc[s.toLowerCase()]})
            </Chip>
          ))}
        </div>
        <DataTable columns={columns} rows={rows} pageSize={12} onRowClick={(r) => openWO(r.wo)} />
      </Panel>
    </div>
  );
}

function CustomersTab({ data }) {
  const openDrill = useDrill();
  const rows = data.customers;
  const chartRows = rows;
  const columns = [
    { key: "Customer", label: "Customer" },
    { key: "prodQty", label: "Output Qty", render: (r) => fmtFull(r.prodQty) },
    { key: "wasteQty", label: "Waste Qty", render: (r) => fmtFull(r.wasteQty) },
    { key: "wastePct", label: "Waste %", render: (r) => fmtPct(r.wastePct) },
    { key: "woCount", label: "Work Orders" },
  ];
  return (
    <div>
      <div className="panel-grid-2">
        <Panel title="Output by Customer" icon={Users} iconGrad={ACCENTS.blue.grad} sub="Top 8 accounts by produced units">
          <BarsChart
            data={chartRows}
            onDrill={(row) => openDrill({ kind: "customer", value: row.Customer })}
            categoryKey="Customer"
            series={[{ key: "prodQty", name: "Output", color: COLORS.indigo }]}
            height={280}
            rotateLabels={-25}
            valueFormatter={fmtFull}
          />
        </Panel>
        <Panel title="wastage by Customer" icon={TrendingDown} iconGrad={ACCENTS.rose.grad} sub="Top 8 accounts by waste volume">
          <BarsChart
            data={[...rows].sort((a, b) => b.wasteQty - a.wasteQty)}
            onDrill={(row) => openDrill({ kind: "customer", value: row.Customer })}
            categoryKey="Customer"
            series={[{ key: "wasteQty", name: "wastage", color: COLORS.rose }]}
            height={280}
            rotateLabels={-25}
            valueFormatter={fmtFull}
          />
        </Panel>
      </div>
      <Panel title="All Customers" icon={ClipboardList} iconGrad={ACCENTS.blue.grad} sub={`${rows.length} active accounts`}>
        <DataTable columns={columns} rows={rows} pageSize={14} initialSort={{ key: "prodQty", dir: "desc" }} />
      </Panel>
    </div>
  );
}

function PersoTab({ data }) {
  const openDrill = useDrill();
  const k = data.perso.kpi;
  const persoFilter = useSeriesFilter();
  return (
    <div>
      <div className="kpi-grid-4">
        <KpiCard label="Work Orders" value={k.totalWO.toLocaleString("en-IN")} icon={ClipboardList} accent="blue" />
        <KpiCard label="Total Pages" value={fmt(k.totalPages)} icon={FileStack} accent="emerald" sub={`${fmtFull(k.totalPages)} pages`} />
        <KpiCard label="Wastage Qty" value={fmt(k.totalWastage)} icon={TrendingDown} accent="rose" sub={`${fmtFull(k.totalWastage)} units`} />
        <KpiCard label="Waste Rate" value={fmtPct(k.avgWastePct)} icon={Gauge} accent="amber" />
      </div>
      <div className="panel-grid-2">
        <Panel title="Activity Mix" icon={FileStack} iconGrad={ACCENTS.blue.grad} sub="Production output by activity/stage">
          <BarsChart
            data={data.perso.activity}
            onDrill={(row) => openDrill({ kind: "stage", value: row.Activity })}
            categoryKey="Activity"
            series={[{ key: "totalPages", name: "Output", color: COLORS.indigo }]}
            height={220}
            rotateLabels={0}
            valueFormatter={fmtFull}
          />
        </Panel>
        <Panel title="Machine Utilization" icon={Gauge} iconGrad={ACCENTS.emerald.grad} sub="Production Entry line (ProductionReal)">
          <BarsChart
            data={data.perso.utilization}
            onDrill={(row, key) => openDrill({ kind: "machine", value: row.machine, metric: "hours", statusKey: key })}
            categoryKey="machine"
            stacked
            series={[
              { key: "production", name: "Production", color: COLORS.indigo },
              { key: "idle", name: "Idle", color: "#cbd5e1" },
              { key: "breakdown", name: "Breakdown", color: COLORS.rose },
            ].filter((s) => !persoFilter.hidden.has(s.key))}
            height={220}
            unit="h"
            rotateLabels={0}
            valueFormatter={fmtHM}
          />
          <PieLegend
            items={[
              { name: "Production", color: COLORS.indigo, dataKey: "production" },
              { name: "Idle", color: "#cbd5e1", dataKey: "idle" },
              { name: "Breakdown", color: COLORS.rose, dataKey: "breakdown" },
            ]}
            hidden={persoFilter.hidden}
            toggle={persoFilter.toggle}
          />
        </Panel>
      </div>
    </div>
  );
}

function ReelTab({ data, openWO }) {
  const openDrill = useDrill();
  const [sub, setSub] = useState("customer");
  const r = data.reel;
  const k = r.kpi;
  const wasteCell = (row) => <span style={{ fontWeight: 700, color: wasteColor(row.wastePct, 3, 5) }}>{fmtPct(row.wastePct)}</span>;

  const subTables = {
    customer: {
      rows: r.customers,
      sort: { key: "netWeight", dir: "desc" },
      columns: [
        { key: "Customer", label: "Customer" },
        { key: "netWeight", label: "Net Weight (kg)", render: (x) => x.netWeight.toLocaleString("en-IN") },
        { key: "waste", label: "Waste (kg)", render: (x) => <span style={{ color: "#e11d48" }}>{x.waste}</span> },
        { key: "wastePct", label: "Waste %", render: wasteCell },
        { key: "st", label: "Status", sortable: false, render: (x) => x.wastePct < 5 ? <Tag bg="#d1fae5" fg="#065f46">Optimal</Tag> : <Tag bg="#fef3c7" fg="#92400e">Review</Tag> },
      ],
    },
    mill: {
      rows: r.mills,
      sort: { key: "netWeight", dir: "desc" },
      columns: [
        { key: "Mill", label: "Mill" },
        { key: "reels", label: "Reels" },
        { key: "netWeight", label: "Net Weight (kg)", render: (x) => x.netWeight.toLocaleString("en-IN") },
        { key: "waste", label: "Waste (kg)", render: (x) => <span style={{ color: "#e11d48" }}>{x.waste}</span> },
        { key: "wastePct", label: "Waste %", render: wasteCell },
        { key: "share", label: "Share %", render: (x) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>{x.share}%</span> },
      ],
    },
    wo: {
      rows: r.wos,
      sort: { key: "netWeight", dir: "desc" },
      onRowClick: (x) => openWO(x.WO),
      columns: [
        { key: "WO", label: "Work Order", render: (x) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>WO {x.WO}</span> },
        { key: "customer", label: "Customer" },
        { key: "netWeight", label: "Net Weight (kg)", render: (x) => x.netWeight.toLocaleString("en-IN") },
        { key: "waste", label: "Waste (kg)", render: (x) => <span style={{ color: "#e11d48" }}>{x.waste}</span> },
        { key: "wastePct", label: "Waste %", render: wasteCell },
      ],
    },
    planned: {
      rows: r.wos,
      sort: { key: "plannedQty", dir: "desc" },
      onRowClick: (x) => openWO(x.WO),
      columns: [
        { key: "WO", label: "Work Order", render: (x) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>WO {x.WO}</span> },
        { key: "plannedQty", label: "Planned Qty", render: (x) => fmtFull(x.plannedQty) },
        { key: "output", label: "Actual Output", render: (x) => <span style={{ fontWeight: 700, color: "#059669" }}>{fmtFull(x.output)}</span> },
        { key: "completionPct", label: "Completion Rate", render: (x) => <span style={{ fontWeight: 800, color: x.completionPct >= 100 ? "#059669" : COLORS.steel }}>{fmtPct(x.completionPct)}</span> },
      ],
    },
  };
  const active = subTables[sub];

  const recordColumns = [
    { key: "wo", label: "WO #" },
    { key: "customer", label: "Customer" },
    { key: "mill", label: "Mill" },
    { key: "reelNo", label: "Reel No" },
    { key: "gsm", label: "GSM" },
    { key: "actualNet", label: "Net (kg)" },
    { key: "totalWaste", label: "Waste (kg)" },
    { key: "wastePct", label: "Waste %", render: wasteCell },
  ];

  const wasteOk = k.overallWastePct < 5;

  const custWasteFilter = useSeriesFilter();
  const millFilter = useSeriesFilter();
  const millVisible = r.mills.filter((m) => !millFilter.hidden.has(m.Mill));
  const millColorByName = useMemo(() => {
    const map = new Map();
    r.mills.forEach((m, i) => map.set(m.Mill, MILL_COLORS[i % MILL_COLORS.length]));
    return map;
  }, [r.mills]);
  const millDonutData = millVisible.map((m) => ({ name: m.Mill, value: m.netWeight, color: millColorByName.get(m.Mill) }));
  const plannedFilter = useSeriesFilter();

  return (
    <div>
      <div className="kpi-grid-4">
        <KpiCard onDrill={() => openDrill({ kind: "reelAll", title: "All reels — Net Weight" })} label="Total Net Weight" value={`${fmt(k.totalNetWeight)} kg`} icon={Scroll} accent="purple" sub={`${k.reelCount} reels from ${k.millCount} mills`} />
        <KpiCard onDrill={() => openDrill({ kind: "reelAll", title: "All reels — Waste" })} label="Total Reel Waste" value={`${fmt(k.totalWaste)} kg`} icon={TrendingDown} accent="rose" sub={`Across ${k.activeWO} work orders`} />
        <KpiCard onDrill={() => openDrill({ kind: "reelAll", title: "All reels — Waste %" })} label="Overall Waste %" value={fmtPct(k.overallWastePct)} icon={Gauge} accent="amber"
          sub={<span style={{ fontWeight: 700, color: wasteOk ? "#059669" : "#e11d48" }}>{wasteOk ? "Within threshold (<5%)" : "Above 5% threshold"}</span>} />
        <KpiCard onDrill={() => openDrill({ kind: "reelAll", title: "All reels — Work Orders" })} label="Active Work Orders" value={k.activeWO} icon={Layers} accent="emerald" sub="Reel batches evaluated" />
      </div>

      <div className="panel-grid-2">
        <Panel title="Customer Weight & Waste" icon={Users} iconGrad={ACCENTS.blue.grad} sub="Net weight vs waste across top clients (kg)">
          <BarsChart
            data={r.byCustomer}
            onDrill={(row) => openDrill({ kind: "reelCustomer", value: row.Customer })}
            categoryKey="Customer"
            series={[
              { key: "netWeight", name: "Net Weight (kg)", color: COLORS.indigo },
              { key: "waste", name: "Waste (kg)", color: COLORS.rose },
            ].filter((s) => !custWasteFilter.hidden.has(s.key))}
            height={260}
            rotateLabels={-20}
            valueFormatter={(v) => v.toLocaleString("en-IN")}
          />
          <PieLegend
            items={[
              { name: "Net Weight (kg)", color: COLORS.indigo, dataKey: "netWeight" },
              { name: "Waste (kg)", color: COLORS.rose, dataKey: "waste" },
            ]}
            hidden={custWasteFilter.hidden}
            toggle={custWasteFilter.toggle}
          />
        </Panel>
        <Panel title="Mill Production Share" icon={Factory} iconGrad={ACCENTS.emerald.grad} sub="Share of net weight by mill">
          <DonutChart data={millDonutData} height={260} onDrill={(s) => openDrill({ kind: "reelMill", value: s.name })} />
          <PieLegend items={r.mills.map((m, i) => ({ name: m.Mill, color: MILL_COLORS[i % MILL_COLORS.length], dataKey: m.Mill }))} hidden={millFilter.hidden} toggle={millFilter.toggle} />
        </Panel>
        <Panel title="Work Order Waste Rate" icon={TrendingUp} iconGrad={ACCENTS.amber.grad} sub="Reel waste % per work order">
          <LinesChart
            data={r.wasteByWO}
            onDrill={(row) => openDrill({ kind: "reelWO", value: row.woNo })}
            categoryKey="WO"
            series={[{ key: "wastePct", name: "Waste %", color: COLORS.amber, format: (v) => `${v.toFixed(2)}%` }]}
            height={260}
            area
            rotateLabels={-20}
          />
        </Panel>
        <Panel title="Planned vs Actual Output" icon={PackageCheck} iconGrad={ACCENTS.emerald.grad} sub="Top work orders by output (units)">
          <BarsChart
            data={r.byWO}
            onDrill={(row) => openDrill({ kind: "reelWO", value: row.WO })}
            categoryKey="WO"
            series={[
              { key: "plannedQty", name: "Planned Qty", color: COLORS.indigo },
              { key: "output", name: "Actual Output", color: COLORS.green },
            ].filter((s) => !plannedFilter.hidden.has(s.key))}
            height={260}
            rotateLabels={0}
            valueFormatter={fmtFull}
          />
          <PieLegend
            items={[
              { name: "Planned Qty", color: COLORS.indigo, dataKey: "plannedQty" },
              { name: "Actual Output", color: COLORS.green, dataKey: "output" },
            ]}
            hidden={plannedFilter.hidden}
            toggle={plannedFilter.toggle}
          />
        </Panel>
      </div>

      <Panel title="Reel Summary Records" icon={ClipboardList} iconGrad={ACCENTS.blue.grad} sub="Breakdown by customer, mill, work order and targets"
        actions={
          <div className="panel-actions no-print">
            {[["customer", "By customer"], ["mill", "By mill"], ["wo", "By work order"], ["planned", "Planned vs output"]].map(([id, label]) => (
              <Chip key={id} active={sub === id} onClick={() => setSub(id)}>{label}</Chip>
            ))}
          </div>
        }>
        <DataTable key={sub} columns={active.columns} rows={active.rows} pageSize={10} initialSort={active.sort} onRowClick={active.onRowClick} />
      </Panel>

      <Panel title="Reel-Level Records" icon={Scroll} iconGrad={ACCENTS.purple.grad} sub={`${r.records.length} reels across ${k.activeWO} work orders`}>
        <DataTable columns={recordColumns} rows={r.records} pageSize={12} onRowClick={(x) => x.wo && openWO(x.wo)} initialSort={{ key: "actualNet", dir: "desc" }} />
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Root                                                                 */
/* ------------------------------------------------------------------ */
function BookingTab({ filters }) {
  const [schedules, setSchedules] = useState([]);
  const [masterCount, setMasterCount] = useState(0);
  const [masterWOs, setMasterWOs] = useState([]);
  const [loading, setLoading] = useState(true);
  const custFilter = useSeriesFilter();
  const machFilter = useSeriesFilter();
  const openDrill = useDrill();

  useEffect(() => {
    (async () => {
      try {
        const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
        const [sch, wo] = await Promise.all([
          axios.get(`${BASE_URL}/api/schedule`, { params: { booking: 1 } }).catch(() => ({ data: [] })),
          axios.get(`${BASE_URL}/api/workorders`, { headers }).catch(() => ({ data: [] })),
        ]);
        setSchedules(Array.isArray(sch.data) ? sch.data : []);
        setMasterCount(Array.isArray(wo.data) ? wo.data.length : 0);
        setMasterWOs(Array.isArray(wo.data) ? wo.data : []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const view = useMemo(() => {
    const f = filters || {};
    const q = normWO(f.search).toLowerCase();
    const live = schedules.filter((s) => {
      if (s.isBlocked || !s.startTime || !s.endTime) return false;
      const cust = String(s.workOrderId?.customer?.name || s.workOrderId?.customer || "");
      const mName = s.machineId?.machineName || "Unassigned";
      const job = String(s.productName || "");
      const wo = String(s.workOrderId?.efiWoNumber || "");
      const loc = typeof s.location === "object" ? (s.location?.locationName || "") : String(s.location || "");
      const userLocs = Array.isArray(s.userLocations) ? s.userLocations : [];
      const d = dateOnly(s.startTime);

      if (f.selectedYear && f.selectedYear !== "all" && (d || "").slice(0, 4) !== f.selectedYear) return false;
      if (f.selectedCustomers?.length && !f.selectedCustomers.includes(cust)) return false;
      if (f.selectedJobs?.length && !f.selectedJobs.includes(job)) return false;
      if (f.selectedMachines?.length && !f.selectedMachines.includes(mName)) return false;
      if (f.selectedOrderLocations?.length && !f.selectedOrderLocations.includes(loc)) return false;
      if (f.selectedLocations?.length && !userLocs.some((l) => f.selectedLocations.includes(l))) return false;
      if (f.dateFrom && (!d || d < f.dateFrom)) return false;
      if (f.dateTo && (!d || d > f.dateTo)) return false;
      if (q && !wo.toLowerCase().includes(q) && !cust.toLowerCase().includes(q) && !job.toLowerCase().includes(q)) return false;
      return true;
    });
    const rows = [];
    const dt = (ms) => new Date(ms).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
    const woMap = new Map();
    const machMap = new Map();
    let latest = 0, latestMachine = "-";
    const now = Date.now();

    live.forEach((s) => {
      const woKey = String(s.workOrderId?._id || s.workOrderId || s._id);
      const cust = s.workOrderId?.customer?.name || s.workOrderId?.customer || "Unknown";
      if (!woMap.has(woKey)) woMap.set(woKey, { customer: String(cust), qty: toNum(s.orderQty ?? s.workOrderId?.orderQty) });

      const mName = s.machineId?.machineName || "Unassigned";
      if (!machMap.has(mName)) machMap.set(mName, { machine: mName, jobs: 0, imp: 0, latestEndMs: 0 });
      const m = machMap.get(mName);
      const endMs = new Date(s.endTime).getTime();
      const startMs = new Date(s.startTime).getTime();
      const mats = s.materials || [];
      const joinVals = (arr) => arr.filter((v) => v !== undefined && v !== null && v !== "").join(", ") || "-";
      const md = s.machinesDetail || [];
      rows.push({
        wo: String(s.workOrderId?.efiWoNumber || "-"),
        customer: String(cust),
        activity: s.activityId?.activityName || (s.machinesDetail || []).map((x) => x.activityId?.activityName).filter(Boolean).join(", ") || "-",
        machine: mName,
        orderQty: toNum(s.orderQty ?? s.workOrderId?.orderQty),
        imp: toNum(s.totalImp),
        startDate: dateOnly(s.startTime) || "-",
        start: dt(startMs),
        end: dt(endMs),
        endMs,
        hours: Number(((endMs - startMs) / 3600000).toFixed(1)),
        priority: s.priority || "-",
        location: s.location || "-",
        userLocations: (Array.isArray(s.userLocations) ? s.userLocations.filter(Boolean) : []).join(", "),
        user: s.planningUser || "-",
        slNo: s.slNo ?? "-",
        woDate: s.workOrderId?.woDate ? dateOnly(s.workOrderId.woDate) : "-",
        productType: s.productType ?? "-",
        job: s.productName ?? "-",
        colorFront: s.colorFront ?? "-",
        colorBack: s.colorBack ?? "-",
        inches: s.inches || joinVals(md.map((x) => x.inches)),
        slit: s.slitNumber || joinVals(md.map((x) => x.slitNumber)),
        paperDesc: joinVals(mats.map((m) => m.materialDescription)),
        paperGroup: joinVals(mats.map((m) => m.materialGroupDescription)),
        mill: joinVals(mats.map((m) => m.mill)),
        gsm: joinVals(mats.map((m) => m.gsm)),
        paperSize: joinVals(mats.map((m) => m.paperSize)),
        paperQty: joinVals(mats.map((m) => m.paperQty)),
        wastePct: s.wasteQty ?? "-",
        jobSize: s.jobSize ?? "-",
        impFront: s.impFront ?? "-",
        impBack: s.impBack ?? "-",
        remarks: s.remarks ?? "-",
        duration: (() => {
          const mins = Math.round((endMs - startMs) / 60000);
          const h = Math.floor(mins / 60), m = mins % 60;
          return h === 0 ? `${m} mins` : m === 0 ? `${h} hrs` : `${h} hrs ${m} mins`;
        })(),
        status: "SCHEDULED",
      });
      m.jobs += 1;
      m.imp += toNum(s.totalImp);
      if (endMs > m.latestEndMs) m.latestEndMs = endMs;
      if (endMs > latest) { latest = endMs; latestMachine = mName; }
    });

    const custMap = new Map();
    woMap.forEach((w) => custMap.set(w.customer, (custMap.get(w.customer) || 0) + w.qty));
    const customers = Array.from(custMap, ([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty);
    const machines = Array.from(machMap.values())
      .map((m) => ({ ...m, status: m.latestEndMs > now ? "Booked" : "Free" }))
      .sort((a, b) => b.latestEndMs - a.latestEndMs);

    return {
      activeWO: woMap.size,
      volume: Array.from(woMap.values()).reduce((s, w) => s + w.qty, 0),
      latest, latestMachine, customers, machines, rows,
    };
  }, [schedules, filters]);

  const masterRows = useMemo(
    () =>
      masterWOs.map((w) => ({
        wo: String(w.efiWoNumber || "-"),
        customer: String(w.customer?.name || w.customer || "-"),
        job: w.productName || w.jobDescription || "-",
        status: w.status || "-",
        priority: w.priority || "-",
        woDate: dateOnly(w.woDate) || "-",
        orderQty: toNum(w.orderQty ?? w.quantity),
        imp: toNum(w.totalImp),
        machines: Array.from(new Set((w.machines || []).map((m) => m.machineId?.machineName).filter(Boolean))).join(", "),
        activities: Array.from(new Set((w.machines || []).map((m) => m.activityId?.activityName).filter(Boolean))).join(", "),
        location: w.location?.locationName || (typeof w.location === "string" ? w.location : "") || "-",
        userLocations: (Array.isArray(w.userLocations) ? w.userLocations.filter(Boolean) : []).join(", "),
      })),
    [masterWOs]
  );

  const fmtDT = (ms) => (ms ? new Date(ms).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

  const woRows = useMemo(() => {
    const map = new Map();
    view.rows.forEach((r) => {
      const key = `${r.wo}__${r.customer}`;
      if (!map.has(key)) {
        map.set(key, { wo: r.wo, customer: r.customer, job: r.job, productType: r.productType, orderQty: r.orderQty, latestEndMs: 0, jobs: 0, imp: 0 });
      }
      const e = map.get(key);
      e.jobs += 1;
      e.imp += r.imp;
      if (r.endMs > e.latestEndMs) e.latestEndMs = r.endMs;
    });
    return Array.from(map.values());
  }, [view.rows]);

  const woColumns = [
    { key: "wo", label: "WO No", render: (r) => <span style={{ fontWeight: 800, color: COLORS.indigoDeep }}>WO {r.wo}</span> },
    { key: "customer", label: "Customer" },
    { key: "job", label: "Job Description" },
    { key: "productType", label: "Product Type" },
    { key: "orderQty", label: "Order Qty", render: (r) => fmtFull(r.orderQty) },
    { key: "imp", label: "Total Impression", render: (r) => fmtFull(r.imp) },
    { key: "latestEndMs", label: "Latest Booking End Time", render: (r) => <span style={{ fontWeight: 800, color: "#b45309" }}>{fmtDT(r.latestEndMs)}</span> },
    { key: "jobs", label: "Active Jobs" },
  ];
  const visibleCust = view.customers.filter((c) => !custFilter.hidden.has(c.name));
  const drill = (title, pick) => openDrill({ kind: "booking", title, rows: pick ? view.rows.filter(pick) : view.rows });
  const allDonut = view.machines
    .filter((m) => m.imp > 0)
    .map((m, i) => ({ name: m.machine, value: m.imp, color: uniqueColor(i) }));
  const donutData = allDonut.filter((d) => !machFilter.hidden.has(d.name));

  const columns = [
    { key: "machine", label: "Machine Name" },
    { key: "jobs", label: "Active Jobs" },
    { key: "imp", label: "Total Impressions (IMP)", render: (r) => fmtFull(r.imp) },
    { key: "latestEndMs", label: "Latest Booking End Time", render: (r) => <span style={{ fontWeight: 800, color: "#b45309" }}>{fmtDT(r.latestEndMs)}</span> },
    { key: "status", label: "Availability", render: (r) => r.status === "Booked"
        ? <Tag bg="#fef3c7" fg="#92400e">Booked until {fmtDT(r.latestEndMs)}</Tag>
        : <Tag bg="#d1fae5" fg="#065f46">Free since {fmtDT(r.latestEndMs)}</Tag> },
  ];

  if (loading) return <Panel><p style={{ fontSize: 13, color: COLORS.slate, margin: 0 }}>Loading scheduler data…</p></Panel>;

  return (
    <div>
      <div className="kpi-grid-5">
        <KpiCard label="Active Scheduled WOs" value={view.activeWO.toLocaleString("en-IN")} icon={ClipboardList} accent="blue" sub="From Scheduler" onDrill={() => drill("Active scheduled work orders")} />
        <KpiCard label="Master Work Orders" value={masterCount.toLocaleString("en-IN")} icon={FileStack} accent="purple" sub="All-time" onDrill={() => openDrill({ kind: "masterWO", title: "Master work orders (all-time)", rows: masterRows })} />
        <KpiCard label="Scheduled Order Volume" value={fmt(view.volume)} icon={PackageCheck} accent="amber" sub={`${fmtFull(view.volume)} units`} onDrill={() => drill("Scheduled order volume")} />
        <KpiCard label="Latest Plant Booking End" value={view.latest ? <span style={{ fontSize: 16 }}>{fmtDT(view.latest)}</span> : "—"} icon={CalendarCheck} accent="rose" sub={view.latestMachine} onDrill={() => drill(`Latest booking — ${view.latestMachine}`, (r) => r.machine === view.latestMachine)} />
      </div>

      <Panel title="Machine Booking Status & Availability" icon={CalendarCheck} iconGrad={ACCENTS.blue.grad}
        sub="Latest booking end time per machine, from the Scheduler" tag={`${view.machines.length} machines`}>

        <DataTable columns={columns} rows={view.machines} pageSize={10} initialSort={{ key: "latestEndMs", dir: "desc" }} onRowDoubleClick={(r) => drill(`Machine — ${r.machine}`, (x) => x.machine === r.machine)} />
      </Panel>

      <Panel title="Scheduled Work Orders" icon={ClipboardList} iconGrad={ACCENTS.purple.grad}
        sub="Booking summary per work order, from the Scheduler" tag={`${woRows.length} work orders`}>
        <DataTable columns={woColumns} rows={woRows} pageSize={8} initialSort={{ key: "latestEndMs", dir: "desc" }}
          onRowDoubleClick={(r) => drill(`WO ${r.wo} — ${r.customer}`, (x) => x.wo === r.wo)} />
      </Panel>

      <div className="panel-grid-2">
        <Panel title="Scheduled Order Volume by Customer" icon={Users} iconGrad={ACCENTS.blue.grad} sub="Order qty of scheduled work orders">
          <BarsChart data={visibleCust} onDrill={(row) => drill(`Customer — ${row.name}`, (r) => r.customer === row.name)} categoryKey="name" series={[{ key: "qty", name: "Order Qty", color: COLORS.violet }]}
            height={280} rotateLabels={-25} valueFormatter={fmtFull} />
        </Panel>
        <Panel title="Machine Impression Load (IMP) Share" icon={Gauge} iconGrad={ACCENTS.amber.grad} sub="Share of total scheduled impressions">
          <DonutChart data={donutData} height={260} onDrill={(s) => drill(`Machine — ${s.name}`, (r) => r.machine === s.name)} />
          <PieLegend items={allDonut.map((d) => ({ name: d.name, color: d.color, dataKey: d.name }))} hidden={machFilter.hidden} toggle={machFilter.toggle} />
        </Panel>
      </div>
    </div>
  );
}

const TABS = [
  { id: "overview", label: "Overview KPIs", icon: LayoutDashboard },
  { id: "booking", label: "Scheduled Orders", icon: CalendarCheck },
  { id: "reel", label: "Reel Register", icon: Scroll },
  { id: "tracker", label: "Stage Tracker", icon: Route },
  { id: "utilization", label: "Machine Utilization", icon: Gauge },
  { id: "prodwaste", label: "Production & Waste", icon: Cpu },
  { id: "ledger", label: "Planning", icon: ClipboardList },
  { id: "jobperf", label: "Job Completion", icon: CheckCircle2 },
  { id: "customers", label: "Customer Breakdown", icon: Users },
  // { id: "perso", label: "Production Entry Activity", icon: FileStack },
];

const addDays = (s, n) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// splits a long range into ≤31-day windows; the union of rows is identical
const buildWindows = (from, to, step = 31) => {
  if (!from) return [{ from, to }];
  if (from < "2000-01-01") from = "2000-01-01"; // guards a half-typed year like 0002
  const end = to || dateOnly(new Date());
  if (from > end) return [{ from, to }];
  const out = [];
  let cur = from;
  while (cur <= end) {
    const winEnd = addDays(cur, step - 1);
    const last = winEnd >= end;
    out.push({ from: cur, to: last ? to : winEnd }); // open-ended "to" stays open
    if (last) break;
    cur = addDays(winEnd, 1);
  }
  return out;
};

// Finished months never change, so they are cached for the whole session.
const realRowsCache = new Map();
let boundsMin = null;

const monthWindows = (from, to) => {
  if (from < "2000-01-01") from = "2000-01-01";
  const end = to || dateOnly(new Date());
  const out = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const ey = Number(end.slice(0, 4));
  const em = Number(end.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    const mm = String(m).padStart(2, "0");
    const lastDay = String(new Date(y, m, 0).getDate()).padStart(2, "0");
    out.push({ from: `${y}-${mm}-01`, to: `${y}-${mm}-${lastDay}` });
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  if (!to && out.length) out[out.length - 1].to = undefined; // keep "to" open-ended
  return out;
};

const fetchRealRows = async (from, to, headers, signal, onProgress) => {
  onProgress?.(0);
  // no From date (all data): start from the earliest production date (cached)
  if (!from) {
    if (boundsMin === null) {
      try {
        const b = await axios.get(`${BASE_URL}/api/production-real/date-bounds`, { headers, signal });
        boundsMin = b.data?.min ? new Date(b.data.min).toISOString().slice(0, 10) : "";
      } catch (err) {
        if (axios.isCancel(err) || err?.code === "ERR_CANCELED") throw err;
      }
    }
    from = boundsMin || from;
  }

  const wins = from ? monthWindows(from, to) : [{ from: undefined, to }];
  const curMonthStart = `${dateOnly(new Date()).slice(0, 8)}01`;
  const results = new Array(wins.length);
  let next = 0;
  let done = 0;

  const worker = async () => {
    while (next < wins.length) {
      const i = next++;
      const w = wins[i];
      const key = `${w.from}|${w.to}`;
      const cacheable = Boolean(w.from && w.to && w.to < curMonthStart);

      if (cacheable && realRowsCache.has(key)) {
        results[i] = realRowsCache.get(key);
      } else {
        const params = { slim: 1 };
        if (w.from) params.from = w.from;
        if (w.to) params.to = w.to;
        const res = await axios.get(`${BASE_URL}/api/production-real`, { headers, params, signal });
        results[i] = Array.isArray(res.data) ? res.data : [];
        if (cacheable) realRowsCache.set(key, results[i]);
      }
      done += 1;
      onProgress?.(Math.min(99, Math.round((done / wins.length) * 100)));
    }
  };

  await Promise.all(Array.from({ length: Math.min(6, wins.length) }, worker));
  onProgress?.(100);
  return results.flat();
};


// Exclude every row belonging to a work order whose production total is zero.
const excludeZeroProductionWorkOrders = (rows) => {
  const totals = new Map();
  rows.forEach((row) => {
    const wo = String(row.workOrder ?? "").trim();
    if (!wo) return;
    totals.set(wo, (totals.get(wo) || 0) + toNum(row.productionQty));
  });
  return rows.filter((row) => {
    const wo = String(row.workOrder ?? "").trim();
    return wo && (wo === "0" || (totals.get(wo) || 0) > 0);
  });
};
const isOffDayRow = (r) => String(r.workOrder ?? "").trim() === "0";

// adds Off Day (WO 0) hours to Machine Utilization only
function withOffDayUtilization(data, offRows) {
  if (!offRows.length) return data;
  const cols = [...data.statusColumns];
  const add = new Map();
  offRows.forEach((item) => {
    const sk = statusKeyFor(item.machineStatus);
    if (!sk) return;
    if (sk !== "production" && !cols.some((c) => c.key === sk)) {
      cols.push({ key: sk, label: String(item.machineStatus).trim(), color: statusColor(item.machineStatus, cols.length) });
    }
    const h = hoursBetween(dateOnly(item.productionDate), item.productionFromTime, item.productionToTime);
    const prs = item.machiness?.length ? item.machiness : [{}];
    prs.forEach((p) => {
      const mn = p.machineId?.machineName || "Unassigned";
      const e = add.get(mn) || {};
      e[sk] = (e[sk] || 0) + h / prs.length;
      add.set(mn, e);
    });
  });
  const rows = data.machineUtilization.map((r) => ({ ...r }));
  add.forEach((e, mn) => {
    let r = rows.find((x) => x.machine === mn);
    if (!r) {
      r = { machine: mn, production: 0, impression: 0, totalHours: 0, utilizationPct: 0 };
      rows.push(r);
    }
    Object.entries(e).forEach(([k, v]) => { r[k] = Number(((r[k] || 0) + v).toFixed(1)); });
  });
  rows.forEach((r) => {
    cols.forEach((c) => { if (r[c.key] === undefined) r[c.key] = 0; });
    const total = (r.production || 0) + cols.reduce((s, c) => s + (r[c.key] || 0), 0);
    r.totalHours = Number(total.toFixed(1));
    r.utilizationPct = total > 0 ? Number((((r.production || 0) / total) * 100).toFixed(1)) : 0;
  });
  rows.sort((a, b) => b.totalHours - a.totalHours);
  return { ...data, machineUtilization: rows, statusColumns: cols };
}
// machine hours with a limit of 24 h per machine per day (extra time is scaled down across statuses)
function withDailyCap(data, realRows) {
  const days = new Map();
  realRows.forEach((item) => {
    if (!String(item.workOrder ?? "").trim()) return;
    const sk = statusKeyFor(item.machineStatus);
    if (!sk) return;
    const d = dateOnly(item.productionDate);
    const h = hoursBetween(d, item.productionFromTime, item.productionToTime);
    const pairs = item.machiness?.length ? item.machiness : [{}];
    pairs.forEach((p) => {
      const machine = p.machineId?.machineName || "Unassigned";
      const key = `${machine}__${d}`;
      if (!days.has(key)) days.set(key, { machine, hours: {} });
      const day = days.get(key);
      day.hours[sk] = (day.hours[sk] || 0) + h / pairs.length;
    });
  });

  const byMachine = new Map();
  days.forEach(({ machine, hours }) => {
    const total = Object.values(hours).reduce((a, b) => a + b, 0);
    const factor = total > 24 ? 24 / total : 1;
    const sum = byMachine.get(machine) || {};
    Object.entries(hours).forEach(([k, v]) => { sum[k] = (sum[k] || 0) + v * factor; });
    byMachine.set(machine, sum);
  });

  const rows = data.machineUtilization.map((r) => {
    const sum = byMachine.get(r.machine) || {};
    const row = { ...r, production: sum.production || 0 };
    data.statusColumns.forEach((c) => { row[c.key] = sum[c.key] || 0; });
    row.totalHours = row.production + data.statusColumns.reduce((a, c) => a + row[c.key], 0);
    row.utilizationPct = row.totalHours > 0 ? Number(((row.production / row.totalHours) * 100).toFixed(1)) : 0;
    return row;
  }).sort((a, b) => b.totalHours - a.totalHours);

  const utilization = rows.slice(0, 10).map((m) => ({
    machine: m.machine, production: m.production, idle: m.st_IDLE || 0, breakdown: m.st_BREAKDOWN || 0,
  }));

  return { ...data, machineUtilization: rows, perso: { ...data.perso, utilization } };
}

export default function LiveProductionPortal() {
  const outlet = useOutletContext();
  const selectedYear = outlet?.selectedYear || "all";
  const setDataYears = outlet?.setDataYears;
  const yearOf = (d) => (dateOnly(d) || "").slice(0, 4);
  const [tabs, setTabs] = useState(["overview"]); // sections currently ticked — only these are shown
  const [search, setSearch] = useState("");
  const [drawerWO, setDrawerWO] = useState(null);
  const [trackerWO, setTrackerWO] = useState(null);
  const [selectedCustomers, setSelectedCustomers] = useState([]);
  const [selectedJobs, setSelectedJobs] = useState([]);
  const [selectedMachines, setSelectedMachines] = useState([]);
  const [selectedLocations, setSelectedLocations] = useState([]); // "User Locations" — production rows: userLocations
  const [selectedOrderLocations, setSelectedOrderLocations] = useState([]); // "Location" — customer orders: location.locationName
  const [weekOnly, setWeekOnly] = useState(true);
  const [dateFrom, setDateFrom] = useState(() => lastWeekRange().from);
  const [dateTo, setDateTo] = useState(() => lastWeekRange().to);
  const [drillSpec, setDrillSpec] = useState(null);
  const [activeTab, setActiveTab] = useState("overview"); // the one page currently shown
  const [openFilter, setOpenFilter] = useState(null); // "orderLocations" | "locations" | "customers" | "jobs" | "machines" | "sections" | null — only one open at a time

  const [realRows, setRealRows] = useState([]);
  const [reelRows, setReelRows] = useState([]);
  const [customerOrders, setCustomerOrders] = useState([]);
  const [masterStatuses, setMasterStatuses] = useState([]);
  const [itemStages, setItemStages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastSyncTime, setLastSyncTime] = useState(new Date());

  const fetchAll = async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("token");
      const headers = { Authorization: `Bearer ${token}` };
      const [realList, reelRes, ordersRes, statusRes, stagesRes] = await Promise.all([
        fetchRealRows(dateFrom, dateTo, headers),
        axios.get(`${BASE_URL}/api/production`, { headers }),
        axios.get(`${BASE_URL}/api/customer-orders`, { headers }).catch(() => ({ data: [] })),
        axios.get(`${BASE_URL}/api/master/machine-status`, { headers }).catch(() => ({ data: [] })),
        axios.get(`${BASE_URL}/api/master/item-stages`, { headers }).catch(() => ({ data: [] })),
      ]);
      setRealRows(excludeZeroProductionWorkOrders(realList));
      setReelRows(Array.isArray(reelRes.data) ? reelRes.data : []);
      setCustomerOrders(Array.isArray(ordersRes.data) ? ordersRes.data : []);
      setMasterStatuses(Array.isArray(statusRes.data) ? statusRes.data : []);
      setItemStages(Array.isArray(stagesRes.data) ? stagesRes.data : []);
      setLastSyncTime(new Date());
    } catch (err) {
      console.error("Error loading portal data:", err);
      setError(err?.response?.status === 401
        ? "Session expired. Sign in again to load production data."
        : "Could not load production data. Check the API connection and retry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // refetch production rows when the date range changes (no full-page loader)
  const firstRun = useRef(true);
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    const ctrl = new AbortController();
    setProgress(0);
    setRefreshing(true); // show loader immediately, not after the debounce
    const t = setTimeout(async () => {
      try {
        const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
        const rows = await fetchRealRows(dateFrom, dateTo, headers, ctrl.signal, (p) => {
          if (!ctrl.signal.aborted) setProgress(p);
        });
        if (!ctrl.signal.aborted) setRealRows(excludeZeroProductionWorkOrders(rows));
      } catch (err) {
        if (!axios.isCancel(err) && err?.code !== "ERR_CANCELED") console.error("Error refreshing production rows:", err);
      } finally {
        if (!ctrl.signal.aborted) setRefreshing(false);
      }
    }, 150);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [dateFrom, dateTo]);

  // Send the years found in the data up to the layout so the Year filter lists them
  useEffect(() => {
    if (!setDataYears) return;
    const years = new Set();
    realRows.forEach((r) => {
      const y = (dateOnly(r.productionDate) || "").slice(0, 4);
      if (y) years.add(y);
    });
    customerOrders.forEach((o) => {
      const y = (dateOnly(o.poDate) || "").slice(0, 4);
      if (y) years.add(y);
    });
    setDataYears(Array.from(years));
  }, [realRows, customerOrders]);

  // Options for the global Customer / Job filters, drawn from the full unfiltered dataset.
  const customerOptions = useMemo(() => {
    const set = new Set();
    realRows.forEach((r) => { if (r.customerName) set.add(r.customerName); });
    reelRows.forEach((r) => { if (r.customerName) set.add(r.customerName); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [realRows, reelRows]);

  const jobOptions = useMemo(() => {
    const set = new Set();
    realRows.forEach((r) => { if (r.jobDescription) set.add(r.jobDescription); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [realRows]);

  // Machine names, drawn from the same machiness[].machineId.machineName shape
  // used throughout the rest of this file.
  const machineOptions = useMemo(() => {
    const set = new Set();
    realRows.forEach((r) => {
      (r.machiness || []).forEach((p) => { if (p.machineId?.machineName) set.add(p.machineId.machineName); });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [realRows]);

  // User locations — same `userLocations` field as the Production Entry page's
  // location filter (item.userLocations).
  const locationOptions = useMemo(() => {
    const set = new Set();
    realRows.forEach((r) => { (r.userLocations || []).forEach((loc) => { if (loc) set.add(loc); }); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [realRows]);

  // Location — customer-order location (order.location.locationName), the same
  // field shown as "Location" in the customer-orders drill-down.
  const orderLocationOptions = useMemo(() => {
    const set = new Set();
    customerOrders.forEach((o) => { const name = o.location?.locationName; if (name) set.add(name); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [customerOrders]);

  // Global WO# / Customer / Job filter — applied to the raw source rows so every
  // tab (Overview, Utilization, Production & Waste, Ledger, Job Completion,
  // Customers, Reel Register, Production Entry Activity, Stage Tracker) sees the
  // same filtered dataset, not just the Work Order Ledger tab.
  const filteredRealRows = useMemo(() => {
    const q = normWO(search).toLowerCase();
    const fromDate = dateFrom ? new Date(dateFrom) : null;
    const toDate = dateTo ? new Date(dateTo) : null;
    return realRows.filter((row) => {
      if (selectedYear !== "all" && yearOf(row.productionDate) !== selectedYear) return false;
      if (selectedCustomers.length && !selectedCustomers.includes(row.customerName || "")) return false;
      if (selectedJobs.length && !selectedJobs.includes(row.jobDescription || "")) return false;

      if (selectedMachines.length) {
        const rowMachines = (row.machiness || []).map((p) => p.machineId?.machineName).filter(Boolean);
        if (!rowMachines.some((m) => selectedMachines.includes(m))) return false;
      }

      if (selectedLocations.length) {
        const rowLocations = row.userLocations || [];
        if (!rowLocations.some((l) => selectedLocations.includes(l))) return false;
      }

      if (dateFrom || dateTo) {
        const dStr = dateOnly(row.productionDate);
        if (!dStr) return false;
        if (dateFrom && dStr < dateFrom) return false;
        if (dateTo && dStr > dateTo) return false;
      }

      if (q) {
        const wo = String(row.workOrder || "").toLowerCase();
        const cust = String(row.customerName || "").toLowerCase();
        const job = String(row.jobDescription || "").toLowerCase();
        if (!wo.includes(q) && !cust.includes(q) && !job.includes(q)) return false;
      }
      return true;
    });
  }, [realRows, selectedYear, search, selectedCustomers, selectedJobs, selectedMachines, selectedLocations, dateFrom, dateTo]);

  // Reel Register rows have no job field, so a job filter narrows them via the
  // set of work orders that already passed the job filter on the production log.
  const matchingWOSet = useMemo(
    () => new Set(filteredRealRows.map((r) => String(r.workOrder || "").trim()).filter(Boolean)),
    [filteredRealRows]
  );

  // Reel rows carry no machine/location/date fields of their own, so those
  // filters narrow reel rows the same way the job filter already does: via
  // the set of work orders that passed those filters on the production log.
  const hasWOGatingFilters =
    selectedYear !== "all" || selectedJobs.length > 0 || selectedMachines.length > 0 || selectedLocations.length > 0 || Boolean(dateFrom) || Boolean(dateTo);

  const filteredReelRows = useMemo(() => {
    const q = normWO(search).toLowerCase();
    return reelRows.filter((row) => {
      if (selectedCustomers.length && !selectedCustomers.includes(row.customerName || "")) return false;
      const wo = String(row.efiWoNumber || "").trim();
      if (q) {
        const woLower = wo.toLowerCase();
        const cust = String(row.customerName || "").toLowerCase();
        if (!woLower.includes(q) && !cust.includes(q)) return false;
      }
      if (hasWOGatingFilters && (!wo || !matchingWOSet.has(wo))) return false;
      return true;
    });
  }, [reelRows, search, selectedCustomers, hasWOGatingFilters, matchingWOSet]);

  const filteredCustomerOrders = useMemo(() => {
    const q = normWO(search).toLowerCase();
    return customerOrders.filter((o) => {
      if (selectedYear !== "all" && yearOf(o.poDate) !== selectedYear) return false;
      if (selectedCustomers.length && !selectedCustomers.includes(o.customerName || "")) return false;
      if (selectedOrderLocations.length && !selectedOrderLocations.includes(o.location?.locationName || "")) return false;
      if (dateFrom || dateTo) {
        const d = dateOnly(o.poDate);
        if (!d) return false;
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
      }
      if (q) {
        const hay = [o.purchaseOrderNo, o.ticketNo, o.customerName, o.productCode].map((v) => String(v || "").toLowerCase()).join(" ");
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customerOrders, selectedYear, search, selectedCustomers, selectedOrderLocations, dateFrom, dateTo]);

  const bookingFilters = useMemo(
    () => ({ search, selectedYear, selectedCustomers, selectedJobs, selectedMachines, selectedLocations, selectedOrderLocations, dateFrom, dateTo }),
    [search, selectedYear, selectedCustomers, selectedJobs, selectedMachines, selectedLocations, selectedOrderLocations, dateFrom, dateTo]
  );

  const hasActiveFilters =
    Boolean(search) || selectedCustomers.length > 0 || selectedJobs.length > 0 ||
    selectedMachines.length > 0 || selectedLocations.length > 0 || selectedOrderLocations.length > 0 ||
    (!weekOnly && (Boolean(dateFrom) || Boolean(dateTo)));

  const toggleWeek = (on) => {
    setWeekOnly(on);
    if (on) {
      const w = lastWeekRange();
      setDateFrom(w.from);
      setDateTo(w.to);
    } else {
      setDateFrom("");
      setDateTo("");
    }
  };

  const resetFilters = () => {
    setWeekOnly(false);
    setSearch("");
    setSelectedCustomers([]);
    setSelectedJobs([]);
    setSelectedMachines([]);
    setSelectedLocations([]);
    setSelectedOrderLocations([]);
    setDateFrom("");
    setDateTo("");
  };

  // useDeferredValue lets React keep the previous (stale) dashboard data on
  // screen — and keep checkbox clicks feeling instant — while it computes the
  // new one in a lower-priority pass, instead of blocking the click's own
  // render with the full recompute synchronously.
  const deferredRealRows = useDeferredValue(filteredRealRows);
  const deferredReelRows = useDeferredValue(filteredReelRows);
  const isUpdatingSummary = filteredRealRows !== deferredRealRows || filteredReelRows !== deferredReelRows;
  const data = useMemo(() => {
    const base = buildDashboardData(deferredRealRows.filter((r) => !isOffDayRow(r)), deferredReelRows, masterStatuses, itemStages);
    return withDailyCap(withOffDayUtilization(base, deferredRealRows.filter(isOffDayRow)), deferredRealRows);
  }, [deferredRealRows, deferredReelRows, masterStatuses, itemStages]);

  const openWO = (wo) => setDrawerWO(wo);
  const trackWO = (wo) => {
    setTrackerWO(wo);
    setDrawerWO(null);
    setTabs((prev) => (prev.includes("tracker") ? prev : [...prev, "tracker"]));
    setActiveTab("tracker");
  };


  // The WO#/customer/job box filters every tab live as you type — it no longer
  // forces a jump to the Stage Tracker tab, since that would hide the filtered
  // view on whichever tab you're actually on. Use "Track sequence" (Ledger,
  // Reel Register, or the WO drawer) to open a specific work order's sequence.
  const onSearchChange = (value) => {
    setSearch(value);
  };

  const changeSections = (labels) => {
    let ids = TABS.filter((t) => labels.includes(t.label)).map((t) => t.id);
    if (!ids.length) ids = ["overview"]; // always keep at least Overview KPIs
    const added = ids.find((id) => !tabs.includes(id));
    setTabs(ids);
    setActiveTab(added || (ids.includes(activeTab) ? activeTab : ids[0]));
  };

  const handleGlobalSearch = (e) => {
    e.preventDefault();
  };

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, background: "#f8fafc" }}>
        <style>{`@keyframes lpxSpin { to { transform: rotate(360deg); } }`}</style>
        <div style={{ width: 40, height: 40, borderRadius: "50%", border: "4px solid #e2e8f0", borderTopColor: "#0284c7", animation: "lpxSpin 0.8s linear infinite" }} />
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "#64748b" }}>Loading production data…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="portal-universe" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        <GlobalStyles />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center", maxWidth: 380 }}>
          <div style={{ background: "#fee2e2", color: "#dc2626", padding: 16, borderRadius: "50%" }}>
            <AlertTriangle size={32} />
          </div>
          <h3 style={{ fontSize: 17, fontWeight: 900, color: COLORS.ink, margin: 0 }}>Failed to Load Shop Floor Data</h3>
          <p style={{ color: COLORS.slate, fontSize: 13, margin: 0 }}>{error}</p>
          <button onClick={fetchAll} className="btn-3d btn-3d-primary">Retry Connection</button>
        </div>
      </div>
    );
  }

  return (
    <DrillContext.Provider value={setDrillSpec}>
    <div className="portal-universe">
      <GlobalStyles />

      {(refreshing || isUpdatingSummary) && (
        <div className="summary-loading-overlay" role="status" aria-live="polite">
          <style>{`
            .summary-loading-overlay{position:fixed;inset:0;z-index:12000;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.62);backdrop-filter:blur(2px)}
            .summary-loading-box{width:min(90vw,340px);display:flex;flex-direction:column;gap:12px;padding:20px 24px;border-radius:12px;background:#fff;border:1px solid rgba(20,111,156,.3);box-shadow:0 16px 36px rgba(14,86,122,.18)}
            .summary-loading-text{font-size:13px;font-weight:700;color:#06324d}
            .summary-loading-bar{height:9px;border-radius:999px;background:#d9f2fc;overflow:hidden}
            .summary-loading-head{display:flex;justify-content:space-between;align-items:center;gap:10px}
            .summary-loading-pct{font-size:15px;font-weight:900;color:#0369a1}
            .summary-loading-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#0877ad,#16a4dc);transition:width .25s ease}
            .summary-loading-fill.indeterminate{width:38%;animation:summaryLoad 1.1s ease-in-out infinite alternate}
            @keyframes summaryLoad{from{transform:translateX(-8%)}to{transform:translateX(175%)}}
          `}</style>
          <div className="summary-loading-box">
            <div className="summary-loading-head">
              <span className="summary-loading-text">
                {refreshing ? "Loading production data…" : "Updating overall summary…"}
              </span>
              {refreshing && <span className="summary-loading-pct">{progress}%</span>}
            </div>
            <div className="summary-loading-bar">
              <div
                className={`summary-loading-fill ${refreshing ? "" : "indeterminate"}`}
                style={refreshing ? { width: `${progress}%` } : undefined}
              />
            </div>
          </div>
        </div>
      )}

      <header className="portal-header-3d">
        <div className="header-top-row">
       

          <div className="controls-group no-print">
            {hasActiveFilters && (
              <button type="button" onClick={resetFilters} className="btn-3d btn-3d-secondary btn-3d-sm">
                <X size={13} /> Clear filters
              </button>
            )}
            {/* <button type="button" onClick={fetchAll} title={`Last synced: ${lastSyncTime.toLocaleTimeString()}`} className="btn-3d btn-3d-primary">
              <RefreshCw size={14} /> Refresh
            </button> */}
          </div>
        </div>

              <div className="filters-row no-print">
          {/* Location + User Locations — first two filters in the row */}
          <div className="filter-field">
            <span className="filter-label">Location</span>
            <MultiSelectDropdown
              label="Location" options={orderLocationOptions} selected={selectedOrderLocations} onChange={setSelectedOrderLocations}
              isOpen={openFilter === "orderLocations"} onToggle={(o) => setOpenFilter(o ? "orderLocations" : null)}
            />
          </div>
          <div className="filter-field">
            <span className="filter-label"> User Locations</span>
            <MultiSelectDropdown
              label="User Locations" options={locationOptions} selected={selectedLocations} onChange={setSelectedLocations}
              isOpen={openFilter === "locations"} onToggle={(o) => setOpenFilter(o ? "locations" : null)}
            />
          </div>
          <div className="filter-field">
            <label className="filter-label" htmlFor="portal-quick-search">Search WO</label>
            <form onSubmit={handleGlobalSearch} className="search-container">
              <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#020408" }} />
              <input id="portal-quick-search" name="portalQuickSearch" autoComplete="off" value={search} onChange={(e) => onSearchChange(e.target.value)} type="text" placeholder="Search WO#" />
            </form>
          </div>
          <div className="filter-field">
            <span className="filter-label">Customers</span>
            <MultiSelectDropdown
              label="Customers" options={customerOptions} selected={selectedCustomers} onChange={setSelectedCustomers}
              isOpen={openFilter === "customers"} onToggle={(o) => setOpenFilter(o ? "customers" : null)}
            />
          </div>
          <div className="filter-field">
            <span className="filter-label">Jobs</span>
            <MultiSelectDropdown
              label="Jobs" options={jobOptions} selected={selectedJobs} onChange={setSelectedJobs}
              isOpen={openFilter === "jobs"} onToggle={(o) => setOpenFilter(o ? "jobs" : null)}
            />
          </div>
          <div className="filter-field">
            <span className="filter-label">Machines</span>
            <MultiSelectDropdown
              label="Machines" options={machineOptions} selected={selectedMachines} onChange={setSelectedMachines}
              isOpen={openFilter === "machines"} onToggle={(o) => setOpenFilter(o ? "machines" : null)}
            />
          </div>
    

          <div className="date-range-group">
            <div className="filter-field">
              <label className="filter-label" htmlFor="portal-date-from">From Date{refreshing ? " …" : ""}</label>
              <input id="portal-date-from" name="portalDateFrom" type="date" value={dateFrom} onChange={(e) => { setWeekOnly(false); setDateFrom(e.target.value); }} className="select-3d" title="From date" />
            </div>
            {/* <span className="date-sep" style={{ color: COLORS.slate, fontWeight: 700, fontSize: 12 }}>to</span> */}
            <div className="filter-field">
              <label className="filter-label" htmlFor="portal-date-to">To Date</label>
              <input id="portal-date-to" name="portalDateTo" type="date" value={dateTo} onChange={(e) => { setWeekOnly(false); setDateTo(e.target.value); }} className="select-3d" title="To date" />
            </div>
                  <div className="filter-field">
            <span className="filter-label">Sections</span>
            <MultiSelectDropdown
              label="Sections" options={TABS.map((t) => t.label)} width={210} emptyText="None selected"
              selected={TABS.filter((t) => tabs.includes(t.id)).map((t) => t.label)}
              onChange={changeSections}
              isOpen={openFilter === "sections"} onToggle={(o) => setOpenFilter(o ? "sections" : null)}
            />
          </div>
          {tabs.some((id) => id !== "overview") &&
            TABS.filter((t) => tabs.includes(t.id)).map((t) => (
              <div key={t.id} className="filter-field no-print">
                <span className="filter-label">&nbsp;</span>
                <button
                  type="button"
                  className={`tab-btn-3d ${activeTab === t.id ? "active" : "inactive"}`}
                  style={{ height: 32, width: "100%", justifyContent: "flex-start", boxSizing: "border-box" }}
                  onClick={() => setActiveTab(t.id)}
                >
                  <t.icon size={12} /> {t.label}
                </button>
              </div>
            ))}
          </div>
        </div>


      </header>

      <main>
        <KpiBanner data={data} />
        {tabs.length === 0 && (
          <Panel><p style={{ fontSize: 13, color: COLORS.slate, margin: 0 }}>Select one or more sections from the Sections dropdown to show them.</p></Panel>
        )}
        {activeTab === "overview" && <OverviewTab data={data} />}
        {activeTab === "reel" && <ReelTab data={data} openWO={openWO} />}
        {activeTab === "tracker" && <StageTrackerTab data={data} wo={trackerWO} setWo={setTrackerWO} openWO={openWO} />}
        {activeTab === "utilization" && <UtilizationTab data={data} realRows={deferredRealRows} dateFrom={dateFrom} dateTo={dateTo} />}
        {activeTab === "prodwaste" && <ProdWasteTab data={data} />}
        {activeTab === "ledger" && <LedgerTab data={data} search={search} openWO={openWO} trackWO={trackWO} customerOrders={filteredCustomerOrders} realRows={deferredRealRows} />}
        {activeTab === "jobperf" && <JobCompletionTab data={data} openWO={openWO} />}
        {activeTab === "customers" && <CustomersTab data={data} />}
        {activeTab === "perso" && <PersoTab data={data} />}
        {activeTab === "booking" && <BookingTab filters={bookingFilters} />}
      </main>
      {drawerWO && <StageDrawer wo={drawerWO} data={data} onClose={() => setDrawerWO(null)} onTrack={trackWO} />}
      {drillSpec && <DrillModal spec={drillSpec} data={data} realRows={deferredRealRows} reelRows={deferredReelRows} onClose={() => setDrillSpec(null)} />}
    </div>
    </DrillContext.Provider>
  );
}

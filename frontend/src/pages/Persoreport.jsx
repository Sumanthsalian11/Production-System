import { useEffect, useMemo, useState, Fragment } from "react";
import axios from "axios";
import { jwtDecode } from "jwt-decode";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import BASE_URL from "../config/api";

const CSS = `
  /* ---------- Reel Report style (clean white cards, soft teal filter bar, deep teal headers) ---------- */
  .rpt-root {
    --ink: #000000; --muted: #334155; --hint: #94a3b8;
    --accent: #0b3a45; --teal-mid: #0f5560; --line: #e2e8f0; --line-strong: #d1d5db;
    --mono: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
    --sans: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
    position: relative;
    min-height: 100vh;
    padding: 16px 20px 50px;
    font-family: var(--sans); font-size: 14px; color: var(--ink);
    background: transparent;
  }
  .rpt-root * { box-sizing: border-box; margin: 0; padding: 0; font-family: inherit; }

  /* ---------- Header (unused in markup, kept for parity) ---------- */
  .rpt-header {
    display: flex; justify-content: space-between; align-items: center;
    flex-wrap: wrap; gap: 12px;
    padding: 12px 22px; margin: 0 auto 16px; max-width: 100%;
    border-radius: 10px;
    background: #ffffff;
    border: 1px solid #d1d5db;
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.14), 0 8px 16px -6px rgba(0, 0, 0, 0.08);
  }
  .rpt-brand { display: flex; align-items: center; gap: 14px; }
  .rpt-emblem {
    width: 48px; height: 48px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    color: #0f5560;
    background: #e3f1f4;
    border: 1px solid #bdd9df;
  }
  .rpt-header-title { font-size: 28px; font-weight: 800; letter-spacing: 0; color: #0b3a45; }
  .rpt-header-sub { color: var(--muted); font-size: 12px; font-weight: 600; margin-top: 2px; }
  .rpt-user-box {
    display: flex; align-items: center; gap: 9px;
    padding: 7px 16px; border-radius: 8px; min-width: 160px;
    background: #ffffff;
    border: 1px solid #d1d5db; color: var(--muted); font-size: 12px; font-weight: 700;
  }
  .rpt-user-dot { width: 9px; height: 9px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px rgba(16, 185, 129, 0.6); flex-shrink: 0; }
  .rpt-user-box strong { display: block; font-size: 14px; font-weight: 800; color: #0b3a45; }

  .rpt-body { max-width: 100%; margin: 0; padding: 0; }

  /* ---------- Filters ---------- */
  .rpt-filter-card {
    background: #f0f7f9;
    border: 1px solid #b8d4db;
    border-top: 3px solid #0f5560;
    border-radius: 10px; padding: 16px; margin-bottom: 24px;
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.14), 0 8px 16px -6px rgba(0, 0, 0, 0.08);
    transition: box-shadow 0.25s ease;
  }
  .rpt-filter-card:hover {
    box-shadow: 0 22px 42px -4px rgba(0, 0, 0, 0.18), 0 12px 20px -6px rgba(0, 0, 0, 0.12);
  }
  .rpt-filter-title, .rpt-section-label {
    display: block;
    font-size: 16px; font-weight: 800; color: #000000;
    padding: 6px 0; margin-bottom: 8px;
    background: none; border: 0; border-radius: 0; box-shadow: none;
    text-transform: none; letter-spacing: 0;
  }
  .rpt-filter-title::before, .rpt-section-label::before {
    display: none;
  }
  .rpt-filter-grid { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: flex-end; }
  .rpt-filter-field { display: flex; flex-direction: column; gap: 5px; min-width: 160px; flex: 1; }
  .rpt-filter-label { font-size: 11px; font-weight: 800; color: #000000; text-transform: uppercase; letter-spacing: 0.04em; }
  .rpt-filter-input, .rpt-filter-select {
    min-height: 40px; height: 40px; border: 1.5px solid #000000; border-radius: 6px;
    background: #ffffff; color: #000000; padding: 0 12px;
    font-size: 13px; font-weight: 700; outline: none; font-family: var(--sans);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .rpt-filter-input:hover, .rpt-filter-select:hover { border-color: #0f5560; }
  .rpt-filter-input:focus, .rpt-filter-select:focus {
    border-color: #0f5560; box-shadow: 0 0 0 3px rgba(15, 85, 96, 0.25);
  }
  .rpt-btn {
    height: 40px; border-radius: 6px; padding: 0 18px;
    font-size: 12px; font-weight: 800; cursor: pointer; color: #ffffff;
    font-family: var(--sans); letter-spacing: 0.02em;
    border: 1px solid transparent;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
    transition: all 0.15s ease;
  }
  .rpt-btn:active { transform: translateY(1px); }
  .rpt-btn:disabled { opacity: 0.6; cursor: not-allowed; }
  .rpt-btn-clear  { background: #475569; border-color: #334155; }
  .rpt-btn-clear:hover { background: #334155; border-color: #1e293b; }
  .rpt-btn-export { background: #10b981; border-color: #059669; }
  .rpt-btn-export:hover { background: #059669; border-color: #047857; }
  .rpt-btn-print  { background: #0f5560; border-color: #0b3a45; }
  .rpt-btn-print:hover { background: #0b3a45; border-color: #082b35; }
  .rpt-btn-zip    { background: #0f5560; border-color: #0b3a45; }
  .rpt-btn-zip:hover { background: #0b3a45; border-color: #082b35; }

  /* ---------- Meta bar ---------- */
  .rpt-meta-bar {
    background: #ffffff;
    border: 1px solid #d1d5db;
    border-top: 3px solid #0f5560;
    border-radius: 10px;
    padding: 12px 18px; margin-bottom: 24px;
    display: flex; flex-wrap: wrap; gap: 8px 26px;
    font-size: 13px; font-weight: 700; color: var(--muted);
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.14), 0 8px 16px -6px rgba(0, 0, 0, 0.08);
  }
  .rpt-meta-item span { color: #0b3a45; font-weight: 900; font-family: var(--mono); }

  /* ---------- Tables ---------- */
  .rpt-table-wrap {
    overflow-x: auto; border-radius: 10px;
    border: 1px solid #d1d5db;
    margin-bottom: 24px;
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.14), 0 8px 16px -6px rgba(0, 0, 0, 0.08);
    max-height: 400px;
    background: #ffffff;
    transition: box-shadow 0.25s ease;
  }
  .rpt-table-wrap:hover {
    box-shadow: 0 22px 42px -4px rgba(0, 0, 0, 0.18), 0 12px 20px -6px rgba(0, 0, 0, 0.12);
  }
  .rpt-table {
    width: 100%; border-collapse: separate; border-spacing: 0; white-space: nowrap;
    font-size: 12.5px; background: #fff; color: #000000;
  }
  .rpt-table th {
    background: #0f5560; color: #ffffff;
    padding: 11px 12px; text-align: center; font-size: 11px; font-weight: 700;
    text-transform: uppercase; letter-spacing: 0.05em;
    border: 0; border-bottom: 2px solid #0b3a45; border-right: 1px solid rgba(255, 255, 255, 0.18);
    vertical-align: middle;
  }
  .rpt-table th:last-child { border-right: none; }
  .rpt-table td {
    padding: 9px 12px; border: 0; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #f1f5f9;
    vertical-align: middle; text-align: center; color: #000000; font-weight: 600; background: #fff;
  }
  .rpt-table td:last-child { border-right: none; }
  .rpt-table tbody tr:nth-child(even) td { background: #fafbfc; }
  .rpt-table tbody tr:hover td { background: #f1f5f9; }
  .rpt-table td.left { text-align: left; }
  .rpt-table td.mono { font-family: var(--mono); font-size: 12.5px; }
  .rpt-table tfoot td {
    background: #eef7f9; color: #0b3a45; font-weight: 800;
    font-family: var(--mono); font-size: 12.5px;
    border-top: 2px solid #0f5560; border-bottom: 2px solid #0f5560;
    border-right: 1px solid #cbd5e1;
  }
  .rpt-thead-group { background: #0b3a45 !important; font-size: 11px !important; letter-spacing: 0.05em !important; border-bottom: 1px solid rgba(255, 255, 255, 0.22) !important; }
  .rpt-con-machine { font-weight: 800; color: var(--ink); text-align: left; font-size: 12.5px; }
  .rpt-con-num { font-family: var(--mono); font-size: 12.5px; text-align: right; }
  .rpt-con-time { font-family: var(--mono); font-size: 12.5px; }
  .rpt-con-total { font-family: var(--mono); font-weight: 800; color: var(--accent); }

  .rpt-empty {
    padding: 36px; text-align: center; color: #475569;
    font-weight: 700; font-size: 14px; background: #fff;
  }
  .rpt-muted { color: var(--hint); }

  /* ---------- PAGE ANIMATIONS ---------- */
  @keyframes rptFadeUp {
    from { opacity: 0; transform: translateY(18px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes rptRowIn {
    from { opacity: 0; transform: translateY(8px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes rptMetaPop {
    from { opacity: 0; transform: translateY(14px) scale(0.97); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }

  /* Filter card, then meta bar slide in */
  .rpt-filter-card {
    animation: rptFadeUp 0.55s cubic-bezier(0.22, 0.8, 0.3, 1) backwards;
  }
  .rpt-meta-bar {
    animation: rptMetaPop 0.5s cubic-bezier(0.22, 0.8, 0.3, 1) 0.15s backwards;
  }

  /* Section labels and table cards slide up one after the other */
  .rpt-section-label {
    animation: rptFadeUp 0.5s cubic-bezier(0.22, 0.8, 0.3, 1) 0.25s backwards;
  }
  .rpt-table-wrap {
    animation: rptFadeUp 0.55s cubic-bezier(0.22, 0.8, 0.3, 1) 0.3s backwards;
  }
  .rpt-body > .rpt-section-label:nth-of-type(2),
  .rpt-body > .rpt-section-label:nth-of-type(2) + .rpt-table-wrap {
    animation-delay: 0.4s;
  }
  .rpt-body > .rpt-section-label:nth-of-type(3),
  .rpt-body > .rpt-section-label:nth-of-type(3) + .rpt-table-wrap {
    animation-delay: 0.5s;
  }

  /* Table rows fade in with a short stagger (body rows only, totals stay put) */
  .rpt-table tbody tr {
    animation: rptRowIn 0.4s ease-out backwards;
  }
  .rpt-table tbody tr:nth-child(1)  { animation-delay: 0.35s; }
  .rpt-table tbody tr:nth-child(2)  { animation-delay: 0.39s; }
  .rpt-table tbody tr:nth-child(3)  { animation-delay: 0.43s; }
  .rpt-table tbody tr:nth-child(4)  { animation-delay: 0.47s; }
  .rpt-table tbody tr:nth-child(5)  { animation-delay: 0.51s; }
  .rpt-table tbody tr:nth-child(6)  { animation-delay: 0.55s; }
  .rpt-table tbody tr:nth-child(7)  { animation-delay: 0.59s; }
  .rpt-table tbody tr:nth-child(8)  { animation-delay: 0.63s; }
  .rpt-table tbody tr:nth-child(9)  { animation-delay: 0.67s; }
  .rpt-table tbody tr:nth-child(10) { animation-delay: 0.71s; }
  .rpt-table tbody tr:nth-child(n+11) { animation-delay: 0.75s; }

  /* ---------- PAGE LOADER ---------- */
  .rpt-root .rpt-loader-overlay {
    position: absolute; inset: 0; z-index: 50;
    display: flex; justify-content: center; align-items: flex-start;
    background: rgba(255, 255, 255, 0.8);
    backdrop-filter: blur(2px);
    animation: rptLoaderIn 0.25s ease-out 0.4s backwards;
  }
  .rpt-root .rpt-loader-box {
    position: sticky; top: 35vh; height: fit-content;
    display: flex; flex-direction: column; align-items: center; gap: 12px;
    padding: 26px 38px; border-radius: 10px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.18);
  }
  .rpt-root .rpt-spinner {
    width: 46px; height: 46px; border-radius: 50%;
    border: 5px solid #e3f1f4;
    border-top-color: #0f5560;
    animation: rptSpin 0.8s linear infinite;
  }
  .rpt-root .rpt-loader-text { font-size: 13px; font-weight: 800; color: #0b3a45; }
  @keyframes rptSpin { to { transform: rotate(360deg); } }
  @keyframes rptLoaderIn { from { opacity: 0; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .rpt-root .rpt-spinner { animation-duration: 2s !important; }
  }
  @media print { .rpt-loader-overlay { display: none !important; } }

  /* Respect users who prefer no motion, and keep print clean */
  @media (prefers-reduced-motion: reduce) {
    .rpt-filter-card,
    .rpt-meta-bar,
    .rpt-section-label,
    .rpt-table-wrap,
    .rpt-table tbody tr {
      animation: none !important;
    }
  }
  @media print {
    .rpt-filter-card,
    .rpt-meta-bar,
    .rpt-section-label,
    .rpt-table-wrap,
    .rpt-table tbody tr {
      animation: none !important;
    }
  }

  @media (max-width: 768px) {
    .rpt-root { padding: 10px; }
    .rpt-header { border-radius: 10px; }
    .rpt-filter-title, .rpt-section-label { font-size: 16px; }
  }
  @media print {
    .rpt-filter-card, .rpt-btn { display: none !important; }
    .rpt-root { background: #fff; padding: 0; border: 0; }
    .rpt-body { padding: 0; }
  }
`;

// ---- dynamic machine-hours status helpers ----
const normStatus = (s) => String(s || "").trim().toLowerCase();
const isProductionStatus = (s) => ["production", "working"].includes(normStatus(s));
const statusColLabel = (label) =>
  /time$/i.test(label.trim()) ? label.trim() : `${label.trim()} Time`;
const sumVals = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);

const toMins = (hms) => {
  if (!hms) return 0;
  const parts = hms.split(":").map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0) + (parts[2] || 0) / 60;
};

const fromMins = (m) => {
  if (!m && m !== 0) return "0:00:00";
  const h = Math.floor(m / 60);
  const min = Math.floor(m % 60);
  const sec = Math.round((m * 60) % 60);
  return `${h}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

const elapsed = (from, to) => {
  if (!from || !to) return "0:00:00";
  const [fh, fm] = from.split(":").map(Number);
  const [th, tm] = to.split(":").map(Number);
  let mins = (th * 60 + tm) - (fh * 60 + fm);
  if (mins <= 0) mins += 24 * 60;
  return fromMins(mins);
};

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "—");
const rawDate = (d) => (d ? String(d).split("T")[0] : "");
const getId = (v) => v?._id || v || "";
const getMachineName = (r) => r.machineId?.machineName || r.machineName || "";
const getActivityName = (r) => r.activityId?.activityName || r.activityName || "";
const joinValues = (values) => [...new Set(values.filter(Boolean))].join(", ");
const addTime = (slot, r, dur) => {
  slot.from.push(r.fromTime || "");
  slot.to.push(r.toTime || "");
  slot.mins += toMins(dur);
};

const EMPTY = {
  count: 0, minDate: null, maxDate: null, consolidated: [], paperSizeTotals: [], detail: [],
  totals: { pages: 0, waste: 0, printMins: 0, allMins: 0, statusMins: {} },
};
const isoDay = (d) => d.toISOString().split("T")[0];
const defaultFilters = () => {
  const to = new Date(), from = new Date();
  from.setDate(from.getDate() - 6); // default: last 7 days
  return { dateFrom: isoDay(from), dateTo: isoDay(to), month: "", shift: "", machine: "", machineStatus: "", woNumber: "", location: "", customer: "" };
};
const toParams = (f) => ({
  dateFrom: f.dateFrom || undefined, dateTo: f.dateTo || undefined, month: f.month || undefined,
  shift: f.shift || undefined, machine: f.machine || undefined, machineStatus: f.machineStatus || undefined,
  workOrder: f.woNumber || undefined, location: f.location || undefined, customer: f.customer || undefined,
});

// turns one server job-group into the same row shape the table already uses
const shapeDetail = (g) => {
  const print = { from: [], to: [], mins: 0 }, stat = {}, reasons = [], remarks = [];
  g.items.forEach((it) => {
    if (it.re) reasons.push(it.re);
    if (it.rm) remarks.push(it.rm);
    if (it.c === "__none") return;
    const slot = it.c === "__p" ? print : (stat[it.c] ||= { from: [], to: [], mins: 0 });
    slot.from.push(it.f || ""); slot.to.push(it.t || ""); slot.mins += it.m || 0;
  });
  return {
    ...g,
    printFrom: joinValues(print.from), printTo: joinValues(print.to),
    printTotal: fromMins(print.mins), printMins: print.mins,
    statusCells: Object.fromEntries(Object.entries(stat).map(([k, v]) => [k,
      { from: joinValues(v.from), to: joinValues(v.to), mins: v.mins, total: fromMins(v.mins) }])),
    reason: joinValues(reasons), remarks: joinValues(remarks),
    dur: fromMins(print.mins + Object.values(stat).reduce((a, v) => a + v.mins, 0)),
  };
};

// ---- per-printer ZIP export helpers ----
const NO_PRINTER = "No Printer";
const printerKey = (v) => (v && String(v).trim()) || NO_PRINTER;
const safeFile = (s) => String(s).replace(/[\\/:*?"<>|]/g, "_").trim() || "Printer";

const buildPrinterWorkbook = ({ conRows, detRows, statusColumns }) => {
  const wb = XLSX.utils.book_new();

  // ── CONSOLIDATED (date-wise: one row per Date + Machine + Printer) ──
  const sizes = [...new Set(detRows.map((r) => r.paperSize).filter(Boolean))].sort();
  const dayMap = new Map();
  detRows.forEach((r) => {
    const dk = rawDate(r.productionDate);
    if (!dk) return;
    const key = `${dk}||${r.machineName || ""}||${r.printerName || ""}`;
    if (!dayMap.has(key)) {
      dayMap.set(key, { date: dk, machineName: r.machineName || "", printerName: r.printerName || "",
        counts: {}, printMins: 0, statusMins: {}, reasons: [], remarks: [] });
    }
    const row = dayMap.get(key);
    row.reasons.push(r.reason || "");
    row.remarks.push(r.remarks || "");
    if (r.paperSize) row.counts[r.paperSize] = (row.counts[r.paperSize] || 0) + (Number(r.totalPages) || 0);
    row.printMins += r.printMins || 0;
    Object.entries(r.statusCells || {}).forEach(([k, v]) => {
      row.statusMins[k] = (row.statusMins[k] || 0) + (v.mins || 0);
    });
  });
  const dayRows = [...dayMap.values()].sort((x, y) =>
    x.date.localeCompare(y.date) || x.machineName.localeCompare(y.machineName));

  const conGroup = [
    "", "", "", "",
    ...sizes.map((_, i) => (i === 0 ? "PRODUCTION COUNT" : "")),
    "PRINTING TIME", ...statusColumns.map((s) => s.label.toUpperCase()), "TOTAL TIMINGS",
    "", "",
  ];
  const conSub = [
    "#", "Date", "Machine Name", "Printer Name", ...sizes,
    "Printing Time", ...statusColumns.map((s) => s.label), "Total Time",
    "Reason", "Remarks",
  ];
  const conData = dayRows.map((r, i) => [
    i + 1, fmtDate(r.date), r.machineName, r.printerName,
    ...sizes.map((sz) => r.counts[sz] || 0),
    fromMins(r.printMins),
    ...statusColumns.map((s) => fromMins(r.statusMins[s.key] || 0)),
    fromMins(r.printMins + sumVals(r.statusMins)),
    joinValues(r.reasons), joinValues(r.remarks),
  ]);
  const cT = {
    counts: sizes.map((sz) => dayRows.reduce((a, r) => a + (r.counts[sz] || 0), 0)),
    print: dayRows.reduce((a, r) => a + r.printMins, 0),
    status: statusColumns.map((s) => dayRows.reduce((a, r) => a + (r.statusMins[s.key] || 0), 0)),
  };
  const conTotal = [
    "TOTAL", "", "", "", ...cT.counts,
    fromMins(cT.print), ...cT.status.map(fromMins),
    fromMins(cT.print + cT.status.reduce((a, b) => a + b, 0)),
    "", "",
  ];
  const conSheet = XLSX.utils.aoa_to_sheet([conGroup, conSub, ...conData, conTotal]);
  if (sizes.length > 1) conSheet["!merges"] = [{ s: { r: 0, c: 4 }, e: { r: 0, c: 4 + sizes.length - 1 } }];
  conSheet["!cols"] = [
    { wch: 4 }, { wch: 12 }, { wch: 22 }, { wch: 20 },
    ...sizes.map(() => ({ wch: 12 })),
    { wch: 14 }, ...statusColumns.map(() => ({ wch: 16 })), { wch: 14 },
    { wch: 28 }, { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, conSheet, "CONSOLIDATED");

  // ── DETAIL ──
  const detGroup = [
    "", "", "", "", "", "", "", "", "", "", "",
    "PRINTING TIME", "", "",
    ...statusColumns.flatMap((s) => [s.label.toUpperCase(), "", ""]),
    "", "", "", "",
  ];
  const detSub = [
    "#", "Date", "WO No.", "Shift", "Machine", "Printer", "Customer",
    "Item", "Page Size", "Total Pages", "Wastage",
    "From", "To", "Total",
    ...statusColumns.flatMap(() => ["From", "To", "Total"]),
    "Reason", "Remarks", "GT", "Operator",
  ];
  const detData = detRows.flatMap((r, i) => {
    const night = normStatus(r.shift) === "night";
    const tkey = (t) => {
      const [h, m] = String(t || "0:0").split(":").map(Number);
      const v = (h || 0) * 60 + (m || 0);
      return night && v < 12 * 60 ? v + 1440 : v; // after-midnight sorts last on Night shift
    };
    const items = (r.items || []).slice().sort((a, b) => tkey(a.f) - tkey(b.f));

    const head = [
      i + 1, fmtDate(r.productionDate), r.woNumber || "", r.shift || "",
      r.machineName || "", r.printerName || "", r.customerName || "",
      r.materialType || "", r.paperSize || "",
    ];

    // no entries from server: keep the original single row
    if (!items.length) {
      return [[
        ...head, Number(r.totalPages) || 0, Number(r.wastageSheets) || 0,
        r.printFrom || "", r.printTo || "", r.printMins ? r.printTotal : "",
        ...statusColumns.flatMap((s) => {
          const c = r.statusCells[s.key];
          return [c?.from || "", c?.to || "", c?.mins ? c.total : ""];
        }),
        r.reason || "", r.remarks || "", r.dur, r.enteredBy || r.operator || "",
      ]];
    }

    return items.map((it, idx) => {
      const first = idx === 0;
      const timed = it.c !== "__none";
      const mins = timed ? it.m || 0 : 0;
      const cell = [it.f || "", it.t || "", mins ? fromMins(mins) : ""];
      const blank = ["", "", ""];
      return [
        ...head,
        first ? Number(r.totalPages) || 0 : "",
        first ? Number(r.wastageSheets) || 0 : "",
        ...(it.c === "__p" ? cell : blank),
        ...statusColumns.flatMap((s) => (timed && it.c === s.key ? cell : blank)),
        it.re || "", it.rm || "", mins ? fromMins(mins) : "",
        r.enteredBy || r.operator || "",
      ];
    });
  });
  const dT = {
    pages: detRows.reduce((a, r) => a + (Number(r.totalPages) || 0), 0),
    waste: detRows.reduce((a, r) => a + (Number(r.wastageSheets) || 0), 0),
    print: detRows.reduce((a, r) => a + (r.printMins || 0), 0),
    status: statusColumns.map((s) =>
      detRows.reduce((a, r) => a + (r.statusCells[s.key]?.mins || 0), 0)),
  };
  const detTotal = [
    "TOTAL", "", "", "", "", "", "", "", "",
    dT.pages, dT.waste, "", "", fromMins(dT.print),
    ...dT.status.flatMap((m) => ["", "", fromMins(m)]),
    "", "",
    fromMins(dT.print + dT.status.reduce((a, b) => a + b, 0)), "",
  ];
  const detSheet = XLSX.utils.aoa_to_sheet([detGroup, detSub, ...detData, detTotal]);
  detSheet["!merges"] = [
    { s: { r: 0, c: 11 }, e: { r: 0, c: 13 } },
    ...statusColumns.map((_, i) => ({ s: { r: 0, c: 14 + i * 3 }, e: { r: 0, c: 16 + i * 3 } })),
  ];
  detSheet["!cols"] = [
    { wch: 4 }, { wch: 12 }, { wch: 8 }, { wch: 20 }, { wch: 18 },
    { wch: 18 }, { wch: 12 }, { wch: 18 }, { wch: 10 }, { wch: 11 },
    { wch: 9 }, { wch: 8 }, { wch: 8 }, { wch: 10 },
    ...statusColumns.flatMap(() => [{ wch: 8 }, { wch: 8 }, { wch: 10 }]),
    { wch: 20 }, { wch: 20 }, { wch: 10 }, { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, detSheet, "DETAIL");

  return wb;
};

export default function PersoReport() {
  const token = localStorage.getItem("token");
  const API = `${BASE_URL}/api/production-machine-status`;

  const [loggedInUser, setLoggedInUser] = useState("");
  const [data, setData] = useState(EMPTY);
  const [options, setOptions] = useState({ customers: [], locations: [], machines: [], statuses: [] });
  const [machineStatuses, setMachineStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [zipping, setZipping] = useState(false);
  const [filters, setFilters] = useState(defaultFilters);
  const [applied, setApplied] = useState(filters); // debounced copy that triggers the fetch

  const authHeaders = useMemo(() => ({ headers: { Authorization: `Bearer ${token}` } }), [token]);

  useEffect(() => {
    if (!token) return;
    try { const decoded = jwtDecode(token); setLoggedInUser(decoded.name || ""); } catch {}
  }, [token]);

  // wait 350ms after the last change so typing a WO number doesn't fire a request per key
  useEffect(() => {
    const t = setTimeout(() => setApplied(filters), 350);
    return () => clearTimeout(t);
  }, [filters]);

  // dropdown data: small, loaded once, doesn't block the report
  useEffect(() => {
    if (!token) return;
    axios.get(`${API}/perso-options`, authHeaders).then((r) => setOptions(r.data)).catch(console.error);
    axios.get(`${BASE_URL}/api/master/machine-status`, authHeaders)
      .then((r) => setMachineStatuses(r.data || [])).catch(console.error);
  }, [token]);

  // report: only totals + first 50 job rows come over the wire
  useEffect(() => {
    if (!token) return;
    const ctrl = new AbortController();
    setLoading(true);
    axios.get(`${API}/perso-report`, { ...authHeaders, params: toParams(applied), signal: ctrl.signal })
      .then((r) => { setData(r.data); setLoading(false); })
      .catch((err) => { if (!axios.isCancel(err)) { console.error(err); setLoading(false); } });
    return () => ctrl.abort();
  }, [token, applied]);

  // dynamic columns = every status in the master (except Production) + any extra found in records
  const statusColumns = useMemo(() => {
    const seen = new Map();
    machineStatuses.forEach((s) => {
      const k = normStatus(s.statusName);
      if (k && !isProductionStatus(k) && !seen.has(k)) seen.set(k, s.statusName.trim());
    });
    options.statuses.forEach((st) => {
      const k = normStatus(st);
      if (k && !isProductionStatus(k) && !seen.has(k)) seen.set(k, String(st).trim());
    });
    return [...seen].map(([key, label]) => ({ key, label: statusColLabel(label) }));
  }, [machineStatuses, options.statuses]);

  const consolidated = data.consolidated;
  const paperSizeTotals = data.paperSizeTotals;

  const paperSizeColumns = useMemo(() => {
    const sizes = new Set();
    consolidated.forEach((c) => Object.keys(c.counts).forEach((sz) => sizes.add(sz)));
    return [...sizes].sort();
  }, [consolidated]);

  const conTotals = useMemo(() => ({
    counts: paperSizeColumns.reduce((acc, sz) => {
      acc[sz] = consolidated.reduce((s, c) => s + (c.counts[sz] || 0), 0);
      return acc;
    }, {}),
    printingMins: consolidated.reduce((s, c) => s + c.printingMins, 0),
    statusMins: statusColumns.reduce((acc, s) => {
      acc[s.key] = consolidated.reduce((t, c) => t + ((c.statusMins || {})[s.key] || 0), 0);
      return acc;
    }, {}),
  }), [consolidated, paperSizeColumns, statusColumns]);

  const detailRows = useMemo(() => data.detail.map(shapeDetail), [data.detail]);
  const detTotals = data.totals;

  const machineOptions = options.machines;
  const customerOptions = options.customers;
  const locationOptions = options.locations;

  const dateRange = useMemo(() => ({
    from: data.minDate ? fmtDate(data.minDate) : "—",
    to: data.maxDate ? fmtDate(data.maxDate) : "—",
  }), [data.minDate, data.maxDate]);

  // ── EXPORT 1: single Excel file (Consolidated + Detail + Paper Size) ──
  const exportExcel = async () => {
    const { data: full } = await axios.get(`${API}/perso-report`, {
      ...authHeaders, params: { ...toParams(filters), all: "1" },
    });
    const exportRows = full.detail.map(shapeDetail);
    const wb = XLSX.utils.book_new();

    // ── Sheet 1: Consolidated ──
    const conGroupRow = [
      "", "", "",
      ...paperSizeColumns.map((_, i) => i === 0 ? "PRODUCTION COUNT" : ""),
      "PRINTING TIME", ...statusColumns.map((s) => s.label.toUpperCase()), "TOTAL TIMINGS",
    ];
    const conSubRow = [
      "#", "Machine Name", "Printer Name",
      ...paperSizeColumns,
      "Printing Time", ...statusColumns.map((s) => s.label), "Total Time",
    ];
    const conDataRows = consolidated.map((c, i) => [
      i + 1,
      c.machineName,
      c.printerName || "",
      ...paperSizeColumns.map((sz) => c.counts[sz] || 0),
      fromMins(c.printingMins),
      ...statusColumns.map((s) => fromMins((c.statusMins || {})[s.key] || 0)),
      fromMins(c.printingMins + sumVals(c.statusMins)),
    ]);
    const conTotalRow = [
      "TOTAL", "", "",
      ...paperSizeColumns.map((sz) => conTotals.counts[sz] || 0),
      fromMins(conTotals.printingMins),
      ...statusColumns.map((s) => fromMins(conTotals.statusMins[s.key] || 0)),
      fromMins(conTotals.printingMins + sumVals(conTotals.statusMins)),
    ];
    const conSheet = XLSX.utils.aoa_to_sheet([conGroupRow, conSubRow, ...conDataRows, conTotalRow]);
    if (paperSizeColumns.length > 1) {
      conSheet["!merges"] = [{
        s: { r: 0, c: 3 },
        e: { r: 0, c: 3 + paperSizeColumns.length - 1 },
      }];
    }
    conSheet["!cols"] = [
      { wch: 4 }, { wch: 22 }, { wch: 20 },
      ...paperSizeColumns.map(() => ({ wch: 12 })),
      { wch: 14 }, ...statusColumns.map(() => ({ wch: 16 })), { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, conSheet, "Consolidated");

    // ── Sheet 2: Detail ──
    const detGroupRow = [
      "", "", "", "", "", "", "", "", "", "", "",
      "PRINTING TIME", "", "",
      ...statusColumns.flatMap((s) => [s.label.toUpperCase(), "", ""]),
      "", "", "", "",
    ];
    const detSubRow = [
      "#", "Date", "WO No.", "Shift", "Machine", "Printer", "Customer",
      "Item", "Page Size", "Total Pages", "Wastage",
      "From", "To", "Total",
      ...statusColumns.flatMap(() => ["From", "To", "Total"]),
      "Reason", "Remarks", "GT", "Operator"
    ];
    const detDataRows = exportRows.map((r, i) => [
      i + 1,
      fmtDate(r.productionDate),
      r.woNumber || "",
      r.shift || "",
      r.machineName || "",
      r.printerName || "",
      r.customerName || "",
      r.materialType || "",
      r.paperSize || "",
      Number(r.totalPages) || 0,
      Number(r.wastageSheets) || 0,
      r.printFrom || "",
      r.printTo || "",
      r.printMins ? r.printTotal : "",
      ...statusColumns.flatMap((s) => {
        const c = r.statusCells[s.key];
        return [c?.from || "", c?.to || "", c?.mins ? c.total : ""];
      }),
      r.reason || "",
      r.remarks || "",
      r.dur,
      r.enteredBy || r.operator || "",
    ]);
    const detTotalRow = [
      "TOTAL", "", "", "", "", "", "", "", "",
      detTotals.pages,
      detTotals.waste,
      "", "", fromMins(detTotals.printMins),
      ...statusColumns.flatMap((s) => ["", "", fromMins(detTotals.statusMins[s.key] || 0)]),
      "", "",
      fromMins(detTotals.allMins), "",
    ];
    const detSheet = XLSX.utils.aoa_to_sheet([detGroupRow, detSubRow, ...detDataRows, detTotalRow]);
    // dynamic merges + widths (override the fixed ones above)
    detSheet["!merges"] = [
      { s: { r: 0, c: 11 }, e: { r: 0, c: 13 } }, // PRINTING TIME
      ...statusColumns.map((_, i) => ({
        s: { r: 0, c: 14 + i * 3 },
        e: { r: 0, c: 16 + i * 3 },
      })),
    ];
    detSheet["!cols"] = [
      { wch: 4 },  { wch: 12 }, { wch: 8 },  { wch: 20 }, { wch: 18 },
      { wch: 18 }, { wch: 12 }, { wch: 18 }, { wch: 10 }, { wch: 11 },
      { wch: 9 },
      { wch: 8 },  { wch: 8 },  { wch: 10 },
      ...statusColumns.flatMap(() => [{ wch: 8 }, { wch: 8 }, { wch: 10 }]),
      { wch: 20 }, { wch: 20 }, { wch: 10 }, { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, detSheet, "Detail");

    // ── Sheet 3: Paper Size Summary ──
    const psRows = [
      ["Page Size", "Total Count"],
      ...paperSizeTotals.map((r) => [r.paperSize, r.totalCount]),
    ];
    const psSheet = XLSX.utils.aoa_to_sheet(psRows);
    psSheet["!cols"] = [{ wch: 14 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, psSheet, "Paper Size");

    XLSX.writeFile(wb, `Perso_Report_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  // ── EXPORT 2: ZIP with one Excel per printer (CONSOLIDATED + DETAIL sheets) ──
  const exportPrinterZip = async () => {
    try {
      setZipping(true);
      const { data: full } = await axios.get(`${API}/perso-report`, {
        ...authHeaders, params: { ...toParams(filters), all: "1" },
      });
      const allDetail = (full.detail || []).map(shapeDetail);
      const allConsolidated = full.consolidated || consolidated;

      // group by printer name
      const printers = new Map();
      const slot = (name) => {
        const k = printerKey(name);
        if (!printers.has(k)) printers.set(k, { conRows: [], detRows: [] });
        return printers.get(k);
      };
      allConsolidated.forEach((c) => slot(c.printerName).conRows.push(c));
      allDetail.forEach((r) => slot(r.printerName).detRows.push(r));

      if (printers.size === 0) { alert("No data to export for selected filters"); return; }

      const zip = new JSZip();
      const used = new Set();
      for (const [name, group] of printers) {
        const wb = buildPrinterWorkbook({ ...group, statusColumns });
        const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });

        let file = safeFile(name), n = 1;
        while (used.has(file.toLowerCase())) file = `${safeFile(name)}_${++n}`;
        used.add(file.toLowerCase());

        zip.file(`${file}.xlsx`, buf);
      }

      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Perso_Report_${new Date().toISOString().split("T")[0]}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert("Export failed. Please try again.");
    } finally {
      setZipping(false);
    }
  };

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((p) => ({ ...p, [name]: value }));
  };
  const clearFilters = () => setFilters(defaultFilters());

  return (
    <div className="rpt-root">
      <style>{CSS}</style>
      <div className="rpt-body">

        {/* FILTERS */}
        <div className="rpt-filter-card">
          <div className="rpt-filter-title">Filters & Export</div>
          <div className="rpt-filter-grid">
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">From Date</label>
              <input className="rpt-filter-input" type="date" name="dateFrom" value={filters.dateFrom} onChange={handleFilterChange} />
            </div>
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">To Date</label>
              <input className="rpt-filter-input" type="date" name="dateTo" value={filters.dateTo} onChange={handleFilterChange} />
            </div>
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">Month</label>
              <input className="rpt-filter-input" type="month" name="month" value={filters.month} onChange={handleFilterChange} />
            </div>
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">WO Number</label>
              <input className="rpt-filter-input" type="text" name="woNumber" placeholder="Search WO" value={filters.woNumber} onChange={handleFilterChange} />
            </div>
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">Customer</label>
              <select className="rpt-filter-select" name="customer" value={filters.customer} onChange={handleFilterChange}>
                <option value="">All Customers</option>
                {customerOptions.map((c, i) => <option key={i} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">Shift</label>
              <select className="rpt-filter-select" name="shift" value={filters.shift} onChange={handleFilterChange}>
                <option value="">All Shifts</option>
                <option value="Day">Day</option>
                <option value="Night">Night</option>
              </select>
            </div>
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">Machine</label>
              <select className="rpt-filter-select" name="machine" value={filters.machine} onChange={handleFilterChange}>
                <option value="">All Machines</option>
                {machineOptions.map((m, i) => <option key={i} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">Status</label>
              <select className="rpt-filter-select" name="machineStatus" value={filters.machineStatus} onChange={handleFilterChange}>
                <option value="">All Status</option>
                {machineStatuses.map((s) => <option key={s._id} value={s.statusName}>{s.statusName}</option>)}
              </select>
            </div>
            <div className="rpt-filter-field">
              <label className="rpt-filter-label">Location</label>
              <select
                className="rpt-filter-select"
                name="location"
                value={filters.location}
                onChange={handleFilterChange}
              >
                <option value="">All Locations</option>
                {locationOptions.map((loc, i) => (
                  <option key={i} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
              <button className="rpt-btn rpt-btn-clear" onClick={clearFilters}>Clear</button>
              <button className="rpt-btn rpt-btn-export" onClick={exportExcel}>Export Excel</button>
              <button className="rpt-btn rpt-btn-zip" onClick={exportPrinterZip} disabled={zipping}>
                {zipping ? "Preparing ZIP…" : "Export by Printer (ZIP)"}
              </button>
              {/* <button className="rpt-btn rpt-btn-print" onClick={() => window.print()}>Print</button> */}
            </div>
          </div>
        </div>

        {/* META BAR */}
        <div className="rpt-meta-bar">
          <div className="rpt-meta-item">From Date: <span>{dateRange.from}</span></div>
          <div className="rpt-meta-item">To Date: <span>{dateRange.to}</span></div>
          <div className="rpt-meta-item">Total Records: <span>{data.count}</span></div>
          <div className="rpt-meta-item">Machines: <span>{consolidated.length}</span></div>
        </div>

        {/* ── CONSOLIDATED TABLE ── */}
        <div className="rpt-section-label">CONSOLIDATED</div>
        <div className="rpt-table-wrap">
          {loading ? <div className="rpt-empty">Loading…</div>
          : consolidated.length === 0 ? <div className="rpt-empty">No data for selected filters</div>
          : (
            <table className="rpt-table">
              <thead>
                <tr>
                  <th rowSpan={2}>#</th>
                  <th rowSpan={2} style={{ textAlign: "left" }}>MACHINE NAME</th>
                  <th rowSpan={2} style={{ textAlign: "left" }}>PRINTER NAME</th>
                  <th colSpan={paperSizeColumns.length} className="rpt-thead-group">PRODUCTION COUNT</th>
                  <th rowSpan={2}>PRINTING TIME</th>
                  {statusColumns.map((s) => (
                    <th key={s.key} rowSpan={2}>{s.label.toUpperCase()}</th>
                  ))}
                  <th rowSpan={2}>TOTAL TIMINGS</th>
                </tr>
                <tr>
                  {paperSizeColumns.map((sz) => (
                    <th key={sz} className="rpt-thead-group">{sz}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {consolidated.slice(0, 30).map((c, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td className="left rpt-con-machine">{c.machineName}</td>
                    <td className="left rpt-con-machine">{c.printerName || <span className="rpt-muted">—</span>}</td>
                    {paperSizeColumns.map((sz) => (
                      <td key={sz} className="rpt-con-num">{(c.counts[sz] || 0).toLocaleString()}</td>
                    ))}
                    <td className="rpt-con-time">{fromMins(c.printingMins)}</td>
                    {statusColumns.map((s) => (
                      <td key={s.key} className="rpt-con-time">{fromMins((c.statusMins || {})[s.key] || 0)}</td>
                    ))}
                    <td className="rpt-con-total">{fromMins(c.printingMins + sumVals(c.statusMins))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} style={{ textAlign: "right" }}>TOTAL</td>
                  {paperSizeColumns.map((sz) => (
                    <td key={sz}>{(conTotals.counts[sz] || 0).toLocaleString()}</td>
                  ))}
                  <td>{fromMins(conTotals.printingMins)}</td>
                  {statusColumns.map((s) => (
                    <td key={s.key}>{fromMins(conTotals.statusMins[s.key] || 0)}</td>
                  ))}
                  <td>{fromMins(conTotals.printingMins + sumVals(conTotals.statusMins))}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        {/* ── PAPER SIZE SUMMARY ── */}
        <div className="rpt-section-label" style={{ marginTop: 8 }}>PAPER SIZE SUMMARY</div>
        <div className="rpt-table-wrap">
          {loading ? <div className="rpt-empty">Loading…</div>
          : paperSizeTotals.length === 0 ? <div className="rpt-empty">No paper size data for selected filters</div>
          : (
            <table className="rpt-table">
              <thead>
                <tr>
                  <th>Page Size</th>
                  <th>Total Count</th>
                </tr>
              </thead>
              <tbody>
                {paperSizeTotals.slice(0, 30).map((r) => (
                  <tr key={r.paperSize}>
                    <td>{r.paperSize}</td>
                    <td className="mono">{r.totalCount.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* ── DETAIL TABLE (single flat table, all records) ── */}
        <div className="rpt-section-label" style={{ marginTop: 8 }}>DETAIL</div>
        <div className="rpt-table-wrap">
          {loading ? <div className="rpt-empty">Loading…</div>
          : detailRows.length === 0 ? <div className="rpt-empty">No records for selected filters</div>
          : (
            <table className="rpt-table">
              <thead>
                <tr>
                  <th rowSpan={2}>#</th>
                  <th rowSpan={2}>Date</th>
                  <th rowSpan={2}>WO No.</th>
                  <th rowSpan={2}>Shift</th>
                  <th rowSpan={2} style={{ textAlign: "left" }}>Machine</th>
                  <th rowSpan={2} style={{ textAlign: "left" }}>Printer</th>
                  <th rowSpan={2} style={{ textAlign: "left" }}>Customer</th>
                  <th rowSpan={2} style={{ textAlign: "left" }}>Item</th>
                  <th rowSpan={2}>Page Size</th>
                  <th rowSpan={2}>Total Pages</th>
                  <th rowSpan={2}>Wastage</th>
                  <th colSpan={3} className="rpt-thead-group">PRINTING TIME</th>
                  {statusColumns.map((s) => (
                    <th key={s.key} colSpan={3} className="rpt-thead-group">{s.label.toUpperCase()}</th>
                  ))}
                  <th rowSpan={2}>Reason</th>
                  <th rowSpan={2}>Remarks</th>
                  <th rowSpan={2}>Grand Total</th>
                </tr>
                <tr>
                  <th className="rpt-thead-group">FROM</th>
                  <th className="rpt-thead-group">TO</th>
                  <th className="rpt-thead-group">TOTAL</th>
                  {statusColumns.map((s) => (
                    <Fragment key={s.key}>
                      <th className="rpt-thead-group">FROM</th>
                      <th className="rpt-thead-group">TO</th>
                      <th className="rpt-thead-group">TOTAL</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {detailRows.slice(0, 50).map((r, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td className="mono">{fmtDate(r.productionDate)}</td>
                    <td className="mono">{r.woNumber || <span className="rpt-muted">—</span>}</td>
                    <td>{r.shift || "—"}</td>
                    <td className="left">{r.machineName || <span className="rpt-muted">—</span>}</td>
                    <td className="left">{r.printerName || <span className="rpt-muted">—</span>}</td>
                    <td className="left">{r.customerName || <span className="rpt-muted">—</span>}</td>
                    <td className="left">{r.materialType || <span className="rpt-muted">—</span>}</td>
                    <td>{r.paperSize || <span className="rpt-muted">—</span>}</td>
                    <td className="mono">{r.totalPages || 0}</td>
                    <td className="mono">{r.wastageSheets || 0}</td>
                    {/* PRINTING TIME */}
                    <td className="mono">{r.printFrom || <span className="rpt-muted">—</span>}</td>
                    <td className="mono">{r.printTo || <span className="rpt-muted">—</span>}</td>
                    <td className="mono">{r.printMins ? r.printTotal : <span className="rpt-muted">—</span>}</td>
                    {statusColumns.map((s) => {
                      const c = r.statusCells[s.key];
                      return (
                        <Fragment key={s.key}>
                          <td className="mono">{c?.from || <span className="rpt-muted">—</span>}</td>
                          <td className="mono">{c?.to || <span className="rpt-muted">—</span>}</td>
                          <td className="mono">{c?.mins ? c.total : <span className="rpt-muted">—</span>}</td>
                        </Fragment>
                      );
                    })}
                    <td className="left" style={{ maxWidth: 160, whiteSpace: "normal", fontSize: 11 }}>
                      {r.reason || <span className="rpt-muted">—</span>}
                    </td>
                    <td className="left" style={{ maxWidth: 160, whiteSpace: "normal", fontSize: 11 }}>
                      {r.remarks || <span className="rpt-muted">—</span>}
                    </td>
                    <td className="mono">{r.dur}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={9} style={{ textAlign: "right" }}>TOTAL</td>
                  <td>{detTotals.pages.toLocaleString()}</td>
                  <td>{detTotals.waste.toLocaleString()}</td>
                  <td>—</td><td>—</td><td>{fromMins(detTotals.printMins)}</td>
                  {statusColumns.map((s) => (
                    <Fragment key={s.key}>
                      <td>—</td><td>—</td><td>{fromMins(detTotals.statusMins[s.key] || 0)}</td>
                    </Fragment>
                  ))}
                  <td>—</td>
                  <td>—</td>
                  <td>{fromMins(detTotals.allMins)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

      </div>

      {loading && (
        <div className="rpt-loader-overlay">
          <div className="rpt-loader-box">
            <div className="rpt-spinner" />
            <span className="rpt-loader-text">Loading Perso report…</span>
          </div>
        </div>
      )}
    </div>
  );
}
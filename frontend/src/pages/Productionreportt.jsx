import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import BASE_URL from "../config/api";

const API = `${BASE_URL}/api/production-machine-status`;

/* ─────────────── embedded icons (same set as the Reel Register page) ─────────────── */
const Icons = {
  Factory: () => (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
      <path d="M17 18h1" /><path d="M12 18h1" /><path d="M7 18h1" />
    </svg>
  ),
  Search: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  Reel: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 3v5" /><path d="M12 16v5" /><path d="M3 12h5" /><path d="M16 12h5" />
    </svg>
  ),
  Alert: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  ),
  Gauge: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 14 4-4" /><path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </svg>
  )
};

/* 🎨 presentation helper: round icon badge + heading + small pill */
const SectionHead = ({ icon: Icon, color = "blue", title, pill }) => (
  <div className="pr-section-title">
    <div className="pr-heading-with-icon">
      <div className={`pr-heading-icon-badge ${color}`}>
        <Icon />
      </div>
      <h2>{title}</h2>
    </div>
    {pill ? <span className="pr-section-pill">{pill}</span> : null}
  </div>
);

/* ─────────────────────────────── STYLES ─────────────────────────────── */
const CSS = `
  @keyframes prGlowPulse { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.3); opacity: 0.7; } }

  .pr-root {
    position: relative;
    min-height: 100vh;
    box-sizing: border-box;
    color: #000000;
    font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
    font-size: 14px;
    padding: 16px 20px 50px;
    background: transparent;
  }
  .pr-root * { box-sizing: border-box; font-family: inherit; }

  /* ── glossy hero header ── */
  .pr-header {
    position: sticky;
    top: 8px;
    z-index: 100;
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    margin: 8px 18px 0;
    padding: 9px 20px;
    border-radius: 10px;
    background: #ffffff;
    border: 1px solid #d1d5db;
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.14), 0 8px 16px -6px rgba(0, 0, 0, 0.08);
  }
  .pr-header-left { display: flex; align-items: center; gap: 14px; }
  .pr-emblem {
    width: 42px; height: 42px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; color: #0f5560; flex-shrink: 0;
    background: #e3f1f4;
    border: 1px solid #bdd9df;
  }
  .pr-header-title { font-size: 21px; font-weight: 800; color: #0b3a45; letter-spacing: -0.4px; }
  .pr-header-sub   { font-size: 11.5px; color: #334155; font-weight: 600; margin-top: 1px; }
  .pr-header-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .pr-count-pill {
    display: flex; align-items: center; gap: 8px; padding: 4px 12px; border-radius: 20px;
    font-size: 11.5px; font-weight: 800; color: #0b3a45;
    background: #ffffff;
    border: 1.5px solid #0f5560;
  }
  .pr-pulse-dot {
    width: 9px; height: 9px; border-radius: 50%;
    background: #10b981; box-shadow: 0 0 8px rgba(16, 185, 129, 0.6); animation: prGlowPulse 2s infinite;
  }
  .pr-export-btn {
    display: inline-flex; align-items: center; gap: 6px;
    height: 40px; min-height: 40px; padding: 0 18px; border-radius: 6px; border: 1px solid #059669;
    font-size: 12px; font-weight: 800; letter-spacing: 0.02em; color: #fff; cursor: pointer;
    background: #10b981;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
    transition: all 0.15s ease;
  }
  .pr-export-btn:hover { background: #059669; border-color: #047857; }
  .pr-export-btn:active { transform: translateY(1px); }
    .pr-field .pr-export-btn { min-height: 40px; justify-content: center; }

  /* ── body ── */
  .pr-body { max-width: 100%; margin: 0; padding: 0; }

  /* ── filter card ── */
  .pr-filter-card {
    position: relative;
    margin-bottom: 24px;
    padding: 16px;
    border-radius: 10px;
    background: #f0f7f9;
    border: 1px solid #b8d4db;
    border-top: 3px solid #0f5560;
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.14), 0 8px 16px -6px rgba(0, 0, 0, 0.08);
    transition: box-shadow 0.25s ease;
  }
  .pr-filter-card:hover {
    box-shadow: 0 22px 42px -4px rgba(0, 0, 0, 0.18), 0 12px 20px -6px rgba(0, 0, 0, 0.12);
  }
  .pr-filter-title {
    display: flex; align-items: center; gap: 8px; margin-bottom: 12px;
    font-size: 16px; font-weight: 800; color: #000000;
  }
  .pr-filter-title::before {
    display: none;
  }
  .pr-filter-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
    gap: 10px 12px;
    align-items: end;
  }
  .pr-field { display: flex; flex-direction: column; gap: 4px; }
  .pr-label { font-size: 11px; font-weight: 800; color: #000000; text-transform: uppercase; letter-spacing: 0.04em; }
  .pr-input, .pr-select {
    min-height: 40px; height: 40px; padding: 6px 12px; outline: none;
    border: 1.5px solid #000000; border-radius: 6px;
    background: #ffffff; color: #000000; font-size: 13px; font-weight: 700;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
    transition: all 0.15s ease;
  }
  .pr-input::placeholder { color: #64748b; font-weight: 600; }
  .pr-input:focus, .pr-select:focus {
    border-color: #0f5560;
    box-shadow: 0 0 0 3px rgba(15, 85, 96, 0.25);
  }
  .pr-clear-btn {
    height: 40px; min-height: 40px; padding: 0 16px; cursor: pointer;
    border: 1px solid #334155; border-radius: 6px;
    background: #475569;
    color: #ffffff; font-size: 12px; font-weight: 800; letter-spacing: 0.02em;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
    transition: all 0.15s ease;
  }
  .pr-clear-btn:hover { background: #334155; border-color: #1e293b; }
  .pr-clear-btn:active { transform: translateY(1px); }

  /* ── table visibility dropdown ── */
  .tv-wrapper { position: relative; }
  .tv-trigger {
    display: flex; align-items: center; gap: 8px; width: 100%;
    height: 40px; min-height: 40px; padding: 0 14px; cursor: pointer; white-space: nowrap;
    border: 1px solid #0b3a45; border-radius: 6px;
    background: #0f5560;
    color: #ffffff; font-size: 12px; font-weight: 800; letter-spacing: 0.02em;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
    transition: all 0.15s ease;
  }
  .tv-trigger:hover { background: #0b3a45; border-color: #082b35; color: #ffffff; }
  .tv-trigger .tv-arrow { font-size: 10px; transition: transform 0.2s; margin-left: auto; }
  .tv-trigger .tv-arrow.open { transform: rotate(180deg); }
  .tv-dropdown {
    position: absolute; top: calc(100% + 8px); right: 0; z-index: 999;
    min-width: 250px; padding: 8px 6px;
    background: #ffffff;
    border: 1.5px solid #0f5560; border-radius: 10px;
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.2);
    animation: tvFadeIn 0.15s ease;
  }
  @keyframes tvFadeIn {
    from { opacity: 0; transform: translateY(-6px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  .tv-dropdown-header {
    display: flex; justify-content: space-between; align-items: center;
    padding: 6px 10px 10px; margin-bottom: 4px; border-bottom: 1px solid #e2e8f0;
  }
  .tv-dropdown-header span {
    font-size: 11px; font-weight: 800; color: #334155;
    text-transform: uppercase; letter-spacing: 0.5px;
  }
  .tv-select-all {
    font-size: 11px; font-weight: 800; color: #0f5560;
    cursor: pointer; border: none; background: none; padding: 0;
  }
  .tv-select-all:hover { text-decoration: underline; }
  .tv-item {
    display: flex; align-items: center; gap: 10px;
    padding: 8px 10px; border-radius: 8px;
    cursor: pointer; transition: background 0.1s; user-select: none;
  }
  .tv-item:hover { background: #f1f5f9; }
  .tv-checkbox {
    width: 16px; height: 16px; flex-shrink: 0;
    border: 2px solid #0f5560; border-radius: 4px;
    display: flex; align-items: center; justify-content: center;
    transition: all 0.15s; background: #fff;
  }
  .tv-checkbox.checked { background: #0f5560; border-color: #0f5560; }
  .tv-checkbox.checked::after { content: '✓'; color: #fff; font-size: 10px; font-weight: 900; }
  .tv-item-label { font-size: 13px; font-weight: 700; color: #000000; }

  /* ── section heading with round icon badge ── */
  .pr-section-title {
    display: flex; justify-content: space-between; align-items: center;
    margin: 18px 0 10px;
  }
  .pr-heading-with-icon { display: flex; align-items: center; gap: 10px; }
  .pr-heading-icon-badge {
    width: 30px; height: 30px; border-radius: 8px;
    display: flex; align-items: center; justify-content: center;
  }
  .pr-heading-icon-badge svg { width: 16px; height: 16px; }
  .pr-heading-icon-badge.blue   { background: #e3f1f4; color: #0f5560; border: 1px solid #bdd9df; }
  .pr-heading-icon-badge.purple { background: #fdeee8; color: #e4572e; border: 1px solid #f5b9a1; }
  .pr-heading-icon-badge.amber  { background: #fef3c7; color: #d97706; border: 1px solid #fde68a; }
  .pr-heading-icon-badge.green  { background: #dcfce7; color: #059669; border: 1px solid #bbf7d0; }
  .pr-section-title h2 { font-size: 16px; font-weight: 800; margin: 0; color: #000000; }
  .pr-section-pill {
    font-size: 11px; font-weight: 800; padding: 4px 11px; border-radius: 20px;
    text-transform: uppercase; letter-spacing: 0.5px;
    background: #ffffff; color: #0b3a45; border: 1.5px solid #0f5560;
  }

  /* ── KPI cards ── */
  .pr-kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
    gap: 14px;
    margin-bottom: 12px;
  }
  .pr-kpi {
    padding: 18px 14px; text-align: center; border-radius: 10px;
    background: #ffffff;
    border: 1px solid #d1d5db;
    border-top: 3px solid #0f5560;
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.14), 0 8px 16px -6px rgba(0, 0, 0, 0.08);
    transition: transform 0.2s ease, box-shadow 0.25s ease;
  }
  .pr-kpi:hover { transform: translateY(-2px); box-shadow: 0 22px 42px -4px rgba(0, 0, 0, 0.18), 0 12px 20px -6px rgba(0, 0, 0, 0.12); }
  .pr-kpi-label { font-size: 11px; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; }
  .pr-kpi-value { font-size: 26px; font-weight: 900; color: #0b3a45; letter-spacing: -0.5px; }
  .pr-kpi-value.danger { color: #dc2626; }
  .pr-kpi-value.success { color: #059669; }
  .pr-kpi-value.info { color: #0f5560; }

  /* ── table card ── */
  .pr-table-card {
    margin-bottom: 24px; overflow: hidden; border-radius: 10px;
    background: #ffffff; border: 1px solid #d1d5db;
    box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.14), 0 8px 16px -6px rgba(0, 0, 0, 0.08);
    transition: box-shadow 0.25s ease;
  }
  .pr-table-card:hover {
    box-shadow: 0 22px 42px -4px rgba(0, 0, 0, 0.18), 0 12px 20px -6px rgba(0, 0, 0, 0.12);
  }
  .pr-table-wrap {
    max-height: 280px; overflow: auto;
    background: #ffffff;
    scrollbar-width: thin; scrollbar-color: #94a3b8 #f1f5f9;
  }
  .pr-table {
    width: 100%; border-collapse: separate; border-spacing: 0;
    white-space: nowrap; font-size: 12.5px; background: #fff; color: #000000;
  }
  .pr-table th {
    position: sticky; top: 0; z-index: 3;
    padding: 11px 12px; text-align: center;
    background: #0f5560;
    color: #ffffff; font-size: 11px; font-weight: 700;
    text-transform: uppercase; letter-spacing: 0.05em;
    border-bottom: 2px solid #0b3a45;
    border-right: 1px solid rgba(255, 255, 255, 0.18);
  }
  .pr-table th:last-child { border-right: none; }
  .pr-table td {
    padding: 9px 12px; text-align: center;
    border-bottom: 1px solid #e2e8f0;
    border-right: 1px solid #f1f5f9;
    color: #000000; font-weight: 600; background: #ffffff;
  }
  .pr-table td:last-child { border-right: none; }
  .pr-table tbody tr:nth-child(even) td { background: #fafbfc; }
  .pr-table tbody tr:hover td { background: #f1f5f9; }
  .pr-table tbody tr:hover td:first-child { border-left: 3px solid #0f5560; }

  .pr-table td:first-child {
    color: #334155; font-weight: 800; font-size: 12px;
    text-align: center; width: 40px;
  }

  /* ── badge ── */
  .pr-badge {
    display: inline-flex; align-items: center;
    border-radius: 10px; padding: 3px 10px;
    font-size: 11px; font-weight: 800;
  }
  .pr-badge-prod   { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
  .pr-badge-idle   { background: #e3f1f4; color: #0b3a45; border: 1px solid #bdd9df; }
  .pr-badge-break  { background: #fee2e2; color: #991b1b; border: 1px solid #fecaca; }
  .pr-badge-other  { background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }

  .pr-shift-day   { background: #fef9c3; color: #854d0e; border: 1px solid #fde047; }
  .pr-shift-night { background: #ede9fe; color: #5b21b6; border: 1px solid #c4b5fd; }

  .pr-trunc {
    display: inline-block; max-width: 130px;
    overflow: hidden; text-overflow: ellipsis;
    white-space: nowrap; cursor: pointer; vertical-align: bottom;
    color: #000000;
  }
  .pr-trunc:hover { color: #0f5560; }
  .pr-trunc.expanded { max-width: 300px; white-space: normal; word-break: break-word; }

  .pr-empty {
    padding: 48px; text-align: center; color: #475569;
    font-weight: 700; font-size: 14px; background: #ffffff;
  }

  .waste-good  { color: #059669 !important; font-weight: 800; }
  .waste-bad   { color: #dc2626 !important; font-weight: 800; }
  .util-good { color: #059669 !important; font-weight: 800; }
  .util-bad  { color: #dc2626 !important; font-weight: 800; }

  /* ── pagination bar ── */
  .pr-pager {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 10px; padding: 9px 16px; background: #f8fafc;
    border-top: 1px solid #e2e8f0;
    font-size: 12px; font-weight: 700; color: #334155;
  }
  .pr-pager-btns { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .pr-pg {
    height: 30px; min-height: 30px; min-width: 34px; padding: 0 10px;
    border: 1.5px solid #000000; border-radius: 6px;
    background: #ffffff; color: #000000; font-size: 11.5px; font-weight: 800; cursor: pointer;
  }
  .pr-pg:hover:not(:disabled) { background: #f1f5f9; border-color: #000000; }
  .pr-pg:disabled { opacity: 0.35; cursor: not-allowed; border-color: #94a3b8; }
  .pr-pager select.pr-pg { padding: 2px 8px; }

  /* ── PAGE ANIMATIONS ── */
  @keyframes prtFadeUp {
    from { opacity: 0; transform: translateY(18px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes prtRowIn {
    from { opacity: 0; transform: translateY(8px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes prtKpiPop {
    from { opacity: 0; transform: translateY(14px) scale(0.94); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes prtPillPop {
    from { opacity: 0; transform: scale(0.9); }
    to   { opacity: 1; transform: scale(1); }
  }

  /* Filter card slides up first */
  .pr-filter-card {
    animation: prtFadeUp 0.55s cubic-bezier(0.22, 0.8, 0.3, 1) backwards;
  }

  .pr-filter-card .pr-count-pill {
    animation: prtPillPop 0.4s ease-out 0.35s backwards;
  }

  /* Section headings (also play when a table is switched on from "Show Tables") */
  .pr-section-title {
    animation: prtFadeUp 0.5s cubic-bezier(0.22, 0.8, 0.3, 1) 0.12s backwards;
  }

  /* KPI cards pop in one by one */
  .pr-kpi {
    animation: prtKpiPop 0.5s cubic-bezier(0.22, 0.8, 0.3, 1) backwards;
  }
  .pr-kpi:nth-child(1) { animation-delay: 0.22s; }
  .pr-kpi:nth-child(2) { animation-delay: 0.30s; }
  .pr-kpi:nth-child(3) { animation-delay: 0.38s; }
  .pr-kpi:nth-child(4) { animation-delay: 0.46s; }
  .pr-kpi:nth-child(5) { animation-delay: 0.54s; }

  /* Table cards slide up (also play when a table is switched on) */
  .pr-table-card {
    animation: prtFadeUp 0.55s cubic-bezier(0.22, 0.8, 0.3, 1) 0.2s backwards;
  }

  /* Table rows fade in with a short stagger */
  .pr-table tbody tr {
    animation: prtRowIn 0.4s ease-out backwards;
  }
  .pr-table tbody tr:nth-child(1)  { animation-delay: 0.30s; }
  .pr-table tbody tr:nth-child(2)  { animation-delay: 0.34s; }
  .pr-table tbody tr:nth-child(3)  { animation-delay: 0.38s; }
  .pr-table tbody tr:nth-child(4)  { animation-delay: 0.42s; }
  .pr-table tbody tr:nth-child(5)  { animation-delay: 0.46s; }
  .pr-table tbody tr:nth-child(6)  { animation-delay: 0.50s; }
  .pr-table tbody tr:nth-child(7)  { animation-delay: 0.54s; }
  .pr-table tbody tr:nth-child(8)  { animation-delay: 0.58s; }
  .pr-table tbody tr:nth-child(9)  { animation-delay: 0.62s; }
  .pr-table tbody tr:nth-child(10) { animation-delay: 0.66s; }
  .pr-table tbody tr:nth-child(n+11) { animation-delay: 0.70s; }

  /* ── PAGE LOADER ── */
  @keyframes prSpin { to { transform: rotate(360deg); } }
  @keyframes prLoaderIn { from { opacity: 0; } to { opacity: 1; } }
  .pr-loader-overlay {
    position: absolute; inset: 0; z-index: 50;
    display: flex; justify-content: center; align-items: flex-start;
    background: rgba(255, 255, 255, 0.8);
    backdrop-filter: blur(2px);
    animation: prLoaderIn 0.25s ease-out 0.4s backwards;
  }
  .pr-loader-box {
    position: sticky; top: 35vh; height: fit-content;
    display: flex; flex-direction: column; align-items: center; gap: 12px;
    padding: 26px 38px; border-radius: 10px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.18);
  }
  .pr-spinner {
    width: 46px; height: 46px; border-radius: 50%;
    border: 5px solid #e3f1f4;
    border-top-color: #0f5560;
    animation: prSpin 0.8s linear infinite;
  }
  .pr-loader-text { font-size: 13px; font-weight: 800; color: #0b3a45; }
  @media (prefers-reduced-motion: reduce) {
    .pr-spinner { animation-duration: 2s !important; }
  }

  /* Respect users who prefer no motion */
  @media (prefers-reduced-motion: reduce) {
    .pr-filter-card,
    .pr-filter-card .pr-count-pill,
    .pr-section-title,
    .pr-kpi,
    .pr-table-card,
    .pr-table tbody tr {
      animation: none !important;
    }
  }

  @media (max-width: 768px) {
    .pr-header { margin: 8px 10px 0; padding: 10px 14px; top: 0; position: relative; }
    .pr-root { padding: 10px; }
    .pr-kpi-value { font-size: 22px; }
    .tv-dropdown { right: auto; left: 0; }
  }
`;

/* ─────────────────────── helpers ─────────────────────── */
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-IN") : "—";

const fmtTime = (t) => {
  if (!t) return "—";
  const [h, m] = t.split(":");
  let hr = Number(h);
  const ap = hr >= 12 ? "PM" : "AM";
  hr = hr % 12 || 12;
  return `${hr}:${m} ${ap}`;
};

const fmtMinutes = (min) => {
  const h = Math.floor(min / 60), m = min % 60;
  return `${h}h ${m}m`;
};

/* default "From Date" = last 7 days (today included) */
const weekAgoStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/* table ids used throughout */
const TABLE_DEFS = [
  { id: "jobMachine", label: "Jobwise Machine Production" },
  { id: "jobWaste",   label: "Jobwise Wastage" },
  { id: "woProduction", label: "Work Order Production" },
  { id: "machineProd",label: "Machine Production" },
  { id: "machineUtil",label: "Machine Utilization" },
  { id: "allRecords", label: "All Records" },
];

function StatusBadge({ status }) {
  const v = status?.toLowerCase();
  const cls = v === "production" ? "pr-badge-prod"
    : v === "idle" ? "pr-badge-idle"
    : v === "breakdown" ? "pr-badge-break"
    : "pr-badge-other";
  return <span className={`pr-badge ${cls}`}>{status || "—"}</span>;
}

function TruncCell({ text, id, expanded, setExpanded }) {
  const isOpen = expanded === id;
  return (
    <span
      className={`pr-trunc${isOpen ? " expanded" : ""}`}
      title={text}
      onClick={() => setExpanded(isOpen ? null : id)}
    >
      {text || "—"}
    </span>
  );
}

/* ── Table Visibility Dropdown ── */
function TableVisibilityDropdown({ visible, setVisible }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const toggle = (id) => {
    setVisible(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const selectAll = () => setVisible(TABLE_DEFS.map(t => t.id));
  const clearAll  = () => setVisible([]);

  return (
    <div className="tv-wrapper" ref={ref}>
      <button className="tv-trigger" onClick={() => setOpen(o => !o)}>
        📋 Show Tables ({visible.length}/{TABLE_DEFS.length})
        <span className={`tv-arrow${open ? " open" : ""}`}>▼</span>
      </button>

      {open && (
        <div className="tv-dropdown">
          <div className="tv-dropdown-header">
            <span>Select Tables</span>
            <button
              className="tv-select-all"
              onClick={visible.length === TABLE_DEFS.length ? clearAll : selectAll}
            >
              {visible.length === TABLE_DEFS.length ? "Deselect All" : "Select All"}
            </button>
          </div>
          {TABLE_DEFS.map(t => (
            <div key={t.id} className="tv-item" onClick={() => toggle(t.id)}>
              <div className={`tv-checkbox${visible.includes(t.id) ? " checked" : ""}`} />
              <span className="tv-item-label">{t.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── pagination bar ── */
const PAGE_SIZES = [50, 100, 200, 500];
function Pager({ page, total, size, onPage, onSize }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const start = total === 0 ? 0 : (page - 1) * size + 1;
  const end = Math.min(page * size, total);
  return (
    <div className="pr-pager">
      <span>Showing {start.toLocaleString("en-IN")}–{end.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}</span>
      <div className="pr-pager-btns">
        <button className="pr-pg" disabled={page <= 1} onClick={() => onPage(1)}>«</button>
        <button className="pr-pg" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Prev</button>
        <span>Page {page.toLocaleString("en-IN")} / {pages.toLocaleString("en-IN")}</span>
        <button className="pr-pg" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next ›</button>
        <button className="pr-pg" disabled={page >= pages} onClick={() => onPage(pages)}>»</button>
        <select className="pr-pg" value={size} onChange={(e) => onSize(Number(e.target.value))}>
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} / page</option>)}
        </select>
      </div>
    </div>
  );
}

/* ── debounced, cancellable server fetch ── */
function useRemote(path, params, enabled, authHeaders) {
  const [state, setState] = useState({ data: null, loading: enabled });
  const key = JSON.stringify(params);
  useEffect(() => {
    if (!enabled) return undefined;
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(() => {
      axios
        .get(`${API}${path}`, { ...authHeaders, params, signal: ctrl.signal })
        .then((r) => setState({ data: r.data, loading: false }))
        .catch((e) => {
          if (axios.isCancel(e) || e?.code === "ERR_CANCELED") return;
          console.error(e);
          setState((s) => ({ ...s, loading: false }));
        });
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key, enabled, authHeaders]);
  return state;
}

/* ═══════════════════════════ MAIN COMPONENT ═══════════════════════════ */
export default function Productionreportt() {
  const token = localStorage.getItem("token");
  const authHeaders = useMemo(() => ({ headers: { Authorization: `Bearer ${token}` } }), [token]);

  const [machines, setMachines]               = useState([]);
  const [machineStatuses, setMachineStatuses] = useState([]);
  const [filterOpts, setFilterOpts]           = useState({ locations: [], printers: [], customers: [] });
  const [exporting, setExporting]             = useState(false);
  const [expanded, setExpanded]               = useState(null);

  /* only the first table is open by default */
  const [visibleTables, setVisibleTables] = useState(["jobMachine"]);
  const show = (id) => visibleTables.includes(id);

  /* ── filters (From Date defaults to the last 7 days) ── */
  const [searchWO, setSearchWO]             = useState("");
  const [customerFilter, setCustomerFilter] = useState("");
  const [machineFilter, setMachineFilter]   = useState("");
  const [statusFilter, setStatusFilter]     = useState("");
  const [shiftFilter, setShiftFilter]       = useState("");
  const [fromDate, setFromDate]             = useState(weekAgoStr);
  const [toDate, setToDate]                 = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [printerFilter, setPrinterFilter]   = useState("");

  const [pageSize, setPageSize] = useState(50);

  /* masters + dropdown options (small, one time) */
  useEffect(() => {
    if (!token) return;
    axios.get(`${BASE_URL}/api/master/machines`, authHeaders)
      .then(r => setMachines(r.data || [])).catch(console.error);
    axios.get(`${BASE_URL}/api/master/machine-status`, authHeaders)
      .then(r => setMachineStatuses(r.data || [])).catch(console.error);
    axios.get(`${API}/filter-options`, authHeaders)
      .then(r => setFilterOpts({
        locations: r.data.locations || [],
        printers: r.data.printers || [],
        customers: (r.data.customers || []).slice().sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })),
      })).catch(console.error);
  }, [token, authHeaders]);

  /* filters -> query params understood by the server */
  const filterParams = useMemo(() => {
    const p = {};
    if (searchWO) p.workOrder = searchWO;
    if (customerFilter) p.customer = customerFilter;
    if (machineFilter) p.machine = machineFilter;
    if (statusFilter) p.machineStatus = statusFilter;
    if (shiftFilter) p.shift = shiftFilter;
    if (fromDate) p.dateFrom = fromDate;
    if (toDate) p.dateTo = toDate;
    if (locationFilter) p.location = locationFilter;
    if (printerFilter) p.printer = printerFilter;
    return p;
  }, [searchWO, customerFilter, machineFilter, statusFilter, shiftFilter, fromDate, toDate, locationFilter, printerFilter]);

  /* page numbers reset to 1 automatically whenever filters / page size change */
  const filterKey = JSON.stringify(filterParams) + "|" + pageSize;
  const [pg, setPg] = useState({ key: "", jobs: 1, util: 1, rec: 1 });
  const cur = pg.key === filterKey ? pg : { key: filterKey, jobs: 1, util: 1, rec: 1 };
  const setPage = (name, n) => setPg({ ...cur, [name]: n });

  const needJobs = show("jobMachine") || show("jobWaste") || show("woProduction");
  const needUtil = show("machineUtil");
  const needRec  = show("allRecords");

  const summaryR = useRemote("/report/summary", filterParams, Boolean(token), authHeaders);
  const jobsR    = useRemote("/report/jobs", { ...filterParams, page: cur.jobs, limit: pageSize }, Boolean(token) && needJobs, authHeaders);
  const utilR    = useRemote("/report/utilization", { ...filterParams, page: cur.util, limit: pageSize }, Boolean(token) && needUtil, authHeaders);
  const recR     = useRemote("", { ...filterParams, page: cur.rec, limit: pageSize, withCount: 1 }, Boolean(token) && needRec, authHeaders);

  const loading =
    Boolean(token) &&
    (summaryR.loading || (needJobs && jobsR.loading) || (needUtil && utilR.loading) || (needRec && recR.loading));

  const S = summaryR.data || {};
  const totalOrders     = S.totalOrders || 0;
  const totalProduction = S.totalProduction || 0;
  const totalWastage    = S.totalWastage || 0;
  const avgWaste        = totalProduction ? ((totalWastage / totalProduction) * 100).toFixed(2) : "0.00";
  const totalRecords    = S.totalRecords || 0;
  const usedMachineNames = S.usedMachineNames || [];
  const machineProduction = S.machineProduction || [];

  const jobMachinePerf = jobsR.data?.rows || [];
  const jobsTotal      = jobsR.data?.total || 0;
  const woProduction   = jobMachinePerf.map(j => ({
    workOrder: j.workOrder, customer: j.customer, production: j.production, wastage: j.wastageTotal,
  }));
  const machineUtilization = utilR.data?.rows || [];
  const utilTotal          = utilR.data?.total || 0;
  const records            = recR.data?.data || [];
  const recTotal           = recR.data?.total || 0;

  const clearFilters = () => {
    setSearchWO(""); setCustomerFilter(""); setMachineFilter("");
    setStatusFilter(""); setShiftFilter(""); setFromDate(weekAgoStr()); setToDate("");
    setLocationFilter(""); setPrinterFilter("");
  };

  /* ══════════════════════════ EXPORT ══════════════════════════ */
  const exportExcel = async () => {
    try {
      setExporting(true);
      const [jr, ur] = await Promise.all([
        axios.get(`${API}/report/jobs`, { ...authHeaders, params: { ...filterParams, all: 1 }, timeout: 0 }),
        axios.get(`${API}/report/utilization`, { ...authHeaders, params: { ...filterParams, all: 1 }, timeout: 0 }),
      ]);
      const jobs = jr.data?.rows || [];
      const utilRows = ur.data?.rows || [];
      const woProd = jobs.map(j => ({ workOrder: j.workOrder, customer: j.customer, production: j.production, wastage: j.wastageTotal }));

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{
        "Total Orders": totalOrders,
        "Total Production (Pages)": totalProduction,
        "Total Wastage (Sheets)": totalWastage,
        "Average Waste %": avgWaste
      }]), "KPI");
      const jmpData = jobs.map(j => {
        const row = { "WO No": j.workOrder, "Customer": j.customer };
        usedMachineNames.forEach(m => { if ((j.machines[m] || 0) > 0) row[m + " Production"] = j.machines[m]; });
        return row;
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(jmpData), "Job Machine Production");
      const jwData = jobs.map(j => {
        const row = { "WO No": j.workOrder, "Customer": j.customer };
        usedMachineNames.forEach(m => { if ((j.wastage[m] || 0) > 0) row[m + " Wastage"] = j.wastage[m]; });
        return row;
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(jwData), "Job Wastage");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
        woProd.map(m => ({
          "Work Order": m.workOrder, "Customer": m.customer,
          "Production": m.production, "Wastage": m.wastage,
          "Wastage %": m.production ? ((m.wastage / m.production) * 100).toFixed(2) : "0.00"
        }))
      ), "WO Production");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
        machineProduction.map(m => ({
          Machine: m.machine, Printer: m.printer || "", Production: m.production, Wastage: m.wastage,
          "Wastage %": m.production ? ((m.wastage / m.production) * 100).toFixed(2) : "0.00"
        }))
      ), "Machine Production");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
        utilRows.map(m => {
          const row = { Date: m.date, Machine: m.machine, Printer: m.printer || "" };
          machineStatuses.forEach(s => { row[s.statusName] = fmtMinutes(m.status?.[s.statusName] || 0); });
          row["Utilization %"] = (((m.status?.["PRODUCTION"] || 0) / 60 / 24) * 100).toFixed(2);
          return row;
        })
      ), "Machine Utilization");
      XLSX.writeFile(wb, "Production_Report.xlsx");
    } catch (err) {
      console.error("Export error:", err);
    } finally {
      setExporting(false);
    }
  };

  /* All Records -> streamed by the server (handles lakhs of rows) */
  const exportRecords = async () => {
    try {
      setExporting(true);
      const res = await axios.get(`${API}/export`, {
        ...authHeaders, params: filterParams, responseType: "blob", timeout: 0,
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `Production_Records_${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Export error:", err);
    } finally {
      setExporting(false);
    }
  };

  /* ─────────────────────── RENDER ─────────────────────── */
  return (
    <div className="pr-root">
      <style>{CSS}</style>

      <div className="pr-body">

        {/* ── Filters ── */}
        <div className="pr-filter-card">
          <div className="pr-filter-title text-black">
            Filters
            <span
              className="pr-count-pill"
              style={{ marginLeft: "auto", textTransform: "none", letterSpacing: 0 }}
            >
              <span className="pr-pulse-dot"></span>
              <span>{totalRecords.toLocaleString("en-IN")} records</span>
            </span>
          </div>
          <div className="pr-filter-grid">
            <div className="pr-field">
              <label className="pr-label">WO Number</label>
              <input className="pr-input" placeholder="Search WO…" value={searchWO}
                onChange={e => setSearchWO(e.target.value)} />
            </div>
            <div className="pr-field">
              <label className="pr-label">Customer</label>
              <select className="pr-select" value={customerFilter} onChange={e => setCustomerFilter(e.target.value)}>
                <option value="">All Customers</option>
                {filterOpts.customers.map((c, i) => <option key={i}>{c}</option>)}
              </select>
            </div>
            <div className="pr-field">
              <label className="pr-label">Machine</label>
              <select className="pr-select" value={machineFilter} onChange={e => setMachineFilter(e.target.value)}>
                <option value="">All Machines</option>
                {machines.map(m => <option key={m._id} value={m.machineName}>{m.machineName}</option>)}
              </select>
            </div>
            <div className="pr-field">
              <label className="pr-label">Status</label>
              <select className="pr-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                {machineStatuses.map(s => <option key={s._id} value={s.statusName}>{s.statusName}</option>)}
              </select>
            </div>
            <div className="pr-field">
              <label className="pr-label">Shift</label>
              <select className="pr-select" value={shiftFilter} onChange={e => setShiftFilter(e.target.value)}>
                <option value="">All Shifts</option>
                <option value="Day">Day</option>
                <option value="Night">Night</option>
              </select>
            </div>
            <div className="pr-field">
              <label className="pr-label">From Date</label>
              <input type="date" className="pr-input" value={fromDate} onChange={e => setFromDate(e.target.value)} />
            </div>
            <div className="pr-field">
              <label className="pr-label">To Date</label>
              <input type="date" className="pr-input" value={toDate} onChange={e => setToDate(e.target.value)} />
            </div>
            <div className="pr-field">
              <label className="pr-label">User Location</label>
              <select className="pr-select" value={locationFilter} onChange={e => setLocationFilter(e.target.value)}>
                <option value="">All Locations</option>
                {filterOpts.locations.map((l, i) => <option key={i} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="pr-field">
              <label className="pr-label">Printer</label>
              <select className="pr-select" value={printerFilter} onChange={e => setPrinterFilter(e.target.value)}>
                <option value="">All Printers</option>
                {filterOpts.printers.map((p, i) => <option key={i} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="pr-field">
              <label className="pr-label">&nbsp;</label>
              <button className="pr-clear-btn" onClick={clearFilters}>✕ Clear</button>
            </div>
            <div className="pr-field">
              <label className="pr-label">Show Tables</label>
              <TableVisibilityDropdown visible={visibleTables} setVisible={setVisibleTables} />
            </div>
            <div className="pr-field">
              <label className="pr-label">&nbsp;</label>
              <button className="pr-export-btn" onClick={exportExcel}>⬇ Export Excel</button>
            </div>
          </div>
        </div>

        {/* ══ KPI ══ */}
        <SectionHead icon={Icons.Gauge} color="blue" title="KPI Overview" />
        <div className="pr-kpi-grid">
          <div className="pr-kpi">
            <div className="pr-kpi-label">Total Orders</div>
            <div className="pr-kpi-value info">{totalOrders.toLocaleString("en-IN")}</div>
          </div>
          <div className="pr-kpi">
            <div className="pr-kpi-label">Total Production</div>
            <div className="pr-kpi-value success">{totalProduction.toLocaleString("en-IN")}</div>
          </div>
          <div className="pr-kpi">
            <div className="pr-kpi-label">Total Wastage</div>
            <div className="pr-kpi-value danger">{totalWastage.toLocaleString("en-IN")}</div>
          </div>
          <div className="pr-kpi">
            <div className="pr-kpi-label">Avg Waste %</div>
            <div className="pr-kpi-value danger">{avgWaste}%</div>
          </div>
          <div className="pr-kpi">
            <div className="pr-kpi-label">Total Records</div>
            <div className="pr-kpi-value">{totalRecords.toLocaleString("en-IN")}</div>
          </div>
        </div>

        {/* ══ Jobwise Machine Production ══ */}
        {show("jobMachine") && (
          <>
            <SectionHead icon={Icons.Reel} color="blue" title="Jobwise Machine Production" />
            <div className="pr-table-card">
              <div className="pr-table-wrap">
                {jobMachinePerf.length === 0
                  ? <div className="pr-empty">No data</div>
                  : (
                    <table className="pr-table">
                      <thead>
                        <tr>
                          <th>#</th><th>WO No</th><th>Customer</th>
                          {usedMachineNames.map(m => (
                            <th key={m}>
                              <span title={m} style={{
                                cursor: "pointer", display: "inline-block",
                                maxWidth: expanded === m + "mh" ? 300 : 90,
                                overflow: "hidden", textOverflow: "ellipsis",
                                whiteSpace: expanded === m + "mh" ? "normal" : "nowrap",
                                verticalAlign: "bottom"
                              }}
                              onClick={() => setExpanded(expanded === m + "mh" ? null : m + "mh")}>
                                {m} (Prod)
                              </span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {jobMachinePerf.map((j, i) => (
                          <tr key={j.workOrder + "-" + i}>
                            <td>{(cur.jobs - 1) * pageSize + i + 1}</td>
                            <td><b>{j.workOrder}</b></td>
                            <td><TruncCell text={j.customer} id={"jmp" + i} expanded={expanded} setExpanded={setExpanded} /></td>
                            {usedMachineNames.map(m => (
                              <td key={m}>{(j.machines[m] || 0) > 0 ? Number(j.machines[m]).toLocaleString("en-IN") : <span style={{color:"#94a3b8"}}>—</span>}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
              </div>
              {jobsTotal > 0 && (
                <Pager page={cur.jobs} total={jobsTotal} size={pageSize}
                  onPage={(n) => setPage("jobs", n)} onSize={setPageSize} />
              )}
            </div>
          </>
        )}

        {/* ══ Jobwise Wastage ══ */}
        {show("jobWaste") && (
          <>
            <SectionHead icon={Icons.Alert} color="amber" title="Jobwise Wastage" />
            <div className="pr-table-card">
              <div className="pr-table-wrap">
                {jobMachinePerf.length === 0
                  ? <div className="pr-empty">No data</div>
                  : (
                    <table className="pr-table">
                      <thead>
                        <tr>
                          <th>#</th><th>WO No</th><th>Customer</th>
                          {usedMachineNames.map(m => (
                            <th key={m}>
                              <span title={m} style={{
                                cursor: "pointer", display: "inline-block",
                                maxWidth: expanded === m + "wh" ? 300 : 90,
                                overflow: "hidden", textOverflow: "ellipsis",
                                whiteSpace: expanded === m + "wh" ? "normal" : "nowrap",
                                verticalAlign: "bottom"
                              }}
                              onClick={() => setExpanded(expanded === m + "wh" ? null : m + "wh")}>
                                {m} (Waste)
                              </span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {jobMachinePerf.map((j, i) => (
                          <tr key={j.workOrder + "-" + i}>
                            <td>{(cur.jobs - 1) * pageSize + i + 1}</td>
                            <td><b>{j.workOrder}</b></td>
                            <td><TruncCell text={j.customer} id={"jw" + i} expanded={expanded} setExpanded={setExpanded} /></td>
                            {usedMachineNames.map(m => (
                              <td key={m}>{(j.wastage[m] || 0) > 0 ? Number(j.wastage[m]).toLocaleString("en-IN") : <span style={{color:"#94a3b8"}}>—</span>}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
              </div>
              {jobsTotal > 0 && (
                <Pager page={cur.jobs} total={jobsTotal} size={pageSize}
                  onPage={(n) => setPage("jobs", n)} onSize={setPageSize} />
              )}
            </div>
          </>
        )}

        {/* ══ WO Production ══ */}
        {show("woProduction") && (
          <>
            <SectionHead icon={Icons.Factory} color="green" title="Work Order Production" />
            <div className="pr-table-card">
              <div className="pr-table-wrap">
                {woProduction.length === 0
                  ? <div className="pr-empty">No data</div>
                  : (
                    <table className="pr-table">
                      <thead>
                        <tr>
                          <th>#</th><th>Work Order</th><th>Customer</th>
                          <th>Production</th><th>Wastage</th><th>Wastage %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {woProduction.map((m, i) => {
                          const pct = m.production ? ((m.wastage / m.production) * 100).toFixed(2) : "0.00";
                          return (
                            <tr key={m.workOrder + "-" + i}>
                              <td>{(cur.jobs - 1) * pageSize + i + 1}</td>
                              <td><b>{m.workOrder}</b></td>
                              <td><TruncCell text={m.customer} id={"wo" + i} expanded={expanded} setExpanded={setExpanded} /></td>
                              <td>{m.production.toLocaleString("en-IN")}</td>
                              <td>{m.wastage.toLocaleString("en-IN")}</td>
                              <td className={Number(pct) > 5 ? "waste-bad" : "waste-good"}>{pct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
              </div>
              {jobsTotal > 0 && (
                <Pager page={cur.jobs} total={jobsTotal} size={pageSize}
                  onPage={(n) => setPage("jobs", n)} onSize={setPageSize} />
              )}
            </div>
          </>
        )}

        {/* ══ Machine Production ══ */}
        {show("machineProd") && (
          <>
            <SectionHead icon={Icons.Reel} color="purple" title="Machine Production" />
            <div className="pr-table-card">
              <div className="pr-table-wrap">
                {machineProduction.length === 0
                  ? <div className="pr-empty">No data</div>
                  : (
                    <table className="pr-table">
                      <thead>
                        <tr><th>#</th><th>Machine</th><th>Printer</th><th>Production</th><th>Wastage</th><th>Wastage %</th></tr>
                      </thead>
                      <tbody>
                        {machineProduction.map((m, i) => {
                          const pct = m.production ? ((m.wastage / m.production) * 100).toFixed(2) : "0.00";
                          return (
                            <tr key={i}>
                              <td>{i + 1}</td>
                              <td><b>{m.machine}</b></td>
                              <td>{m.printer || <span style={{color:"#94a3b8"}}>—</span>}</td>
                              <td>{m.production.toLocaleString("en-IN")}</td>
                              <td>{m.wastage.toLocaleString("en-IN")}</td>
                              <td className={Number(pct) > 5 ? "waste-bad" : "waste-good"}>{pct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
              </div>
            </div>
          </>
        )}

        {/* ══ Machine Utilization ══ */}
        {show("machineUtil") && (
          <>
            <SectionHead icon={Icons.Gauge} color="green" title="Machine Utilization (Date-wise)" />
            <div className="pr-table-card">
              <div className="pr-table-wrap">
                {machineUtilization.length === 0
                  ? <div className="pr-empty">No data</div>
                  : (
                    <table className="pr-table">
                      <thead>
                        <tr>
                          <th>#</th><th>Date</th><th>Machine</th><th>Printer</th>
                          {machineStatuses.map(s => <th key={s._id}>{s.statusName}</th>)}
                          <th>Utilization %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {machineUtilization.map((m, i) => {
                          const prodMins = m.status?.["PRODUCTION"] || 0;
                          const util = ((prodMins / 60 / 24) * 100).toFixed(2);
                          return (
                            <tr key={i}>
                              <td>{(cur.util - 1) * pageSize + i + 1}</td>
                              <td>{m.date}</td>
                              <td><b>{m.machine}</b></td>
                              <td>{m.printer || <span style={{color:"#94a3b8"}}>—</span>}</td>
                              {machineStatuses.map(s => (
                                <td key={s._id}>{fmtMinutes(m.status?.[s.statusName] || 0)}</td>
                              ))}
                              <td className={Number(util) > 50 ? "util-good" : "util-bad"}>{util}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
              </div>
              {utilTotal > 0 && (
                <Pager page={cur.util} total={utilTotal} size={pageSize}
                  onPage={(n) => setPage("util", n)} onSize={setPageSize} />
              )}
            </div>
          </>
        )}

        {/* ══ All Records ══ */}
        {show("allRecords") && (
          <>
            <SectionHead icon={Icons.Search} color="purple" title={`All Records (${recTotal.toLocaleString("en-IN")})`} />
            <div className="pr-table-card">
              <div className="pr-table-wrap">
                {records.length === 0
                  ? <div className="pr-empty">No records match your filters</div>
                  : (
                    <table className="pr-table">
                      <thead>
                        <tr>
                          <th>#</th><th>Date</th><th>WO No</th><th>Shift</th>
                          <th>Activity</th><th>Machine</th><th>Status</th>
                          <th>Customer</th><th>Item</th>
                          <th>From</th><th>To</th>
                          <th>Pages</th><th>Wastage</th><th>Waste %</th>
                          <th>Reason</th><th>Operator</th>
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((item, i) => (
                          <tr key={item._id || i}>
                            <td>{(cur.rec - 1) * pageSize + i + 1}</td>
                            <td>{fmtDate(item.productionDate)}</td>
                            <td><b>{item.woNumber || "—"}</b></td>
                            <td>
                              <span className={`pr-badge ${item.shift === "Night" ? "pr-shift-night" : "pr-shift-day"}`}>
                                {item.shift || "—"}
                              </span>
                            </td>
                            <td><TruncCell text={item.activityId?.activityName || item.activityName} id={"act" + i} expanded={expanded} setExpanded={setExpanded} /></td>
                            <td>{item.machineId?.machineName || item.machineName || "—"}</td>
                            <td><StatusBadge status={item.machineStatus} /></td>
                            <td><TruncCell text={item.customerName} id={"cust" + i} expanded={expanded} setExpanded={setExpanded} /></td>
                            <td><TruncCell text={item.materialType} id={"mat" + i} expanded={expanded} setExpanded={setExpanded} /></td>
                            <td>{fmtTime(item.fromTime)}</td>
                            <td>{fmtTime(item.toTime)}</td>
                            <td>{item.totalPages || "—"}</td>
                            <td>{item.wastageSheets || "—"}</td>
                            <td className={Number(item.wastePercentage) > 5 ? "waste-bad" : item.wastePercentage ? "waste-good" : ""}>
                              {item.wastePercentage ? `${item.wastePercentage}%` : "—"}
                            </td>
                            <td><TruncCell text={item.reason} id={"rsn" + i} expanded={expanded} setExpanded={setExpanded} /></td>
                            <td>{item.enteredBy || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
              </div>
              {recTotal > 0 && (
                <Pager page={cur.rec} total={recTotal} size={pageSize}
                  onPage={(n) => setPage("rec", n)} onSize={setPageSize} />
              )}
            </div>
          </>
        )}

      </div>

      {(loading || exporting) && (
        <div className="pr-loader-overlay">
          <div className="pr-loader-box">
            <div className="pr-spinner" />
            <span className="pr-loader-text">{exporting ? "Preparing export…" : "Loading production report…"}</span>
          </div>
        </div>
      )}
    </div>
  );
}
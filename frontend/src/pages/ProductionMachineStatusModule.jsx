import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { jwtDecode } from "jwt-decode";
import * as XLSX from "xlsx";
import Swal from "sweetalert2";
import XLSXS from "xlsx-js-style"; // writes colours / fonts / borders (used by Excel (Process) only)
import BASE_URL from "../config/api";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  FiCalendar, FiSun, FiLayers, FiCpu, FiPrinter, FiHash, FiUser, FiBox,
  FiMaximize, FiClock, FiActivity, FiBookOpen, FiTrash2, FiPercent,
  FiAlertTriangle, FiMessageSquare, FiMapPin, FiSave, FiX, FiPlus, FiEdit2,
  FiEdit3, FiFilter, FiDownload, FiFileText, FiList, FiBarChart2,
  FiChevronsLeft, FiChevronLeft, FiChevronRight, FiChevronsRight, FiUpload
} from "react-icons/fi";

/* ── field icons (presentation only) ── */
const PMS_ICONS = {
  "Date": FiCalendar, "From Date": FiCalendar, "To Date": FiCalendar, "Month": FiCalendar,
  "Shift": FiSun, "Activity": FiLayers, "Machine": FiCpu,
  "Printer Name": FiPrinter, "Printer": FiPrinter,
  "WO Number": FiHash, "Customer": FiUser, "Item / Material": FiBox, "Paper Size": FiMaximize,
  "From Time": FiClock, "To Time": FiClock, "From": FiClock, "To": FiClock,
  "Machine Status": FiActivity, "Status": FiActivity,
  "Total Pages": FiBookOpen, "Wastage Sheets": FiTrash2, "Waste %": FiPercent,
  "Reason for Wastage": FiAlertTriangle, "Reason": FiMessageSquare, "Remarks": FiMessageSquare,
  "User Location": FiMapPin
};
const PIcon = ({ name }) => {
  const Icon = PMS_ICONS[name];
  return Icon ? <Icon className="pms-ico" aria-hidden="true" /> : null;
};

/* ── summary report helpers ── */
const getDurationMins = (from, to) => {
  if (!from || !to) return 0;
  const [fh, fm] = from.split(":").map(Number);
  const [th, tm] = to.split(":").map(Number);
  let mins = (th * 60 + tm) - (fh * 60 + fm);
  if (mins <= 0) mins += 24 * 60; // crosses midnight
  return mins;
};

const formatHMS = (m) => {
  const total = Math.round((m || 0) * 60);
  const h = Math.floor(total / 3600);
  const min = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return `${h}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

/* ── dynamic machine-hours status helpers ── */
const normStatus = (s) => String(s || "").trim().toLowerCase();
const isProductionStatus = (s) => ["production", "working"].includes(normStatus(s));
const statusColLabel = (label) =>
  /time$/i.test(label.trim()) ? label.trim() : `${label.trim()} Time`;

const truncateText = (text, length = 25) => {
  if (!text) return "-";
  return text.length > length ? text.substring(0, length) + "..." : text;
};

/* ── table pagination bar (presentational) ── */
const PAGE_SIZES = [10, 25, 50, 100, 200, 500];
const Pagination = ({ page, totalPages, pageSize, total, onPage, onPageSize }) => {
  const [jump, setJump] = useState("");
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  const nums = new Set([1, totalPages]);
  for (let n = page - 2; n <= page + 2; n++) if (n >= 1 && n <= totalPages) nums.add(n);
  const items = [];
  let prev = 0;
  [...nums].sort((a, b) => a - b).forEach((n) => {
    if (n - prev > 1) items.push("gap-" + n);
    items.push(n);
    prev = n;
  });

  const goJump = () => {
    onPage(Math.min(Math.max(parseInt(jump, 10) || 1, 1), totalPages));
    setJump("");
  };

  return (
    <div className="pms-pager">
      <div className="pms-pager-info">
        Showing {start.toLocaleString("en-IN")}–{end.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} records
      </div>

      <div className="pms-pager-nav">
        <button type="button" className="pms-pg-btn" disabled={page <= 1} onClick={() => onPage(1)} title="First page" aria-label="First page"><FiChevronsLeft /></button>
        <button type="button" className="pms-pg-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} title="Previous page" aria-label="Previous page"><FiChevronLeft /></button>
        {items.map((it) =>
          typeof it === "string" ? (
            <span key={it} className="pms-pager-gap">…</span>
          ) : (
            <button
              key={it}
              type="button"
              className={`pms-pg-btn ${it === page ? "active" : ""}`}
              onClick={() => onPage(it)}
              aria-current={it === page ? "page" : undefined}
            >
              {it.toLocaleString("en-IN")}
            </button>
          )
        )}
        <button type="button" className="pms-pg-btn" disabled={page >= totalPages} onClick={() => onPage(page + 1)} title="Next page" aria-label="Next page"><FiChevronRight /></button>
        <button type="button" className="pms-pg-btn" disabled={page >= totalPages} onClick={() => onPage(totalPages)} title="Last page" aria-label="Last page"><FiChevronsRight /></button>
      </div>

      <div className="pms-pager-extra">
        <span className="pms-pager-jump">
          <input
            className="pms-input"
            type="text" inputMode="decimal"
            min="1"
            max={totalPages}
            value={jump}
            placeholder={`Page / ${totalPages.toLocaleString("en-IN")}`}
            onChange={(e) => setJump(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); goJump(); } }}
            aria-label="Jump to page"
          />
          <button type="button" className="pms-pg-btn" onClick={goJump}>Go</button>
        </span>
        <select
          className="pms-select"
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
          aria-label="Rows per page"
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>{n} / page</option>
          ))}
        </select>
      </div>
    </div>
  );
};

/* ── Professional Theme (with richer table header color & sharp field visibility) ── */
const CSS = `
  /* font loaded locally */

  .pms-root {
    --bg: #f4f6f8;
    --panel: #ffffff;
    --panel-soft: #f8fafb;
    --line: #e2e8f0;
    --line-dark: #b8c3cd;
    --text: #111827;
    --muted: #334155;
    --hint: #64748b;
    --teal: #0f4c5c;
    --teal-dark: #0b3540;
    --teal-soft: #e7f1f3;
    --accent: #e0592a;
    --accent-dark: #c74a1f;
    --green-soft: #e8f6ef;
    --green-text: #1d6b47;
    --red: #d64545;
    --red-soft: #fdecec;
    --red-text: #a12d2d;
    --amber-soft: #fff4e0;
    --amber-text: #8a5a12;
    --blue-soft: #eaf1fb;
    --blue-text: #1f5f99;
    --slate-soft: #eef1f4;
    --slate: #4b5863;
    min-height: 100vh;
    background: var(--bg);
    color: var(--text);
    font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, Arial, sans-serif;
    font-size: 13.5px;
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
  }
  .pms-root * { box-sizing: border-box; }

  /* ───────── Header ───────── */
  .pms-header {
    background: var(--panel);
    color: var(--text);
    padding: 12px 24px;
    border-bottom: 1px solid var(--line);
  }
  .pms-header-inner {
    max-width: 100%; margin: 0 auto;
    display: flex; justify-content: flex-end; align-items: center;
    gap: 18px; flex-wrap: wrap;
    position: relative; min-height: 44px;
  }
  .pms-header-inner > div:first-child {
    position: absolute; left: 50%; top: 50%;
    transform: translate(-50%, -50%);
    text-align: center; white-space: nowrap;
  }
  .pms-title {
    font-size: 20px; font-weight: 700; margin: 0; color: var(--text); letter-spacing: -0.2px;
    display: flex; align-items: center; justify-content: center; gap: 10px;
  }
  .pms-subtitle { margin-top: 2px; color: var(--muted); font-size: 13px; font-weight: 500; }

  .pms-body { max-width: 1580px; margin: 0 auto; padding: 18px 24px 32px; }

  /* ───────── Cards ───────── */
  .pms-card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
    box-shadow: 0 1px 3px rgba(16, 24, 40, 0.05);
    overflow: hidden;
    margin-bottom: 18px;
  }
  .pms-card-head {
    background: var(--panel);
    color: var(--text);
    padding: 14px 20px;
    border-bottom: 1px solid var(--line);
    display: flex; justify-content: space-between; align-items: center;
    gap: 12px; flex-wrap: wrap;
  }
  .pms-card-title { font-size: 16px; font-weight: 700; color: var(--text); display: flex; align-items: center; gap: 8px; }
  .pms-card-title .pms-ico { color: var(--teal); width: 17px; height: 17px; }
  .pms-card-note  { color: var(--muted); font-size: 12px; font-weight: 500; margin-top: 2px; }

  .pms-edit-badge {
    background: var(--amber-soft); color: var(--amber-text);
    border: 1px solid #f3d9a4; border-radius: 999px;
    padding: 3px 12px; font-size: 11.5px; font-weight: 600;
  }

  .pms-form-body { padding: 16px 20px; background: var(--panel); }

  /* ───────── Entry sections ───────── */
  .pms-section {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 12px 16px 14px;
    margin-bottom: 12px;
  }
  .pms-section-title {
    display: flex; align-items: center; gap: 8px;
    color: var(--text);
    font-size: 13.5px; font-weight: 700;
    padding-bottom: 10px; margin-bottom: 12px;
    border-bottom: 1px solid var(--line);
  }
  .pms-section-title .pms-ico { width: 16px; height: 16px; color: var(--teal); }

  .pms-grid   { display: grid; grid-template-columns: repeat(5, minmax(140px, 1fr)); gap: 12px 14px; }
  .pms-grid-4 { grid-template-columns: repeat(4, minmax(150px, 1fr)); }
  .pms-grid-remarks { grid-template-columns: 1fr 260px; }
  @media (min-width: 1400px) {
    .pms-grid-7 { grid-template-columns: repeat(7, minmax(0, 1fr)); }
  }

  .pms-field { display: flex; flex-direction: column; gap: 5px; }
  
  /* ── Enhanced Field Labels ── */
  .pms-label {
    display: flex; align-items: center; gap: 6px;
    color: #1f2937;
    font-size: 11.5px; font-weight: 650;
    text-transform: uppercase; letter-spacing: 0.04em;
  }
  .pms-label .pms-ico { width: 14px; height: 14px; color: var(--teal); flex-shrink: 0; }
  .pms-req { color: var(--red); margin-left: 2px; font-weight: 700; }

  /* ── Enhanced Input Field Visibility ── */
  .pms-input, .pms-select, .pms-textarea {
    width: 100%;
    min-height: 38px;
    border: 1px solid var(--line-dark);
    border-radius: 5px;
    background: #ffffff;
    color: #0f172a;
    padding: 6px 11px;
    font-family: inherit;
    font-size: 13.5px;
    font-weight: 550;
    outline: none;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .pms-select { cursor: pointer; }
  .pms-textarea { resize: vertical; line-height: 1.45; min-height: 56px; }
  .pms-input::placeholder, .pms-textarea::placeholder { color: #94a3b8; font-weight: 400; }
  .pms-input:hover, .pms-select:hover, .pms-textarea:hover { border-color: #64748b; }
  .pms-input:focus, .pms-select:focus, .pms-textarea:focus {
    border-color: var(--teal);
    box-shadow: 0 0 0 3px rgba(15, 76, 92, 0.16);
  }
  .pms-input:disabled, .pms-select:disabled {
    background: #f1f5f9; color: #475569; border-color: #cbd5e1;
    opacity: 1; cursor: not-allowed; font-weight: 600;
  }
  .pms-readonly {
    background: #f0f7f9 !important;
    color: var(--teal-dark) !important;
    border-color: #93c5cf !important;
    font-weight: 650 !important;
  }

  .pms-actions { display: flex; gap: 10px; justify-content: flex-end; align-items: end; }

  /* ───────── Buttons (Colors untouched) ───────── */
  .pms-btn {
    min-height: 36px;
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    border: 1px solid transparent;
    border-radius: 4px;
    padding: 0 18px;
    font-family: inherit;
    font-size: 13.5px; font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  }
  .pms-btn-save   { background: var(--accent); color: #ffffff; }
  .pms-btn-save:hover   { background: var(--accent-dark); }
  .pms-btn-update { background: var(--teal); color: #ffffff; }
  .pms-btn-update:hover { background: var(--teal-dark); }
  .pms-btn-cancel { background: #ffffff; color: var(--text); border-color: var(--line-dark); }
  .pms-btn-cancel:hover { background: var(--panel-soft); border-color: #aab5be; }

  /* ───────── Record / summary header ───────── */
  .pms-record-head {
    background: var(--panel);
    color: var(--text);
    padding: 14px 20px;
    border-bottom: 1px solid var(--line);
    display: flex; justify-content: flex-end; align-items: center;
    position: relative; min-height: 58px;
  }
  .pms-record-head > div:first-child {
    position: absolute; left: 50%; top: 50%;
    transform: translate(-50%, -50%);
    text-align: center; white-space: nowrap;
  }
  .pms-record-head .pms-card-title { justify-content: center; }
  .pms-count {
    background: var(--teal-soft); color: var(--teal);
    padding: 4px 12px; border-radius: 999px;
    font-size: 12px; font-weight: 600;
  }
  @media (max-width: 768px) {
    .pms-record-head { flex-direction: column; justify-content: center; gap: 8px; }
    .pms-record-head > div:first-child { position: static; transform: none; white-space: normal; }
  }

  /* ───────── Moderately Increased Light Header Color ───────── */
  .pms-table-wrap { max-height: 540px; overflow: auto; background: #ffffff; border-radius: 0 0 6px 6px; }
  .pms-table { width: 100%; border-collapse: collapse; white-space: nowrap; font-size: 13px; }
  
  /* Increased color depth for crisp light header visibility */
  .pms-table th {
    position: sticky; top: 0; z-index: 3;
    background: #dbe5ed !important;
    color: #0f2238 !important;
    padding: 11px 12px; text-align: left;
    font-size: 11.5px; font-weight: 700;
    text-transform: uppercase; letter-spacing: 0.04em;
    border: 1px solid #b2c4d4 !important;
    box-shadow: inset 0 -1px 0 #b2c4d4;
  }
  .pms-table td {
    padding: 9px 12px;
    border: 1px solid #e2e8f0;
    vertical-align: middle; color: #1e293b; font-weight: 500;
  }
  .pms-table tbody tr:nth-child(even) { background: #f8fafc; }
  .pms-table tbody tr:hover { background: #eef4f6; }

  .pms-status {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 88px; border-radius: 999px; padding: 3px 10px;
    font-size: 11.5px; font-weight: 600;
  }
  .pms-status-production { background: var(--green-soft); color: var(--green-text); }
  .pms-status-idle       { background: var(--amber-soft); color: var(--amber-text); }
  .pms-status-breakdown  { background: var(--red-soft);   color: var(--red-text); }
  .pms-status-default    { background: var(--slate-soft); color: var(--slate); }

  .pms-shift { display: inline-flex; padding: 3px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 600; }
  .pms-shift-day   { background: var(--amber-soft); color: var(--amber-text); }
  .pms-shift-night { background: var(--blue-soft);  color: var(--blue-text); }

  .pms-table-actions { display: flex; gap: 6px; }
  .pms-small-btn {
    display: inline-flex; align-items: center; gap: 5px;
    background: #ffffff; border: 1px solid var(--line-dark); border-radius: 4px;
    min-height: 28px; padding: 0 10px;
    font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
    transition: background 0.12s ease, border-color 0.12s ease;
  }
  .pms-edit-btn   { color: var(--teal); }
  .pms-edit-btn:hover   { background: var(--teal-soft); border-color: #b9d3d9; }
  .pms-delete-btn { color: var(--red-text); }
  .pms-delete-btn:hover { background: var(--red-soft); border-color: #f1b8b8; }

  .pms-muted     { color: #94a3b8; }
  .pms-wrap-text { max-width: 180px; white-space: normal; color: #334155; font-size: 12px; }
  .pms-empty     { padding: 46px; text-align: center; color: #64748b; font-weight: 550; }

  /* ───────── Idle / Breakdown slots ───────── */
  .ts-section {
    background: #f8fafc;
    border: 1px dashed #94a3b8;
    border-radius: 6px;
    padding: 12px 16px 14px;
    margin-bottom: 12px;
  }
  .ts-section-title {
    display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
    color: var(--text);
    font-size: 13.5px; font-weight: 700;
    margin-bottom: 12px;
  }
  .ts-section-title .pms-ico { width: 16px; height: 16px; color: var(--teal); }
  .ts-section-title span { color: var(--muted); }
  .ts-slot-row {
    display: grid;
    grid-template-columns: 180px 120px 120px 1fr 32px;
    gap: 10px; align-items: end;
    margin-bottom: 8px;
    background: #ffffff;
    border: 1px solid var(--line-dark);
    border-radius: 6px;
    padding: 8px 12px;
  }
  .ts-add-btn {
    display: inline-flex; align-items: center; gap: 6px;
    background: #ffffff; color: var(--teal);
    border: 1px solid var(--teal); border-radius: 4px;
    padding: 6px 14px;
    font-family: inherit; font-size: 13px; font-weight: 600;
    cursor: pointer; margin-top: 2px;
    transition: background 0.15s ease;
  }
  .ts-add-btn:hover { background: var(--teal-soft); }
  .ts-add-btn .pms-ico { color: var(--teal); }
  .ts-remove-btn {
    width: 32px; height: 32px;
    background: #ffffff; color: var(--red-text);
    border: 1px solid var(--line-dark); border-radius: 4px;
    font-size: 17px; font-weight: 600; cursor: pointer;
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .ts-remove-btn:hover { background: var(--red-soft); border-color: #f1b8b8; }
  .ts-slot-label {
    background: var(--teal-soft); color: var(--teal);
    border-radius: 999px; padding: 1px 8px;
    font-size: 10.5px; font-weight: 600;
    margin-bottom: 3px; display: inline-block; width: fit-content;
  }
  .ts-empty-hint { color: var(--muted); font-size: 12.5px; font-weight: 500; padding: 4px 0 6px; }

  /* ───────── Filters panel ───────── */
  .pms-root .card {
    background: var(--panel) !important;
    border: 1px solid var(--line) !important;
    border-radius: 8px !important;
    box-shadow: 0 1px 3px rgba(16, 24, 40, 0.05) !important;
    padding: 14px 16px 16px !important;
    margin: 16px 0 18px !important;
  }
  .pms-root .card h5 {
    display: flex; align-items: center; gap: 8px;
    font-size: 15px; font-weight: 700; color: var(--text);
    margin: 0 0 12px !important; padding-bottom: 10px;
    border-bottom: 1px solid var(--line);
    text-align: left !important;
  }
  .pms-root .card h5 .pms-ico { color: var(--teal); width: 16px; height: 16px; }
  .pms-root .card .row { --bs-gutter-x: 12px; --bs-gutter-y: 10px; }
  .pms-root .form-label {
    display: flex; align-items: center; gap: 6px;
    color: #1f2937 !important;
    font-size: 11px; font-weight: 650;
    text-transform: uppercase; letter-spacing: 0.04em;
    margin-bottom: 4px !important;
  }
  .pms-root .form-label .pms-ico { width: 13px; height: 13px; color: var(--teal); }
  .pms-root .form-control,
  .pms-root .form-select {
    min-height: 36px;
    padding: 6px 10px;
    font-family: inherit;
    font-size: 13px; font-weight: 550;
    color: #0f172a;
    background-color: #ffffff;
    border: 1px solid var(--line-dark) !important;
    border-radius: 4px;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
  }
  .pms-root .form-select { padding-right: 28px; }
  .pms-root .form-control:focus,
  .pms-root .form-select:focus {
    border-color: var(--teal) !important;
    box-shadow: 0 0 0 3px rgba(15, 76, 92, 0.16);
  }

  /* Buttons remain untouched */
  .pms-root .btn {
    min-height: 36px;
    display: inline-flex; align-items: center; justify-content: center;
    padding: 5px 10px;
    font-family: inherit;
    font-size: 12.5px; font-weight: 600;
    border-radius: 4px;
    box-shadow: none;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .pms-root .btn-danger  { background: #ffffff; color: var(--red-text); border: 1px solid var(--line-dark); }
  .pms-root .btn-danger:hover  { background: var(--red-soft); color: var(--red-text); border-color: #f1b8b8; }
  .pms-root .btn-success { background: var(--teal); color: #ffffff; border: 1px solid var(--teal); }
  .pms-root .btn-success:hover { background: var(--teal-dark); color: #ffffff; border-color: var(--teal-dark); }
  .pms-root .btn-primary { background: var(--accent); color: #ffffff; border: 1px solid var(--accent); }
  .pms-root .btn-primary:hover { background: var(--accent-dark); color: #ffffff; border-color: var(--accent-dark); }
  @media (min-width: 768px) {
    .pms-root .card .row > [class*="col-md-"] { flex: 0 0 auto; width: 12.5%; }
  }

  /* ───────── Icons ───────── */
  .pms-ico { width: 15px; height: 15px; flex-shrink: 0; vertical-align: -2px; }

  /* ───────── View toggle ───────── */
  .pms-toggle-wrap { display: flex; justify-content: center; margin: 0 0 16px; }
  .pms-toggle {
    display: inline-flex; gap: 4px; padding: 4px;
    background: var(--panel); border: 1px solid var(--line); border-radius: 8px;
  }
  .pms-toggle .pms-btn { min-width: 170px; }
  .pms-toggle .pms-btn-cancel { background: transparent; border-color: transparent; color: var(--muted); }
  .pms-toggle .pms-btn-cancel:hover { background: var(--panel-soft); color: var(--text); }

  /* ───────── Summary Table (Moderately Increased Header Tone) ───────── */
  .pms-summary-table { font-size: 13px; }
  .pms-summary-table thead th {
    background: #dbe5ed !important;
    color: #0f2238 !important;
    text-align: center; white-space: normal; height: 38px; padding: 6px 8px;
    border: 1px solid #b2c4d4 !important;
  }
  .pms-summary-table thead tr:nth-child(2) th { top: 38px; background: #cbdbe6 !important; }
  .pms-summary-table thead tr:nth-child(3) th { top: 76px; background: #c0d2df !important; }
  .pms-summary-table td { padding: 8px; border: 1px solid #e2e8f0; }
  .pms-sum-center { text-align: center; font-weight: 600; }
  .pms-sum-num { text-align: right; font-variant-numeric: tabular-nums; }
  .pms-sum-time { text-align: center; font-variant-numeric: tabular-nums; }
  .pms-sum-remarks { max-width: 150px; text-align: center; font-size: 12px; color: var(--muted); cursor: pointer; overflow: hidden; text-overflow: ellipsis; }

  /* ───────── Pagination ───────── */
  .pms-pager {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 12px; padding: 10px 16px;
    border-top: 1px solid var(--line);
    background: var(--panel);
  }
  .pms-pager-info { color: var(--muted); font-size: 12.5px; font-weight: 550; }
  .pms-pager-nav, .pms-pager-extra, .pms-pager-jump { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
  .pms-pg-btn {
    min-width: 32px; min-height: 32px; padding: 0 9px;
    border: 1px solid var(--line-dark); border-radius: 4px;
    background: #ffffff; color: var(--text);
    font-family: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    transition: background 0.12s ease, border-color 0.12s ease;
  }
  .pms-pg-btn:hover:not(:disabled) { background: var(--teal-soft); border-color: #b9d3d9; color: var(--teal); }
  .pms-pg-btn.active { background: var(--teal); border-color: var(--teal); color: #ffffff; }
  .pms-pg-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .pms-pager-gap { color: var(--hint); font-weight: 600; padding: 0 4px; }
  .pms-pager .pms-input, .pms-pager .pms-select { min-height: 32px; width: auto; padding: 4px 8px; font-size: 12.5px; }
  .pms-pager .pms-input { width: 120px; }

  /* ───────── Responsive ───────── */
  @media (max-width: 1200px) {
    .pms-grid, .pms-grid-4 { grid-template-columns: repeat(3, minmax(160px, 1fr)); }
    .pms-grid-remarks { grid-template-columns: 1fr; }
    .ts-slot-row { grid-template-columns: 1fr 1fr 1fr 1fr 32px; }
  }
  @media (max-width: 768px) {
    .pms-header, .pms-body { padding-left: 14px; padding-right: 14px; }
    .pms-grid, .pms-grid-4 { grid-template-columns: 1fr; }
    .pms-actions { justify-content: stretch; flex-direction: column; }
    .pms-btn { width: 100%; }
    .ts-slot-row { grid-template-columns: 1fr; }
    .pms-header-inner { justify-content: center; flex-direction: column; min-height: 0; }
    .pms-header-inner > div:first-child { position: static; transform: none; white-space: normal; }
  }

  /* =====================================================================
     page entrance animation (appended, css only)
     ===================================================================== */
  @keyframes pgfadeup {
    from { opacity: 0; transform: translatey(18px); }
    to   { opacity: 1; transform: translatey(0); }
  }
  @keyframes pgfadedown {
    from { opacity: 0; transform: translatey(-14px); }
    to   { opacity: 1; transform: translatey(0); }
  }
  @keyframes pgfade {
    from { opacity: 0; }
    to   { opacity: 1; }
  }
  @keyframes pgrow {
    from { opacity: 0; transform: translatey(8px); }
    to   { opacity: 1; transform: translatey(0); }
  }

  /* page container (fade only) */
  .pms-root { animation: pgfade 0.45s ease-out backwards; }

  /* entry form card */
  .pms-root .pms-body > .pms-card:first-child {
    animation: pgfadeup 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.1s backwards;
  }

  /* form sections: staggered (also plays when production sections appear) */
  .pms-root .pms-section,
  .pms-root .ts-section { animation: pgfadeup 0.45s ease-out backwards; }
  .pms-root .pms-form-body > .pms-section:nth-child(1) { animation-delay: 0.25s; }
  .pms-root .pms-form-body > .pms-section:nth-child(2) { animation-delay: 0.33s; }
  .pms-root .pms-form-body > .pms-section:nth-child(3) { animation-delay: 0.41s; }
  .pms-root .ts-slot-row { animation: pgrow 0.3s ease-out backwards; }

  /* filters card */
  .pms-root .card {
    animation: pgfadeup 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.3s backwards;
  }

  /* view toggle */
  .pms-root .pms-toggle-wrap {
    animation: pgfadedown 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.4s backwards;
  }

  /* records / summary card */
  .pms-root .pms-body > .pms-card:not(:first-child) {
    animation: pgfadeup 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.5s backwards;
  }

  /* table rows: quick stagger on the first rows (also replays when you change page) */
  .pms-root .pms-table tbody tr { animation: pgrow 0.35s ease-out backwards; }
  .pms-root .pms-table tbody tr:nth-child(1)  { animation-delay: 0.65s; }
  .pms-root .pms-table tbody tr:nth-child(2)  { animation-delay: 0.70s; }
  .pms-root .pms-table tbody tr:nth-child(3)  { animation-delay: 0.75s; }
  .pms-root .pms-table tbody tr:nth-child(4)  { animation-delay: 0.80s; }
  .pms-root .pms-table tbody tr:nth-child(5)  { animation-delay: 0.85s; }
  .pms-root .pms-table tbody tr:nth-child(6)  { animation-delay: 0.90s; }
  .pms-root .pms-table tbody tr:nth-child(7)  { animation-delay: 0.95s; }
  .pms-root .pms-table tbody tr:nth-child(8)  { animation-delay: 1s; }
  .pms-root .pms-table tbody tr:nth-child(n+9) { animation-delay: 1.05s; }

  /* respect users who disable motion */
  @media (prefers-reduced-motion: reduce) {
    .pms-root,
    .pms-root * {
      animation: none !important;
    }
  }
`;

/* ── Helpers ── */
function StatusBadge({ status }) {
  const v = (status || "").toLowerCase();
  let cls = "pms-status-default";
  if (v === "production" || v === "working") cls = "pms-status-production";
  else if (v === "idle") cls = "pms-status-idle";
  else if (v === "breakdown" || v.includes("break")) cls = "pms-status-breakdown";
  return <span className={`pms-status ${cls}`}>{status || "—"}</span>;
}

function ShiftBadge({ shift }) {
  return (
    <span className={`pms-shift ${shift === "Night" ? "pms-shift-night" : "pms-shift-day"}`}>
      {shift}
    </span>
  );
}

/* ── readable error text ── */
const errMsg = (err, fallback = "Error saving data") => {
  const s = err?.response?.status;
  if (s === 401 || s === 403) return "Session expired. Please log in again.";
  if (err?.code === "ECONNABORTED") return "Server took too long. Check the records list before saving again.";
  if (!err?.response) return "Cannot reach server. Check your connection.";
  return `${fallback} (${s}): ${err.response.data?.error || err.response.data?.message || err.message}`;
};

/* ── Default slot ── */
const newSlot = () => ({ id: Date.now() + Math.random(), machineStatus: "", fromTime: "", toTime: "", reason: "" });

/* ── Old portal Excel import: pure helpers (no React) ── */
const oldText = (v) => String(v == null ? "" : v).trim();
const oldNameKey = (v) => oldText(v).toLowerCase().replace(/[^a-z0-9]/g, "");
const oldPad = (n) => String(n).padStart(2, "0");
const oldDate = (v) => {
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${oldPad(v.getMonth() + 1)}-${oldPad(v.getDate())}`;
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const s = oldText(v);
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) {
    const dt = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    if (dt.getUTCMonth() !== +m[2] - 1 || dt.getUTCDate() !== +m[1]) return "";
    return `${m[3]}-${oldPad(m[2])}-${oldPad(m[1])}`;
  }
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : "";
};
// "12:45:00" / "12:45" / Excel time fraction -> minutes (null when it is not a time)
const oldMins = (v) => {
  if (typeof v === "number") return v >= 0 && v < 1 ? Math.round(v * 1440) : null;
  const m = oldText(v).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  return m ? +m[1] * 60 + +m[2] : null;
};
const oldHHMM = (mins) => `${oldPad(Math.floor(mins / 60) % 24)}:${oldPad(mins % 60)}`;
const oldSpan = (f, t) => {
  const d = t - f;
  return d <= 0 ? d + 1440 : d; // same rule as the entry form (crosses midnight)
};
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* one worksheet (rows = sheet_to_json header:1 output) -> records for POST /bulk */
const parseOldSheet = (sheetName, rows, ctx) => {
  const info = {};
  rows.slice(0, 10).forEach((r) =>
    (r || []).forEach((c, i) => {
      const t = oldText(c);
      if (t.endsWith(":")) info[t.slice(0, -1).trim().toLowerCase()] = oldText(r[i + 1]);
    })
  );
  const hi = rows.findIndex((r) => oldText(r?.[0]).toLowerCase() === "date" && /shift/i.test(oldText(r?.[1])));
  const hasMachineMapping = !!ctx.fileMachine;
  if (!info["machine id"] && !info["activity id"] && !(hasMachineMapping && hi >= 0)) return { skipped: true }; // not a data sheet

  const out = { sheet: sheetName, records: [], issues: [], warnings: [], skippedPages: 0, skippedRows: 0 };
  const bad = (m) => out.issues.push(`${sheetName}: ${m}`);

  const mac = ctx.fileMachine || ctx.machines.find((m) => String(m._id) === info["machine id"]);
  const act = (hasMachineMapping ? ctx.persoActivity : null) || ctx.activities.find((a) => String(a._id) === info["activity id"]);
  if (!mac) bad(`Machine ID "${info["machine id"]}" is not in the Machine master`);
  if (!act) bad(hasMachineMapping ? 'Perso activity is missing from the Activity master' : `Activity ID "${info["activity id"]}" is not in the Activity master`);
  let printerName = "";
  if (mac) {
    const norm = oldNameKey;
    const list = ctx.printers.filter((p) => norm(p.machineName) === norm(mac.machineName)).flatMap((p) => p.printerNames || []);
    const want = hasMachineMapping ? sheetName : info["printer name"];
    printerName = list.find((n) => norm(n) === norm(want)) || "";
    if (!printerName) bad(`Printer "${want}" is not in the Printer master of ${mac.machineName} (${list.length ? "master has: " + list.join(", ") : "Printer master has no printers for this machine. Machines in Printer master: " + (ctx.printers.map((x) => x.machineName).join(", ") || "none")})`);
  }
  for (const k of ["prod", "idle"]) if (!ctx.status[k]) bad(`Machine Status master has no ${k === "prod" ? "Production" : "Idle"} status`);
  if (hi < 0) { bad('header row ("Date", "Shift", ...) not found'); return out; }
  if (out.issues.length) return out;

  const slots = [["prod", 9, 10, 11], ["idle", 12, 13, 14], ["break", 15, 16, 17]];
  const made = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const n = i + 1;
    const shiftRaw = oldText(r[1]).toLowerCase();
    const date = oldDate(r[0]);
    if (!date) {
      if (shiftRaw === "day" || shiftRaw === "night") bad(`row ${n}: date "${oldText(r[0])}" is not valid`);
      continue; // 2nd header row, blank rows and the page-size summary at the bottom
    }
    const shift = shiftRaw === "day" ? "Day" : shiftRaw === "night" ? "Night" : "";
    if (!shift) { bad(`row ${n}: shift "${oldText(r[1])}" must be Day or Night`); continue; }

    const customer = oldText(r[2]), wo = oldText(r[3]), item = oldText(r[5]), size = oldText(r[6]);
    const pages = Number(String(r[7]).replace(/,/g, "")) || 0;
    const waste = Number(String(r[8]).replace(/,/g, "")) || 0;
    let any = false;
    // an "NA (Idle & Break Down)" row whose time was typed in the Printing block is really idle time
    const idleLike = !wo && pages === 0 && /^na\b/i.test(customer);
    // a job row (WO + pages) whose time was typed in the Idle / Breakdown block is really production time
    const prodLike = pages > 0 && !!wo && !/^na\b/i.test(customer) && !oldMins(r[11]);
    for (const [slotKind, fi, ti, tot] of slots) {
      if (!oldMins(r[tot])) continue; // no time in this block
      const kind = slotKind === "prod" && idleLike ? "idle" : slotKind !== "prod" && prodLike ? "prod" : slotKind;
      if (kind !== slotKind) out.warnings.push(`${sheetName} row ${n}: ${kind === "idle" ? "idle time was typed in the Printing block, saved as Idle" : "printing time was typed in the Idle block, saved as Production"}`);
      const f = oldMins(r[fi]);
      const t = oldMins(r[ti]);
      if (f == null || t == null) { bad(`row ${n}: ${kind} time is not valid`); continue; }
      any = true;
      const prod = kind === "prod";
      if (prod && (!customer || !wo || !item || !size || size.toUpperCase() === "NA")) {
        bad(`row ${n}: production row needs customer, WO, item and page size`);
        continue;
      }
      made.push({
        _row: n,
        _kind: kind,
        _mins: oldSpan(f, t),
        productionDate: date,
        shift,
        activityId: String(act._id),
        machineId: String(mac._id),
        machineStatus: ctx.status[kind] || ctx.status.idle,
        customerName: prod ? customer : "",
        materialType: prod ? item : "",
        fromTime: oldHHMM(f),
        toTime: oldHHMM(t),
        remarks: oldText(r[19]),
        woNumber: prod ? wo : "",
        totalPages: prod ? pages : 0,
        wastageSheets: prod ? waste : 0,
        wastePercentage: prod && pages > 0 ? ((waste / pages) * 100).toFixed(2) : "",
        reason: oldText(r[18]),
        paperSize: prod ? size : "",
        printerName,
        enteredBy: ctx.enteredBy,
        userLocations: ctx.userLocations,
      });
    }
    if (!any && pages > 0) {
      out.skippedRows++;
      out.skippedPages += pages;
      out.warnings.push(`${sheetName} row ${n}: ${wo || customer} has ${pages} pages but no time, so it is skipped`);
    }
  }
  // the form needs a paper size on every entry: idle / breakdown rows take the nearest production row's size
  const sizes = made.map((x) => (x._kind === "prod" ? x.paperSize : ""));
  made.forEach((x, i) => {
    if (x._kind === "prod") return;
    let k = i;
    while (k >= 0 && !sizes[k]) k--;
    if (k < 0) { k = i; while (k < sizes.length && !sizes[k]) k++; }
    x.paperSize = sizes[k] || "";
    if (!x.paperSize) bad(`row ${x._row}: no production row to take a paper size from`);
  });
  out.records = made;
  return out;
};

export default function ProductionMachineStatusModule() {
  const token = localStorage.getItem("token");

  const [loggedInUser, setLoggedInUser]     = useState("");
  const [activities, setActivities]         = useState([]);
  const [machines, setMachines]             = useState([]);
  const [machineStatuses, setMachineStatuses] = useState([]);
  const [customers, setCustomers]           = useState([]);
  const [items, setItems]                   = useState([]);
  const [records, setRecords]               = useState([]);
  const [paperSizes, setPaperSizes]         = useState([]);
  const [printers, setPrinters]             = useState([]);
  const [editingId, setEditingId]           = useState(null);
  const [userLocations, setUserLocations]   = useState([]);
  const [allowedMachineIds, setAllowedMachineIds] = useState(null);

  /* Extra time slots (idle / breakdown alongside a production entry) */
  const [extraSlots, setExtraSlots] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const oldUploadRef = useRef(null);
  const [uploadingOld, setUploadingOld] = useState(false);
  const [showUploads, setShowUploads] = useState(false);
  const [uploadList, setUploadList] = useState([]);
  const [uploadsLoading, setUploadsLoading] = useState(false);
  const [viewUpload, setViewUpload] = useState(null);
  const [uploadRows, setUploadRows] = useState([]);
  const [uploadRowsTotal, setUploadRowsTotal] = useState(0);
  const [uploadRowsPage, setUploadRowsPage] = useState(1);
  const [serverTotal, setServerTotal] = useState(0);
  const [summaryData, setSummaryData] = useState({ rows: [], statuses: [], total: 0 });
  const [filterOpts, setFilterOpts] = useState({ locations: [], printers: [], machines: [] });

  const [filters, setFilters] = useState({
    workOrder: "", dateFrom: "", dateTo: "", month: "", shift: "", machine: "", machineStatus: "", printer: "",
  });
  const [locationFilter, setLocationFilter] = useState("");
  const [locationMachineNames, setLocationMachineNames] = useState(null); // null = no location selected
  const [hiddenPersoKeys, setHiddenPersoKeys] = useState([]); // "machineName__printerName" hidden in Summary Report
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [recordsView, setRecordsView] = useState("details");
  const [expandedCell, setExpandedCell] = useState(null);
  const [capById, setCapById] = useState({});
  const [locationList, setLocationList] = useState([]);

  /* ── Analysis Report: rated capacity per hour + machines of each location ── */
  useEffect(() => {
    if (recordsView !== "analysis") return;
    Promise.all([
      axios.get(`${BASE_URL}/api/capacity`, authHeaders),
      axios.get(`${BASE_URL}/api/master/locations`, authHeaders),
    ])
      .then(([capRes, locRes]) => {
        const map = {};
        (capRes.data || []).forEach((c) => { map[String(c.machineId)] = Number(c.capacityPerHour) || 0; });
        setCapById(map);
        setLocationList(locRes.data || []);
      })
      .catch((err) => console.error("Error loading analysis data:", err));
  }, [recordsView, token]);

  /* back to page 1 whenever the filters or page size change */
  useEffect(() => {
    setPage(1);
  }, [filters, locationFilter, pageSize]);

  const [form, setForm] = useState({
    productionDate: "", shift: "", activityId: "",
    machineId: "", machineStatus: "", customerName: "",
    materialType: "", fromTime: "", toTime: "", remarks: "",
    woNumber: "", totalPages: "", wastageSheets: "",
    wastePercentage: "", reason: "", userLocations: [],
    paperSize: "", printerName: "",
  });

  /* ── Alert ── */
  const showAlert = (message, icon = "warning") => {
    const bg = { success: "#f0fdf4", error: "#fef2f2", warning: "#fffbeb", info: "#eff6ff" };
    Swal.fire({
      toast: true, position: "top", icon, title: message,
      width: "420px", showConfirmButton: false, timer: 4000,
      timerProgressBar: true, background: bg[icon] || bg.warning,
      color: "#111827", didOpen: (t) => { t.style.marginLeft = "100px"; },
    });
  };

  const authHeaders = useMemo(() => ({ headers: { Authorization: `Bearer ${token}` }, timeout: 30000 }), [token]);

  /* ── Decode token ── */
  useEffect(() => {
    const tok = localStorage.getItem("token");
    if (!tok) return;
    const decoded = jwtDecode(tok);
    setLoggedInUser(decoded.name || "");
    const locations = decoded.locations || [];
    setUserLocations(locations);
    setForm((prev) => ({ ...prev, userLocations: locations }));
  }, []);
    /* ── Hidden machine / printer rows (set in Admin) ── */
  useEffect(() => {
    if (!token) return;
    axios
      .get(`${BASE_URL}/api/summary-display/perso`, authHeaders)
      .then((res) => setHiddenPersoKeys((res.data.hidden || []).map(String)))
      .catch((err) => console.error("Error fetching perso summary display:", err));
  }, [token, authHeaders]);

  /* ── Machines allowed for the user's location(s) ── */
  useEffect(() => {
    if (!userLocations.length) {
      setAllowedMachineIds(null);
      return;
    }
    axios
      .get(`${BASE_URL}/api/master/locations`, authHeaders)
      .then((res) => {
        const ids = new Set();
        (res.data || [])
          .filter((l) => userLocations.includes(l.locationName))
          .forEach((l) => (l.machines || []).forEach((m) => ids.add(String(m._id || m))));
        setAllowedMachineIds(ids.size ? ids : null);
      })
      .catch((err) => console.error("Error fetching location machines:", err));
  }, [userLocations, authHeaders]);

  /* ── Master machines of the selected location (Summary Report) ── */
  useEffect(() => {
    if (!locationFilter) {
      setLocationMachineNames(null);
      return;
    }
    axios
      .get(`${BASE_URL}/api/master/locations`, authHeaders)
      .then((res) => {
        const loc = (res.data || []).find((l) => l.locationName === locationFilter);
        const ids = new Set((loc?.machines || []).map((m) => String(m._id || m)));
        const names = new Set((loc?.machines || []).map((m) => m?.machineName).filter(Boolean));
        machines.filter((m) => ids.has(String(m._id))).forEach((m) => names.add(m.machineName));
        setLocationMachineNames(names);
      })
      .catch((err) => console.error("Error fetching location machines:", err));
  }, [locationFilter, machines, authHeaders]);

  /* ── Fetch masters ── */
  const fetchAll = async () => {
    await Promise.allSettled([
      axios.get(`${BASE_URL}/api/master/activities`, authHeaders).then((r) => setActivities(r.data || [])),
      axios.get(`${BASE_URL}/api/master/machines`, authHeaders).then((r) => setMachines(r.data || [])),
      axios.get(`${BASE_URL}/api/master/machine-status`, authHeaders).then((r) => setMachineStatuses(r.data || [])),
      axios.get(`${BASE_URL}/api/master/paper-sizes`, authHeaders).then((r) => setPaperSizes(r.data || [])),
      axios.get(`${BASE_URL}/api/master/printers`, authHeaders).then((r) => setPrinters(r.data || [])),
      axios.get(`${BASE_URL}/api/master/items`, authHeaders).then((r) => {
        const d = r.data || [];
        setItems(d);
        setCustomers(
          [...new Set(d.map((i) => i.customerName).filter(Boolean))].sort((a, b) =>
            a.localeCompare(b, undefined, { sensitivity: "base" })
          )
        );
      }),
    ]);
  };

  const buildParams = () => {
    const f = filters;
    const p = {};
    if (f.workOrder) p.workOrder = f.workOrder;
    if (f.dateFrom) p.dateFrom = f.dateFrom;
    if (f.dateTo) p.dateTo = f.dateTo;
    if (f.month) p.month = f.month;
    if (f.shift) p.shift = f.shift;
    if (f.machine) p.machine = f.machine;
    if (f.machineStatus) p.machineStatus = f.machineStatus;
    if (f.printer) p.printer = f.printer;
    if (locationFilter) p.location = locationFilter;
    return p;
  };

  const listReq = useRef(0);
  const fetchRecords = async () => {
    const id = ++listReq.current;
    const params = buildParams();
    if (recordsView !== "details") {
      const res = await axios.get(`${BASE_URL}/api/production-machine-status/summary`, { ...authHeaders, params });
      if (id !== listReq.current) return;
      setSummaryData(res.data || { rows: [], statuses: [], total: 0 });
      setServerTotal(res.data?.total || 0);
    } else {
      const res = await axios.get(`${BASE_URL}/api/production-machine-status`, {
        ...authHeaders,
        params: { ...params, limit: pageSize, page, withCount: 1 },
      });
      if (id !== listReq.current) return;
      setRecords(res.data?.data || []);
      setServerTotal(res.data?.total || 0);
    }
  };

  const fetchFilterOpts = async () => {
    const res = await axios.get(`${BASE_URL}/api/production-machine-status/filter-options`, authHeaders);
    setFilterOpts({
      locations: res.data.locations || [],
      printers: res.data.printers || [],
      machines: res.data.machines || [],
    });
  };

  useEffect(() => {
    if (!token) return;
    fetchAll().catch(console.error);
    fetchFilterOpts().catch(console.error);
  }, [token]);

  // any filter / view / page change -> fetch from the server (debounced)
  useEffect(() => {
    if (!token) return;
    const t = setTimeout(() => fetchRecords().catch(console.error), 300);
    return () => clearTimeout(t);
  }, [token, filters, locationFilter, recordsView, page, pageSize]);

  /* ── Derived lists ── */
  const filteredMachines = useMemo(() => {
    const allowed = (m) =>
      !allowedMachineIds ||
      allowedMachineIds.has(String(m._id)) ||
      String(m._id) === String(form.machineId);

    let list = machines;
    if (form.activityId) {
      const act = activities.find((a) => a._id === form.activityId);
      if (act?.machines?.length) {
        list = machines.filter((m) => act.machines.map(String).includes(String(m._id)));
      }
    }
    return list.filter(allowed);
  }, [activities, machines, form.activityId, allowedMachineIds, form.machineId]);

  /* ── Frozen activity: always "Perso Printing" ── */
  const persoActivity = useMemo(() => {
    const list = activities.filter((a) =>
      (a.activityName || "").toLowerCase().includes("perso")
    );
    return (
      list.find((a) => (a.activityName || "").toLowerCase().includes("print")) ||
      list[0] ||
      null
    );
  }, [activities]);

  useEffect(() => {
    if (!persoActivity || editingId) return;
    setForm((prev) =>
      prev.activityId === persoActivity._id
        ? prev
        : { ...prev, activityId: persoActivity._id, machineId: "", printerName: "" }
    );
  }, [persoActivity, editingId]);

  const filteredPrinters = useMemo(() => {
    if (!form.machineId) return [];
    const sel = machines.find((m) => m._id === form.machineId);
    if (!sel) return [];
    const rec = printers.find((p) => p.machineName === sel.machineName);
    return rec?.printerNames || [];
  }, [printers, machines, form.machineId]);

  const customerBasedItems = useMemo(() => {
    if (!form.customerName) return [];
    return [...new Set(
      items.filter((i) => i.customerName === form.customerName).map((i) => i.materialType).filter(Boolean)
    )];
  }, [items, form.customerName]);

  /* ── Form change ── */
  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "remarks" && !/^[a-zA-Z0-9 ]*$/.test(value)) {
      showAlert("Special characters are not allowed", "error");
      return;
    }
    let upd = { ...form, [name]: value };
    if (name === "activityId") { upd.machineId = ""; upd.printerName = ""; }
    if (name === "machineId")  upd.printerName = "";
    if (name === "customerName") upd.materialType = "";
    const tp = Number(name === "totalPages"    ? value : upd.totalPages)    || 0;
    const ws = Number(name === "wastageSheets" ? value : upd.wastageSheets) || 0;
    upd.wastePercentage = tp > 0 && ws >= 0 ? ((ws / tp) * 100).toFixed(2) : "";
    setForm(upd);
  };

  /* ── Extra slot handlers ── */
  const handleSlotChange = (id, field, value) => {
    setExtraSlots((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    );
  };
  const addSlot    = () => setExtraSlots((prev) => [...prev, newSlot()]);
  const removeSlot = (id) => setExtraSlots((prev) => prev.filter((s) => s.id !== id));

  /* ── Reset ── */
  const resetForm = () => {
    setForm((prev) => ({
      productionDate: prev.productionDate,
      shift: prev.shift,
      activityId: prev.activityId,
      machineId: prev.machineId,
      printerName: prev.printerName,
      machineStatus: "",
      customerName: "",
      materialType: "",
      fromTime: "",
      toTime: "",
      remarks: "",
      woNumber: "",
      totalPages: "",
      wastageSheets: "",
      wastePercentage: "",
      reason: "",
      paperSize: "",
      userLocations: prev.userLocations || [],
    }));
    setExtraSlots([]);
    setEditingId(null);
  };

  const isProduction = (form.machineStatus || "").toLowerCase() === "production";

  /* ── Submit ── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLock.current) return; // already saving, ignore extra clicks
    submitLock.current = true;
    setSubmitting(true);
    try {
      await submitEntry();
    } catch (err) {
      console.error("Submit error:", err);
      showAlert(errMsg(err), "error");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const submitEntry = async () => {

    if (!form.activityId) return showAlert("Select activity", "warning");
    if (!form.machineId)  return showAlert("Select machine", "warning");
    if (filteredPrinters.length > 0 && !form.printerName) return showAlert("Select printer name", "warning");
    if (!form.paperSize) return showAlert("Select paper size", "warning");

    if (isProduction) {
      if (!form.customerName)  return showAlert("Select customer", "warning");
      if (!form.materialType)  return showAlert("Select material type", "warning");
      if (!form.woNumber)      return showAlert("Enter WO Number", "warning");
      if (!form.totalPages)    return showAlert("Enter Total Pages", "warning");
      if (!form.wastageSheets && form.wastageSheets !== 0)
        return showAlert("Enter Wastage Sheets", "warning");
    }

    for (const s of extraSlots) {
      if (!s.machineStatus) return showAlert("Select status for all time slots", "warning");
      if (!s.fromTime)      return showAlert("Enter From Time for all time slots", "warning");
      if (!s.toTime)        return showAlert("Enter To Time for all time slots", "warning");
    }

    /* ── 24-hour machine time validation ── */
    const toMin = (t) => {
      const [h, m] = String(t).split(":").map(Number);
      return h * 60 + m;
    };
    const getEntryHours = (dateStr, fromTime, toTime) => {
      if (!dateStr || !fromTime || !toTime) return 0;
      const start = toMin(fromTime);
      let end = toMin(toTime);
      if (end <= start) end += 1440; // crosses midnight
      return end - start; // returns MINUTES
    };

    let totalHours = getEntryHours(form.productionDate, form.fromTime, form.toTime);
    extraSlots.forEach((slot) => {
      totalHours += getEntryHours(form.productionDate, slot.fromTime, slot.toTime);
    });

    const dayRecords =
      (
        await axios.get(`${BASE_URL}/api/production-machine-status`, {
          ...authHeaders,
          params: { machineId: form.machineId, dateFrom: form.productionDate, dateTo: form.productionDate },
        })
      ).data || [];

    const sameMachineEntries = dayRecords.filter((item) => {
      if (editingId && item._id === editingId) return false;
      const sameMachine =
        String(item.machineId?._id || item.machineId) === String(form.machineId);
      if (!sameMachine) return false;
      if (form.printerName && item.printerName !== form.printerName) return false;
      const itemDate = item.productionDate
        ? new Date(item.productionDate).toISOString().split("T")[0]
        : "";
      return itemDate === form.productionDate;
    });

    sameMachineEntries.forEach((item) => {
      totalHours += getEntryHours(form.productionDate, item.fromTime, item.toTime);
    });

    if (totalHours > 1440) {
      const machineName =
        machines.find((m) => m._id === form.machineId)?.machineName || "Machine";
      return showAlert(`${form.printerName || machineName} exceeds 24 hours`, "warning");
    }

    const basePayload = { ...form, enteredBy: loggedInUser, userLocations };

    const slotPayloads = extraSlots.map((slot) => ({
      productionDate: form.productionDate,
      shift:          form.shift,
      activityId:     form.activityId,
      machineId:      form.machineId,
      machineStatus:  slot.machineStatus,
      paperSize:      form.paperSize,
      printerName:    form.printerName,
      fromTime:       slot.fromTime,
      toTime:         slot.toTime,
      reason:         slot.reason || "",
      customerName:   form.customerName || "",
      materialType:   form.materialType || "",
      woNumber:       form.woNumber || "",
      totalPages:     0,
      wastageSheets:  0,
      wastePercentage:0,
      remarks:        "",
      enteredBy:      loggedInUser,
      userLocations,
    }));

    const API = `${BASE_URL}/api/production-machine-status`;

    try {
      if (editingId) {
        await axios.put(`${API}/${editingId}`, basePayload, authHeaders);

        if (slotPayloads.length) {
          try {
            await axios.post(`${API}/bulk`, { entries: slotPayloads }, authHeaders);
          } catch (err) {
            console.error("Slot save error:", err);
            showAlert(`Entry updated, but time slots were NOT saved: ${errMsg(err, "Error")}`, "error");
            fetchRecords();
            return; // form stays open, so clicking Update again is safe (PUT can be repeated)
          }
        }
        showAlert(
          slotPayloads.length
            ? `Entry updated (+ ${slotPayloads.length} new slot${slotPayloads.length > 1 ? "s" : ""})`
            : "Entry updated",
          "success"
        );
      } else {
        // main entry + all slots in ONE request (all saved or none saved)
        await axios.post(`${API}/bulk`, { entries: [basePayload, ...slotPayloads] }, authHeaders);
        showAlert(
          slotPayloads.length
            ? `Entry saved (+ ${slotPayloads.length} time slot${slotPayloads.length > 1 ? "s" : ""})`
            : "Entry saved",
          "success"
        );
      }

      resetForm();
      fetchRecords();
    } catch (err) {
      console.error("Save error:", err);
      showAlert(errMsg(err), "error");
    }
  };

  /* ── Edit ── */
  const handleEdit = (item) => {
    setEditingId(item._id);
    setExtraSlots([]);
    setForm({
      productionDate:  item.productionDate?.split("T")[0] || "",
      shift:           item.shift || "",
      activityId:      item.activityId?._id || item.activityId || "",
      machineId:       item.machineId?._id  || item.machineId  || "",
      machineStatus:   item.machineStatus   || "",
      customerName:    item.customerName    || "",
      materialType:    item.materialType    || "",
      fromTime:        item.fromTime        || "",
      toTime:          item.toTime          || "",
      remarks:         item.remarks         || "",
      woNumber:        item.woNumber        || "",
      totalPages:      item.totalPages      || "",
      wastageSheets:   item.wastageSheets   || "",
      wastePercentage: item.wastePercentage || "",
      reason:          item.reason          || "",
      userLocations:   item.userLocations   || [],
      paperSize:       item.paperSize       || "",
      printerName:     item.printerName     || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* ── Delete ── */
  const handleDelete = async (id) => {
    const c = await Swal.fire({
      title: "Delete this entry?", text: "This action cannot be undone.",
      icon: "warning", showCancelButton: true,
      confirmButtonColor: "#dc2626", cancelButtonColor: "#475569",
      confirmButtonText: "Delete", cancelButtonText: "Cancel",
    });
    if (!c.isConfirmed) return;
    try {
      await axios.delete(`${BASE_URL}/api/production-machine-status/${id}`, authHeaders);
      showAlert("Deleted", "success");
      fetchRecords();
    } catch { showAlert("Delete failed", "error"); }
  };

  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "—");
  const fmtSaved = (d) =>
    d
      ? new Date(d).toLocaleString("en-IN", {
          day: "2-digit", month: "2-digit", year: "numeric",
          hour: "2-digit", minute: "2-digit", hour12: true,
        })
      : "—";
  const fmtTime = (t) => {
    if (!t) return "—";
    const [h, m] = t.split(":");
    let hr = Number(h);
    const ap = hr >= 12 ? "PM" : "AM";
    hr = hr % 12 || 12;
    return `${hr}:${m} ${ap}`;
  };
  const getTotalTime = (from, to) => {
    if (!from || !to) return "";
    const [fh, fm] = from.split(":").map(Number);
    const [th, tm] = to.split(":").map(Number);

    let mins = th * 60 + tm - (fh * 60 + fm);
    if (mins <= 0) mins += 24 * 60;

    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${String(m).padStart(2, "0")}m`;
  };

  /* ── Filters ── */
  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const clearFilters = () => {
    setFilters({ workOrder: "", dateFrom: "", dateTo: "", month: "", shift: "", machine: "", machineStatus: "", printer: "" });
    setLocationFilter("");
  };

  const filteredRecords = records; // the server already filtered and paged these
  const locationOptions = filterOpts.locations;

  /* Machine / Printer filter options follow the selected User Location */
  const machineOptions = locationFilter && locationMachineNames
    ? filterOpts.machines.filter((m) => locationMachineNames.has(m))
    : filterOpts.machines;

  const printerOptions = (() => {
    if (!locationFilter || !locationMachineNames) return filterOpts.printers;
    const allowed = new Set();
    printers
      .filter((p) => locationMachineNames.has(p.machineName))
      .forEach((p) => (p.printerNames || []).forEach((n) => allowed.add(n)));
    return filterOpts.printers.filter((n) => allowed.has(n));
  })();

  const totalPages = Math.max(1, Math.ceil(serverTotal / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = records;
  const goToPage = (n) => setPage(Math.min(Math.max(n, 1), totalPages));

  /* ── Production Summary Report ── */
  const getReportDateLabel = () => {
    if (filters.dateFrom && filters.dateTo) {
      return `${new Date(filters.dateFrom).toLocaleDateString("en-IN")} to ${new Date(filters.dateTo).toLocaleDateString("en-IN")}`;
    }
    if (filters.dateFrom) return `From ${new Date(filters.dateFrom).toLocaleDateString("en-IN")}`;
    if (filters.dateTo) return `To ${new Date(filters.dateTo).toLocaleDateString("en-IN")}`;
    if (filters.month) {
      const [year, month] = filters.month.split("-");
      return new Date(Number(year), Number(month) - 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    }
    return "All Dates";
  };

  const fmtReportNum = (value, hasEntry = false) => {
    const n = Number(value) || 0;
    if (n === 0) return hasEntry ? "0" : "-";
    return n.toLocaleString("en-IN");
  };

  /* dynamic Machine Hours columns = every status in the master (except Production) + any extra found in records */
  const statusColumns = useMemo(() => {
    const seen = new Map();
    machineStatuses.forEach((s) => {
      const k = normStatus(s.statusName);
      if (k && !isProductionStatus(k) && !seen.has(k)) seen.set(k, s.statusName.trim());
    });
    (summaryData.statuses || []).forEach((s) => {
      const k = normStatus(s.key);
      if (k && !isProductionStatus(k) && !seen.has(k)) seen.set(k, String(s.label).trim());
    });
    return [...seen].map(([key, label]) => ({ key, label: statusColLabel(label) }));
  }, [machineStatuses, summaryData]);

  const buildSummary = () => {
    const groupMap = new Map();

    const ensureRow = (activityName, machineName, printerName) => {
      activityName = persoActivity?.activityName || "Perso Printing"; // blank activity counts as Perso
      machineName = String(machineName || "-").trim();
      printerName = String(printerName || "-").trim();
      if (!groupMap.has(activityName)) groupMap.set(activityName, { activityName, rows: new Map() });
      const g = groupMap.get(activityName);
      const key = `${machineName.toLowerCase()}__${printerName.toLowerCase()}`;
      if (!g.rows.has(key)) {
        g.rows.set(key, {
          machineName, printerName,
          dayQty: 0, nightQty: 0, dayEntered: false, nightEntered: false,
          dayBySize: {}, nightBySize: {},
          prodMins: 0, statusMins: {},
          dayRemarks: new Set(), nightRemarks: new Set(),
        });
      }
      return g.rows.get(key);
    };

    (persoActivity ? [persoActivity] : activities).forEach((act) => {
      const ids = (act.machines || []).map(String);
      machines
        .filter((m) => ids.includes(String(m._id)))
        .forEach((m) => {
          const names = printers.find((pr) => pr.machineName === m.machineName)?.printerNames || [];
          if (names.length) names.forEach((n) => ensureRow(act.activityName || "-", m.machineName || "-", n));
          else ensureRow(act.activityName || "-", m.machineName || "-", "-");
        });
    });

    summaryData.rows.forEach((item) => {
      const row = ensureRow(
        item.activityId?.activityName || item.activityName || "-",
        item.machineId?.machineName || item.machineName || "-",
        item.printerName || "-"
      );

      const statusKey = String(item.machineStatus || "").toLowerCase();
      const isProd = statusKey === "production" || statusKey === "working";
      const shift = String(item.shift || "").toLowerCase();
      const remarkList = (item.remarks || []).map((x) => String(x).trim()).filter(Boolean);
      const sizeKey = item.paperSize?.trim().toUpperCase() || "";
      const qty = isProd ? Number(item.totalPages) || 0 : 0;

      const durMins = item.mins || 0;
      if (isProd) row.wasteQty = (row.wasteQty || 0) + (Number(item.waste) || 0);
      if (isProd) row.prodMins += durMins;
      else {
        const k = normStatus(item.machineStatus);
        if (k) {
  row.statusMins = row.statusMins || {};
  row.statusMins[k] = (row.statusMins[k] || 0) + durMins;
}
      }

      if (shift === "day") {
        if (isProd) { row.dayQty += qty; row.dayEntered = true; if (sizeKey) row.dayBySize[sizeKey] = (row.dayBySize[sizeKey] || 0) + qty; }
        remarkList.forEach((x) => row.dayRemarks.add(x));
      } else if (shift === "night") {
        if (isProd) { row.nightQty += qty; row.nightEntered = true; if (sizeKey) row.nightBySize[sizeKey] = (row.nightBySize[sizeKey] || 0) + qty; }
        remarkList.forEach((x) => row.nightRemarks.add(x));
      }
    });

    const locNames = locationMachineNames && new Set([...locationMachineNames].map((n) => String(n).trim()));
    return Array.from(groupMap.values()).map((group) => {
      const rows = Array.from(group.rows.values())
        .filter(
          (r) =>
            (!locNames || locNames.has(r.machineName)) &&
            (!filters.machine || r.machineName === filters.machine.trim()) &&
            (!filters.printer || r.printerName === filters.printer.trim()) &&
            !hiddenPersoKeys.includes(`${r.machineName}__${r.printerName}`)
        )
        .map((r) => ({
        ...r,
        dayRemarks: Array.from(r.dayRemarks).join(", ") || "-",
        nightRemarks: Array.from(r.nightRemarks).join(", ") || "-",
        grandTotal: r.dayQty + r.nightQty,
        totalMins:
          r.prodMins +
          Object.values(r.statusMins || {}).reduce((a, b) => a + b, 0),
      }));
      const order = [...new Set(rows.map((r) => r.machineName))];
      rows.sort((a, b) => order.indexOf(a.machineName) - order.indexOf(b.machineName));
      return { activityName: group.activityName, rows };
    }).filter((g) => g.rows.length > 0);
  };

  const summaryRows = useMemo(
    () => (recordsView === "summary" ? buildSummary() : []),
    [recordsView, summaryData, activities, machines, printers, persoActivity, statusColumns, locationMachineNames, hiddenPersoKeys]
  );

  const summarySizes = useMemo(
    () => [...new Set(summaryRows.flatMap((g) => g.rows.flatMap((r) => [...Object.keys(r.dayBySize), ...Object.keys(r.nightBySize)])))].sort(),
    [summaryRows]
  );

  const buildSummarySheet = () => {
    const summary = buildSummary();
    if (!summary.length) return null;

    const sizes = [...new Set(summary.flatMap((g) => g.rows.flatMap((r) => [...Object.keys(r.dayBySize), ...Object.keys(r.nightBySize)])))].sort();
    const n = sizes.length;
    const dayEnd = 1 + n;
    const nightStart = dayEnd + 1;
    const nightEnd = nightStart + n - 1;
    const dateEnd = nightEnd + 1;
    const hoursStart = dateEnd + 1;
    const hoursCount = statusColumns.length + 2; // Production + dynamic + Total
    const hoursEnd = hoursStart + hoursCount - 1;
    const blank = (k) => Array(Math.max(k, 0)).fill("");

    const aoa = [
      ["Machine", "Printer", `Date ${getReportDateLabel()}`, ...blank(dateEnd - 2), "Machine Hours", ...blank(hoursCount - 1)],
      ["", "", "Day Shift", ...blank(n - 1), "Night Shift", ...blank(n - 1), "Grand Total",
        "Production Time", ...statusColumns.map((s) => s.label), "Total Timings"],
      ["", "", ...sizes, ...sizes, ...blank(1 + hoursCount)],
    ];
    const merges = [
      { s: { r: 0, c: 0 }, e: { r: 2, c: 0 } },
      { s: { r: 0, c: 1 }, e: { r: 2, c: 1 } },
      { s: { r: 0, c: 2 }, e: { r: 0, c: dateEnd } },
      { s: { r: 0, c: hoursStart }, e: { r: 0, c: hoursEnd } },
    ];
    if (n > 1) {
      merges.push({ s: { r: 1, c: 2 }, e: { r: 1, c: dayEnd } });
      merges.push({ s: { r: 1, c: nightStart }, e: { r: 1, c: nightEnd } });
    }
    for (let c = dateEnd; c <= hoursEnd; c++) {
      merges.push({ s: { r: 1, c }, e: { r: 2, c } });
    }

    summary.forEach((group) => {
      const start = aoa.length;
      group.rows.forEach((row, idx) => {
        const firstOfMachine = idx === 0 || group.rows[idx - 1].machineName !== row.machineName;
        aoa.push([
          firstOfMachine ? row.machineName : "",
          row.printerName,
          ...sizes.map((s) => (row.dayBySize[s] !== undefined ? row.dayBySize[s] : "-")),
          ...sizes.map((s) => (row.nightBySize[s] !== undefined ? row.nightBySize[s] : "-")),
          (row.dayEntered || row.nightEntered) ? row.grandTotal : "-",
          formatHMS(row.prodMins),
          ...statusColumns.map((s) => formatHMS((row.statusMins || {})[s.key] || 0)),
          formatHMS(row.totalMins),
        ]);
      });

      let runStart = 0;
      for (let i = 1; i <= group.rows.length; i++) {
        if (i === group.rows.length || group.rows[i].machineName !== group.rows[runStart].machineName) {
          if (i - runStart > 1) {
            merges.push({ s: { r: start + runStart, c: 0 }, e: { r: start + i - 1, c: 0 } });
          }
          runStart = i;
        }
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!merges"] = merges;
    ws["!cols"] = [
      { wch: 24 }, { wch: 22 },
      ...sizes.map(() => ({ wch: 12 })),
      ...sizes.map(() => ({ wch: 12 })),
      { wch: 14 }, { wch: 16 }, ...statusColumns.map(() => ({ wch: 18 })), { wch: 14 },
    ];

    const side = { style: "thin", color: { rgb: "000000" } };
    const border = { top: side, bottom: side, left: side, right: side };
    const range = XLSX.utils.decode_range(ws["!ref"]);
    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: "s", v: "" };
        const isHeader = r < 3;
        const isNumberCol = c >= 2 && c <= dateEnd;
        ws[addr].s = {
          border,
          alignment: { vertical: "center", horizontal: isHeader ? "center" : isNumberCol ? "right" : "center", wrapText: true },
          font: { bold: isHeader || c <= 1 },
          ...(isHeader ? { fill: { fgColor: { rgb: "DBE5ED" } } } : {}),
        };
        if (!isHeader && isNumberCol && typeof ws[addr].v === "number") ws[addr].z = "#,##0";
      }
    }
    return ws;
  };

  /* ── ANALYSIS REPORT ── */
  // report period: date filter, else month filter, else first to last date of the data
  const getAnalysisRange = () => {
    let from = filters.dateFrom;
    let to = filters.dateTo;
    if (!from && !to && filters.month) {
      const [y, m] = filters.month.split("-").map(Number);
      from = `${filters.month}-01`;
      to = `${filters.month}-${new Date(y, m, 0).getDate()}`;
    }
    from = from || String(summaryData.minDate || "").slice(0, 10);
    to = to || String(summaryData.maxDate || "").slice(0, 10);
    // same as Live Production: capacity per hour x 24 h x number of days
    const days = from && to ? Math.max(1, Math.round((new Date(to) - new Date(from)) / 86400000) + 1) : 1;
    const show = (d) => new Date(d).toLocaleDateString("en-IN");
    return { days, label: from && to ? `${show(from)} to ${show(to)}` : "" };
  };

  const buildAnalysis = () => {
    const { days } = getAnalysisRange();

    return buildSummary()
      .map((group) => {
        // Machine / Printer filters: show only the selected rows
        const picked = group.rows;

        const rows = picked.map((row) => {
          const machineRows = picked.filter((r) => r.machineName === row.machineName);
          const machine = machines.find((m) => String(m.machineName || "").trim() === row.machineName);
          const location = locationList
            .filter((l) => (l.machines || []).some((m) => String(m._id || m) === String(machine?._id)))
            .map((l) => l.locationName)
            .join(", ") || "-";

          // capacity is set per machine, so it is compared with all printers of that machine
          const capacity = (capById[String(machine?._id)] || 0) * 24 * days;

          const makeReadyMins = Object.entries(row.statusMins || {})
            .filter(([k]) => k.replace(/[^a-z]/g, "").startsWith("makeready"))
            .reduce((sum, [, v]) => sum + v, 0);
          const waste = row.wasteQty || 0;

          return {
            ...row,
            location,
            capacity,
            waste,
            span: machineRows[0] === row ? machineRows.length : 0, // 0 = merged with the row above
            capPct: capacity > 0 ? `${Math.round((row.grandTotal / capacity) * 100)}%` : "-",
            timePct: row.totalMins > 0 ? `${Math.round(((row.prodMins + makeReadyMins) / row.totalMins) * 100)}%` : "-",
            wastePct: row.grandTotal > 0 ? `${((waste / row.grandTotal) * 100).toFixed(2)}%` : "-",
          };
        });

        return { activityName: group.activityName, rows };
      })
      .filter((g) => g.rows.length > 0);
  };

  const analysisReport = recordsView === "analysis" ? buildAnalysis() : [];

  const buildAnalysisSheet = () => {
    const report = buildAnalysis();
    if (!report.length) return null;

    const hoursCols = statusColumns.length + 2; // Production + statuses + Total
    const hStart = 9;
    const endStart = hStart + hoursCols;

    const aoa = [
      ["DEI Machine", "Machine", "Printer", "", `Date ${getAnalysisRange().label}`, "", "", "", "",
        "Machine Hours", ...Array(hoursCols - 1).fill(""), "", "", ""],
      ["", "", "", "Location", "Day Shift Production", "Night Shift Production", "Grand Total Production",
        "Rated Capacity", "Capacity Utilization %", "Production Time", ...statusColumns.map((s) => s.label),
        "Total Timings", "Time Utilization %", "Wastage", "Wastage %"],
    ];
    const merges = [
      { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
      { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
      { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
      { s: { r: 0, c: 4 }, e: { r: 0, c: 8 } },
      { s: { r: 0, c: hStart }, e: { r: 0, c: endStart - 1 } },
    ];

    report.forEach((group) => {
      const startRow = aoa.length;
      group.rows.forEach((row, i) => {
        const r = aoa.length;
        aoa.push([
          i === 0 ? group.activityName : "",
          row.span ? row.machineName : "",
          row.printerName,
          row.span ? row.location : "",
          row.dayQty,
          row.nightQty,
          row.grandTotal,
          row.capacity,
          row.capPct,
          formatHMS(row.prodMins),
          ...statusColumns.map((s) => formatHMS((row.statusMins || {})[s.key] || 0)),
          formatHMS(row.totalMins),
          row.timePct,
          row.waste,
          row.wastePct,
        ]);
        if (row.span > 1) {
          [1, 3].forEach((c) => merges.push({ s: { r, c }, e: { r: r + row.span - 1, c } }));
        }
      });
      if (group.rows.length > 1) {
        merges.push({ s: { r: startRow, c: 0 }, e: { r: startRow + group.rows.length - 1, c: 0 } });
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!merges"] = merges;
    ws["!cols"] = aoa[1].map((_, c) => ({ wch: c === 1 || c === 2 ? 26 : 16 }));
    Object.keys(ws).forEach((addr) => {
      if (addr[0] !== "!" && typeof ws[addr].v === "number") ws[addr].z = "#,##0";
    });
    return ws;
  };

  /* ── LAST USED: ACTIVITY > MACHINE > PRINTER ── */
  const buildLastUsedGroups = async () => {
    const sourceList =
      (
        await axios.get(`${BASE_URL}/api/production-machine-status/last-used`, {
          ...authHeaders,
          params: locationFilter ? { location: locationFilter } : {},
        })
      ).data || [];

    if (!sourceList.length) return null;

    const lastUsed = new Map();
    const seenPrinters = new Map();

    for (const item of sourceList) {
      const actId = String(item.activityId?._id || item.activityId || "");
      const macId = String(item.machineId?._id || item.machineId || "");
      if (!macId) continue;

      const printer = item.printerName || "";
      const dateTs = new Date(item.productionDate).getTime() || 0;
      const savedTs = new Date(item.createdAt).getTime() || 0;

      const pmKey = `${actId}__${macId}`;
      if (!seenPrinters.has(pmKey)) seenPrinters.set(pmKey, new Set());
      if (printer) seenPrinters.get(pmKey).add(printer);

      const key = `${actId}__${macId}__${printer}`;
      const prev = lastUsed.get(key);
      const isNewer =
        !prev ||
        dateTs > prev.dateTs ||
        (dateTs === prev.dateTs && savedTs > prev.savedTs);

      if (isNewer) {
        lastUsed.set(key, {
          dateTs,
          savedTs,
          woNumber: item.woNumber || "-",
          customerName: item.customerName || "-",
          shift: item.shift || "-",
          enteredBy: item.enteredBy || "-",
          locations: item.userLocations || [],
        });
      }
    }

    const activityList = persoActivity ? [persoActivity] : activities;

    return activityList
      .map((activity) => {
        const ids = (activity.machines || []).map(String);
        const actMachines = machines.filter((m) => ids.includes(String(m._id)));

        const machineGroups = actMachines.map((m) => {
          const names = new Set(
            printers.find((p) => p.machineName === m.machineName)?.printerNames || []
          );
          (seenPrinters.get(`${activity._id}__${m._id}`) || new Set()).forEach((n) => names.add(n));

          const printerList = names.size ? [...names] : [""];

          return {
            machineName: m.machineName || "-",
            rows: printerList.map((pn) => ({
              printerName: pn || "-",
              info: lastUsed.get(`${activity._id}__${m._id}__${pn}`),
            })),
          };
        });

        return { activityName: activity.activityName || "-", machineGroups };
      })
      .filter((g) => g.machineGroups.length);
  };

  const lastUsedCells = (info) => [
    info ? fmtDate(info.dateTs) : "Never used",
    info ? info.woNumber : "-",
    info?.customerName || "-",
    info?.shift || "-",
    info?.enteredBy || "-",
    info ? new Date(info.savedTs).toLocaleString("en-IN") : "-",
    info?.locations?.join(", ") || "-",
  ];

  const exportLastUsedPdf = async () => {
    const groups = await buildLastUsedGroups();
    if (!groups) {
      showAlert(`No production records found${locationFilter ? ` for ${locationFilter}` : ""}`, "warning");
      return;
    }
    if (!groups.length) {
      showAlert("No machines to export", "warning");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text(
      `Machine & Printer - Last Used Report (${locationFilter || "All Locations"})`,
      40,
      36
    );
    doc.setFontSize(9);
    doc.text(
      `Generated: ${new Date().toLocaleString("en-IN")}   |   Location: ${locationFilter || "All Locations"}`,
      40,
      52
    );

    const body = [];
    groups.forEach((group) => {
      const activityRowCount = group.machineGroups.reduce((n, mg) => n + mg.rows.length, 0);

      group.machineGroups.forEach((mg, mIdx) => {
        mg.rows.forEach((r, pIdx) => {
          const row = [];
          if (mIdx === 0 && pIdx === 0) {
            row.push({
              content: group.activityName,
              rowSpan: activityRowCount,
              styles: { fontStyle: "bold", valign: "middle", halign: "center" },
            });
          }
          if (pIdx === 0) {
            row.push({
              content: mg.machineName,
              rowSpan: mg.rows.length,
              styles: { fontStyle: "bold", valign: "middle", halign: "center" },
            });
          }
          row.push(r.printerName, ...lastUsedCells(r.info));
          body.push(row);
        });
      });
    });

    autoTable(doc, {
      startY: 64,
      head: [[
        "Activity", "Machine", "Printer", "Production Date", "WO Number",
        "Customer", "Shift", "Entered By", "Last Used On", "Location",
      ]],
      body,
      theme: "grid",
      styles: { fontSize: 8, cellPadding: 4, valign: "middle", textColor: [0, 0, 0] },
      headStyles: { fillColor: [219, 229, 237], textColor: [15, 34, 56], fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 70 },
        5: { cellWidth: 130 },
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.cell.text[0] === "Never used") {
          data.cell.styles.textColor = [200, 0, 0];
        }
      },
    });

    doc.save(
      locationFilter
        ? `Machine_Printer_Last_Used_${locationFilter.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`
        : "Machine_Printer_Last_Used.pdf"
    );
  };

  const exportLastUsedExcel = async () => {
    const groups = await buildLastUsedGroups();
    if (!groups) {
      showAlert(`No production records found${locationFilter ? ` for ${locationFilter}` : ""}`, "warning");
      return;
    }
    if (!groups.length) {
      showAlert("No machines to export", "warning");
      return;
    }

    const aoa = [[
      "Activity", "Machine", "Printer", "Production Date", "WO Number",
      "Customer", "Shift", "Entered By", "Last Used On", "Location",
    ]];
    const merges = [];

    groups.forEach((group) => {
      const activityStart = aoa.length;
      group.machineGroups.forEach((mg, mIdx) => {
        const machineStart = aoa.length;
        mg.rows.forEach((r, pIdx) => {
          aoa.push([
            mIdx === 0 && pIdx === 0 ? group.activityName : "",
            pIdx === 0 ? mg.machineName : "",
            r.printerName,
            ...lastUsedCells(r.info),
          ]);
        });

        if (mg.rows.length > 1) {
          merges.push({
            s: { r: machineStart, c: 1 },
            e: { r: machineStart + mg.rows.length - 1, c: 1 },
          });
        }
      });

      const activityEnd = aoa.length - 1;
      if (activityEnd > activityStart) {
        merges.push({ s: { r: activityStart, c: 0 }, e: { r: activityEnd, c: 0 } });
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!merges"] = merges;
    ws["!cols"] = [
      { wch: 18 }, { wch: 24 }, { wch: 22 }, { wch: 16 }, { wch: 14 },
      { wch: 34 }, { wch: 10 }, { wch: 22 }, { wch: 22 }, { wch: 22 },
    ];

    const side = { style: "thin", color: { rgb: "000000" } };
    const border = { top: side, bottom: side, left: side, right: side };
    const range = XLSX.utils.decode_range(ws["!ref"]);

    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: "s", v: "" };

        const isHeader = r === 0;
        const neverUsed = !isHeader && c === 3 && ws[addr].v === "Never used";

        ws[addr].s = {
          border,
          alignment: {
            vertical: "center",
            horizontal: isHeader || c <= 1 ? "center" : "left",
            wrapText: true,
          },
          font: {
            bold: isHeader || c <= 1,
            ...(neverUsed ? { color: { rgb: "C80000" } } : {}),
          },
          ...(isHeader ? { fill: { fgColor: { rgb: "DBE5ED" } } } : {}),
        };
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Machine Printer Last Used");

    XLSX.writeFile(
      wb,
      locationFilter
        ? `Machine_Printer_Last_Used_${locationFilter.replace(/[^a-zA-Z0-9]/g, "_")}.xlsx`
        : "Machine_Printer_Last_Used.xlsx"
    );
  };

  /* ── Excel (Process): same workbook as the Machine Utilization page, built from this page's Perso data ── */
  const exportProcessExcel = async () => {
    try {
      Swal.fire({ title: "Preparing Excel...", allowOutsideClick: false, didOpen: () => Swal.showLoading() });
      const [capRes, locRes, dataRes] = await Promise.all([
        axios.get(`${BASE_URL}/api/capacity`, authHeaders),
        axios.get(`${BASE_URL}/api/master/locations`, authHeaders),
        axios.get(`${BASE_URL}/api/production-machine-status/process-utilization`, { ...authHeaders, timeout: 120000, params: buildParams() }),
      ]);
      Swal.close();

      const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const capByMachineId = {};
      (capRes.data || []).forEach((c) => { capByMachineId[String(c.machineId)] = Number(c.capacityPerHour) || 0; });
      const locs = locRes.data || [];
      const data = dataRes.data || { rows: [] };

      // report period = same rule as the Analysis Report (dates, else month, else first to last date of the data)
      let from = filters.dateFrom;
      let to = filters.dateTo;
      if (!from && !to && filters.month) {
        const [y, m] = filters.month.split("-").map(Number);
        from = `${filters.month}-01`;
        to = `${filters.month}-${new Date(y, m, 0).getDate()}`;
      }
      from = from || String(data.minDate || "").slice(0, 10);
      to = to || String(data.maxDate || "").slice(0, 10);
      if (!from || !to || to < from) { showAlert("No data to export", "warning"); return; }

      // number of days of every month inside the period (capacity = per hour x 24 x days)
      const monthDays = new Map();
      for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86400000) {
        const k = new Date(t).toISOString().slice(0, 7);
        monthDays.set(k, (monthDays.get(k) || 0) + 1);
      }
      const months = [...monthDays.keys()].sort();
      const nM = months.length;
      const monthLabel = (k) => `${MONTHS[Number(k.slice(5, 7)) - 1]}-${k.slice(2, 4)}`;
      const monthSerial = (k) => Math.round((Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, 1) - Date.UTC(1899, 11, 30)) / 86400000);
      const processName = persoActivity?.activityName || "Perso Printing";

      // one unit per machine; every Perso machine is listed (same as the Analysis Report), data is added on top
      const units = new Map();
      const unitOf = (id, name) => {
        if (!units.has(id)) units.set(id, { id, mc: name, ac: processName, imp: {}, tp: {}, tt: {} });
        return units.get(id);
      };
      (persoActivity ? [persoActivity] : activities).forEach((act) => {
        const ids = (act.machines || []).map(String);
        machines
          .filter((m) => ids.includes(String(m._id)))
          .forEach((m) => {
            const names = printers.find((pr) => pr.machineName === m.machineName)?.printerNames || [];
            const list = names.length ? names : ["-"];
            if (filters.machine && m.machineName !== filters.machine) return;
            if (filters.printer && !list.includes(filters.printer)) return;
            if (locationMachineNames && !locationMachineNames.has(m.machineName)) return;
            if (list.every((n) => hiddenPersoKeys.includes(`${m.machineName}__${n}`))) return;
            unitOf(String(m._id), m.machineName);
          });
      });
      (data.rows || []).forEach((r) => {
        if (locationMachineNames && !locationMachineNames.has(r.machineName)) return;
        if (hiddenPersoKeys.includes(`${r.machineName}__${String(r.printer || "-").trim() || "-"}`)) return;
        const st = normStatus(r.status);
        if (!st || !monthDays.has(r.month)) return;
        const u = unitOf(r.machineId, r.machineName);
        const hrs = (Number(r.mins) || 0) / 60;
        const isProd = isProductionStatus(st);
        const isMake = st.replace(/[^a-z]/g, "").startsWith("makeready");
        if (isProd) u.imp[r.month] = (u.imp[r.month] || 0) + (Number(r.pages) || 0);
        u.tt[r.month] = (u.tt[r.month] || 0) + hrs;
        if (isProd || isMake) u.tp[r.month] = (u.tp[r.month] || 0) + hrs;
      });

      const list = [...units.values()]
        .map((u) => {
          const loc = locs
            .filter((l) => (l.machines || []).some((m) => String(m._id || m) === u.id))
            .map((l) => l.locationName)
            .join(", ") || "-";
          const perHr = capByMachineId[u.id] || 0; // rated impressions per hour
          const cap = perHr * 24 * 30; // installed capacity / month
          // Util % = impressions / (rated per hour x 24 x days in month); blank when no capacity is set
          const utils = months.map((k) => (perHr ? (u.imp[k] || 0) / (perHr * 24 * monthDays.get(k)) : null));
          const tutils = months.map((k) => (u.tt[k] ? (u.tp[k] || 0) / u.tt[k] : null));
          return { ...u, loc, cap, perHr, utils, tutils };
        })
        .sort((a, b) => a.loc.localeCompare(b.loc) || a.ac.localeCompare(b.ac) || a.mc.localeCompare(b.mc));
      if (!list.length) { showAlert("No data to export", "warning"); return; }

      const avgOf = (arr) => {
        const a = arr.filter((v) => v != null);
        return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
      };
      const group = (keyOf) => {
        const g = new Map();
        list.forEach((u) => {
          const k = keyOf(u);
          const id = k.join("||");
          let e = g.get(id);
          if (!e) g.set(id, (e = { k, machines: new Set(), cap: 0, imp: months.map(() => 0), den: months.map(() => 0), tp: months.map(() => 0), tt: months.map(() => 0) }));
          if (!e.machines.has(u.mc)) {
            e.machines.add(u.mc);
            e.cap += u.cap;
          }
          months.forEach((m, i) => {
            if (u.perHr) e.imp[i] += u.imp[m] || 0; // no capacity = left out of Util %, same as the blank cell
            e.den[i] += u.perHr * 24 * monthDays.get(m);
            e.tp[i] += u.tp[m] || 0;
            e.tt[i] += u.tt[m] || 0;
          });
        });
        return [...g.values()].map((e) => ({
          ...e,
          utils: months.map((m, i) => (e.den[i] ? e.imp[i] / e.den[i] : null)),
          tutils: months.map((m, i) => (e.tt[i] ? e.tp[i] / e.tt[i] : null)),
        }));
      };
      const byProcess = group((u) => [u.ac]);
      const byLocProcess = group((u) => [u.loc, u.ac]);

      // ---- look: same as the reference sheet (Aptos Narrow 11, light blue headers, thin borders, medium frame on the machine table)
      const F = { name: "Aptos Narrow", sz: 11 };
      const thin = { style: "thin", color: { rgb: "000000" } };
      const med = { style: "medium", color: { rgb: "000000" } };
      const allThin = { top: thin, bottom: thin, left: thin, right: thin };
      const ACCT = '_ * #,##0_ ;_ * \\-#,##0_ ;_ * "-"??_ ;_ @_ ';

      const buildSheet = (isU) => {
        const lab = isU ? "Util %" : "Time Util %";
        const ws = {};
        const merges = [];
        let maxC = 0;
        const n1 = byProcess.length;
        const n2 = byLocProcess.length;
        const t2Head = n1 + 2;
        const t3Head = t2Head + 1 + n2 + 1;
        const d0 = t3Head + 2; // first machine row (0 based)
        const d1 = d0 + list.length - 1; // last machine row (0 based)
        const col = (c) => XLSXS.utils.encode_col(c);
        const rng = (c) => `$${col(c)}$${d0 + 1}:$${col(c)}$${d1 + 1}`; // absolute range of one machine-table column
        const A = (r, c, abs) => `${abs ? "$" : ""}${col(c)}${r + 1}`;
        const cLoc = 0, cProc = 3, cCap = 4, cUom = 5;
        const cVal = (i) => 6 + i; // Utilization (values) or Time Utilization (formulas)
        const cAvg = 6 + nM;
        const cRem = 7 + nM;
        const cCapHr = 8 + nM; // helper: rated impressions per hour (from Capacity master)
        const cImp = (i) => 9 + nM + i; // Util sheet helper: impressions
        const cProd = (i) => 9 + nM + i; // Time sheet helper: production + make-ready hours
        const cTot = (i) => 9 + 2 * nM + i; // Time sheet helper: total logged hours
        const lastC3 = isU ? cImp(nM - 1) : cTot(nM - 1);

        const stHead12 = { font: { ...F, bold: true }, fill: { patternType: "solid", fgColor: { rgb: "D9E1F2" } }, alignment: { horizontal: "center", vertical: "center", wrapText: true }, border: allThin };
        const body12 = { font: F, border: allThin };
        const put = (r, c, v, z, s) => {
          if (c > maxC) maxC = c;
          const addr = XLSXS.utils.encode_cell({ r, c });
          if (v == null || v === "") ws[addr] = { t: "s", v: "", s: s || body12 };
          else ws[addr] = { t: typeof v === "number" ? "n" : "s", v, ...(z ? { z } : {}), s: s || body12 };
        };
        const putF = (r, c, f, v, z, s) => {
          if (c > maxC) maxC = c;
          const isNum = typeof v === "number";
          ws[XLSXS.utils.encode_cell({ r, c })] = { t: isNum ? "n" : "s", f, v: v == null ? "" : v, ...(z ? { z } : {}), s: s || body12 };
        };

        // ---- 1) Process summary
        let r = 0;
        ["Process", "# Machines", "Installed Capacity / Month", "UOM", ...months.map((m) => `${monthLabel(m)} ${lab}`), `Avg ${lab}`].forEach((h, c) => put(r, c, h, null, stHead12));
        r++;
        byProcess.forEach((e) => {
          const a = A(r, 0, true);
          put(r, 0, e.k[0]);
          putF(r, 1, `COUNTIFS(${rng(cProc)},${a})`, e.machines.size, "#,##0");
          putF(r, 2, `SUMIFS(${rng(cCap)},${rng(cProc)},${a})`, e.cap, "#,##0");
          putF(r, 3, `IFERROR(INDEX(${rng(cUom)},MATCH(${a},${rng(cProc)},0)),"")`, "IMP");
          (isU ? e.utils : e.tutils).forEach((v, i) => {
            const f = isU
              ? `IFERROR(SUMPRODUCT((${rng(cProc)}=${a})*${rng(cCap)},${rng(cVal(i))})/$${col(2)}${r + 1},"")`
              : `IFERROR(SUMIFS(${rng(cProd(i))},${rng(cProc)},${a})/SUMIFS(${rng(cTot(i))},${rng(cProc)},${a}),"")`;
            putF(r, 4 + i, f, v, "0.0%");
          });
          putF(r, 4 + nM, `IFERROR(AVERAGE(${A(r, 4)}:${A(r, 3 + nM)}),"")`, avgOf(isU ? e.utils : e.tutils), "0.0%");
          r++;
        });
        r++;

        // ---- 2) Location + Process summary
        ["Location", "Process", "# Machines", "Installed Capacity / Month", "UOM", ...months.map((m) => `${monthLabel(m)} ${lab}`), `Avg ${lab}`].forEach((h, c) => put(r, c, h, null, stHead12));
        r++;
        byLocProcess.forEach((e) => {
          const a = A(r, 0, true);
          const b = A(r, 1, true);
          put(r, 0, e.k[0]);
          put(r, 1, e.k[1]);
          putF(r, 2, `COUNTIFS(${rng(cLoc)},${a},${rng(cProc)},${b})`, e.machines.size, "#,##0");
          putF(r, 3, `SUMIFS(${rng(cCap)},${rng(cLoc)},${a},${rng(cProc)},${b})`, e.cap, "#,##0");
          putF(r, 4, `IFERROR(INDEX(${rng(cUom)},MATCH(1,INDEX((${rng(cLoc)}=${a})*(${rng(cProc)}=${b}),0),0)),"")`, "IMP");
          (isU ? e.utils : e.tutils).forEach((v, i) => {
            const f = isU
              ? `IFERROR(SUMPRODUCT((${rng(cLoc)}=${a})*(${rng(cProc)}=${b})*${rng(cCap)},${rng(cVal(i))})/$${col(3)}${r + 1},"")`
              : `IFERROR(SUMIFS(${rng(cProd(i))},${rng(cLoc)},${a},${rng(cProc)},${b})/SUMIFS(${rng(cTot(i))},${rng(cLoc)},${a},${rng(cProc)},${b}),"")`;
            putF(r, 5 + i, f, v, "0.0%");
          });
          putF(r, 5 + nM, `IFERROR(AVERAGE(${A(r, 5)}:${A(r, 4 + nM)}),"")`, avgOf(isU ? e.utils : e.tutils), "0.0%");
          r++;
        });
        r++;

        // ---- 3) Machine wise table (frame: medium outside, thin inside, like the reference)
        const headRow = r;
        const lastRow = d1 >= d0 ? d1 : r + 1;
        const edge = (rr, cc) => ({
          top: rr === headRow ? med : thin,
          bottom: rr === lastRow ? med : thin,
          left: cc === 0 ? med : thin,
          right: cc === lastC3 ? med : thin,
        });
        const BLUE3 = { patternType: "solid", fgColor: { rgb: "83CBEB" } };
        const h3 = (rr, cc, left) => ({ font: { ...F, bold: true }, fill: BLUE3, alignment: { horizontal: left ? "left" : "center", vertical: "center" }, border: edge(rr, cc) });
        const b3 = (rr, cc) => ({ font: F, alignment: { horizontal: "left", vertical: "center" }, border: edge(rr, cc) });

        ["Location", "PC", "Machine Name", "Process", "Installed Capacity Per Month", "UOM"].forEach((h, c) => {
          put(r, c, h, null, h3(r, c, true));
          put(r + 1, c, "", null, h3(r + 1, c, true));
          merges.push({ s: { r, c }, e: { r: r + 1, c } });
        });
        const block = (title, start) => {
          for (let i = 0; i < nM; i++) {
            put(r, start + i, i === 0 ? title : "", null, h3(r, start + i, false));
            put(r + 1, start + i, monthSerial(months[i]), "mmm-yy", h3(r + 1, start + i, true));
          }
          if (nM > 1) merges.push({ s: { r, c: start }, e: { r, c: start + nM - 1 } });
        };
        block(isU ? "Utilization" : "Time Utilization", cVal(0));
        [[isU ? "Average Utilization (%)" : "Average Time Utilization (%)", cAvg], ["Remarks", cRem]].forEach(([h, c]) => {
          put(r, c, h, null, h3(r, c, true));
          put(r + 1, c, "", null, h3(r + 1, c, true));
          merges.push({ s: { r, c }, e: { r: r + 1, c } });
        });
        put(r, cCapHr, "Capacity per hour", null, h3(r, cCapHr, true));
        put(r + 1, cCapHr, "", null, h3(r + 1, cCapHr, true));
        merges.push({ s: { r, c: cCapHr }, e: { r: r + 1, c: cCapHr } });
        if (isU) block("Impressions", cImp(0));
        if (!isU) {
          block("Production + Make-ready hrs", cProd(0));
          block("Total logged hrs", cTot(0));
        }
        r += 2;
        list.forEach((u) => {
          put(r, 0, u.loc, null, b3(r, 0));
          put(r, 1, "", null, b3(r, 1)); // PC (profit centre) is not stored in the system
          put(r, 2, u.mc, null, b3(r, 2));
          put(r, 3, u.ac, null, b3(r, 3));
          put(r, cCapHr, u.perHr, "#,##0", b3(r, cCapHr));
          putF(r, 4, `${A(r, cCapHr)}*24*30`, u.cap, ACCT, b3(r, 4)); // installed capacity / month
          put(r, 5, "IMP", null, b3(r, 5));
          if (isU) {
            months.forEach((m, i) => {
              put(r, cImp(i), u.imp[m] || 0, "#,##0", b3(r, cImp(i)));
              // Util % = impressions / (capacity per hour x 24 x days in month); blank when no capacity
              putF(r, cVal(i), `IFERROR(IF(${A(r, cCapHr, true)}=0,"",${A(r, cImp(i))}/(${A(r, cCapHr, true)}*24*${monthDays.get(m)})),"")`, u.utils[i], "0%", b3(r, cVal(i)));
            });
            putF(r, cAvg, `IFERROR(AVERAGE(${A(r, cVal(0))}:${A(r, cVal(nM - 1))}),"")`, avgOf(u.utils), "0%", b3(r, cAvg));
          } else {
            months.forEach((m, i) => {
              put(r, cProd(i), u.tp[m] || 0, "0.0", b3(r, cProd(i)));
              put(r, cTot(i), u.tt[m] || 0, "0.0", b3(r, cTot(i)));
              putF(r, cVal(i), `IFERROR(${A(r, cProd(i))}/${A(r, cTot(i))},"")`, u.tutils[i], "0%", b3(r, cVal(i)));
            });
            putF(r, cAvg, `IFERROR(AVERAGE(${A(r, cVal(0))}:${A(r, cVal(nM - 1))}),"")`, avgOf(u.tutils), "0%", b3(r, cAvg));
          }
          put(r, cRem, "", null, b3(r, cRem));
          r++;
        });

        ws["!ref"] = XLSXS.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(r - 1, 0), c: maxC } });
        ws["!merges"] = merges;
        const fw = [18, 34, 28, 24, 26, 12];
        ws["!cols"] = Array.from({ length: maxC + 1 }, (_, c) => ({ wch: fw[c] || (c === cAvg ? 22 : c === cRem ? 14 : 13) }));
        ws["!rows"] = [{ hpt: 43.5 }];
        return ws;
      };

      const wb = XLSXS.utils.book_new();
      XLSXS.utils.book_append_sheet(wb, buildSheet(true), "Utilization");
      XLSXS.utils.book_append_sheet(wb, buildSheet(false), "Time Utilization");
      XLSXS.writeFile(wb, `Perso_Process_Utilization_${from}_to_${to}.xlsx`);
      showAlert("Excel downloaded", "success");
    } catch (err) {
      console.error("Process Excel error:", err);
      Swal.close();
      showAlert(errMsg(err, "Export failed"), "error");
    }
  };

  /* ── Upload old portal Excel (Production_Monthly format) -> saved as normal entries, entered by the logged in user ── */
  const importOldExcel = async (file) => {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const fileMachineName = oldText(file.name).replace(/\.(xlsx|xls)$/i, "");
    const fileMachine = machines.find((m) => oldNameKey(m.machineName) === oldNameKey(fileMachineName)) || null;
    const findStatus = (test) => machineStatuses.map((s) => String(s.statusName || "").trim()).find((n) => n && test(n)) || "";
    const ctx = {
      machines, activities, printers,
      fileMachine,
      persoActivity,
      status: {
        prod: findStatus((n) => isProductionStatus(n)),
        idle: findStatus((n) => /idle/i.test(n)),
        break: findStatus((n) => /break/i.test(n)),
      },
      enteredBy: loggedInUser,
      userLocations,
    };

    const sheets = [];
    wb.SheetNames.forEach((name) => {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" });
      const res = parseOldSheet(name, rows, ctx);
      if (!res.skipped) sheets.push(res);
    });
    if (!sheets.length) {
      showAlert(fileMachine
        ? 'No production data sheets found (each printer sheet needs a "Date", "Shift" header)'
        : `Machine "${fileMachineName}" was not found in the Machine master. Name the Excel file after its machine, or upload an ID-based old portal workbook.`, "error");
      return;
    }

    const issues = sheets.flatMap((s) => s.issues);
    if (issues.length) {
      Swal.fire({
        icon: "error",
        title: "Fix these in the Excel and upload again",
        html: `<div style="text-align:left;max-height:260px;overflow:auto;font-size:13px">${issues.slice(0, 15).map((x) => `• ${escHtml(x)}`).join("<br/>")}${issues.length > 15 ? `<br/>… and ${issues.length - 15} more` : ""}</div>`,
      });
      return;
    }

    const records = sheets.flatMap((s) => s.records);
    if (!records.length) { showAlert("No rows to upload", "warning"); return; }
    const warnings = sheets.flatMap((s) => s.warnings);
    const kinds = { prod: 0, idle: 0, break: 0 };
    let pages = 0;
    records.forEach((x) => { kinds[x._kind]++; pages += x.totalPages; });
    const dates = records.map((x) => x.productionDate).sort();
    const show = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN");

    // same 24 hour rule as the entry form (per printer and date) - reported, not blocked
    const perDay = {};
    records.forEach((x) => { const k = `${x.printerName}|${x.productionDate}`; perDay[k] = (perDay[k] || 0) + x._mins; });
    const over = Object.values(perDay).filter((m) => m > 1440).length;

    // records already saved for the same machine / printer / period
    const keys = [...new Set(records.map((x) => `${x.machineId}|${x.printerName}`))];
    let existing = 0;
    await Promise.all(
      keys.map(async (k) => {
        const [machineId, printer] = k.split("|");
        const mine = records.filter((x) => x.machineId === machineId && x.printerName === printer).map((x) => x.productionDate).sort();
        const r = await axios.get(`${BASE_URL}/api/production-machine-status`, {
          ...authHeaders,
          params: { machineId, printer, dateFrom: mine[0], dateTo: mine[mine.length - 1], limit: 1, withCount: 1 },
        });
        existing += r.data?.total || 0;
      })
    );

    const knownCustomers = new Set(customers.map((c) => c.trim().toLowerCase()));
    const unknownCustomers = [...new Set(records.filter((x) => x.customerName && !knownCustomers.has(x.customerName.toLowerCase())).map((x) => x.customerName))];

    const note = [];
    if (existing) note.push(`<b>${existing.toLocaleString("en-IN")} records already exist</b> for these printers in this period. Uploading again will add duplicates.`);
    if (over) note.push(`${over} printer-days have more than 24 hours (overlapping time slots in the Excel).`);
    if (unknownCustomers.length) note.push(`Customer not in master: ${escHtml(unknownCustomers.slice(0, 6).join(", "))}${unknownCustomers.length > 6 ? ` +${unknownCustomers.length - 6} more` : ""}`);
    warnings.slice(0, 5).forEach((w) => note.push(escHtml(w)));
    if (warnings.length > 5) note.push(`… and ${warnings.length - 5} more notes`);

    const ok = await Swal.fire({
      icon: existing ? "warning" : "question",
      title: `Upload ${records.length.toLocaleString("en-IN")} records?`,
      html:
        `<div style="text-align:left;font-size:13.5px;line-height:1.6">` +
        `Sheets: ${sheets.length} · Period: ${show(dates[0])} to ${show(dates[dates.length - 1])}<br/>` +
        `Production: ${kinds.prod.toLocaleString("en-IN")} · Idle: ${kinds.idle.toLocaleString("en-IN")} · Breakdown: ${kinds.break.toLocaleString("en-IN")}<br/>` +
        `Total pages: ${pages.toLocaleString("en-IN")}<br/>` +
        `Saved with user name: <b>${escHtml(loggedInUser)}</b>` +
        (note.length ? `<hr/><div style="font-size:12.5px;max-height:170px;overflow:auto">${note.map((x) => `• ${x}`).join("<br/>")}</div>` : "") +
        `</div>`,
      showCancelButton: true,
      confirmButtonText: "Upload",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#0f4c5c",
    });
    if (!ok.isConfirmed) return;

    const uploadBatch = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const entries = records.map(({ _row, _kind, _mins, ...rec }) => ({ ...rec, uploadBatch, uploadFile: file.name }));
    const CHUNK = 100; // small requests; every request is saved all-or-nothing
    let done = 0;
    Swal.fire({ title: "Uploading...", html: `0 / ${entries.length.toLocaleString("en-IN")}`, allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
      for (let i = 0; i < entries.length; i += CHUNK) {
        const part = entries.slice(i, i + CHUNK);
        await axios.post(`${BASE_URL}/api/production-machine-status/bulk`, { entries: part }, { ...authHeaders, timeout: 120000 });
        done += part.length;
        Swal.update({ html: `${done.toLocaleString("en-IN")} / ${entries.length.toLocaleString("en-IN")}` });
      }
    } catch (err) {
      console.error("Old excel upload error:", err);
      Swal.fire({
        icon: "error",
        title: "Upload stopped",
        text: `${done.toLocaleString("en-IN")} of ${entries.length.toLocaleString("en-IN")} records were saved. ${errMsg(err)}`,
      });
      fetchRecords();
      return;
    }
    Swal.close();
    showAlert(`${entries.length.toLocaleString("en-IN")} records uploaded`, "success");
    fetchRecords();
    fetchFilterOpts().catch(console.error);
  };

  /* ── Uploaded old-portal Excel files: list / view rows / delete the whole file ── */
  const loadUploads = async () => {
    setUploadsLoading(true);
    try {
      const r = await axios.get(`${BASE_URL}/api/production-machine-status/uploads`, authHeaders);
      setUploadList(r.data || []);
    } catch (err) {
      console.error("Uploads load error:", err);
      showAlert(errMsg(err, "Could not load uploaded files"), "error");
    } finally {
      setUploadsLoading(false);
    }
  };

  const loadUploadRows = async (batch, pageNo) => {
    try {
      const r = await axios.get(`${BASE_URL}/api/production-machine-status`, {
        ...authHeaders,
        params: { uploadBatch: batch, limit: 100, page: pageNo, withCount: 1 },
      });
      setUploadRows(r.data?.data || []);
      setUploadRowsTotal(r.data?.total || 0);
      setUploadRowsPage(pageNo);
    } catch (err) {
      console.error("Upload rows error:", err);
      showAlert(errMsg(err, "Could not load rows"), "error");
    }
  };

  const openUploads = () => { setShowUploads(true); setViewUpload(null); loadUploads(); };

  const deleteUpload = async (u) => {
    const ok = await Swal.fire({
      icon: "warning",
      title: "Delete this uploaded file?",
      html: `<div style="font-size:13.5px"><b>${escHtml(u.file || "")}</b><br/>${(u.records || 0).toLocaleString("en-IN")} records will be deleted permanently.</div>`,
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#dc2626",
    });
    if (!ok.isConfirmed) return;
    try {
      const r = await axios.delete(`${BASE_URL}/api/production-machine-status/uploads/${encodeURIComponent(u._id)}`, authHeaders);
      showAlert(`${(r.data?.deleted ?? 0).toLocaleString("en-IN")} records deleted`, "success");
      setViewUpload(null);
      loadUploads();
      fetchRecords();
    } catch (err) {
      console.error("Upload delete error:", err);
      showAlert(errMsg(err, "Could not delete"), "error");
    }
  };

  const handleOldExcel = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again
    if (!file) return;
    setUploadingOld(true);
    try {
      await importOldExcel(file);
    } catch (err) {
      console.error("Old excel read error:", err);
      Swal.close();
      showAlert(errMsg(err, "Could not read the Excel"), "error");
    } finally {
      setUploadingOld(false);
    }
  };

  /* ── Excel export ── */
  const exportToExcel = async () => {
    if (recordsView === "analysis") {
      const sheet = buildAnalysisSheet();
      if (!sheet) { showAlert("No analysis data to export", "warning"); return; }
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Analysis Report");
      XLSX.writeFile(book, `Perso_Analysis_Report_${new Date().toISOString().split("T")[0]}.xlsx`);
      return;
    }

    if (recordsView === "summary") {
      const sheet = buildSummarySheet();
      if (!sheet) { showAlert("No summary data to export", "warning"); return; }
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Summary Report");
      XLSX.writeFile(book, `Production_Summary_${new Date().toISOString().split("T")[0]}.xlsx`);
      return;
    }

    try {
      Swal.fire({
        title: "Preparing Excel...",
        text: "Large exports can take a minute.",
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading(),
      });

      const res = await axios.get(`${BASE_URL}/api/production-machine-status/export`, {
        ...authHeaders,
        params: buildParams(),
        responseType: "blob",
        timeout: 0,
      });

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `Production_Records_${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      Swal.close();
      showAlert("Excel downloaded", "success");
    } catch (err) {
      console.error("Export error:", err);
      Swal.close();
      showAlert("Export failed", "error");
    }
  };

  /* ════════════════════════════════ RENDER ════════════════════════════════ */
  return (
    <div className="pms-root">
      <style>{CSS}</style>

      <div className="pms-body">
        <div className="pms-card">
          <div className="pms-card-head">
            <div>
              <div className="pms-card-title" style={{ justifyContent: "center", textAlign: "center" }}>
                <FiEdit3 className="pms-ico" /> 
                {editingId ? "Edit Production Entry" : "New Production Entry"}
              </div>
            </div>
            {editingId && <span className="pms-edit-badge">Editing Mode</span>}
          </div>

          <form onSubmit={handleSubmit}>
            <div className="pms-form-body">

              {/* ── Section 1: Order & Time ── */}
              <div className="pms-section">
                <div className="pms-section-title"><FiCalendar className="pms-ico" /> Order & Time Details</div>
                <div className="pms-grid">
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Date" />Date <span className="pms-req">*</span></label>
                    <input className="pms-input" type="date" name="productionDate"
                      value={form.productionDate} onChange={handleChange} required />
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Shift" />Shift <span className="pms-req">*</span></label>
                    <select className="pms-select" name="shift" value={form.shift} onChange={handleChange} required>
                      <option value="">Select shift</option>
                      <option value="Day">Day</option>
                      <option value="Night">Night</option>
                    </select>
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Activity" />Activity <span className="pms-req">*</span></label>
                    <select className="pms-select pms-readonly" name="activityId" value={form.activityId}
                      onChange={handleChange} disabled>
                      <option value="">Select activity</option>
                      {activities.map((a) => <option key={a._id} value={a._id}>{a.activityName}</option>)}
                    </select>
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Machine" />Machine <span className="pms-req">*</span></label>
                    <select className="pms-select" name="machineId" value={form.machineId}
                      onChange={handleChange} required disabled={!form.activityId}>
                      <option value="">Select machine</option>
                      {filteredMachines.map((m) => <option key={m._id} value={m._id}>{m.machineName}</option>)}
                    </select>
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Printer Name" />Printer Name</label>
                    <select className="pms-select" name="printerName" value={form.printerName}
                      onChange={handleChange} disabled={!form.machineId}>
                      <option value="">Select printer</option>
                      {filteredPrinters.map((name, i) => <option key={i} value={name}>{name}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* ── Section 2: Customer & Machine ── */}
              <div className="pms-section">
                <div className="pms-section-title"><FiCpu className="pms-ico" /> Customer & Machine Details</div>
                <div className="pms-grid pms-grid-7">
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="WO Number" />WO Number {isProduction && <span className="pms-req">*</span>}</label>
                    <input className="pms-input" type="text" name="woNumber"
                      value={form.woNumber} onChange={handleChange}
                      placeholder="Enter WO number" required={isProduction} />
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Customer" />Customer {isProduction && <span className="pms-req">*</span>}</label>
                    <select className="pms-select" name="customerName" value={form.customerName}
                      onChange={handleChange} required={isProduction}>
                      <option value="">Select customer</option>
                      {customers.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Item / Material" />Item / Material {isProduction && <span className="pms-req">*</span>}</label>
                    <select className="pms-select" name="materialType" value={form.materialType}
                      onChange={handleChange} required={isProduction} disabled={!form.customerName}>
                      <option value="">Select item</option>
                      {customerBasedItems.map((m, i) => <option key={i} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Paper Size" />Paper Size <span className="pms-req">*</span></label>
                    <select className="pms-select" name="paperSize" value={form.paperSize} onChange={handleChange} required>
                      <option value="">Select paper size</option>
                      {paperSizes.map((ps) => <option key={ps._id} value={ps.name}>{ps.name}</option>)}
                    </select>
                  </div>
                
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="From Time" />From Time <span className="pms-req">*</span></label>
                    <input className="pms-input" type="time" name="fromTime"
                      value={form.fromTime} onChange={handleChange} required />
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="To Time" />To Time <span className="pms-req">*</span></label>
                    <input className="pms-input" type="time" name="toTime"
                      value={form.toTime} onChange={handleChange} required />
                  </div>
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Machine Status" />Machine Status <span className="pms-req">*</span></label>
                    <select className="pms-select" name="machineStatus" value={form.machineStatus} onChange={handleChange} required>
                      <option value="">Select status</option>
                      {machineStatuses.map((s) => <option key={s._id} value={s.statusName}>{s.statusName}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* ── Section 3: Wastage (production only) ── */}
              {isProduction && (
                <div className="pms-section">
                  <div className="pms-section-title"><FiTrash2 className="pms-ico" /> Production Wastage Details</div>
                  <div className="pms-grid pms-grid-4">
                    <div className="pms-field">
                      <label className="pms-label"><PIcon name="Total Pages" />Total Pages <span className="pms-req">*</span></label>
                      <input className="pms-input" type="text" inputMode="decimal" name="totalPages"
                        value={form.totalPages} onChange={handleChange} placeholder="0" />
                    </div>
                    <div className="pms-field">
                      <label className="pms-label"><PIcon name="Wastage Sheets" />Wastage Sheets <span className="pms-req">*</span></label>
                      <input className="pms-input" type="text" inputMode="decimal" name="wastageSheets"
                        value={form.wastageSheets} onChange={handleChange} placeholder="0" />
                    </div>
                    <div className="pms-field">
                      <label className="pms-label"><PIcon name="Waste %" />Waste %</label>
                      <input className="pms-input pms-readonly" type="text" inputMode="decimal" name="wastePercentage"
                        value={form.wastePercentage} readOnly placeholder="Auto" />
                    </div>
                    <div className="pms-field">
                      <label className="pms-label"><PIcon name="Reason for Wastage" />Reason for Wastage</label>
                      <input className="pms-input" type="text" name="reason"
                        value={form.reason} onChange={handleChange} placeholder="Enter reason" />
                    </div>
                  </div>
                </div>
              )}

              {/* ── Section 4: Extra Time Slots (production only) ── */}
              {isProduction && (
                <div className="ts-section">
                  <div className="ts-section-title">
                    <FiClock className="pms-ico" /> Idle / Breakdown Time Slots
                    <span style={{ fontWeight: 500, fontSize: 12 }}>
                      — add all idle &amp; breakdown periods that happened during this shift
                    </span>
                  </div>

                  {extraSlots.length === 0 && (
                    <div className="ts-empty-hint">No extra time slots added yet. Click "+ Add Time Slot" to log idle or breakdown time.</div>
                  )}

                  {extraSlots.map((slot, idx) => (
                    <div key={slot.id} className="ts-slot-row">
                      <div className="pms-field">
                        <span className="ts-slot-label">Slot {idx + 1}</span>
                        <label className="pms-label"><PIcon name="Status" />Status <span className="pms-req">*</span></label>
                        <select className="pms-select" value={slot.machineStatus}
                          onChange={(e) => handleSlotChange(slot.id, "machineStatus", e.target.value)}>
                          <option value="">Select status</option>
                          {machineStatuses
                            .filter((s) => (s.statusName || "").toLowerCase() !== "production")
                            .map((s) => (
                              <option key={s._id} value={s.statusName}>{s.statusName}</option>
                            ))}
                        </select>
                      </div>
                      <div className="pms-field">
                        <label className="pms-label"><PIcon name="From" />From <span className="pms-req">*</span></label>
                        <input className="pms-input" type="time" value={slot.fromTime}
                          onChange={(e) => handleSlotChange(slot.id, "fromTime", e.target.value)} />
                      </div>
                      <div className="pms-field">
                        <label className="pms-label"><PIcon name="To" />To <span className="pms-req">*</span></label>
                        <input className="pms-input" type="time" value={slot.toTime}
                          onChange={(e) => handleSlotChange(slot.id, "toTime", e.target.value)} />
                      </div>
                      <div className="pms-field">
                        <label className="pms-label"><PIcon name="Reason" />Reason</label>
                        <input className="pms-input" type="text" value={slot.reason}
                          placeholder="Reason / remarks"
                          onChange={(e) => handleSlotChange(slot.id, "reason", e.target.value)} />
                      </div>
                      <button type="button" className="ts-remove-btn" onClick={() => removeSlot(slot.id)}
                        title="Remove slot">×</button>
                    </div>
                  ))}

                  <button type="button" className="ts-add-btn" onClick={addSlot}>
                    <FiPlus className="pms-ico" /> Add Time Slot
                  </button>
                </div>
              )}

              {/* ── Remarks + Submit ── */}
              <div className="pms-section">
                <div className="pms-grid pms-grid-remarks">
                  <div className="pms-field">
                    <label className="pms-label"><PIcon name="Remarks" />Remarks</label>
                    <textarea className="pms-textarea" name="remarks"
                      value={form.remarks} onChange={handleChange}
                      rows={2} placeholder="Additional notes" />
                  </div>
                  <div className="pms-actions">
                    <button type="submit"
                      className={`pms-btn ${editingId ? "pms-btn-update" : "pms-btn-save"}`}
                      disabled={submitting}
                      style={submitting ? { opacity: 0.6, cursor: "not-allowed" } : undefined}>
                      <FiSave className="pms-ico" />
                      {editingId
                        ? (extraSlots.length > 0 ? `Update + Save ${extraSlots.length} Slot${extraSlots.length > 1 ? "s" : ""}` : "Update Entry")
                        : (extraSlots.length > 0 ? `Save All (${1 + extraSlots.length} entries)` : "Save Entry")}
                    </button>
                    {editingId && (
                      <button type="button" className="pms-btn pms-btn-cancel" onClick={resetForm}>
                        <FiX className="pms-ico" /> Cancel
                      </button>
                    )}
                  </div>
                </div>
              </div>

            </div>
          </form>
        </div>

        {/* ── Filters ── */}
        <div className="card mt-4 p-3"
          style={{ background: "#fbfbfb", boxShadow: "0 2px 6px rgba(0,0,0,0.15)", borderRadius: "10px" }}>
          <h5 className="mb-3 text-center fw-bold"><FiFilter className="pms-ico me-2" />Filters &amp; Excel Export</h5>
          <div className="row g-2">
            <div className="col-md-2">
              <label className="form-label"><PIcon name="WO Number" />WO Number</label>
              <input type="text" name="workOrder" placeholder="WO No"
                value={filters.workOrder} onChange={handleFilterChange} className="form-control" />
            </div>
            <div className="col-md-2">
              <label className="form-label"><PIcon name="From Date" />From Date</label>
              <input type="date" name="dateFrom" value={filters.dateFrom}
                onChange={handleFilterChange} className="form-control" />
            </div>
            <div className="col-md-2">
              <label className="form-label"><PIcon name="To Date" />To Date</label>
              <input type="date" name="dateTo" value={filters.dateTo}
                onChange={handleFilterChange} className="form-control" />
            </div>
            <div className="col-md-2">
              <label className="form-label"><PIcon name="Month" />Month</label>
              <input type="month" name="month" value={filters.month}
                onChange={handleFilterChange} className="form-control" />
            </div>
            <div className="col-md-2">
              <label className="form-label"><PIcon name="User Location" />User Location</label>
              <select value={locationFilter}
                onChange={(e) => {
                  setLocationFilter(e.target.value);
                  setFilters((prev) => ({ ...prev, machine: "", printer: "" }));
                }}
                className="form-select">
                <option value="">All Locations</option>
                {locationOptions.map((loc, i) => <option key={i} value={loc}>{loc}</option>)}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label"><PIcon name="Shift" />Shift</label>
              <select name="shift" value={filters.shift} onChange={handleFilterChange} className="form-select">
                <option value="">All Shifts</option>
                <option value="Day">Day</option>
                <option value="Night">Night</option>
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label"><PIcon name="Machine" />Machine</label>
              <select name="machine" value={filters.machine} onChange={handleFilterChange} className="form-select">
                <option value="">All Machines</option>
                {machineOptions.map((machine, i) => <option key={i} value={machine}>{machine}</option>)}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label"><PIcon name="Printer" />Printer</label>
              <select name="printer" value={filters.printer} onChange={handleFilterChange} className="form-select">
                <option value="">All Printers</option>
                {printerOptions.map((p, i) => <option key={i} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label"><PIcon name="Machine Status" />Machine Status</label>
              <select name="machineStatus" value={filters.machineStatus} onChange={handleFilterChange} className="form-select">
                <option value="">All Status</option>
                {machineStatuses.map((s) => <option key={s._id} value={s.statusName}>{s.statusName}</option>)}
              </select>
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button type="button" className="btn btn-danger w-100" onClick={clearFilters}><FiX className="pms-ico me-1" />Clear</button>
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button type="button" className="btn btn-success w-100" onClick={exportToExcel}><FiDownload className="pms-ico me-1" />Export Excel</button>
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button type="button" className="btn btn-primary w-100" onClick={exportLastUsedPdf}>
                <FiFileText className="pms-ico me-1" />Last Used PDF
              </button>
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button type="button" className="btn btn-success w-100" onClick={exportLastUsedExcel}>
                <FiDownload className="pms-ico me-1" />Last Used Excel
              </button>
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button type="button" className="btn btn-success w-100" onClick={exportProcessExcel}>
                <FiDownload className="pms-ico me-1" />Excel (Process)
              </button>
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <input type="file" ref={oldUploadRef} accept=".xlsx,.xls" style={{ display: "none" }} onChange={handleOldExcel} />
              <button type="button" className="btn btn-primary w-100" title="Excel filename must match a machine name; each sheet name must match a printer name" disabled={uploadingOld} onClick={() => oldUploadRef.current?.click()}>
                <FiUpload className="pms-ico me-1" />Upload Excel
              </button>
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button type="button" className="btn btn-outline-primary w-100" onClick={openUploads}>
                <FiFileText className="pms-ico me-1" />Uploaded Files
              </button>
            </div>
          </div>
        </div>

        {/* ── View toggle ── */}
        <div className="pms-toggle-wrap">
          <div className="pms-toggle">
            <button type="button"
              className={`pms-btn ${recordsView === "summary" ? "pms-btn-update" : "pms-btn-cancel"}`}
              onClick={() => setRecordsView("summary")}>
              <FiBarChart2 className="pms-ico" /> Summary Report
            </button>
            <button type="button"
              className={`pms-btn ${recordsView === "details" ? "pms-btn-update" : "pms-btn-cancel"}`}
              onClick={() => setRecordsView("details")}>
              <FiList className="pms-ico" /> Detailed Records
            </button>
            <button type="button"
              className={`pms-btn ${recordsView === "analysis" ? "pms-btn-update" : "pms-btn-cancel"}`}
              onClick={() => setRecordsView("analysis")}>
              <FiActivity className="pms-ico" /> Analysis Report
            </button>
          </div>
        </div>

        {/* ── Production Summary Report ── */}
        {showUploads && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 1050, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
            onClick={() => setShowUploads(false)}>
            <div style={{ background: "#fff", borderRadius: 10, width: "min(1100px, 100%)", maxHeight: "88vh", display: "flex", flexDirection: "column" }}
              onClick={(e) => e.stopPropagation()}>
              <div style={{ padding: "12px 16px", borderBottom: "1px solid #e2e8f0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <b>{viewUpload ? `Rows of ${viewUpload.file}` : "Uploaded Excel Files"}</b>
                <div>
                  {viewUpload && <button type="button" className="btn btn-sm btn-outline-secondary me-2" onClick={() => setViewUpload(null)}>Back</button>}
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowUploads(false)}>Close</button>
                </div>
              </div>
              <div style={{ overflow: "auto", padding: 12 }}>
                {!viewUpload && (
                  <table className="table table-sm table-bordered align-middle" style={{ fontSize: 13 }}>
                    <thead>
                      <tr><th>File</th><th>Uploaded by</th><th>Uploaded on</th><th>Period</th><th>Printers</th><th className="text-end">Records</th><th className="text-end">Pages</th><th></th></tr>
                    </thead>
                    <tbody>
                      {uploadsLoading && <tr><td colSpan={8}>Loading...</td></tr>}
                      {!uploadsLoading && !uploadList.length && <tr><td colSpan={8}>No uploaded files</td></tr>}
                      {uploadList.map((u) => (
                        <tr key={u._id}>
                          <td>{u.file || "—"}</td>
                          <td>{u.enteredBy || "—"}</td>
                          <td>{fmtSaved(u.uploadedAt)}</td>
                          <td>{fmtDate(u.minDate)} – {fmtDate(u.maxDate)}</td>
                          <td>{(u.printers || []).filter(Boolean).join(", ")}</td>
                          <td className="text-end">{(u.records || 0).toLocaleString("en-IN")}</td>
                          <td className="text-end">{Math.round(u.pages || 0).toLocaleString("en-IN")}</td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <button type="button" className="pms-small-btn pms-edit-btn me-1" onClick={() => { setViewUpload(u); loadUploadRows(u._id, 1); }}>View</button>
                            {u.enteredBy === loggedInUser ? (
                              <button type="button" className="pms-small-btn pms-delete-btn" onClick={() => deleteUpload(u)}><FiTrash2 className="pms-ico" /> Delete</button>
                            ) : (
                              <span className="pms-muted" title="Only the uploader can delete">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {viewUpload && (
                  <>
                    <table className="table table-sm table-bordered" style={{ fontSize: 12.5 }}>
                      <thead>
                        <tr><th>Date</th><th>Shift</th><th>Printer</th><th>Status</th><th>Customer</th><th>WO</th><th>Item</th><th>Size</th><th>From</th><th>To</th><th className="text-end">Pages</th><th>Reason</th></tr>
                      </thead>
                      <tbody>
                        {uploadRows.map((x) => (
                          <tr key={x._id}>
                            <td>{fmtDate(x.productionDate)}</td><td>{x.shift}</td><td>{x.printerName}</td><td>{x.machineStatus}</td>
                            <td>{x.customerName}</td><td>{x.woNumber}</td><td>{x.materialType}</td><td>{x.paperSize}</td>
                            <td>{x.fromTime}</td><td>{x.toTime}</td><td className="text-end">{x.totalPages || ""}</td><td>{x.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="d-flex align-items-center gap-2">
                      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={uploadRowsPage <= 1} onClick={() => loadUploadRows(viewUpload._id, uploadRowsPage - 1)}>Prev</button>
                      <span style={{ fontSize: 13 }}>Page {uploadRowsPage} of {Math.max(1, Math.ceil(uploadRowsTotal / 100))} · {uploadRowsTotal.toLocaleString("en-IN")} records</span>
                      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={uploadRowsPage >= Math.ceil(uploadRowsTotal / 100)} onClick={() => loadUploadRows(viewUpload._id, uploadRowsPage + 1)}>Next</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {recordsView === "summary" && (
          <div className="pms-card">
            <div className="pms-record-head">
              <div>
                <div className="pms-card-title"><FiBarChart2 className="pms-ico" /> Perso Production Summary Report</div>
                <div className="pms-card-note">{getReportDateLabel()}{locationFilter ? ` · ${locationFilter}` : ""}</div>
              </div>
              <span className="pms-count">Total: {serverTotal}</span>
            </div>

            <div className="pms-table-wrap">
              {summaryRows.length === 0 ? (
                <div className="pms-empty">No production found for selected filters</div>
              ) : (
                <table className="pms-table pms-summary-table">
                  <thead>
                    <tr>
                      <th rowSpan="3">Machine</th>
                      <th rowSpan="3">Printer</th>
                      <th colSpan={1 + 2 * summarySizes.length}>Date {getReportDateLabel()}</th>
                      <th colSpan={statusColumns.length + 2}>Machine Hours</th>
                    </tr>
                    <tr>
                      {summarySizes.length > 0 && <th colSpan={summarySizes.length}>Day Shift</th>}
                      {summarySizes.length > 0 && <th colSpan={summarySizes.length}>Night Shift</th>}
                      <th rowSpan="2">Grand Total</th>
                      <th rowSpan="2">Production Time</th>
                      {statusColumns.map((s) => (
                        <th key={s.key} rowSpan="2">{s.label}</th>
                      ))}
                      <th rowSpan="2">Total Timings</th>
                    </tr>
                    <tr>
                      {summarySizes.map((s) => <th key={`dh-${s}`}>{s}</th>)}
                      {summarySizes.map((s) => <th key={`nh-${s}`}>{s}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {summaryRows.map((group) => {
                      const machineCount = {};
                      group.rows.forEach((r) => { machineCount[r.machineName] = (machineCount[r.machineName] || 0) + 1; });
                      const seen = {};
                      return group.rows.map((row, idx) => {
                        const firstOfMachine = !seen[row.machineName];
                        seen[row.machineName] = true;
                        return (
                          <tr key={`${group.activityName}-${row.machineName}-${row.printerName}`}>
                            {firstOfMachine && (
                              <td rowSpan={machineCount[row.machineName]} className="pms-sum-center">{row.machineName}</td>
                            )}
                            <td className="pms-sum-center">{row.printerName}</td>

                            {summarySizes.map((s) => (
                              <td key={`d-${s}`} className="pms-sum-num">
                                {fmtReportNum(row.dayBySize[s], row.dayBySize[s] !== undefined)}
                              </td>
                            ))}

                            {summarySizes.map((s) => (
                              <td key={`n-${s}`} className="pms-sum-num">
                                {fmtReportNum(row.nightBySize[s], row.nightBySize[s] !== undefined)}
                              </td>
                            ))}
                            <td className="pms-sum-num">{fmtReportNum(row.grandTotal, row.dayEntered || row.nightEntered)}</td>
                            <td className="pms-sum-time">{formatHMS(row.prodMins)}</td>
                            {statusColumns.map((s) => (
                              <td key={s.key} className="pms-sum-time">
                                {formatHMS((row.statusMins || {})[s.key] || 0)}
                              </td>
                            ))}
                            <td className="pms-sum-time" style={{ fontWeight: 800 }}>{formatHMS(row.totalMins)}</td>
                          </tr>
                        );
                      });
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* ── Analysis Report ── */}
        {recordsView === "analysis" && (
          <div className="pms-card">
            <style>{`
            `}</style>
            <div className="pms-record-head">
              <div>
                <div className="pms-card-title"><FiActivity className="pms-ico" /> Perso Analysis Report</div>
                <div className="pms-card-note">{getAnalysisRange().label}{locationFilter ? ` · ${locationFilter}` : ""}</div>
              </div>
              <span className="pms-count">Total: {serverTotal}</span>
            </div>

            <div className="pms-table-wrap">
              {analysisReport.length === 0 ? (
                <div className="pms-empty">No production found for selected filters</div>
              ) : (
                <table className="pms-table pms-summary-table">
                  <thead>
                    <tr>
                      <th rowSpan="2">DEI Machine</th>
                      <th rowSpan="2">Machine</th>
                      <th rowSpan="2">Printer</th>
                      <th></th>
                      <th colSpan="5">Date {getAnalysisRange().label}</th>
                      <th colSpan={statusColumns.length + 2}>Machine Hours</th>
                      <th></th>
                      <th></th>
                      <th></th>
                    </tr>
                    <tr>
                      <th className="an-pink">Location</th>
                      <th>Day Shift Production</th>
                      <th>Night Shift Production</th>
                      <th>Grand Total Production</th>
                      <th className="an-pink">Rated Capacity</th>
                      <th className="an-pink">Capacity Utilization %</th>
                      <th>Production Time</th>
                      {statusColumns.map((s) => <th key={s.key}>{s.label}</th>)}
                      <th>Total Timings</th>
                      <th className="an-pink">Time Utilization %</th>
                      <th className="an-pink">Wastage</th>
                      <th className="an-pink">Wastage %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysisReport.map((group) =>
                      group.rows.map((row, i) => (
                        <tr key={`${group.activityName}-${row.machineName}-${row.printerName}`}>
                          {i === 0 && (
                            <td rowSpan={group.rows.length} className="pms-sum-center">{group.activityName}</td>
                          )}
                          {row.span > 0 && (
                            <td rowSpan={row.span} className="pms-sum-center">{row.machineName}</td>
                          )}
                          <td className="pms-sum-center">{row.printerName}</td>
                          {row.span > 0 && (
                            <td rowSpan={row.span} className="pms-sum-center an-pink">{row.location}</td>
                          )}
                          <td className="pms-sum-num">{row.dayQty.toLocaleString("en-IN")}</td>
                          <td className="pms-sum-num">{row.nightQty.toLocaleString("en-IN")}</td>
                          <td className="pms-sum-num">{row.grandTotal.toLocaleString("en-IN")}</td>
                          <td className="pms-sum-num an-pink">{row.capacity.toLocaleString("en-IN")}</td>
                          <td className="pms-sum-center an-pink">{row.capPct}</td>
                          <td className="pms-sum-time">{formatHMS(row.prodMins)}</td>
                          {statusColumns.map((s) => (
                            <td key={s.key} className="pms-sum-time">{formatHMS((row.statusMins || {})[s.key] || 0)}</td>
                          ))}
                          <td className="pms-sum-time">{formatHMS(row.totalMins)}</td>
                          <td className="pms-sum-center an-pink">{row.timePct}</td>
                          <td className="pms-sum-num an-pink">{row.waste.toLocaleString("en-IN")}</td>
                          <td className="pms-sum-center an-pink">{row.wastePct}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* ── Records Table ── */}
        {recordsView === "details" && (
        <div className="pms-card">
          <div className="pms-record-head">
            <div>
              <div className="pms-card-title" style={{ justifyContent: "center", textAlign: "center" }}><FiList className="pms-ico" /> Machine Status Records</div>
              <div className="pms-card-note">Latest entries first</div>
            </div>
            <span className="pms-count">Total: {serverTotal}</span>
          </div>

          <div className="pms-table-wrap">
            {records.length === 0 ? (
              <div className="pms-empty">No records found</div>
            ) : (
              <table className="pms-table">
                <thead>
                  <tr>
                    <th>#</th><th>Date</th><th>WO No.</th><th>Shift</th>
                    <th>Activity</th><th>Machine</th><th>Status</th>
                    <th>Customer</th><th>Item</th><th>From</th><th>To</th><th>Total Time</th>
                    <th>Pages</th><th>Wastage</th><th>Waste %</th><th>Reason</th>
                    <th>Paper Size</th><th>Printer</th><th>User</th>
                    <th>Remarks</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((item, i) => (
                    <tr key={item._id}>
                      <td>{(safePage - 1) * pageSize + i + 1}</td>
                      <td>{fmtDate(item.productionDate)}</td>
                      <td>{item.woNumber || <span className="pms-muted">—</span>}</td>
                      <td>{item.shift ? <ShiftBadge shift={item.shift} /> : "—"}</td>
                      <td>{item.activityId?.activityName || item.activityName || <span className="pms-muted">—</span>}</td>
                      <td>{item.machineId?.machineName   || item.machineName  || <span className="pms-muted">—</span>}</td>
                      <td><StatusBadge status={item.machineStatus} /></td>
                      <td>{item.customerName || <span className="pms-muted">—</span>}</td>
                      <td>{item.materialType || <span className="pms-muted">—</span>}</td>
                      <td>{fmtTime(item.fromTime)}</td>
                      <td>{fmtTime(item.toTime)}</td>
                      <td style={{ fontWeight: 800 }}>
                        {getTotalTime(item.fromTime, item.toTime) || <span className="pms-muted">—</span>}
                      </td>
                      <td>{item.totalPages    || <span className="pms-muted">—</span>}</td>
                      <td>{item.wastageSheets || <span className="pms-muted">—</span>}</td>
                      <td>{item.wastePercentage ? `${item.wastePercentage}%` : <span className="pms-muted">—</span>}</td>
                      <td className="pms-wrap-text">{item.reason  || <span className="pms-muted">—</span>}</td>
                      <td>{item.paperSize   || <span className="pms-muted">—</span>}</td>
                      <td>{item.printerName || <span className="pms-muted">—</span>}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.enteredBy}</div>
                        <div style={{ fontSize: 11, color: "#64748b", fontWeight: 500 }}>
                          {fmtSaved(item.createdAt)}
                        </div>
                      </td>
                      <td className="pms-wrap-text">{item.remarks || <span className="pms-muted">—</span>}</td>
                      <td>
                        {item.enteredBy === loggedInUser ? (
                          <div className="pms-table-actions">
                            <button className="pms-small-btn pms-edit-btn" type="button"
                              onClick={() => handleEdit(item)}><FiEdit2 className="pms-ico" /> Edit</button>
                            <button className="pms-small-btn pms-delete-btn" type="button"
                              onClick={() => handleDelete(item._id)}><FiTrash2 className="pms-ico" /> Delete</button>
                          </div>
                        ) : (
                          <span className="pms-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {records.length > 0 && (
            <Pagination
              page={safePage}
              totalPages={totalPages}
              pageSize={pageSize}
              total={serverTotal}
              onPage={goToPage}
              onPageSize={setPageSize}
            />
          )}
        </div>
        )}
      </div>
    </div>
  );
}

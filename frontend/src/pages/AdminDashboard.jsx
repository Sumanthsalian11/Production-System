import { useState, useEffect, useRef, useMemo, useDeferredValue } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import "../styles/adminPro.css";
import BASE_URL from "../config/api";
import { getAllModules } from "../config/menuItems";
import * as XLSX from "xlsx";
import { CardTrackerAdminMaster } from "./CardTracker";

import { motion } from "framer-motion";
import {
  Package,
  MapPin,
  Layers,
  Activity,
  PlusCircle,
  LogOut,
  Factory,
  Search,
  X,
  Filter,
} from "lucide-react";

/* ---------- Portal enterprise design (Teal & Soft-Coral, matching the rest of the portal) ---------- */
const AD_CSS = `
  .ad-root {
    --ink: #1f2937; --muted: #4b5563; --hint: #6b7280;
    --teal: #0b3a45; --teal-mid: #0f5560; --teal-soft: #e3f1f4;
    --brand: #e4572e; --brand-soft: #fde3d8; --brand-soft-2: #fdeee8; --brand-line: #f5b9a1;
    --line: #d6dde5; --line-soft: #e9eef3; --field: #b4c2ce; --page: #f4f6f8;
    --head: #a9d0d9; --head-line: #8fbcc7;
    box-sizing: border-box;
    font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
    color: var(--ink);
  }
  .pro-container.ad-root {
    min-height: 100vh;
    max-width: 100%;
    margin: 0;
    padding: 14px 20px 36px;
    background: var(--page) !important;
  }
  .ad-root * { box-sizing: border-box; }

  /* header */
  .ad-root .pro-header {
    display: flex !important; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    margin: 0 0 14px !important; padding: 12px 20px !important; border-radius: 10px !important;
    background: #ffffff !important;
    border: 1px solid var(--line) !important;
    box-shadow: 0 1px 3px rgba(16, 24, 40, 0.06) !important;
  }
  .ad-brand { display: flex; align-items: center; gap: 14px; }
  .ad-emblem {
    width: 42px; height: 42px; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: var(--brand);
    background: var(--brand-soft-2);
    border: 1px solid var(--brand-line); box-shadow: none;
  }
  .ad-root .pro-header h1 { margin: 0 !important; font-size: 20px !important; font-weight: 800 !important; letter-spacing: -0.2px; color: var(--teal) !important; border: none !important; padding: 0 !important; background: none !important; }
  .ad-root .pro-header h1::before, .ad-root .pro-header h1::after { content: none !important; display: none !important; }
  .ad-brand p { margin: 0; font-size: 12px; font-weight: 500; color: var(--muted); }
  .ad-master-search {
    display: flex; align-items: center; gap: 9px; width: min(360px, 100%); min-height: 38px;
    padding: 0 12px; border: 1px solid var(--field); border-radius: 8px;
    background: #ffffff; color: var(--muted); box-shadow: none;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .ad-master-search:focus-within {
    border-color: var(--teal-mid);
    box-shadow: 0 0 0 3px rgba(15, 85, 96, 0.14);
  }
  .ad-master-search input { width: 100%; border: 0; outline: 0; background: transparent; color: var(--ink); font: inherit; font-size: 13.5px; font-weight: 600; }
  .ad-master-search input::placeholder { color: var(--hint); }
  .ad-master-search-clear { display: flex; align-items: center; justify-content: center; padding: 3px; border: 0; background: none; color: var(--muted); cursor: pointer; }
  .ad-master-search-clear:hover { color: var(--teal); }
  .ad-master-empty { grid-column: 1 / -1; padding: 22px; border: 1px dashed var(--field); border-radius: 10px; color: var(--muted); text-align: center; background: #ffffff; }

  /* section tabs -> clean portal cards with subtle pastel icon tiles */
  .ad-root .admin-section-tabs {
    display: grid !important; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 10px; margin: 0 0 14px !important;
    padding: 0 !important; background: none !important; border: none !important;
  }
  .ad-root .admin-section-tab {
    display: flex !important; flex-direction: row !important; align-items: center !important; justify-content: flex-start !important; gap: 10px;
    min-height: 54px !important; text-align: left; cursor: pointer;
    padding: 9px 12px !important; border-radius: 10px !important; font-family: inherit;
    background: #ffffff !important; color: var(--ink) !important;
    border: 1px solid var(--line) !important;
    box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05) !important;
    font-size: 13px !important; font-weight: 700 !important; transition: all 0.16s ease;
  }
  .ad-root .admin-section-tab::after,
  .ad-root .admin-section-tab:hover::after,
  .ad-root .admin-section-tab.active::after {
    background: transparent !important;
    height: 0 !important;
    display: none !important;
  }
  .ad-root .admin-section-tab svg { opacity: 1; }
  .ad-root .admin-section-tab:hover {
    transform: translateY(-1px);
    border-color: var(--teal-mid) !important;
    background: var(--teal-soft) !important;
    color: var(--teal) !important;
    box-shadow: 0 4px 12px rgba(15, 85, 96, 0.10) !important;
  }
  .ad-root .admin-section-tab.active {
    border-color: var(--teal-mid) !important;
    background: var(--teal-soft) !important;
    color: var(--teal) !important;
    box-shadow: 0 0 0 3px rgba(15, 85, 96, 0.15), 0 4px 12px rgba(15, 85, 96, 0.12) !important;
    transform: translateY(-1px);
  }
  .ad-tab-ico {
    width: 32px; height: 32px; border-radius: 8px; flex-shrink: 0; display: flex; align-items: center; justify-content: center;
    box-shadow: none;
  }
  .ad-tab-ico.lavender { background: #ede9fe; color: #5b21b6; border: 1px solid #ddd6fe; }
  .ad-tab-ico.peach    { background: #fde3d8; color: #c2410c; border: 1px solid #f5b9a1; }
  .ad-tab-ico.mint     { background: #d9f2e6; color: #14532d; border: 1px solid #a9dcc3; }
  .ad-tab-ico.sky      { background: #e3f1f4; color: #0b3a45; border: 1px solid #b9d6dd; }
  .ad-tab-ico.rose     { background: #fdecec; color: #b42323; border: 1px solid #f3c1c1; }
  .ad-tab-ico.lemon    { background: #fff3d6; color: #854d0e; border: 1px solid #f2d291; }

  /* cards */
  .ad-root .pro-card {
    background: #ffffff !important;
    border: 1px solid var(--line) !important; border-radius: 10px !important;
    box-shadow: 0 1px 3px rgba(16, 24, 40, 0.06) !important;
    padding: 16px 20px !important; margin-bottom: 14px;
  }
  .ad-root .pro-card-header { margin: 0 0 14px !important; padding: 0 0 10px !important; border-bottom: 1px solid var(--line) !important; background: transparent !important; }
  .ad-root .pro-card-header > span {
    display: inline-flex !important; align-items: center; gap: 8px;
    font-size: 12px; font-weight: 700; color: var(--teal) !important; text-transform: uppercase; letter-spacing: 0.6px;
    padding: 5px 14px 5px 10px; border-radius: 6px;
    background: var(--teal-soft); border: 1px solid #b9d6dd;
    box-shadow: none;
  }
  .ad-root .pro-card-header > span svg { color: var(--teal-mid); }

  /* form panels & controls */
  .ad-root .pro-grid,
  .ad-root .pro-form-row {
    background: #fafbfc !important;
    border: 1px solid var(--line) !important;
    border-radius: 8px !important;
  }
  .ad-root .pro-input, .ad-root select.pro-input, .ad-root textarea.pro-input {
    width: 100%;
    min-height: 38px; padding: 7px 11px; border: 1.5px solid var(--field) !important; border-radius: 7px !important;
    background: #fff !important; color: var(--ink) !important; font-size: 13px; font-weight: 500; outline: none; font-family: inherit;
    box-shadow: none !important; transition: border-color .15s ease, box-shadow .15s ease;
  }
  .ad-root input[type="checkbox"] { width: 16px; height: 16px; accent-color: var(--teal-mid); cursor: pointer; flex-shrink: 0; }
  .ad-root .pro-input::placeholder { color: var(--hint); font-weight: 500; }
  .ad-root .pro-input:hover { border-color: #8899aa !important; }
  .ad-root .pro-input:focus { border-color: var(--teal-mid) !important; box-shadow: 0 0 0 3px rgba(15, 85, 96, 0.15) !important; background: #fff !important; }

  /* buttons */
  .ad-root .pro-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 34px; padding: 5px 14px;
    border: 1px solid var(--field) !important; border-radius: 6px !important; cursor: pointer; text-decoration: none;
    background: #ffffff !important; color: var(--ink) !important;
    font-size: 12.5px; font-weight: 600; font-family: inherit;
    box-shadow: none !important; transition: all .15s ease;
  }
  .ad-root .pro-btn:hover { background: var(--page) !important; border-color: var(--teal-mid) !important; color: var(--teal) !important; transform: none; box-shadow: none !important; }
  .ad-root .pro-btn:active { transform: translateY(1px); }
  .ad-root .pro-btn.primary {
    background: var(--brand-soft) !important; border-color: var(--brand-line) !important; color: #000000 !important; font-weight: 700;
    box-shadow: none !important;
  }
  .ad-root .pro-btn.primary:hover {
    background: #fbd0bf !important; border-color: #f0a48a !important; color: #000000 !important; transform: none; box-shadow: none !important;
  }
  .ad-root .pro-header .pro-btn.primary {
    background: #fdecec !important; color: #b42323 !important; border-color: #f3c1c1 !important;
    box-shadow: none !important;
  }

  /* lists, toggles */
  .ad-root .material-toggle {
    display: inline-flex; align-items: center; gap: 6px; margin: 10px 0 4px; padding: 6px 14px; border-radius: 999px; cursor: pointer;
    background: var(--teal-soft) !important; color: var(--teal) !important;
    border: 1px solid #b9d6dd !important; font-size: 12px; font-weight: 700; box-shadow: none; text-transform: uppercase; letter-spacing: 0.3px;
  }
  .ad-root .material-toggle:hover {
    background: #d2e8ee !important; border-color: var(--teal-mid) !important; box-shadow: none !important; transform: none;
  }
  .ad-root .pro-list { list-style: none; border-color: var(--line) !important; border-radius: 8px !important; }
  .ad-root .pro-list > li { content-visibility: auto; contain-intrinsic-size: auto 48px; }
  .ad-root .pro-list li {
    padding: 8px 12px; margin-bottom: 6px; border-radius: 8px; gap: 10px;
    background: #fff !important; border: 1px solid var(--line) !important; color: var(--ink) !important; font-weight: 500; font-size: 13px;
  }
  .ad-root .pro-list li:nth-child(even) { background: #fafbfc !important; }
  .ad-root .pro-list li:hover { background: var(--brand-soft-2) !important; }
  .ad-root .pro-list li strong { color: var(--teal) !important; font-weight: 700; }
  .ad-root .search-block { margin: 10px 0; background: #fafbfc !important; border: 1px solid var(--line) !important; border-radius: 8px !important; }
  .ad-root .search-block label { color: var(--teal) !important; font-size: 12px; font-weight: 700; }

  /* activity / tax pickers */
  .ad-root .activity-builder, .ad-root .machine-picker {
    background: #fafbfc !important; border: 1px solid var(--line) !important; border-radius: 8px !important;
  }
  .ad-root .activity-name-field label, .ad-root .picker-header, .ad-root .picker-header span { color: var(--teal) !important; font-weight: 700; }
  .ad-root .picker-header strong { background: var(--teal-soft); border: 1px solid #b9d6dd; color: var(--teal); }
  .ad-root .machine-tile {
    background: #fff !important; border: 1px solid var(--field) !important; border-radius: 8px !important; color: var(--ink) !important; font-weight: 600;
  }
  .ad-root .machine-tile:hover {
    border-color: var(--teal-mid) !important; background: var(--page) !important; box-shadow: none !important; transform: none;
  }
  .ad-root .machine-tile.selected {
    background: var(--teal-soft) !important; border-color: var(--teal-mid) !important; color: var(--teal) !important; box-shadow: none !important;
  }
  .ad-root .machine-tile input { accent-color: var(--teal-mid); }

  /* tables inside admin root (overrides adminPro.css sky table theme) */
  .ad-root table {
    background: #ffffff;
    font-size: 13px;
    border-radius: 8px;
    border: 1px solid var(--line);
  }
  .ad-root table thead tr { background: var(--head); }
  .ad-root table thead th {
    background: var(--head);
    color: #000000;
    border-bottom: 1px solid var(--head-line);
  }
  .ad-root table tbody tr:nth-child(even) { background: #fafbfc; }
  .ad-root table tbody tr:hover { background: var(--brand-soft-2); }
  .ad-root table tbody td {
    border-bottom: 1px solid var(--line-soft);
    color: var(--ink);
  }

  .ad-hint { text-align: center; margin: 18px 0; font-size: 13.5px; font-weight: 600; color: var(--muted); }

  /* pagination bar */
  .ad-pager {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
    margin-top: 10px; padding: 8px 12px; border-radius: 8px;
    background: #fafbfc; border: 1px solid var(--line);
  }
  .ad-pager-info { font-size: 12.5px; font-weight: 600; color: var(--muted); }
  .ad-pager-btns { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .ad-pager .pro-btn { min-height: 30px; padding: 3px 12px; font-size: 12.5px; }
  .ad-pager .pro-btn:disabled { opacity: 0.45; cursor: not-allowed; transform: none; }
  .ad-pager-page { font-size: 12.5px; font-weight: 700; color: var(--teal); padding: 0 6px; }
  .ad-pager .ad-pager-size { min-height: 30px; height: 30px; width: auto; padding: 2px 10px; font-size: 12.5px; }

  /* master form popup (split card matching InternalRegister's teal panel) */
  .ad-overlay {
    position: fixed; inset: 0; z-index: 2000; display: flex; align-items: center; justify-content: center; padding: 16px;
    background: rgba(15, 30, 40, 0.45); animation: adFade .18s ease;
  }
  @keyframes adFade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes adPop { from { opacity: 0; transform: translateY(10px) scale(0.99); } to { opacity: 1; transform: none; } }
  .ad-modal {
    position: relative; display: flex; width: 100%; max-width: 1180px; height: 90vh; max-height: 90vh;
    background: #ffffff; border-radius: 10px; overflow: hidden; border: 1px solid var(--line);
    box-shadow: 0 20px 50px rgba(16, 24, 40, 0.3); animation: adPop .2s ease;
    font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
  }
  .ad-left {
    position: relative; flex: 0 0 24%; margin: 0; padding: 22px 20px;
    display: flex; flex-direction: column; justify-content: space-between; overflow: hidden;
    border-radius: 0; border: none; color: #ffffff;
    background: linear-gradient(170deg, #0b3a45 0%, #0f5560 100%);
    box-shadow: none;
  }
  .ad-left::after { display: none; }
  .ad-left-top, .ad-left-center, .ad-left-bottom { position: relative; z-index: 2; }
  .ad-modal-wide { max-width: 1560px; height: 94vh; max-height: 94vh; }
  .ad-modal-wide .ad-left { flex: 0 0 18%; }
  .ad-left-label { font-size: 11.5px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: #ffb59c; }
  .ad-left-center { text-align: center; padding-right: 0; }
  .ad-left-emblem {
    width: 70px; height: 70px; margin: 0 auto 12px; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #ffb59c;
    background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.2);
    box-shadow: none;
  }
  .ad-left-center h2 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.3px; color: #ffffff; line-height: 1.2; }
  .ad-left-center p { margin: 6px auto 0; font-size: 12px; font-weight: 500; color: #c9dde1; line-height: 1.45; }
  .ad-left-bottom {
    align-self: flex-start; padding: 6px 14px; border-radius: 999px; background: rgba(255,255,255,0.1);
    border: 1px solid rgba(255,255,255,0.22); box-shadow: none;
  }
  .ad-left-bottom b { display: block; font-size: 13px; font-weight: 700; color: #ffffff; line-height: 1.1; }
  .ad-left-bottom small { font-size: 10.5px; font-weight: 500; color: #9fc0c7; }
  .ad-planet { position: absolute; border-radius: 50%; z-index: 1; pointer-events: none; }
  .ad-planet-1 { width: 120px; height: 120px; right: -30px; top: 48px; background: rgba(255,255,255,0.05); }
  .ad-planet-2 { width: 64px; height: 64px; left: 16px; bottom: 72px; background: rgba(228,87,46,0.18); box-shadow: none; }

  .ad-right { position: relative; flex: 1; min-width: 0; overflow-y: auto; padding: 20px 26px 24px 22px; background: #ffffff; }
  .ad-close {
    position: absolute; top: 12px; right: 14px; z-index: 5; width: 30px; height: 30px; border-radius: 6px;
    border: 1px solid var(--field); background: #ffffff; color: var(--ink); font-size: 13px; font-weight: 700; cursor: pointer;
    transition: all 0.15s ease;
  }
  .ad-close:hover { background: var(--brand-soft); border-color: var(--brand-line); color: #000000; }
  .ad-right .pro-card { background: transparent !important; box-shadow: none !important; border: none !important; padding: 0 !important; margin: 0 !important; }
  @media (max-width: 900px) { .ad-left { display: none; } .ad-right { padding: 16px; } .ad-modal { height: 94vh; max-height: 94vh; } }

  /* message box (replaces the browser alert / confirm) */
  .ad-msg-overlay {
    position: fixed; inset: 0; z-index: 3000; display: flex; align-items: center; justify-content: center; padding: 16px;
    background: rgba(15, 30, 40, 0.45); animation: adFade .15s ease;
  }
  .ad-msg-box {
    width: 380px; max-width: 94vw; padding: 24px 24px 20px; text-align: center; border-radius: 12px;
    background: #ffffff; border: 1px solid var(--line);
    box-shadow: 0 24px 60px rgba(16, 24, 40, 0.35); animation: adPop .2s ease;
    font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
  }
  .ad-msg-ico {
    width: 56px; height: 56px; margin: 0 auto 12px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    font-size: 26px; font-weight: 800; color: #0f5560;
    background: #e3f1f4; border: 1px solid #b9d6dd;
    box-shadow: none;
  }
  .ad-msg-box.success .ad-msg-ico { color: #15803d; background: #d9f2e6; border-color: #a9dcc3; }
  .ad-msg-box.error   .ad-msg-ico { color: #b42323; background: #fdecec; border-color: #f3c1c1; }
  .ad-msg-box.warning .ad-msg-ico { color: #b45309; background: #fff3d6; border-color: #f2d291; }
  .ad-msg-box h3 { margin: 0; font-size: 19px; font-weight: 700; color: #0b3a45; }
  .ad-msg-box p { margin: 6px 0 16px; font-size: 13.5px; font-weight: 500; color: #5b6676; line-height: 1.5; word-break: break-word; }
  .ad-msg-actions { display: flex; gap: 10px; justify-content: center; }
  .ad-msg-btn {
    min-width: 96px; padding: 8px 18px; border-radius: 6px; border: 1px solid #cfd6de; cursor: pointer;
    background: #ffffff; color: #1f2937; font-size: 13px; font-weight: 600; font-family: inherit;
    box-shadow: none; transition: all 0.15s ease;
  }
  .ad-msg-btn.primary { background: #fde3d8; border-color: #f5b9a1; color: #000000; font-weight: 700; box-shadow: none; }
  .ad-msg-btn.danger  { background: #fdecec; color: #b42323; border-color: #f3c1c1; font-weight: 700; box-shadow: none; }
  .ad-msg-btn:hover { filter: brightness(0.97); }
  .ad-msg-btn:active { transform: translateY(1px); }

  @media (max-width: 768px) {
    .pro-container.ad-root { padding: 10px; }
    .ad-root .pro-header { border-radius: 10px !important; }
  }
`;

const TAB_TINTS = ["lavender", "peach", "mint", "sky", "rose", "lemon"];

const PAGE_SIZES = [10, 25, 50, 100];

function Pager({ page, totalPages, total, pageSize, onPage, onPageSize }) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="ad-pager">
      <span className="ad-pager-info">
        Showing {start.toLocaleString("en-IN")}–{end.toLocaleString("en-IN")} of{" "}
        {total.toLocaleString("en-IN")}
      </span>

      <div className="ad-pager-btns">
        <button type="button" className="pro-btn" disabled={page <= 1} onClick={() => onPage(1)}>
          «
        </button>
        <button type="button" className="pro-btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Prev
        </button>
        <span className="ad-pager-page">
          Page {page} / {totalPages}
        </span>
        <button type="button" className="pro-btn" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Next
        </button>
        <button type="button" className="pro-btn" disabled={page >= totalPages} onClick={() => onPage(totalPages)}>
          »
        </button>

        <select
          className="pro-input ad-pager-size"
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n} / page
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function AddableSelect({ value, onChange, options, placeholder, disabled, noAdd, maxLength }) {
  const [adding, setAdding] = useState(false);

  // no stored options yet (new customer) -> plain text box
  if (!disabled && (adding || options.length === 0)) {
    return (
      <div style={{ display: "flex", gap: 4 }}>
        <input
          className="pro-input"
          style={{ flex: 1 }}
          autoFocus={adding}
          placeholder={`New ${placeholder}`}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {options.length > 0 && (
          <button type="button" className="pro-btn" onClick={() => { setAdding(false); onChange(""); }}>✕</button>
        )}
      </div>
    );
  }

  return (
    <select
      className="pro-input"
      value={value}
      disabled={disabled}
      onChange={(e) => {
        if (e.target.value === "__new__") { setAdding(true); onChange(""); }
        else onChange(e.target.value);
      }}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
      {!noAdd && <option value="__new__">＋ Add new…</option>}
    </select>
  );
}

function SearchableSelect({ value, onChange, options, placeholder = "Select" }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const selected = options.find((o) => String(o.value) === String(value));
  const list = options.filter((o) =>
    o.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const pick = (val) => {
    onChange(val);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <input
        className="pro-input"
        style={{ width: "100%" }}
        placeholder={placeholder}
        value={open ? query : selected ? selected.label : ""}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            zIndex: 50,
            maxHeight: 220,
            overflowY: "auto",
            background: "#fff",
            border: "1px solid #cfd6de",
            borderRadius: 8,
            boxShadow: "0 10px 24px rgba(16, 24, 40, 0.14)",
          }}
        >
          <div
            style={{ padding: "8px 12px", cursor: "pointer", color: "#8a94a3", fontWeight: 600, fontSize: 13 }}
            onMouseDown={(e) => { e.preventDefault(); pick(""); }}
          >
            {placeholder}
          </div>
          {list.map((o) => (
            <div
              key={o.value}
              onMouseDown={(e) => { e.preventDefault(); pick(o.value); }}
              style={{
                padding: "8px 12px",
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 600,
                color: "#1f2937",
                background: String(o.value) === String(value) ? "#e3f1f4" : "#fff",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#fdeee8")}
              onMouseLeave={(e) =>
                (e.currentTarget.style.background =
                  String(o.value) === String(value) ? "#e3f1f4" : "#fff")
              }
            >
              {o.label}
            </div>
          ))}
          {list.length === 0 && (
            <div style={{ padding: "10px 12px", color: "#5b6676", textAlign: "center", fontSize: 13 }}>
              No users found
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* =====================================================================================
   STOCK REPORTS ADMIN  (Logic & Thresholds, Variant Maps, Report Templates, Audit Trail, Backup & Plant)
   Uses the dashboard's own look, showAlert() and askConfirm(); talks to /api/sap-admin
   ===================================================================================== */
const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("en-IN");
};

const sapApi = (token) => {
  const cfg = { headers: { Authorization: `Bearer ${token}` } };
  const base = `${BASE_URL}/api/sap-admin`;
  return {
    get: (p) => axios.get(base + p, cfg).then((r) => r.data),
    post: (p, b) => axios.post(base + p, b, cfg).then((r) => r.data),
    put: (p, b) => axios.put(base + p, b, cfg).then((r) => r.data),
    del: (p) => axios.delete(base + p, cfg).then((r) => r.data),
    upload: (p, f) => axios.post(base + p, f, cfg).then((r) => r.data),
    async download(p, fallback) {
      const res = await axios.get(base + p, { ...cfg, responseType: "blob" });
      const m = String(res.headers["content-disposition"] || "").match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = m ? m[1] : fallback;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  };
};
const sapErr = (e) =>
  `Failed: ${e?.response?.data?.error || e?.response?.data?.message || e?.message || "request failed"}`;

const sapBox = { background: "#fafbfc", border: "1px solid #e3e7ec", borderRadius: 10, padding: "12px 14px", margin: "10px 0" };
const sapGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 };
const sapLbl = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, fontWeight: 700, color: "#0b3a45" };
const sapTh = { padding: "8px 10px", border: "1px solid #8fbcc7", textAlign: "left", color: "#000000", background: "#a9d0d9", position: "sticky", top: 0, zIndex: 1 };
const sapTd = { padding: "6px 8px", border: "1px solid #eef1f4", verticalAlign: "top" };
const sapScroll = { maxHeight: 380, overflow: "auto", border: "1px solid #e3e7ec", borderRadius: 8, background: "#fff", marginTop: 10 };
const sapHint = { fontSize: 13, color: "#5b6676", fontWeight: 500, margin: "6px 0" };
const sapRow = { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" };

const SapField = ({ label, children }) => <label style={sapLbl}>{label}{children}</label>;
const SapCheck = ({ label, checked, onChange }) => (
  <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13, color: "#1f2937" }}>
    <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
    {label}
  </label>
);
const SapLoading = () => <div style={{ padding: 30, textAlign: "center", color: "#5b6676", fontWeight: 700 }}>Loading…</div>;

/* ---------------------------- Logic & thresholds ---------------------------- */
function SapLogicPanel({ token, showAlert, askConfirm, normalMode = false }) {
  const api = useMemo(() => {
    if (!normalMode) return sapApi(token);
    const cfg = { headers: { Authorization: `Bearer ${token}` } };
    const base = `${BASE_URL}/api/sap-upload`;
    return {
      get: (p) => axios.get(base + p, cfg).then((r) => r.data),
      put: (p, b) => axios.put(base + p, b, cfg).then((r) => r.data),
    };
  }, [token, normalMode]);
  const [rules, setRules] = useState(null);
  const [s, setS] = useState(null);
  const [selectedRule, setSelectedRule] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [customized, setCustomized] = useState(false);
  const [showAddBank, setShowAddBank] = useState(false);
  const [newBankName, setNewBankName] = useState("");
  const [creatingBank, setCreatingBank] = useState(false);
  const [editingBank, setEditingBank] = useState(false);
  const [editedBankName, setEditedBankName] = useState("");

  const normalizeRules = (rows) =>
    rows.map((rule) => {
      const criteria = rule.rows?.length
        ? rule.rows
        : rule.criteria_rows?.length
        ? rule.criteria_rows
        : [{ mt: rule.mt || "", fr: rule.fr || "", to: rule.to || "", st: rule.st || "" }];
      return { ...rule, columns: rule.columns || [], hiddenColumns: rule.hiddenColumns || [], rows: criteria };
    });

  useEffect(() => {
    (async () => {
      try {
        if (normalMode) {
          const data = await api.get("/data");
          const availableTemplates = data.templates || [];
          setTemplates(availableTemplates);
          setS({ meta: {}, options: {} });
          if (availableTemplates.length) {
            const id = String(availableTemplates[0].id);
            setSelectedTemplate(id);
            await loadTemplateRules(id);
          } else {
            setRules([]);
          }
          return;
        }
        const [t, st] = await Promise.all([api.get("/templates"), api.get("/settings")]);
        setTemplates(t.templates);
        setS(st);
        if (t.templates.length) {
          const id = String(t.templates[0].id);
          setSelectedTemplate(id);
          const profile = await api.get("/rules/template/" + id);
          setRules(normalizeRules(profile.rules));
          setCustomized(profile.customized);
        } else {
          const r = await api.get("/rules");
          setRules(normalizeRules(r.rules));
        }
      } catch (e) {
        showAlert(sapErr(e));
      }
    })();
  }, []); // eslint-disable-line

  if (!rules || !s) return <SapLoading />;

  const setR = (i, k, v) => setRules(rules.map((r, x) => (x === i ? { ...r, [k]: v } : r)));
  const setRuleRow = (i, rowIndex, key, value) =>
    setRules(rules.map((r, x) => (x === i ? { ...r, rows: r.rows.map((row, y) => (y === rowIndex ? { ...row, [key]: value } : row)) } : r)));
  const setO = (k, v) => setS({ ...s, options: { ...s.options, [k]: v } });
  const setM = (k, v) => setS({ ...s, meta: { ...s.meta, [k]: v } });
  const selectedBank = templates.find((t) => String(t.id) === String(selectedTemplate));

  const loadTemplateRules = async (id) => {
    const profile = await api.get(normalMode ? "/logic/" + id : "/rules/template/" + id);
    setRules(normalizeRules(profile.rules));
    setCustomized(profile.customized);
  };

  const selectTemplate = async (id) => {
    setSelectedTemplate(id);
    setSelectedRule(null);
    setEditingBank(false);
    try { await loadTemplateRules(id); } catch (e) { showAlert(sapErr(e)); }
  };

  const editBank = async () => {
    const name = editedBankName.trim();
    if (!name) return showAlert("Enter a bank / product name");
    if (!selectedBank) return;
    try {
      await api.put("/templates/" + selectedBank.id, { ...selectedBank, name, cust: "" });
      setTemplates((await api.get("/templates")).templates);
      setEditingBank(false);
      showAlert(`Updated ${name} successfully`);
    } catch (e) { showAlert(sapErr(e)); }
  };

  const deleteBank = async () => {
    if (!selectedBank) return;
    if (!(await askConfirm(`Delete "${selectedBank.name}" and its saved movement logic? Uploaded datasets linked to this bank will lose that logic selection.`))) return;
    try {
      await api.del("/templates/" + selectedBank.id);
      const result = await api.get("/templates");
      setTemplates(result.templates);
      setEditingBank(false);
      setSelectedRule(null);
      if (result.templates.length) {
        const next = result.templates[0];
        setSelectedTemplate(String(next.id));
        await loadTemplateRules(next.id);
      } else {
        setSelectedTemplate("");
        setRules(normalizeRules((await api.get("/rules")).rules));
        setCustomized(false);
      }
    } catch (e) { showAlert(sapErr(e)); }
  };

  const addBankProduct = async () => {
    const name = newBankName.trim();
    if (!name) return showAlert("Enter a bank / product name");
    const duplicate = templates.find((template) => String(template.name || "").trim().toLowerCase() === name.toLowerCase());
    if (duplicate) return showAlert(`"${name}" already exists. Select it and enter its movement rules manually.`);
    setCreatingBank(true);
    try {
      const created = await api.post("/templates", { name, cust: "" });
      setTemplates((await api.get("/templates")).templates);
      setSelectedTemplate(String(created.id));
      await loadTemplateRules(created.id);
      setSelectedRule(null);
      setNewBankName("");
      setShowAddBank(false);
      showAlert(`Added ${name}. It is selected; enter its movement rules below.`);
    } catch (e) { showAlert(sapErr(e)); }
    finally { setCreatingBank(false); }
  };

  const addMovementRule = () => {
    const key = `rule_${Date.now()}`;
    setRules([...rules, { key, name: "New Movement Rule", mt: "", fr: "", to: "", st: "", columns: [], hiddenColumns: [], rows: [{ mt: "", fr: "", to: "", st: "", pc: "" }] }]);
    setSelectedRule(key);
  };

  const save = async () => {
    if (normalMode && !selectedTemplate) return showAlert("No Master Logic is available to edit");
    const builtIn = ["rc", "dg", "wa", "tr"];
    if (rules.some((r) => !builtIn.includes(r.key) && !r.rows.some((row) => Object.values(row).some((v) => String(v || "").trim())))) {
      return showAlert("Add at least one matching value before saving a new movement rule");
    }
    try {
      if (normalMode) {
        await api.put("/logic/" + selectedTemplate, { rules });
      } else {
        await api.put("/rules/template/" + selectedTemplate, { rules });
        await api.put("/settings", { meta: { maxWastePct: s.meta.maxWastePct, requireAckOnWarn: s.meta.requireAckOnWarn }, options: s.options });
      }
      setCustomized(true);
      showAlert(normalMode ? "Master Logic rules saved successfully" : "Logic rules & thresholds saved successfully");
    } catch (e) { showAlert(sapErr(e)); }
  };

  return (
    <motion.div className="pro-card">
      <div className="pro-card-header">
        <span><Layers size={18} /> Stock: Logic &amp; Thresholds</span>
      </div>

      <div style={{ ...sapBox, padding: 18, marginTop: 14 }}>
        <div style={{ ...sapRow, gap: 12 }}>
          {templates.length > 0 && (
            <div style={{ flex: 1, minWidth: 220 }}>
              <SapField label="Bank / Product">
                <select className="pro-input" value={selectedTemplate} onChange={(e) => selectTemplate(e.target.value)}>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </SapField>
            </div>
          )}
          {!normalMode && selectedBank && (
            <>
              <button className="pro-btn" onClick={() => { setEditedBankName(selectedBank.name); setEditingBank((o) => !o); }}>Edit</button>
              <button className="pro-btn" onClick={deleteBank}>Delete</button>
            </>
          )}
          {!normalMode && <button className="pro-btn primary" onClick={() => setShowAddBank((v) => !v)}><PlusCircle size={16} /> Add Bank / Product</button>}
        </div>

        {editingBank && selectedBank && (
          <div style={{ ...sapBox, ...sapRow, padding: 16, gap: 12, alignItems: "flex-end" }}>
            <div style={{ flex: 1, minWidth: 220 }}><SapField label="Bank / product name"><input className="pro-input" value={editedBankName} onChange={(e) => setEditedBankName(e.target.value)} /></SapField></div>
            <button className="pro-btn primary" onClick={editBank}>Save changes</button>
            <button className="pro-btn" onClick={() => setEditingBank(false)}>Cancel</button>
          </div>
        )}

        {templates.length > 0 && (
          <p style={sapHint}>Each bank or product has its own movement logic. {customized ? "This entry has saved rules." : "This entry is using shared defaults; saving creates its own copy."}</p>
        )}
        {normalMode && selectedBank && (
          <p style={sapHint}>Changes saved here are shared with future reports generated from datasets using {selectedBank.name}.</p>
        )}

        {!normalMode && showAddBank && (
          <div style={{ ...sapBox, padding: 16 }}>
            <div style={sapGrid}>
              <SapField label="Bank / product name"><input className="pro-input" placeholder="For example, ICICI Bank Credit" value={newBankName} onChange={(e) => setNewBankName(e.target.value)} /></SapField>
            </div>
            <p style={sapHint}>Create the bank / product first, then enter its movement rules manually.</p>
            <div style={sapRow}>
              <button className="pro-btn primary" disabled={creatingBank} onClick={addBankProduct}>{creatingBank ? "Adding…" : "Add Bank / Product"}</button>
              <button className="pro-btn" onClick={() => { setShowAddBank(false); setNewBankName(""); }}>Cancel</button>
            </div>
          </div>
        )}
      </div>

      <div style={sapRow}>
        <button className="pro-btn primary" onClick={addMovementRule}><PlusCircle size={16} /> Add New Movement Rule</button>
      </div>
      <p style={sapHint}>Rules are evaluated from top to bottom. Each rule has its own report category. Unmatched movements land in <em>Other / Unmapped</em>.</p>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, alignItems: "start", marginTop: 14 }}>
        {rules.map((r, i) => (
          <div key={r.key} style={{ ...sapBox, margin: 0, padding: 0, overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => setSelectedRule(selectedRule === r.key ? null : r.key)}
              style={{ width: "100%", textAlign: "left", border: 0, background: "transparent", cursor: "pointer", padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, fontWeight: 700, color: "#0b3a45", fontFamily: "inherit" }}
            >
              <span>{i + 1}. {r.name}</span>
              <span>{selectedRule === r.key ? "Close ▲" : "Edit ▼"}</span>
            </button>
            {selectedRule === r.key && (
              <div style={{ padding: "0 16px 16px" }}>
                <SapField label="Report category name"><input className="pro-input" value={r.name} onChange={(e) => setR(i, "name", e.target.value)} /></SapField>
                <div style={{ ...sapScroll, maxHeight: 340, overflowX: "auto", marginTop: 12 }}>
                  <table style={{ width: "100%", minWidth: 720 + (r.columns || []).length * 190, borderCollapse: "collapse" }}>
                    <thead>
                      <tr>
                        {[{ key: "mt", label: "Movement Type Name" }, { key: "fr", label: "From Location" }, { key: "to", label: "To Location" }, { key: "st", label: "Stock Type" }, ...(r.columns || [])].filter(column => !(r.hiddenColumns || []).includes(column.key)).map((column) => (
                          <th key={column.key} style={sapTh}>
                            {column.label}
                            <button type="button" className="pro-btn" style={{ marginLeft: 6, padding: "2px 6px" }} title={`Remove ${column.label} column`} onClick={() => {
                              if (!window.confirm(`Remove the ${column.label} column? Its saved criteria values will be removed.`)) return;
                              setRules(rules.map((item, x) => {
                                if (x !== i) return item;
                                const rows = item.rows.map(row => { const next = { ...row }; delete next[column.key]; return next; });
                                if (column.key.startsWith("x_")) return { ...item, columns: item.columns.filter(c => c.key !== column.key), rows };
                                return { ...item, hiddenColumns: [...new Set([...(item.hiddenColumns || []), column.key])], [column.key]: "", rows };
                              }));
                            }}>Remove</button>
                          </th>
                        ))}
                        <th style={sapTh}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.rows.map((row, rowIndex) => (
                        <tr key={`${r.key}-${rowIndex}`}>
                          {[{ key: "mt", label: "Movement type" }, { key: "fr", label: "From location" }, { key: "to", label: "To location" }, { key: "st", label: "Stock type" }, ...(r.columns || [])].filter(column => !(r.hiddenColumns || []).includes(column.key)).map((column) => (
                            <td key={column.key} style={sapTd}>
                              <textarea
                                className="pro-input"
                                rows={4}
                                style={{ minWidth: 170 }}
                                placeholder={column.label}
                                value={row[column.key] || ""}
                                onChange={(e) => setRuleRow(i, rowIndex, column.key, e.target.value)}
                              />
                            </td>
                          ))}
                          <td style={sapTd}>
                            <button className="pro-btn" disabled={r.rows.length === 1} onClick={() => setR(i, "rows", r.rows.filter((_, x) => x !== rowIndex))}>Delete Row</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ ...sapRow, marginTop: 10 }}>
                  {(r.hiddenColumns || []).map(key => ({ key, label: { mt: "Movement Type Name", fr: "From Location", to: "To Location", st: "Stock Type" }[key] })).filter(column => column.label).map(column => (
                    <button key={column.key} className="pro-btn" onClick={() => setRules(rules.map((item, x) => x === i ? { ...item, hiddenColumns: (item.hiddenColumns || []).filter(field => field !== column.key), rows: item.rows.map(row => ({ ...row, [column.key]: "" })) } : item))}>+ Restore {column.label} Column</button>
                  ))}
                  <button className="pro-btn" onClick={() => {
                    const label = window.prompt("Enter the exact SAP Excel header for this rule column:");
                    if (!label?.trim()) return;
                    const cleanLabel = label.trim();
                    const keyBase = cleanLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "custom";
                    if (["mt", "fr", "to", "st", "pc"].includes(keyBase) || r.columns.some(column => column.label.toLowerCase() === cleanLabel.toLowerCase())) return showAlert("That column already exists or uses a reserved field name.");
                    const ruleSlug = r.key.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 14) || "rule";
                    let key = `x_${ruleSlug}_${keyBase.slice(0, 20)}`;
                    let suffix = 2;
                    while (r.columns.some(column => column.key === key)) key = `x_${ruleSlug}_${keyBase.slice(0, 16)}_${suffix++}`;
                    setRules(rules.map((item, x) => x === i ? { ...item, columns: [...(item.columns || []), { key, label: cleanLabel, custom: true }], rows: item.rows.map(row => ({ ...row, [key]: "" })) } : item));
                  }}>+ Add Column</button>
                  <button className="pro-btn" onClick={() => setR(i, "rows", [...r.rows, { mt: "", fr: "", to: "", st: "", pc: "" }])}>+ Add New Row</button>
                  <button
                    className="pro-btn"
                    onClick={async () => {
                      if (!(await askConfirm(`Delete the ${r.name} rule? Matching movements will become Other / Unmapped.`))) return;
                      setRules(rules.filter((_, x) => x !== i));
                      setSelectedRule(null);
                    }}
                  >
                    Delete Rule
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {!normalMode && <div style={{ ...sapBox, marginTop: 16, padding: 18 }}>
        <div style={{ fontWeight: 700, color: "#0b3a45", marginBottom: 14, fontSize: 15 }}>Calculation &amp; Operational Control Options</div>
        <div style={sapGrid}>
          <SapCheck label="Dispatch = total dispatch − total wastage" checked={s.options.net} onChange={(v) => setO("net", v)} />
          <SapCheck label="Reversals: match with From/To swapped" checked={s.options.flip} onChange={(v) => setO("flip", v)} />
          <SapCheck label="Ignore rows with Deletion Indicator" checked={s.options.skipDel} onChange={(v) => setO("skipDel", v)} />
          <SapCheck label="Hide variants with all-zero rows" checked={s.options.hideZero} onChange={(v) => setO("hideZero", v)} />
          <SapCheck label="Require confirmation before Customer Export when warnings exist" checked={s.meta.requireAckOnWarn} onChange={(v) => setM("requireAckOnWarn", v)} />
        </div>
        <div style={{ ...sapGrid, marginTop: 12 }}>
          <SapField label="Stock types counted in opening / closing (one per line or ; separated)"><input className="pro-input" value={s.options.closeSt ?? ""} onChange={(e) => setO("closeSt", e.target.value)} /></SapField>
          <SapField label="Opening baseline date (ignore movements before)"><input className="pro-input" type="date" value={s.options.baseDate ?? ""} onChange={(e) => setO("baseDate", e.target.value)} /></SapField>
          <SapField label="Wastage SLA alert threshold (%)"><input className="pro-input" type="text" inputMode="decimal" step="0.1" min="0" value={s.meta.maxWastePct ?? ""} onChange={(e) => setM("maxWastePct", e.target.value)} /></SapField>
        </div>
        <div style={{ marginTop: 12 }}>
          <SapField label="Opening baseline balances, one per line: variant or SAP variant, quantity (as on baseline date)">
            <textarea className="pro-input" rows={4} value={s.options.base ?? ""} onChange={(e) => setO("base", e.target.value)} />
          </SapField>
        </div>
      </div>}

      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
        <button className="pro-btn primary" onClick={save}>{normalMode ? "Save Master Logic" : "Save logic & operational thresholds"}</button>
      </div>
    </motion.div>
  );
}

/* ------------------------------- Variant maps ------------------------------- */
function SapMapCard({ m, reload, expanded, onToggle, api, showAlert, askConfirm }) {
  const [name, setName] = useState(m.name);
  const [rows, setRows] = useState(m.rows);
  const mapFileRef = useRef(null);
  const setRow = (i, k, v) => setRows(rows.map((r, x) => (x === i ? { ...r, [k]: v } : r)));

  // ---- opening stock (one-time upload, stored per variant) ----
  const [opening, setOpening] = useState(null); // { count }
  const [uploadDate, setUploadDate] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  });
  const openUrl = `${BASE_URL}/api/sap-reports/opening-stock/${m.id}`;
  const openCfg = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
  const loadOpening = () => axios.get(openUrl, openCfg()).then((r) => {
    setOpening(r.data);
    if (r.data.uploadDate) setUploadDate(r.data.uploadDate);
  }).catch(() => setOpening(null));
  useEffect(() => { if (expanded) loadOpening(); }, [expanded]); // eslint-disable-line

  const uploadOpening = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
      const list = data
        .map((r) => ({ variant: String(r[0] ?? "").trim(), qty: parseFloat(String(r[1]).replace(/,/g, "")) }))
        .filter((r) => r.variant && Number.isFinite(r.qty)); // header row drops out here
      if (!list.length) return showAlert("No rows found. Column A = Customer Stock Variant, Column B = Opening Stock");
      const res = await axios.post(openUrl, { rows: list, uploadDate }, openCfg());
      const miss = res.data.unmatched || [];
      showAlert(
        `Opening stock saved successfully for ${res.data.saved} variant(s).` +
        (miss.length ? ` Not found in this map (${miss.length}): ${miss.slice(0, 5).join("; ")}${miss.length > 5 ? "…" : ""}` : "")
      );
      loadOpening();
    } catch (err) { showAlert(sapErr(err)); }
  };

  const clearOpening = async () => {
    if (!(await askConfirm(`Remove all stored opening stock of map "${m.name}"?`))) return;
    try { await axios.delete(openUrl, openCfg()); loadOpening(); } catch (err) { showAlert(sapErr(err)); }
  };

  const save = async () => {
    try {
      const r = await api.put("/maps/" + m.id, { name, rows });
      showAlert(`Saved ${r.count} variants in map "${name}" successfully`);
      reload();
    } catch (e) { showAlert(sapErr(e)); }
  };
  const remove = async () => {
    if (!(await askConfirm(`Delete map "${m.name}"? Templates using it will have no map.`))) return;
    try { await api.del("/maps/" + m.id); reload(); } catch (e) { showAlert(sapErr(e)); }
  };
  const uploadVariantMap = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) return showAlert("The Excel file has no worksheets");
      const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
      const headers = (data[0] || []).map(value => String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
      const cvHeaders = ["customer variant", "customer stock variant", "customer stock variant name", "cv"];
      const sapHeaders = ["sap variant", "sap variant card description", "sap description", "card description", "sap"];
      const ctHeaders = ["card type", "type", "ct"];
      const bankSerialHeaders = ["bank serial code", "bank serial", "serial code", "bank serial number"];
      const logoHeaders = ["logo code", "logo"];
      const variantNoHeaders = ["variant no", "variant number", "variant #", "variantno"];
      const cvHeader = headers.findIndex(value => cvHeaders.includes(value));
      const sapHeader = headers.findIndex(value => sapHeaders.includes(value));
      const ctHeader = headers.findIndex(value => ctHeaders.includes(value));
      const bankSerialHeader = headers.findIndex(value => bankSerialHeaders.includes(value));
      const logoHeader = headers.findIndex(value => logoHeaders.includes(value));
      const variantNoHeader = headers.findIndex(value => variantNoHeaders.includes(value));
      const hasHeader = cvHeader >= 0 || sapHeader >= 0 || ctHeader >= 0 || bankSerialHeader >= 0 || logoHeader >= 0 || variantNoHeader >= 0;
      const cvIndex = cvHeader >= 0 ? cvHeader : 0;
      const sapIndex = sapHeader >= 0 ? sapHeader : 1;
      const ctIndex = ctHeader >= 0 ? ctHeader : 2;
      const bankSerialIndex = bankSerialHeader >= 0 ? bankSerialHeader : 3;
      const logoIndex = logoHeader >= 0 ? logoHeader : 4;
      const variantNoIndex = variantNoHeader >= 0 ? variantNoHeader : 5;
      const additions = data.slice(hasHeader ? 1 : 0)
        .map(row => {
          const sap = String(row[sapIndex] ?? "").trim();
          const cv = String(row[cvIndex] ?? "").trim() || sap;
          return {
            cv, sap, ct: String(row[ctIndex] ?? "").trim() || "Credit",
            bankSerialCode: String(row[bankSerialIndex] ?? "").trim(),
            logoCode: String(row[logoIndex] ?? "").trim(),
            variantNo: String(row[variantNoIndex] ?? "").trim(),
          };
        })
        .filter(row => row.sap);
      if (!additions.length) {
        return showAlert("No variant rows found. Use Column A for Customer Variant, Column B for SAP Variant, and optional Column C for Card Type.");
      }
      setRows(current => [...current, ...additions]);
      showAlert(`Added ${additions.length} variant row(s). Press "Save map" to store them.`);
    } catch (error) {
      showAlert(sapErr(error));
    }
  };

  return (
    <div
      onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 6px 16px rgba(15, 85, 96, 0.14)"; e.currentTarget.style.transform = "translateY(-1px)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 1px 3px rgba(16, 24, 40, 0.06)"; e.currentTarget.style.transform = "translateY(0)"; }}
      style={{ ...sapBox, margin: 0, boxShadow: "0 1px 3px rgba(16, 24, 40, 0.06)", transition: "box-shadow 160ms ease, transform 160ms ease" }}>
      <button type="button" onClick={onToggle} style={{ width: "100%", textAlign: "left", border: 0, background: "transparent", cursor: "pointer", fontWeight: 700, color: "#0b3a45", fontFamily: "inherit", display: "flex", justifyContent: "space-between" }}>
        <span>{m.name} • {m.rows.length} variants</span>
        <span>{expanded ? "Close ▲" : "Open ▼"}</span>
      </button>
      {expanded && (
        <div style={{ marginTop: 10 }}>
          <SapField label="Map name"><input className="pro-input" value={name} onChange={(e) => setName(e.target.value)} /></SapField>
          <div style={sapScroll}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={sapTh}>Customer stock variant</th>
                  <th style={sapTh}>SAP variant (Card Description)</th>
                  <th style={{ ...sapTh, width: 140 }}>Card type</th>
                  <th style={{ ...sapTh, width: 150 }}>Bank Serial code</th>
                  <th style={{ ...sapTh, width: 130 }}>Logo code</th>
                  <th style={{ ...sapTh, width: 120 }}>Variant no</th>
                  <th style={{ ...sapTh, width: 44 }}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td style={sapTd}><input className="pro-input" placeholder="Customer Variant" value={r.cv} onChange={(e) => setRow(i, "cv", e.target.value)} /></td>
                    <td style={sapTd}><input className="pro-input" placeholder="SAP Description" value={r.sap} onChange={(e) => setRow(i, "sap", e.target.value)} /></td>
                    <td style={sapTd}><input className="pro-input" placeholder="Credit / Debit" value={r.ct} onChange={(e) => setRow(i, "ct", e.target.value)} /></td>
                    <td style={sapTd}><input className="pro-input" placeholder="Bank Serial code" value={r.bankSerialCode || ""} onChange={(e) => setRow(i, "bankSerialCode", e.target.value)} /></td>
                    <td style={sapTd}><input className="pro-input" placeholder="Logo code" value={r.logoCode || ""} onChange={(e) => setRow(i, "logoCode", e.target.value)} /></td>
                    <td style={sapTd}><input className="pro-input" placeholder="Variant no" value={r.variantNo || ""} onChange={(e) => setRow(i, "variantNo", e.target.value)} /></td>
                    <td style={sapTd}><button className="pro-btn" title="Remove variant" onClick={() => setRows(rows.filter((_, x) => x !== i))}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ ...sapRow, marginTop: 12 }}>
            <button className="pro-btn primary" onClick={save}>Save map</button>
            <button className="pro-btn" onClick={() => setRows([...rows, { cv: "", sap: "", ct: "Credit", bankSerialCode: "", logoCode: "", variantNo: "" }])}>+ Add Row</button>
            <button className="pro-btn" onClick={() => mapFileRef.current?.click()}>Upload Variant Map Excel</button>
            <input ref={mapFileRef} type="file" accept=".xlsx,.xls,.xlsm" style={{ display: "none" }} onChange={uploadVariantMap} />
            <button className="pro-btn" onClick={remove}>Delete map</button>
          </div>
          <p style={{ ...sapHint, marginTop: 8 }}>Excel columns: A = Customer Variant, B = SAP Variant, C = Card Type (optional), D = Bank Serial code, E = Logo code, F = Variant no. Uploaded rows are added to this map; press Save map to store them.</p>

          <div style={{ ...sapBox, marginTop: 12 }}>
            <div style={{ fontWeight: 700, color: "#0b3a45", marginBottom: 6 }}>Opening Stock (one-time upload)</div>
            <p style={sapHint}>
              Excel: Column A = Customer Stock Variant, Column B = Opening Stock. Stored per variant and used automatically
              by the report. Uploading again updates the variants in the file.{" "}
              <b>{opening ? `${opening.count} variant(s) stored${opening.uploadDate ? ` · upload date ${formatDate(opening.uploadDate)}` : ""}.` : ""}</b>
            </p>
            <div style={sapRow}>
              <label style={{ display: "grid", gap: 4 }}>
                Opening stock upload date
                <input className="pro-input" type="date" value={uploadDate} onChange={(event) => setUploadDate(event.target.value)} required />
              </label>
              <label className="pro-btn" style={{ cursor: "pointer" }}>
                📥 Upload Opening Stock
                <input type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} onChange={uploadOpening} />
              </label>
              {opening?.count > 0 && <button className="pro-btn" onClick={clearOpening}>Clear opening stock</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SapMapsPanel({ token, showAlert, askConfirm }) {
  const api = useMemo(() => sapApi(token), [token]);
  const [maps, setMaps] = useState(null);
  const [openId, setOpenId] = useState(null);
  const reload = () => api.get("/maps").then((r) => setMaps(r.maps)).catch((e) => showAlert(sapErr(e)));
  useEffect(() => { reload(); }, []); // eslint-disable-line
  if (!maps) return <SapLoading />;

  const add = async () => {
    try { await api.post("/maps", { name: "New map " + (maps.length + 1) }); reload(); } catch (e) { showAlert(sapErr(e)); }
  };

  return (
    <motion.div className="pro-card">
      <div className="pro-card-header">
        <span><Layers size={18} /> Stock: Variant Maps</span>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <button className="pro-btn primary" onClick={add}><PlusCircle size={16} /> New Variant Map</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, marginTop: 12 }}>
        {maps.map((m) => (
          <button key={m.id + m.name + m.rows.length} type="button" onClick={() => setOpenId(m.id)}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 6px 16px rgba(15, 85, 96, 0.14)"; e.currentTarget.style.transform = "translateY(-1px)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 1px 3px rgba(16, 24, 40, 0.06)"; e.currentTarget.style.transform = "translateY(0)"; }}
            style={{ ...sapBox, margin: 0, minHeight: 72, cursor: "pointer", textAlign: "left", fontWeight: 700, color: "#0b3a45", fontSize: 14, boxShadow: "0 1px 3px rgba(16, 24, 40, 0.06)", transition: "box-shadow 160ms ease, transform 160ms ease" }}>
            <span>{m.name}</span><br /><small style={{ fontWeight: 600, color: "#5b6676" }}>{m.rows.length} variants</small>
          </button>
        ))}
      </div>
      {maps.length === 0 && <p style={sapHint}>No variant maps yet.</p>}
      {openId !== null && (() => {
        const selected = maps.find((m) => String(m.id) === String(openId));
        return selected ? (
          <div onClick={() => setOpenId(null)} style={{ position: "fixed", inset: 0, zIndex: 2000, background: "rgba(15, 30, 40, 0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <div role="dialog" aria-modal="true" aria-label={`Edit ${selected.name}`} onClick={(e) => e.stopPropagation()} style={{ width: "min(1100px, 100%)", maxHeight: "90vh", overflowY: "auto", background: "#ffffff", border: "1px solid #e3e7ec", borderRadius: 12, boxShadow: "0 20px 50px rgba(16,24,40,.3)" }}>
              <SapMapCard key={selected.id + selected.name + selected.rows.length} m={selected} reload={reload} expanded onToggle={() => setOpenId(null)} api={api} showAlert={showAlert} askConfirm={askConfirm} />
            </div>
          </div>
        ) : null;
      })()}
    </motion.div>
  );
}

/* ------------------------------ Report templates ------------------------------ */
function SapTplCard({ t, maps, reload, api, showAlert, askConfirm, onClose }) {
  const [d, setD] = useState(t);
  const up = (k, v) => setD({ ...d, [k]: v });
  const setCol = (j, k, v) => up("cols", d.cols.map((c, x) => (x === j ? { ...c, [k]: v } : c)));
  const move = (j, dir) => {
    const n = j + dir;
    if (n < 0 || n >= d.cols.length) return;
    const c = [...d.cols];
    [c[j], c[n]] = [c[n], c[j]];
    up("cols", c);
  };
  const save = async () => {
    try { await api.put("/templates/" + t.id, d); showAlert("Template saved successfully"); reload(); } catch (e) { showAlert(sapErr(e)); }
  };
  const dup = async () => {
    try { await api.post("/templates", { ...d, name: d.name + " (copy)" }); reload(); } catch (e) { showAlert(sapErr(e)); }
  };
  const del = async () => {
    if (!(await askConfirm(`Delete template "${t.name}"?`))) return;
    try { await api.del("/templates/" + t.id); reload(); } catch (e) { showAlert(sapErr(e)); }
  };

  return (
    <div style={{ ...sapBox, margin: 0, padding: 18, maxHeight: "88vh", overflowY: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <strong style={{ color: "#0b3a45", fontSize: 17 }}>{t.name}</strong>
        <button type="button" className="pro-btn" onClick={onClose}>Close</button>
      </div>
      <div style={sapGrid}>
        <SapField label="Template name"><input className="pro-input" value={d.name} onChange={(e) => up("name", e.target.value)} /></SapField>
        <SapField label="Customer access label"><input className="pro-input" value={d.acc || ""} onChange={(e) => up("acc", e.target.value)} /></SapField>
        <SapField label="Raw Customer Name contains"><input className="pro-input" value={d.cust || ""} onChange={(e) => up("cust", e.target.value)} /></SapField>
        <SapField label="Variant map">
          <select className="pro-input" value={d.mapId || ""} onChange={(e) => up("mapId", e.target.value || null)}>
            <option value="">— none —</option>
            {maps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </SapField>
        <SapField label="Report title"><input className="pro-input" value={d.title || ""} onChange={(e) => up("title", e.target.value)} /></SapField>
        <SapField label="Footer note"><input className="pro-input" value={d.foot || ""} onChange={(e) => up("foot", e.target.value)} /></SapField>
      </div>
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap", margin: "12px 0" }}>
        <SapCheck label="Internal control template (adds Exceptions & Audit sheet)" checked={d.internal} onChange={(v) => up("internal", v)} />
        <SapCheck label="Add rack-wise closing sheet" checked={d.rack} onChange={(v) => up("rack", v)} />
      </div>
      <div style={{ fontWeight: 700, color: "#0b3a45", marginBottom: 6, fontSize: 13 }}>
        Columns &amp; Display Ordering ({d.cols.filter((c) => c.s).length} of {d.cols.length} enabled)
      </div>
      <div style={{ ...sapGrid, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        {d.cols.map((c, j) => (
          <div key={c.k} style={{ display: "flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #e3e7ec", borderRadius: 8, padding: "4px 8px" }}>
            <input type="checkbox" checked={!!c.s} onChange={(e) => setCol(j, "s", e.target.checked)} />
            <input className="pro-input" style={{ flex: 1 }} value={c.l} onChange={(e) => setCol(j, "l", e.target.value)} />
            <button className="pro-btn" title="Move up" onClick={() => move(j, -1)}>↑</button>
            <button className="pro-btn" title="Move down" onClick={() => move(j, 1)}>↓</button>
          </div>
        ))}
      </div>
      <div style={{ ...sapRow, marginTop: 12 }}>
        <button className="pro-btn primary" onClick={save}>Save template</button>
        <button className="pro-btn" onClick={dup}>Duplicate</button>
        <button className="pro-btn" onClick={del}>Delete</button>
      </div>
    </div>
  );
}

function SapTemplatesPanel({ token, showAlert, askConfirm }) {
  const api = useMemo(() => sapApi(token), [token]);
  const [data, setData] = useState(null);
  const [openId, setOpenId] = useState(null);
  const reload = async () => {
    try {
      const [t, m] = await Promise.all([api.get("/templates"), api.get("/maps")]);
      setData({ tpls: t.templates, maps: m.maps });
    } catch (e) { showAlert(sapErr(e)); }
  };
  useEffect(() => { reload(); }, []); // eslint-disable-line
  if (!data) return <SapLoading />;

  const add = async () => {
    try { await api.post("/templates", { name: "New template", mapId: data.maps[0]?.id }); reload(); } catch (e) { showAlert(sapErr(e)); }
  };

  return (
    <motion.div className="pro-card">
      <div className="pro-card-header">
        <span><Layers size={18} /> Stock: Report Templates</span>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <button className="pro-btn primary" onClick={add}><PlusCircle size={16} /> New Template</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, marginTop: 12 }}>
        {data.tpls.map((t) => (
          <button key={t.id + t.name} type="button" onClick={() => setOpenId(t.id)}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 6px 16px rgba(15, 85, 96, 0.14)"; e.currentTarget.style.transform = "translateY(-1px)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 1px 3px rgba(16, 24, 40, 0.06)"; e.currentTarget.style.transform = "translateY(0)"; }}
            style={{ ...sapBox, margin: 0, minHeight: 72, cursor: "pointer", textAlign: "left", fontWeight: 700, color: "#0b3a45", fontSize: 14, boxShadow: "0 1px 3px rgba(16, 24, 40, 0.06)", transition: "box-shadow 160ms ease, transform 160ms ease" }}>
            {t.name}
          </button>
        ))}
      </div>
      {data.tpls.length === 0 && <p style={sapHint}>No templates yet. Add a bank / product in Logic &amp; Thresholds, or create one here.</p>}
      {openId !== null && (() => {
        const selected = data.tpls.find((t) => String(t.id) === String(openId));
        return selected ? (
          <div onClick={() => setOpenId(null)} style={{ position: "fixed", inset: 0, zIndex: 2000, background: "rgba(15, 30, 40, 0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <div role="dialog" aria-modal="true" aria-label={`Edit ${selected.name}`} onClick={(e) => e.stopPropagation()} style={{ width: "min(1100px, 100%)", maxHeight: "90vh", overflowY: "auto", background: "#ffffff", border: "1px solid #e3e7ec", borderRadius: 12, boxShadow: "0 20px 50px rgba(16,24,40,.3)" }}>
              <SapTplCard t={selected} maps={data.maps} reload={reload} api={api} showAlert={showAlert} askConfirm={askConfirm} onClose={() => setOpenId(null)} />
            </div>
          </div>
        ) : null;
      })()}
    </motion.div>
  );
}

export function SapStockAdminPanels({ section, token, showAlert, askConfirm, normalMode = false }) {
  const panel = section === "spLogic"
    ? <SapLogicPanel token={token} showAlert={showAlert} askConfirm={askConfirm} normalMode={normalMode} />
    : section === "spMaps"
    ? <SapMapsPanel token={token} showAlert={showAlert} askConfirm={askConfirm} />
    : section === "spTemplates"
    ? <SapTemplatesPanel token={token} showAlert={showAlert} askConfirm={askConfirm} />
    : null;

  return panel ? (
    <div className="ad-root">
      <style>{AD_CSS}</style>
      {panel}
    </div>
  ) : null;
}

/* --------------------------------- Audit trail --------------------------------- */
function SapAuditPanel({ token, showAlert }) {
  const api = useMemo(() => sapApi(token), [token]);
  const [rows, setRows] = useState(null);
  const reload = () => api.get("/audit?limit=300").then((r) => setRows(r.rows)).catch((e) => showAlert(sapErr(e)));
  useEffect(() => { reload(); }, []); // eslint-disable-line
  if (!rows) return <SapLoading />;

  return (
    <motion.div className="pro-card">
      <div className="pro-card-header">
        <span><Activity size={18} /> Stock: Audit Trail</span>
      </div>
      <div style={sapRow}>
        <button className="pro-btn" onClick={reload}>Refresh</button>
        <button className="pro-btn primary" onClick={() => api.download("/audit.csv", "stock_portal_audit_log.csv").catch((e) => showAlert(sapErr(e)))}>Export Audit (.csv)</button>
      </div>
      <p style={sapHint}>Governance log of configuration changes (and uploads / report downloads if enabled). It cannot be edited or cleared here. Latest 300 shown.</p>
      <div style={sapScroll}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ ...sapTh, width: 170 }}>Timestamp</th>
              <th style={{ ...sapTh, width: 130 }}>User</th>
              <th style={{ ...sapTh, width: 90 }}>Role</th>
              <th style={{ ...sapTh, width: 170 }}>Action</th>
              <th style={sapTh}>Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id}>
                <td style={sapTd}>{new Date(x.ts).toLocaleString("en-IN")}</td>
                <td style={{ ...sapTd, fontWeight: 700 }}>{x.username}</td>
                <td style={sapTd}>{x.role}</td>
                <td style={sapTd}>{x.action}</td>
                <td style={sapTd}>{x.detail}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} style={{ ...sapTd, textAlign: "center", color: "#5b6676" }}>No audit entries recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}

function AdminDashboard() {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState(null); // which master form popup is open
  const [masterSearch, setMasterSearch] = useState("");

  // ---- message box (replaces the browser alert / confirm popups) ----
  const [msgBox, setMsgBox] = useState(null); // { kind: "alert" | "confirm", type, message }
  const msgResolveRef = useRef(null);
  const [editingId, setEditingId] = useState(null);
  const [editingValue, setEditingValue] = useState("");
  const [editingData, setEditingData] = useState({});
  const [fileCheckItem, setFileCheckItem] = useState(null);
  const [searchItemCode, setSearchItemCode] = useState("");
  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [showMachineCapacity, setShowMachineCapacity] = useState(false);
  const [activities, setActivities] = useState([]);
  const [searchMaterialCode, setSearchMaterialCode] = useState("");
  const [newActivity, setNewActivity] = useState({ activityName: "", machines: [] });
  const [machines, setMachines] = useState([]);
  const [locations, setLocations] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [priorities, setPriorities] = useState([]);
  const [machineStatuses, setMachineStatuses] = useState([]);
  const [newMachineStatus, setNewMachineStatus] = useState("");
  const [transportations, setTransportations] = useState([]);
  const [newTransportation, setNewTransportation] = useState("");
const [impWaste, setImpWaste] = useState("");
const [qtyValidationActs, setQtyValidationActs] = useState([]); // activity ids validated by planner Total Qty
const [qtyWaste, setQtyWaste] = useState("");
const [suppliers, setSuppliers] = useState([]);
const [newSupplier, setNewSupplier] = useState("");
const [plateReasons, setPlateReasons] = useState([]);
const [newPlateReason, setNewPlateReason] = useState("");
const [plateMasters, setPlateMasters] = useState([]);
const [newPlateMaster, setNewPlateMaster] = useState("");
const [laminations, setLaminations] = useState([]);
const [newLamination, setNewLamination] = useState("");
const [grades, setGrades] = useState([]);
const [newGrade, setNewGrade] = useState("");
const [showSupplierList, setShowSupplierList] = useState(false);
const [supplierFilter, setSupplierFilter] = useState("");
  const [newPriority, setNewPriority] = useState("");
  const [orders, setOrders] = useState([]);
  const [paperSizes, setPaperSizes] = useState([]);
  const [printers, setPrinters] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [showInspectionList, setShowInspectionList] = useState(false);
  const [uploadingInspections, setUploadingInspections] = useState(false);
  const [inspectionUploadResult, setInspectionUploadResult] = useState(null);
  const [newPaperSize, setNewPaperSize] = useState("");
    const [gstTaxes, setGstTaxes] = useState([]);
  const [newGst, setNewGst] = useState({ machineId: "", taxes: {} }); // taxes: { GST: "18", SGST: "9" }
  const [showGstList, setShowGstList] = useState(false);
  const [newPaperWastage, setNewPaperWastage] = useState("");
  const [newPaperRate, setNewPaperRate] = useState("");
  const [newPrinter, setNewPrinter] = useState({ printerName: "", machineName: "" });
  const [showPaperSizeList, setShowPaperSizeList] = useState(false);
  const [showPrinterList, setShowPrinterList] = useState(false);
  const [newLocation, setNewLocation] = useState({
    locationName: "",
    address: "",
    machines: [],
  });

  const [freightChargeTypes, setFreightChargeTypes] = useState([]);
  const [freightTypes, setFreightTypes] = useState([]);
  const [newFreightCharge, setNewFreightCharge] = useState("");
  const [newFreightType, setNewFreightType] = useState("");
  const [showFreightChargeList, setShowFreightChargeList] = useState(false);
  const [showFreightTypeList, setShowFreightTypeList] = useState(false);

  const [newItem, setNewItem] = useState({
    uniqueCode: "",
    itemCode: "",
    customerName: "",
    description: "",
    materialType: "",
    colorFront: "",
    colorBack: "",
    wasteQty: "",
    jobSize: "",
    inkDetails: "",
    paperGroup: "",
    paperSize: "",
    gsm: "",
    finish: "",
    specification: "",
  });
  const [newItemPdf, setNewItemPdf] = useState(null);
  const [newItemKey, setNewItemKey] = useState(0);
  const uniqueCodes = useMemo(
    () => [...new Set(items.map((i) => i.uniqueCode).filter(Boolean))].sort(),
    [items]
  );
  const optionsFor = (field) =>
    [...new Set(
      items
        .filter((i) => i.uniqueCode === newItem.uniqueCode && (field === "customerName" || i.customerName === newItem.customerName))
        .map((i) => String(i[field] ?? "").trim())
        .filter(Boolean)
    )].sort();

  const [branches, setBranches] = useState([]);
  const [newBranch, setNewBranch] = useState({
    branchCode: "",
    dispatchAddress: "",
  });
  const [uploadingItems, setUploadingItems] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [showBranchList, setShowBranchList] = useState(false);
  const [showItemList, setShowItemList] = useState(false);
  const [showPriorityList, setShowPriorityList] = useState(false);
  const [showTransportationList, setShowTransportationList] = useState(false);
  const [showMachineStatusList, setShowMachineStatusList] = useState(false);
  const [showMachineList, setShowMachineList] = useState(false);
  const [showActivityList, setShowActivityList] = useState(false);
  const [showLocationList, setShowLocationList] = useState(false);

  const [itemStages, setItemStages] = useState([]);
  const [newItemStage, setNewItemStage] = useState({ itemName: "", stages: [] }); // stages = activityIds in tick order
  const [showItemStageList, setShowItemStageList] = useState(false);
  const [itemStageFilter, setItemStageFilter] = useState("");

  const [selectedCustomer, setSelectedCustomer] = useState("");
  const [machineCapacity, setMachineCapacity] = useState({});
  const [newCustomer, setNewCustomer] = useState("");
  const [newMachine, setNewMachine] = useState({ machineName: "", ups: [], fixed: false });
  const [newMachineUpsText, setNewMachineUpsText] = useState("");
  const [editingUpsText, setEditingUpsText] = useState("");
  const UPS_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8];
  const [innerPackings, setInnerPackings] = useState([]);
  const [newInnerPacking, setNewInnerPacking] = useState({
    type: "",
    leavesPerInner: "",
    innerPack: "",
    outerPack: "",
    innerPerOuter: "",
  });
  const [showInnerPackingList, setShowInnerPackingList] = useState(false);

  const [newMaterial, setNewMaterial] = useState({
    code: "",
    description: "",
    group: "",
    mill: "",
    gsm: "",
    paperSize: "",
    length: "",
    width: "",
  });
  const [showMaterialList, setShowMaterialList] = useState(false);

  const [itemPage, setItemPage] = useState(1);
  const [itemPageSize, setItemPageSize] = useState(25);
  const [materialPage, setMaterialPage] = useState(1);
  const [materialPageSize, setMaterialPageSize] = useState(25);
  const [uploadingMaterials, setUploadingMaterials] = useState(false);
  const [materialUploadResult, setMaterialUploadResult] = useState(null);

  // ==================== FILTER STATES ====================
  const [priorityFilter, setPriorityFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState({ branchCode: "", dispatchAddress: "" });
  const [innerPackingFilter, setInnerPackingFilter] = useState({
    type: "",
    leavesPerInner: "",
    innerPack: "",
    outerPack: "",
    innerPerOuter: "",
  });
  const [itemFilter, setItemFilter] = useState({
    itemCode: "",
    customerName: "",
    description: "",
    materialType: "",
    colorFront: "",
    colorBack: "",
    wasteQty: "",
    jobSize: "",
    inkDetails: "",
  });
  const [transportationFilter, setTransportationFilter] = useState("");
  const [freightChargeFilter, setFreightChargeFilter] = useState("");
  const [freightTypeFilter, setFreightTypeFilter] = useState("");
  const [machineStatusFilter, setMachineStatusFilter] = useState("");
  const [paperSizeFilter, setPaperSizeFilter] = useState("");
  const [printerFilter, setPrinterFilter] = useState({ machineName: "", printerName: "" });
  const [iqcFilter, setIqcFilter] = useState({
    slNo: "",
    description: "",
    qualityParameter: "",
    specification: "",
    uom: "",
    tolerance: "",
  });
  const [machineFilter, setMachineFilter] = useState({ machineName: "", ups: "", fixedStatus: "all" });
  const [capacityFilter, setCapacityFilter] = useState({ machineName: "", capacity: "" });
  const [activityFilter, setActivityFilter] = useState({ activityName: "", machineName: "" });
  const [locationFilter, setLocationFilter] = useState({ locationName: "", address: "" });
  const [materialFilter, setMaterialFilter] = useState({
    code: "",
    description: "",
    group: "",
    mill: "",
    gsm: "",
    paperSize: "",
    length: "",
    width: "",
  });

  const token = localStorage.getItem("token");

  // ---- Paper Group master (one group has many GSM) ----
  const [paperGroups, setPaperGroups] = useState([]);
  const [newPaperGroup, setNewPaperGroup] = useState({ group: "", gsmText: "" });

  const parseGsmList = (str) =>
    [...new Set(String(str || "").split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean))];

  const fetchPaperGroups = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/paper-group`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPaperGroups(res.data || []);
    } catch (err) {
      console.error("Error fetching paper groups:", err);
    }
  };

  useEffect(() => { fetchPaperGroups(); }, []);

  useEffect(() => {
    if (activeSection === "paperGroupMaster") {
      setNewPaperGroup({ group: "", gsmText: "" });
      fetchPaperGroups();
    }
  }, [activeSection]);

  const addPaperGroup = async () => {
    if (!newPaperGroup.group.trim()) return showAlert("Enter paper group");
    const gsms = parseGsmList(newPaperGroup.gsmText);
    if (!gsms.length) return showAlert("Enter at least one GSM");
    try {
      await axios.post(
        `${BASE_URL}/api/paper-group`,
        { group: newPaperGroup.group.trim(), gsms },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNewPaperGroup({ group: "", gsmText: "" });
      fetchPaperGroups();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save paper group");
    }
  };

  const savePaperGroup = async (id) => {
    const gsms = parseGsmList(editingData.gsmText);
    if (!(editingData.group || "").trim()) return showAlert("Group cannot be empty");
    if (!gsms.length) return showAlert("Enter at least one GSM");
    try {
      await axios.put(
        `${BASE_URL}/api/paper-group/${id}`,
        { group: editingData.group.trim(), gsms },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setEditingId(null);
      setEditingData({});
      fetchPaperGroups();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to update paper group");
    }
  };

  const deletePaperGroup = async (id) => {
    if (!(await askConfirm("Are you sure you want to delete?"))) return;
    try {
      await axios.delete(`${BASE_URL}/api/paper-group/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchPaperGroups();
    } catch (err) {
      showAlert("Failed to delete");
    }
  };

  const [roles, setRoles] = useState([]);
  const [routingUsers, setRoutingUsers] = useState([]);
  const [routingRules, setRoutingRules] = useState([]);
  const [routingUser, setRoutingUser] = useState("");
  const [routingLocs, setRoutingLocs] = useState([]);
  const [newRole, setNewRole] = useState({ name: "", modules: [] });
  const [showRoleList, setShowRoleList] = useState(false);

  const fetchImpWaste = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/impression-waste`, { headers: { Authorization: `Bearer ${token}` } });
      setImpWaste(String(res.data.percent ?? 0));
    } catch (err) {
      console.error("Error fetching impression waste:", err);
    }
  };

  const saveImpWaste = async () => {
    if (impWaste === "" || Number(impWaste) < 0) return showAlert("Enter a valid waste %");
    try {
      await axios.put(
        `${BASE_URL}/api/master/impression-waste`,
        { percent: Number(impWaste) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert("Waste % saved successfully");
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save waste %");
    }
  };

  useEffect(() => { fetchImpWaste(); }, []);

  const fetchActivityValidation = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/activity-validation`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setQtyValidationActs((res.data.qtyActivities || []).map(String));
      setQtyWaste(String(res.data.qtyWastePercent ?? 0));
    } catch (err) {
      console.error("Error fetching activity validation:", err);
    }
  };

  const saveActivityValidation = async () => {
    try {
      await axios.put(
        `${BASE_URL}/api/master/activity-validation`,
        { qtyActivities: qtyValidationActs, qtyWastePercent: Number(qtyWaste) || 0 },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert("Activity validation saved successfully");
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save activity validation");
    }
  };

  useEffect(() => {
    if (activeSection === "activityValidation") fetchActivityValidation();
  }, [activeSection]);

  // ---- Summary Report Display (which activity / machine rows show) ----
  const [summaryHidden, setSummaryHidden] = useState([]); // "activityId__machineId"

  const fetchSummaryDisplay = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/summary-display`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSummaryHidden((res.data.hidden || []).map(String));
    } catch (err) {
      console.error("Error fetching summary display:", err);
    }
  };

  const saveSummaryDisplay = async () => {
    try {
      await axios.put(
        `${BASE_URL}/api/summary-display`,
        { hidden: summaryHidden },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert("Summary report display saved successfully");
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save summary report display");
    }
  };

  const activityMachineIds = (a) => (a.machines || []).map((m) => String(m._id || m));

  const toggleSummaryPair = (aId, mId) => {
    const key = `${aId}__${mId}`;
    setSummaryHidden((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const setActivitySummary = (a, show) => {
    const keys = activityMachineIds(a).map((mId) => `${a._id}__${mId}`);
    setSummaryHidden((prev) => {
      const rest = prev.filter((k) => !keys.includes(k));
      return show ? rest : [...rest, ...keys];
    });
  };

  // ---- Perso Summary Report Display (which machine / printer rows show) ----
  const [persoHidden, setPersoHidden] = useState([]); // "machineName__printerName"
  const [summaryTab, setSummaryTab] = useState("floor"); // "floor" | "perso"

  // every machine of the Perso Printing activity (machines without printers get one "-" row)
  const persoMachineList = (() => {
    const list = activities.filter((a) => /perso/i.test(a.activityName || ""));
    const act = list.find((a) => /print/i.test(a.activityName || "")) || list[0];
    const ids = new Set((act?.machines || []).map((m) => String(m._id || m)));
    return machines
      .filter((m) => ids.has(String(m._id)))
      .map((m) => {
        const names = printers.find((pr) => pr.machineName === m.machineName)?.printerNames || [];
        return { _id: m._id, machineName: m.machineName, printerNames: names.length ? names : ["-"] };
      });
  })();

  const fetchPersoDisplay = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/summary-display/perso`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPersoHidden((res.data.hidden || []).map(String));
    } catch (err) {
      console.error("Error fetching perso summary display:", err);
    }
  };

  const savePersoDisplay = async () => {
    try {
      await axios.put(
        `${BASE_URL}/api/summary-display/perso`,
        { hidden: persoHidden },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert("Perso summary display saved successfully");
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save perso summary display");
    }
  };

  const togglePersoPair = (mName, pName) => {
    const key = `${mName}__${pName}`;
    setPersoHidden((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const setMachinePerso = (p, show) => {
    const keys = (p.printerNames || []).map((n) => `${p.machineName}__${n}`);
    setPersoHidden((prev) => {
      const rest = prev.filter((k) => !keys.includes(k));
      return show ? rest : [...rest, ...keys];
    });
  };

  useEffect(() => {
    if (activeSection === "summaryDisplay") {
      setSummaryTab("floor");
      fetchPersoDisplay();
    }
  }, [activeSection]);

  const fetchRouting = async () => {
    try {
      const [u, r] = await Promise.all([
        axios.get(`${BASE_URL}/api/indent-routing/users`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`${BASE_URL}/api/indent-routing`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      setRoutingUsers(u.data || []);
      setRoutingRules(r.data || []);
    } catch (err) {
      console.error("Error fetching indent routing:", err);
    }
  };

  const saveRouting = async () => {
    if (!routingUser) return showAlert("Select a user");
    try {
      await axios.put(
        `${BASE_URL}/api/indent-routing/${routingUser}`,
        { locations: routingLocs },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert("Indent routing saved successfully");
      setRoutingUser("");
      setRoutingLocs([]);
      fetchRouting();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save indent routing");
    }
  };

  const deleteRouting = async (userId) => {
    if (!(await askConfirm("Remove this rule? The user will receive indents from all locations again."))) return;
    try {
      await axios.delete(`${BASE_URL}/api/indent-routing/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchRouting();
    } catch (err) {
      showAlert("Failed to delete");
    }
  };

  useEffect(() => {
    if (activeSection === "indentRouting") {
      setRoutingUser("");
      setRoutingLocs([]);
      fetchRouting();
    }
  }, [activeSection]);

  const fetchPlateReasons = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/platerequest/reasons`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPlateReasons(res.data || []);
    } catch (err) {
      console.error("Error fetching plate reasons:", err);
    }
  };

  const addPlateReason = async () => {
    if (!newPlateReason.trim()) return showAlert("Enter a reason");
    try {
      await axios.post(
        `${BASE_URL}/api/platerequest/reasons`,
        { name: newPlateReason.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNewPlateReason("");
      fetchPlateReasons();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save reason");
    }
  };

  const savePlateReason = async (id) => {
    if (!editingValue.trim()) return showAlert("Reason cannot be empty");
    try {
      await axios.put(
        `${BASE_URL}/api/platerequest/reasons/${id}`,
        { name: editingValue.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setEditingId(null);
      setEditingValue("");
      fetchPlateReasons();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to update reason");
    }
  };

  const deletePlateReason = async (id) => {
    if (!(await askConfirm("Are you sure you want to delete?"))) return;
    try {
      await axios.delete(`${BASE_URL}/api/platerequest/reasons/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchPlateReasons();
    } catch (err) {
      showAlert("Failed to delete");
    }
  };

  useEffect(() => {
    if (activeSection === "plateReasons") {
      setNewPlateReason("");
      fetchPlateReasons();
    }
    if (activeSection === "plateMaster") {
      setNewPlateMaster("");
      fetchPlateMasters();
    }
    if (activeSection === "laminationMaster") {
      setNewLamination("");
      fetchLaminations();
    }
    if (activeSection === "gradeMaster") {
      setNewGrade("");
      fetchGrades();
    }
  }, [activeSection]);

  const fetchGrades = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/grades`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setGrades(res.data || []);
    } catch (err) {
      console.error("Error fetching grades:", err);
    }
  };

  const addGrade = async () => {
    if (!newGrade.trim()) return showAlert("Enter a grade");
    try {
      await axios.post(`${BASE_URL}/api/master/grades`, { name: newGrade.trim() }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNewGrade("");
      fetchGrades();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save grade");
    }
  };

  const saveGrade = async (id) => {
    if (!editingValue.trim()) return showAlert("Grade cannot be empty");
    try {
      await axios.put(`${BASE_URL}/api/master/grades/${id}`, { name: editingValue.trim() }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setEditingId(null);
      setEditingValue("");
      fetchGrades();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to update grade");
    }
  };

  const deleteGrade = async (id) => {
    if (!(await askConfirm("Are you sure you want to delete this grade?"))) return;
    try {
      await axios.delete(`${BASE_URL}/api/master/grades/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchGrades();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to delete grade");
    }
  };

  const fetchLaminations = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/laminations`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setLaminations(res.data || []);
    } catch (err) {
      console.error("Error fetching laminations:", err);
    }
  };

  const addLamination = async () => {
    if (!newLamination.trim()) return showAlert("Enter a lamination");
    try {
      await axios.post(`${BASE_URL}/api/master/laminations`, { name: newLamination.trim() }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNewLamination("");
      fetchLaminations();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save lamination");
    }
  };

  const saveLamination = async (id) => {
    if (!editingValue.trim()) return showAlert("Lamination cannot be empty");
    try {
      await axios.put(`${BASE_URL}/api/master/laminations/${id}`, { name: editingValue.trim() }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setEditingId(null);
      setEditingValue("");
      fetchLaminations();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to update lamination");
    }
  };

  const deleteLamination = async (id) => {
    if (!(await askConfirm("Are you sure you want to delete this lamination?"))) return;
    try {
      await axios.delete(`${BASE_URL}/api/master/laminations/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchLaminations();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to delete lamination");
    }
  };

  const fetchPlateMasters = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/platerequest/plates`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPlateMasters(res.data || []);
    } catch (err) {
      console.error("Error fetching plates:", err);
    }
  };

  const addPlateMaster = async () => {
    if (!newPlateMaster.trim()) return showAlert("Enter a plate");
    try {
      await axios.post(
        `${BASE_URL}/api/platerequest/plates`,
        { name: newPlateMaster.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNewPlateMaster("");
      fetchPlateMasters();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save plate");
    }
  };

  const savePlateMaster = async (id) => {
    if (!editingValue.trim()) return showAlert("Plate cannot be empty");
    try {
      await axios.put(
        `${BASE_URL}/api/platerequest/plates/${id}`,
        { name: editingValue.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setEditingId(null);
      setEditingValue("");
      fetchPlateMasters();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to update plate");
    }
  };

  const deletePlateMaster = async (id) => {
    if (!(await askConfirm("Are you sure you want to delete?"))) return;
    try {
      await axios.delete(`${BASE_URL}/api/platerequest/plates/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchPlateMasters();
    } catch (err) {
      showAlert("Failed to delete");
    }
  };

  const fetchRoles = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/roles`, { headers: { Authorization: `Bearer ${token}` } });
      setRoles(res.data);
    } catch (err) {
      console.error("Error fetching roles:", err);
    }
  };
  useEffect(() => { fetchRoles(); }, []);

  const toggleRoleModule = (setter, to) =>
    setter((prev) => ({
      ...prev,
      modules: (prev.modules || []).includes(to) ? prev.modules.filter((m) => m !== to) : [...(prev.modules || []), to],
    }));

  const addRole = async () => {
    const name = newRole.name.trim().toUpperCase();
    if (!name) return showAlert("Enter role name");
    try {
      await axios.post(`${BASE_URL}/api/master/roles`, { name, modules: newRole.modules }, { headers: { Authorization: `Bearer ${token}` } });
      setNewRole({ name: "", modules: [] });
      fetchRoles();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save role");
    }
  };

  const saveRole = async (id) => {
    try {
      await axios.put(`${BASE_URL}/api/master/roles/${id}`, { modules: editingData.modules || [] }, { headers: { Authorization: `Bearer ${token}` } });
      setEditingId(null);
      setEditingData({});
      fetchRoles();
    } catch (err) {
      showAlert("Failed to update role");
    }
  };

  const removeRole = async (id) => {
    if (!(await askConfirm("Are you sure you want to delete?"))) return;
    await axios.delete(`${BASE_URL}/api/master/roles/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    fetchRoles();
  };

  const showAlert = (message) => {
    const m = String(message ?? "");
    const low = m.toLowerCase();
    const type = /success/.test(low) ? "success" : /(fail|error)/.test(low) ? "error" : "warning";
    setMsgBox({ kind: "alert", type, message: m });
  };

  const askConfirm = (message) =>
    new Promise((resolve) => {
      msgResolveRef.current = resolve;
      setMsgBox({ kind: "confirm", type: "confirm", message });
    });

  const closeMsg = (result) => {
    if (msgResolveRef.current) {
      msgResolveRef.current(result);
      msgResolveRef.current = null;
    }
    setMsgBox(null);
  };

  // Clears every half-typed form, filter, open list and upload message so a form always opens fresh
  const resetForms = () => {
    // inline editing
    setEditingId(null);
    setEditingValue("");
    setEditingData({});
    setEditingUpsText("");

    // "add new" forms
    setNewPriority("");
    setNewBranch({ branchCode: "", dispatchAddress: "" });
    setNewInnerPacking({ type: "", leavesPerInner: "", innerPack: "", outerPack: "", innerPerOuter: "" });
    setNewItem({
      itemCode: "",
      customerName: "",
      description: "",
      materialType: "",
      colorFront: "",
      colorBack: "",
      wasteQty: "",
      jobSize: "",
      inkDetails: "",
      uniqueCode: "",
      paperGroup: "",
      paperSize: "",
      gsm: "",
      finish: "",
      specification: "",
    });
    setNewItemPdf(null);
    setNewTransportation("");
    setNewFreightCharge("");
    setNewFreightType("");
    setNewMachineStatus("");
    setNewPaperSize("");
    setNewPaperWastage("");
    setNewPaperRate("");
    setNewPrinter({ printerName: "", machineName: "" });
    setNewMachine({ machineName: "", ups: [], fixed: false });
    setNewMachineUpsText("");
    setNewActivity({ activityName: "", machines: [] });
    setNewLocation({ locationName: "", address: "", machines: [] });
    setNewMaterial({ code: "", description: "", group: "", mill: "", gsm: "", paperSize: "", length: "", width: "" });
    setNewGst({ machineId: "", taxes: {} });

    // stored-record lists back to hidden
    setShowPriorityList(false);
    setShowBranchList(false);
    setShowInnerPackingList(false);
    setShowItemList(false);
    setShowTransportationList(false);
    setShowFreightChargeList(false);
    setShowFreightTypeList(false);
    setShowMachineStatusList(false);
    setShowPaperSizeList(false);
    setShowPrinterList(false);
    setShowInspectionList(false);
    setShowGstList(false);
    setShowMachineList(false);
    setShowMachineCapacity(false);
    setNewItemStage({ itemName: "", stages: [] });
    setShowItemStageList(false);
    setItemStageFilter("");
    setNewItemStage({ itemName: "", stages: [] });
    setShowItemStageList(false);
    setItemStageFilter("");
    setShowActivityList(false);
    setShowLocationList(false);
    setShowMaterialList(false);
    setNewSupplier("");
    setShowSupplierList(false);
    setSupplierFilter("");

    // upload results + searches + filters
    setUploadResult(null);
    setInspectionUploadResult(null);
    setMaterialUploadResult(null);
    setSearchItemCode("");
    setSearchMaterialCode("");
    setPriorityFilter("");
    setBranchFilter({ branchCode: "", dispatchAddress: "" });
    setInnerPackingFilter({ type: "", leavesPerInner: "", innerPack: "", outerPack: "", innerPerOuter: "" });
    setItemFilter({
      itemCode: "",
      customerName: "",
      description: "",
      materialType: "",
      colorFront: "",
      colorBack: "",
      wasteQty: "",
      jobSize: "",
      inkDetails: "",
    });
    setTransportationFilter("");
    setFreightChargeFilter("");
    setFreightTypeFilter("");
    setMachineStatusFilter("");
    setPaperSizeFilter("");
    setPrinterFilter({ machineName: "", printerName: "" });
    setIqcFilter({ slNo: "", description: "", qualityParameter: "", specification: "", uom: "", tolerance: "" });
    setMachineFilter({ machineName: "", ups: "", fixedStatus: "all" });
    setCapacityFilter({ machineName: "", capacity: "" });
    setActivityFilter({ activityName: "", machineName: "" });
    setLocationFilter({ locationName: "", address: "" });
    setMaterialFilter({ code: "", description: "", group: "", mill: "", gsm: "", paperSize: "", length: "", width: "" });
  };

  // Opening a card: start from a clean form and reload the latest data
  const openSection = (id) => {
    resetForms();
    setActiveSection(id);
    // refresh the latest data after the popup has painted, so opening never freezes
    setTimeout(() => {
      fetchMasters();
      fetchMachineCapacity();
      fetchGst();
      fetchRoles();
      fetchImpWaste();
      fetchItemStages();
    }, 150);
  };

  const closeSection = () => {
    setActiveSection(null);
    resetForms();
  };

  useEffect(() => {
    fetchMasters();
    fetchMachineCapacity();
  }, []);
  // ---- Mail settings (TO / CC / send time) for the 3 report mails ----
  const MAIL_REPORTS = [
    { key: "indentSummary", label: "Indent Summary", defaultTime: "15:00" },
    { key: "persoProduction", label: "Perso Production Report", defaultTime: "10:00" },
    { key: "floorProduction", label: "Floor Production Report (W&D)", defaultTime: "10:00" },
    { key: "dispatchReport", label: "Dispatch Report", defaultTime: "18:00" },
    { key: "inhouseOrder", label: "Inhouse Order Mail", defaultTime: "00:00" },
    { key: "outsourceOrder", label: "Outsource Order Mail", defaultTime: "00:00" },
    { key: "sapCodeRequest", label: "SAP Code Request Mail", defaultTime: "00:00" },
    { key: "recordChat", label: "Record Chat Emails", defaultTime: "15:00" },
  ];
  const [mailKey, setMailKey] = useState("indentSummary");
  const [mailSettings, setMailSettings] = useState({ toText: "", ccText: "", sendTime: "15:00", machineIds: [], dailyEnabled: false, instantEnabled: false });
  const [mailList, setMailList] = useState([]);
  const [showMailList, setShowMailList] = useState(false);
  const [editingMailKey, setEditingMailKey] = useState(null);
  const [mailLocation, setMailLocation] = useState("");
  const [mailUserTypes, setMailUserTypes] = useState({}); // inhouse mail only: { email: [productTypes] }
  const [openTypeUser, setOpenTypeUser] = useState(null); // TO user whose product-type popup is open
  const [typeUserSearch, setTypeUserSearch] = useState("");
  const allProductTypes = useMemo(
    () => [...new Set(items.map((i) => String(i.materialType || "").trim()).filter(Boolean))].sort(),
    [items]
  );
  const toggleUserType = (email, type) =>
    setMailUserTypes((prev) => {
      const cur = prev[email] || [];
      return { ...prev, [email]: cur.includes(type) ? cur.filter((t) => t !== type) : [...cur, type] };
    });

  const mailLabel = (key) => MAIL_REPORTS.find((r) => r.key === key)?.label || key;
  const mailDefaultTime = (key) => MAIL_REPORTS.find((r) => r.key === key)?.defaultTime || "10:00";

  // machines shown in the tick list: Perso report = machines of the Perso Printing activity only
  const mailMachineOptions = (key) => {
    if (key === "persoProduction") {
      const list = activities.filter((a) => /perso/i.test(a.activityName || ""));
      const act = list.find((a) => /print/i.test(a.activityName || "")) || list[0];
      const ids = new Set((act?.machines || []).map((m) => String(m._id || m)));
      const persoLocIds = mailLocation
        ? new Set((locations.find((l) => l.locationName === mailLocation)?.machines || []).map((m) => String(m._id || m)))
        : null;
      return machines.filter((m) => ids.has(String(m._id)) && (!persoLocIds || persoLocIds.has(String(m._id))));
    }
    if (key === "floorProduction") {
      // same rule as the Floor mail: every activity except "Perso Printing"
      // a machine shared with Perso still shows here if another activity uses it
      const ids = new Set();
      activities
        .filter((a) => String(a.activityName || "").trim().replace(/\s+/g, " ").toLowerCase() !== "perso printing")
        .forEach((a) => (a.machines || []).forEach((m) => ids.add(String(m._id || m))));
      const locIds = mailLocation
        ? new Set((locations.find((l) => l.locationName === mailLocation)?.machines || []).map((m) => String(m._id || m)))
        : null;
      return machines.filter((m) => ids.has(String(m._id)) && (!locIds || locIds.has(String(m._id))));
    }
    return machines;
  };

  const parseEmails = (str) =>
    String(str || "")
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const clearMailForm = (key = "indentSummary") => {
    setMailKey(key);
    setMailSettings({ toText: "", ccText: "", sendTime: mailDefaultTime(key), machineIds: [], dailyEnabled: key === "recordChat", instantEnabled: key === "recordChat" });
    setEditingMailKey(null);
    setMailLocation("");
    setMailUserTypes({});
    setOpenTypeUser(null);
    setTypeUserSearch("");
  };

  const fetchMailList = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/mail-settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMailList(res.data || []);
    } catch (err) {
      console.error("Error fetching mail settings:", err);
    }
  };

  const saveMailSettings = async () => {
    const toEmails = parseEmails(mailSettings.toText);
    const ccEmails = parseEmails(mailSettings.ccText);
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const bad = [...toEmails, ...ccEmails].find((e) => !emailRe.test(e));
    if (bad) return showAlert(`Invalid email: ${bad}`);
    if (!mailSettings.sendTime) return showAlert("Select the send time");

    // product types per user: sent only for the inhouse order mail
    const userTypes =
      mailKey === "inhouseOrder"
        ? [...new Set(toEmails.map((e) => e.toLowerCase()))] // TO only, CC excluded
            .filter((e) => (mailUserTypes[e] || []).length > 0)
            .map((e) => ({ email: e, productTypes: mailUserTypes[e] }))
        : [];

    try {
      await axios.put(
        `${BASE_URL}/api/mail-settings/${encodeURIComponent(mailLocation ? `${mailKey}::${mailLocation}` : mailKey)}`,
        {
          toEmails,
          ccEmails,
          sendTime: mailSettings.sendTime,
          machineIds: mailSettings.machineIds || [],
          userTypes,
          dailyEnabled: !!mailSettings.dailyEnabled,
          instantEnabled: !!mailSettings.instantEnabled,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert("Mail settings saved successfully");
      clearMailForm(mailKey);
      setShowMailList(true);
      fetchMailList();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save mail settings");
    }
  };

  const deleteMailSettings = async (key) => {
    if (!(await askConfirm("Are you sure you want to delete?"))) return;
    try {
      await axios.delete(`${BASE_URL}/api/mail-settings/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (editingMailKey === key) clearMailForm(key.split("::")[0]);
      fetchMailList();
    } catch (err) {
      showAlert("Failed to delete");
    }
  };

  useEffect(() => {
    if (activeSection === "indentMail") {
      clearMailForm();
      setShowMailList(false);
      fetchMailList();
    }
  }, [activeSection]);
     const GST_TYPES = ["GST", "SGST", "CGST", "IGST"];

  const fetchGst = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/gst/machine-taxes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setGstTaxes(res.data);
    } catch (err) {
      console.error("Error fetching GST master:", err);
    }
  };

  useEffect(() => {
    fetchGst();
  }, []);

  /* ---------- ITEM STAGES ---------- */
  const fetchItemStages = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/item-stages`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setItemStages(res.data);
    } catch (err) {
      console.error("Error fetching item stages:", err);
    }
  };
  useEffect(() => { fetchItemStages(); }, []);

  // tick order = stage order; unticking renumbers automatically
  const toggleStage = (setter, id) =>
    setter((prev) => ({
      ...prev,
      stages: prev.stages.includes(id) ? prev.stages.filter((s) => s !== id) : [...prev.stages, id],
    }));

  const moveStage = (setter, idx, dir) =>
    setter((prev) => {
      const j = idx + dir;
      if (j < 0 || j >= prev.stages.length) return prev;
      const next = [...prev.stages];
      [next[idx], next[j]] = [next[j], next[idx]];
      return { ...prev, stages: next };
    });

  const activityNameById = (id) => activities.find((a) => a._id === id)?.activityName || "?";

  // item list = unique Material Types from the Items master, minus the ones already configured
  const materialTypeOptions = useMemo(() => {
    const used = new Set(itemStages.map((r) => (r.itemName || "").trim().toUpperCase()));
    const seen = new Map();
    items.forEach((i) => {
      const mt = (i.materialType || "").trim();
      const key = mt.toUpperCase();
      if (mt && !seen.has(key)) seen.set(key, mt);
    });
    return [...seen.entries()]
      .map(([key, label]) => ({ label, added: used.has(key) }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
  }, [items, itemStages]);

  const stageIdsOf = (rec) =>
    [...(rec.stages || [])]
      .sort((a, b) => a.order - b.order)
      .map((s) => s.activityId?._id || s.activityId);

  const addItemStage = async () => {
    if (!newItemStage.itemName.trim()) return showAlert("Enter item name");
    if (newItemStage.stages.length === 0) return showAlert("Tick at least one stage");
    try {
      await axios.post(
        `${BASE_URL}/api/master/item-stages`,
        { itemName: newItemStage.itemName.trim(), activityIds: newItemStage.stages },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNewItemStage({ itemName: "", stages: [] });
      fetchItemStages();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save item stages");
    }
  };

  const saveItemStage = async (id) => {
    if (!editingData.stages?.length) return showAlert("Tick at least one stage");
    try {
      await axios.put(
        `${BASE_URL}/api/master/item-stages/${id}`,
        { activityIds: editingData.stages },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setEditingId(null);
      setEditingData({});
      fetchItemStages();
    } catch (err) {
      showAlert("Failed to update item stages");
    }
  };

  const deleteItemStage = async (id) => {
    if (!(await askConfirm("Are you sure you want to delete?"))) return;
    try {
      await axios.delete(`${BASE_URL}/api/master/item-stages/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchItemStages();
    } catch (err) {
      showAlert("Failed to delete");
    }
  };

  const renderStagePicker = (stages, setter) => (
    <div className="machine-picker">
      <div className="picker-header">
        <span>Tick stages in order (first tick = Stage 1)</span>
        <strong>{stages.length} selected</strong>
      </div>

      <div className="machine-grid">
        {activities.map((a) => {
          const pos = stages.indexOf(a._id);
          const selected = pos !== -1;
          return (
            <label key={a._id} className={`machine-tile ${selected ? "selected" : ""}`}>
              <input type="checkbox" checked={selected} onChange={() => toggleStage(setter, a._id)} />
              <span>
                {selected && <b>{pos + 1}. </b>}
                {a.activityName}
              </span>
            </label>
          );
        })}
      </div>

      {stages.length > 0 && (
        <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          {stages.map((id, idx) => (
            <span
              key={id}
              style={{
                display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 8px",
                borderRadius: 999, background: "#e3f1f4", border: "1px solid #b9d6dd",
                fontSize: 12, fontWeight: 700, color: "#0b3a45",
              }}
            >
              S{idx + 1}: {activityNameById(id)}
              <button type="button" style={{ border: 0, background: "none", cursor: "pointer" }}
                disabled={idx === 0} onClick={() => moveStage(setter, idx, -1)}>◀</button>
              <button type="button" style={{ border: 0, background: "none", cursor: "pointer" }}
                disabled={idx === stages.length - 1} onClick={() => moveStage(setter, idx, 1)}>▶</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );

  const taxesToArray = (obj) =>
    Object.entries(obj).map(([name, rate]) => ({ name, rate: Number(rate) || 0 }));

  const toggleTaxType = (obj, name) => {
    const next = { ...obj };
    if (name in next) delete next[name];
    else next[name] = "";
    return next;
  };

  const addGst = async () => {
    const machine = machines.find((m) => m._id === newGst.machineId);
    if (!machine) return showAlert("Select a machine");
    const keys = Object.keys(newGst.taxes);
    if (keys.length === 0) return showAlert("Tick at least one tax");
    if (keys.some((k) => newGst.taxes[k] === "")) return showAlert("Enter a rate for every ticked tax");
    try {
      await axios.post(
        `${BASE_URL}/api/master/gst/machine-taxes`,
        {
          machineId: machine._id,
          machineName: machine.machineName,
          taxes: taxesToArray(newGst.taxes),
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNewGst({ machineId: "", taxes: {} });
      fetchGst();
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save GST");
    }
  };

  const saveGst = async (id) => {
    const taxes = editingData.taxes || {};
    if (Object.keys(taxes).length === 0) return showAlert("Tick at least one tax");
    if (Object.keys(taxes).some((k) => taxes[k] === "")) return showAlert("Enter a rate for every ticked tax");
    try {
      await axios.put(
        `${BASE_URL}/api/master/gst/machine-taxes/${id}`,
        { taxes: taxesToArray(taxes) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setEditingId(null);
      setEditingData({});
      fetchGst();
    } catch (err) {
      showAlert("Failed to update");
    }
  };

  const deleteGst = async (id) => {
    if (!(await askConfirm("Are you sure you want to delete?"))) return;
    try {
      await axios.delete(`${BASE_URL}/api/master/gst/machine-taxes/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchGst();
    } catch (err) {
      showAlert("Failed to delete");
    }
  };

  const renderTaxPicker = (taxes, onToggle, onRate) => (
    <div className="machine-picker">
      <div className="picker-header">
        <span>Taxes</span>
        <strong>{Object.keys(taxes).length} selected</strong>
      </div>
      <div className="machine-grid">
        {GST_TYPES.map((name) => {
          const selected = name in taxes;
          return (
            <div key={name} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label className={`machine-tile ${selected ? "selected" : ""}`}>
                <input type="checkbox" checked={selected} onChange={() => onToggle(name)} />
                <span>{name}</span>
              </label>
              {selected && (
                <input
                  className="pro-input"
                  type="text" inputMode="decimal"
                  placeholder="Rate %"
                  value={taxes[name]}
                  onChange={(e) => onRate(name, e.target.value)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
  const thStyle = {
    padding: "10px",
    border: "1px solid #8fbcc7",
    textAlign: "left",
    color: "#000000",
    background: "#a9d0d9",
  };

  const stickyThStyle = {
    ...thStyle,
    position: "sticky",
    top: 0,
    zIndex: 2,
  };

  const tdStyle = {
    padding: "10px",
    border: "1px solid #eef1f4",
  };

  const inputStyle = {
    padding: "6px 10px",
    width: "100%",
    borderRadius: "6px",
    border: "1px solid #cfd6de",
    background: "#fff",
    color: "#1f2937",
    fontWeight: 500,
  };

  const btnStyle = {
    padding: "6px 14px",
    background: "#fde3d8",
    color: "#000000",
    border: "1px solid #f5b9a1",
    borderRadius: "6px",
    fontWeight: 700,
    cursor: "pointer",
    boxShadow: "none",
  };

  // Soft green upload label (matches portal success button style)
  const uploadLabelStyle = {
    padding: "7px 16px",
    background: "#d9f2e6",
    color: "#14532d",
    border: "1px solid #a9dcc3",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 700,
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    boxShadow: "none",
  };

  // Reusable styles for Filter and Scrollbars
  const filterBoxStyle = {
    background: "#fafbfc",
    border: "1px solid #e3e7ec",
    borderRadius: "8px",
    padding: "10px 14px",
    margin: "12px 0 10px 0",
  };

  const filterTitleStyle = {
    fontSize: "12.5px",
    fontWeight: "700",
    color: "#0b3a45",
    marginBottom: "8px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  };

  const filterGridStyle = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: "8px",
  };

  const filterInputStyle = {
    padding: "6px 10px",
    borderRadius: "6px",
    border: "1px solid #cfd6de",
    background: "#fff",
    fontSize: "12.5px",
    fontWeight: 500,
    color: "#1f2937",
    width: "100%",
    boxSizing: "border-box",
  };

  const clearBtnStyle = {
    padding: "3px 10px",
    background: "#fdecec",
    border: "1px solid #f3c1c1",
    color: "#b42323",
    borderRadius: "999px",
    cursor: "pointer",
    fontSize: "11px",
    fontWeight: 700,
    display: "inline-flex",
    alignItems: "center",
    gap: "3px",
  };

  const scrollContainerStyle = {
    maxHeight: "380px",
    overflowY: "auto",
    overflowX: "hidden",
    border: "1px solid #e3e7ec",
    borderRadius: "8px",
    padding: "8px",
    marginTop: "10px",
    background: "#ffffff",
    scrollbarWidth: "thin",
    scrollbarColor: "#b5c0cb #f1f3f6",
  };

  const tableScrollContainerStyle = {
    maxHeight: "380px",
    overflowY: "auto",
    overflowX: "auto",
    border: "1px solid #e3e7ec",
    borderRadius: "8px",
    marginTop: "10px",
    background: "#fff",
    scrollbarWidth: "thin",
    scrollbarColor: "#b5c0cb #f1f3f6",
  };

  const masterSections = [
    { id: "priorities", label: "Priorities", icon: Activity },
    { id: "branch", label: "Branch Master", icon: MapPin },
    { id: "innerPacking", label: "Inner Packing", icon: Package },
    { id: "items", label: "Items", icon: Package },
    { id: "transportation", label: "Transportation", icon: Factory },
    { id: "supplier", label: "Supplier Master", icon: Factory },
    { id: "impWaste", label: "Impression Waste %", icon: Activity },
    { id: "activityValidation", label: "Activity Validation", icon: Activity },
    { id: "summaryDisplay", label: "Summary Report Display", icon: Layers },

    { id: "freightCharge", label: "Freight Charge Type", icon: Layers },
    { id: "freightType", label: "Freight Type", icon: Layers },
    { id: "machineStatus", label: "Machine Status", icon: Activity },
    { id: "machines", label: "Machines", icon: Factory },
    { id: "machineCapacity", label: "Machine Capacity", icon: Factory },
    { id: "activities", label: "Activities", icon: Activity },
    { id: "itemStages", label: "Item Stages", icon: Layers },
    { id: "locations", label: "Locations", icon: MapPin },
    { id: "materials", label: "Materials", icon: Layers },
    { id: "paperGroupMaster", label: "Paper Group & GSM", icon: Layers },
    { id: "paperSize", label: "Paper Size", icon: Layers },
    { id: "printerName", label: "Printer Master", icon: Factory },
    { id: "inspection", label: "RM-IQC Specs", icon: Layers },
    { id: "gstMaster", label: "GST Master", icon: Layers },
    { id: "indentMail", label: "Mail Settings", icon: Activity },
    { id: "indentRouting", label: "Indent Routing", icon: MapPin },
    { id: "roles", label: "Roles", icon: Activity },
    { id: "plateReasons", label: "Plate Request Reasons", icon: Layers },
    { id: "plateMaster", label: "Plate Master", icon: Layers },
    { id: "laminationMaster", label: "Lamination Master", icon: Layers },
    { id: "gradeMaster", label: "Grade Master", icon: Layers },
    { id: "spAudit", label: "Stock: Audit Trail", icon: Activity },
    { id: "cardTrackerMaster", label: "Card Tracker Master", icon: Layers },
  ];
  const filteredMasterSections = masterSections.filter(({ label, id }) =>
    `${label} ${id}`.toLowerCase().includes(masterSearch.trim().toLowerCase())
  );

  const MASTER_LISTS = {
    priorities:             { path: "priorities",           set: setPriorities },
    branch:                 { path: "branch",               set: setBranches },
    "inner-packing":        { path: "inner-packing",        set: setInnerPackings },
    items:                  { path: "items",                set: setItems },
    transportations:        { path: "transportations",      set: setTransportations },
    suppliers:              { path: "suppliers",            set: setSuppliers },
    "freight-charge-types": { path: "freight-charge-types", set: setFreightChargeTypes },
    "freight-types":        { path: "freight-types",        set: setFreightTypes },
    "machine-status":       { path: "machine-status",       set: setMachineStatuses },
    "paper-sizes":          { path: "paper-sizes",          set: setPaperSizes },
    printers:               { path: "printers",             set: setPrinters },
    machine:                { path: "machines",             set: setMachines },
    activities:             { path: "activities",           set: setActivities },
    location:               { path: "locations",            set: setLocations },
    materials:              { path: "materials",            set: setMaterials },
    "rm-iqc":               { path: "rm-iqc",               set: setInspections },
  };

  // refetch only ONE list instead of all 17
  const refreshMaster = async (key) => {
    const m = MASTER_LISTS[key];
    if (!m) return fetchMasters();
    try {
      const res = await axios.get(`${BASE_URL}/api/master/${m.path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      m.set(res.data);
    } catch (err) {
      console.error(`Refresh ${key} failed:`, err);
    }
  };

  const fetchMasters = async () => {
    const config = { headers: { Authorization: `Bearer ${token}` } };
    const [
      cust,
      item,
      mach,
      loc,
      mat,
      act,
      pri,
      trans,
      status,
      inner,
      branches,
      fcharge,
      ftype,
      paperSizesRes,
      printersRes,
      rmIqcRes,
      supplierRes,
    ] = await Promise.all([
      axios.get(`${BASE_URL}/api/master/customers`, config),
      axios.get(`${BASE_URL}/api/master/items`, config),
      axios.get(`${BASE_URL}/api/master/machines`, config),
      axios.get(`${BASE_URL}/api/master/locations`, config),
      axios.get(`${BASE_URL}/api/master/materials`, config),
      axios.get(`${BASE_URL}/api/master/activities`, config),
      axios.get(`${BASE_URL}/api/master/priorities`, config),
      axios.get(`${BASE_URL}/api/master/transportations`, config),
      axios.get(`${BASE_URL}/api/master/machine-status`, config),
      axios.get(`${BASE_URL}/api/master/inner-packing`, config),
      axios.get(`${BASE_URL}/api/master/branch`, config),
      axios.get(`${BASE_URL}/api/master/freight-charge-types`, config),
      axios.get(`${BASE_URL}/api/master/freight-types`, config),
      axios.get(`${BASE_URL}/api/master/paper-sizes`, config),
      axios.get(`${BASE_URL}/api/master/printers`, config),
      axios.get(`${BASE_URL}/api/master/rm-iqc`, config),
      axios.get(`${BASE_URL}/api/master/suppliers`, config),
    ]);

    setBranches(branches.data);
    setCustomers(cust.data);
    setItems(item.data);
    setMachines(mach.data);
    setLocations(loc.data);
    setMaterials(mat.data);
    setActivities(act.data);
    setPriorities(pri.data);
    setTransportations(trans.data);
    setMachineStatuses(status.data);
    setInnerPackings(inner.data);
    setFreightChargeTypes(fcharge.data);
    setFreightTypes(ftype.data);
    setPaperSizes(paperSizesRes.data);
    setPrinters(printersRes.data);
    setInspections(rmIqcRes.data);
    setSuppliers(supplierRes.data);
  };

  const fetchOrdersByCustomer = async (id) => {
    if (!id) return setOrders([]);
    const res = await axios.get(`${BASE_URL}/api/customer-orders?customerId=${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setOrders(res.data);
  };

  const fetchMachineCapacity = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/capacity`);
      const capacityMap = {};
      res.data.forEach((item) => {
        capacityMap[item.machineId] = item.capacityPerHour;
      });
      setMachineCapacity(capacityMap);
    } catch (err) {
      console.error("Error fetching capacity:", err);
    }
  };

  const addCustomer = async () => {
    if (!newCustomer) return;
    await axios.post(
      `${BASE_URL}/api/master/customer`,
      { name: newCustomer },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setNewCustomer("");
    fetchMasters();
  };

  const addFreightCharge = async () => {
    if (!newFreightCharge.trim()) return;
    await axios.post(
      `${BASE_URL}/api/master/freight-charge-types`,
      { name: newFreightCharge },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setNewFreightCharge("");
    refreshMaster("freight-charge-types");
  };

  const addFreightType = async () => {
    if (!newFreightType.trim()) return;
    await axios.post(
      `${BASE_URL}/api/master/freight-types`,
      { name: newFreightType },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setNewFreightType("");
    refreshMaster("freight-types");
  };

  const addBranch = async () => {
    if (!newBranch.branchCode) return;
    await axios.post(`${BASE_URL}/api/master/branch`, newBranch, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setNewBranch({ branchCode: "", dispatchAddress: "" });
    refreshMaster("branch");
  };

  const addPaperSize = async () => {
    if (!newPaperSize.trim()) return;
    await axios.post(
      `${BASE_URL}/api/master/paper-sizes`,
      {
        name: newPaperSize.trim(),
        wastage: Number(newPaperWastage) || 0,
        rate: Number(newPaperRate) || 0,
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setNewPaperSize("");
    setNewPaperWastage("");
    setNewPaperRate("");
    refreshMaster("paper-sizes");
  };

  const addPrinter = async () => {
    if (!newPrinter.printerName.trim() || !newPrinter.machineName) return;
    await axios.post(`${BASE_URL}/api/master/printers`, newPrinter, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setNewPrinter({ printerName: "", machineName: "" });
    refreshMaster("printers");
  };

  const addInnerPacking = async () => {
    if (!newInnerPacking.type) return;
    await axios.post(`${BASE_URL}/api/master/inner-packing`, newInnerPacking, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setNewInnerPacking({
      type: "",
      leavesPerInner: "",
      innerPack: "",
      outerPack: "",
      innerPerOuter: "",
    });
    refreshMaster("inner-packing");
  };

  const addSupplier = async () => {
    if (!newSupplier.trim()) return;
    const exists = suppliers.some(
      (s) => s.name.trim().toLowerCase() === newSupplier.trim().toLowerCase()
    );
    if (exists) return showAlert("Supplier already exists");
    await axios.post(
      `${BASE_URL}/api/master/suppliers`,
      { name: newSupplier.trim() },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setNewSupplier("");
    refreshMaster("suppliers");
  };

  const addTransportation = async () => {
    if (!newTransportation.trim()) return;
    await axios.post(
      `${BASE_URL}/api/master/transportations`,
      { name: newTransportation.trim() },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setNewTransportation("");
    refreshMaster("transportations");
  };

  const addItem = async () => {
    if (!newItem.itemCode) return;
    await axios.post(`${BASE_URL}/api/master/items`, newItem, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (newItemPdf) {
      const formData = new FormData();
      formData.append("pdf", newItemPdf);
      await axios.post(
        `${BASE_URL}/api/master/items/${newItem.itemCode}/pdf`,
        formData,
        { headers: { Authorization: `Bearer ${token}`, "Content-Type": "multipart/form-data" } }
      );
    }

    setNewItem({
      itemCode: "",
      customerName: "",
      description: "",
      materialType: "",
      colorFront: "",
      colorBack: "",
      wasteQty: "",
      jobSize: "",
      inkDetails: "",
      uniqueCode: "",
      paperGroup: "",
      paperSize: "",
      gsm: "",
      finish: "",
      specification: "",
    });
    setNewItemPdf(null);
    setNewItemKey((k) => k + 1);
    refreshMaster("items");
  };

  const addPriority = async () => {
    if (!newPriority.trim()) return;
    await axios.post(
      `${BASE_URL}/api/master/priorities`,
      { name: newPriority.trim() },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setNewPriority("");
    await refreshMaster("priorities");
  };

  const addMachine = async () => {
    const upsArray = parseUpsInput(newMachineUpsText);
    if (!newMachine.machineName || upsArray.length === 0) return;

    const existing = machines.find(
      (m) =>
        m.machineName.trim().toLowerCase() ===
        newMachine.machineName.trim().toLowerCase()
    );

    try {
      if (existing) {
        const mergedUps = Array.from(
          new Set([...(existing.ups || []), ...upsArray])
        );
        await axios.put(
          `${BASE_URL}/api/master/machine/${existing._id}`,
          {
            machineName: existing.machineName,
            ups: mergedUps,
            fixed: existing.fixed,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      } else {
        await axios.post(
          `${BASE_URL}/api/master/machine`,
          { machineName: newMachine.machineName, ups: upsArray, fixed: newMachine.fixed },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }
    } catch (err) {
      console.error("Error saving machine:", err);
      showAlert("Failed to save machine");
      return;
    }

    setNewMachine({ machineName: "", ups: [], fixed: false });
    setNewMachineUpsText("");
    refreshMaster("machine");
  };

  const toggleNewMachineUps = (val) => {
    setNewMachine((prev) => ({
      ...prev,
      ups: prev.ups.includes(val) ? prev.ups.filter((u) => u !== val) : [...prev.ups, val],
    }));
  };

  const toggleEditingMachineUps = (val) => {
    setEditingData((prev) => ({
      ...prev,
      ups: (prev.ups || []).includes(val)
        ? prev.ups.filter((u) => u !== val)
        : [...(prev.ups || []), val],
    }));
  };

  const toggleMachineFixed = async (machine) => {
    try {
      await axios.put(
        `${BASE_URL}/api/master/machine/${machine._id}`,
        {
          machineName: machine.machineName,
          ups: machine.ups,
          fixed: !machine.fixed,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      refreshMaster("machine");
    } catch (err) {
      console.error("Error updating fixed status:", err);
      showAlert("Failed to update Fixed status");
    }
  };

  const parseUpsInput = (str) =>
    str
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s !== "")
      .map(Number)
      .filter((n) => !isNaN(n));

  const handleActivityMachineChange = (id) => {
    setNewActivity((prev) => ({
      ...prev,
      machines: prev.machines.includes(id)
        ? prev.machines.filter((m) => m !== id)
        : [...prev.machines, id],
    }));
  };

  const addActivity = async () => {
    if (!newActivity.activityName || newActivity.machines.length === 0) return;
    await axios.post(`${BASE_URL}/api/master/activities`, newActivity, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setNewActivity({ activityName: "", machines: [] });
    await refreshMaster("activities");
  };

  const addMachineStatus = async () => {
    if (!newMachineStatus.trim()) return;
    const exists = machineStatuses.some(
      (s) => s.statusName.toLowerCase() === newMachineStatus.toLowerCase()
    );
    if (exists) {
      showAlert("Status already exists");
      return;
    }
    await axios.post(
      `${BASE_URL}/api/master/machine-status`,
      { statusName: newMachineStatus.trim() },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setNewMachineStatus("");
    await refreshMaster("machine-status");
  };

  const toggleLocationMachine = (setter, id) =>
    setter((prev) => ({
      ...prev,
      machines: (prev.machines || []).includes(id)
        ? prev.machines.filter((m) => m !== id)
        : [...(prev.machines || []), id],
    }));

  const addLocation = async () => {
    if (!newLocation.locationName || !newLocation.address) return;
    await axios.post(`${BASE_URL}/api/master/location`, newLocation, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setNewLocation({ locationName: "", address: "", machines: [] });
    refreshMaster("location");
  };

  const addMaterial = async () => {
    if (!newMaterial.code) return;
    await axios.post(`${BASE_URL}/api/master/materials`, newMaterial, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setNewMaterial({ code: "", description: "", group: "", mill: "", gsm: "", paperSize: "", length: "", width: "" });
    await refreshMaster("materials");
  };

  const updateMaster = async (url, id, data) => {
    if (
      (typeof data === "string" && !data.trim()) ||
      (typeof data === "object" && Object.keys(data).length === 0)
    ) {
      showAlert("Value cannot be empty");
      return;
    }

    const payload = typeof data === "string" ? { name: data } : data;

    const list = MASTER_LISTS[url];
    if (list) list.set((prev) => prev.map((r) => (r._id === id ? { ...r, ...payload } : r)));
    setEditingId(null);
    setEditingValue("");
    setEditingData({});

    try {
      await axios.put(`${BASE_URL}/api/master/${url}/${id}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      refreshMaster(url);
    } catch (err) {
      console.error("Update failed:", err.response?.data || err.message);
      refreshMaster(url);
      showAlert("Update failed: " + (err.response?.data?.message || err.message));
    }
  };

  const deleteMaster = async (url, id) => {
    if (!(await askConfirm("Are you sure you want to delete?"))) return;
    const list = MASTER_LISTS[url];
    if (list) list.set((prev) => prev.filter((r) => r._id !== id));
    try {
      await axios.delete(`${BASE_URL}/api/master/${url}/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (err) {
      refreshMaster(url);
      showAlert("Failed to delete: " + (err.response?.data?.message || err.message));
    }
  };

  const getMachineNameById = (id) => {
    const machine = machines.find((m) => m._id === id);
    return machine ? machine.machineName : "Unknown";
  };

  // ==================== EXPORT ITEMS TO EXCEL ====================
  const exportItemsToExcel = () => {
    // Export the filtered rows when the list is open, otherwise all items
    const source = showItemList ? filteredItems : items;
    if (!source.length) return showAlert("No items to export");

    const rows = source.map((i, idx) => ({
      "Sl No": idx + 1,
      "Item Code": i.itemCode || "",
      "Customer Name": i.customerName || "",
      "Description": i.description || "",
      "Material Type": i.materialType || "",
      "Front Colors": i.colorFront || "",
      "Back Colors": i.colorBack || "",
      "Waste Quantity": i.wasteQty ?? "",
      "Job Size": i.jobSize || "",
      "Ink Details": i.inkDetails || "",
      "Unique Code": i.uniqueCode || "",
      "Group": i.paperGroup || "",
      "Paper Size": i.paperSize || "",
      "GSM": i.gsm || "",
      "Finish": i.finish || "",
      "Specification": i.specification || "",
      "PDF Path": i.pdfPath || "",
      "Artwork Data": (i.artworkVersions || []).length
        ? JSON.stringify(
            i.artworkVersions.map((v) => ({
              version: v.version,
              fileName: v.fileName,
              filePath: v.filePath,
              note: v.note || "",
              uploadedBy: v.uploadedBy || "",
              uploadedAt: v.uploadedAt || "",
            }))
          )
        : "",
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 6 }, { wch: 20 }, { wch: 24 }, { wch: 36 }, { wch: 18 },
      { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 28 }, { wch: 14 },
      { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 36 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Items");
    XLSX.writeFile(wb, `Items_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // ==================== FILTERING LOGIC ====================
  const filteredPriorities = priorities.filter((p) =>
    (p.name || "").toLowerCase().includes(priorityFilter.toLowerCase())
  );

  const filteredBranches = branches.filter((b) => {
    const matchCode = (b.branchCode || "").toLowerCase().includes(branchFilter.branchCode.toLowerCase());
    const matchAddress = (b.dispatchAddress || "").toLowerCase().includes(branchFilter.dispatchAddress.toLowerCase());
    return matchCode && matchAddress;
  });

  const filteredInnerPackings = innerPackings.filter((i) => {
    return (
      String(i.type || "").toLowerCase().includes(innerPackingFilter.type.toLowerCase()) &&
      String(i.leavesPerInner || "").toLowerCase().includes(innerPackingFilter.leavesPerInner.toLowerCase()) &&
      String(i.innerPack || "").toLowerCase().includes(innerPackingFilter.innerPack.toLowerCase()) &&
      String(i.outerPack || "").toLowerCase().includes(innerPackingFilter.outerPack.toLowerCase()) &&
      String(i.innerPerOuter || "").toLowerCase().includes(innerPackingFilter.innerPerOuter.toLowerCase())
    );
  });

   const deferredItemFilter = useDeferredValue(itemFilter);
  const deferredSearchItemCode = useDeferredValue(searchItemCode);

  const filteredItems = useMemo(() => {
    if (activeSection !== "items" || !showItemList) return [];
    const f = deferredItemFilter;
    const codeSearch = (deferredSearchItemCode || f.itemCode || "").toLowerCase();
    const customer = f.customerName.toLowerCase();
    const desc = f.description.toLowerCase();
    const mat = f.materialType.toLowerCase();
    const front = f.colorFront.toLowerCase();
    const back = f.colorBack.toLowerCase();
    const waste = f.wasteQty.toLowerCase();
    const job = f.jobSize.toLowerCase();
    const ink = f.inkDetails.toLowerCase();

    return items.filter(
      (item) =>
        (item.itemCode || "").toLowerCase().includes(codeSearch) &&
        (item.customerName || "").toLowerCase().includes(customer) &&
        (item.description || "").toLowerCase().includes(desc) &&
        (item.materialType || "").toLowerCase().includes(mat) &&
        (item.colorFront || "").toLowerCase().includes(front) &&
        (item.colorBack || "").toLowerCase().includes(back) &&
        String(item.wasteQty || "").toLowerCase().includes(waste) &&
        (item.jobSize || "").toLowerCase().includes(job) &&
        (item.inkDetails || "").toLowerCase().includes(ink)
    );
  }, [items, activeSection, showItemList, deferredItemFilter, deferredSearchItemCode]);

  const filteredSuppliers = suppliers.filter((s) =>
    (s.name || "").toLowerCase().includes(supplierFilter.toLowerCase())
  );

  const filteredTransportations = transportations.filter((t) =>
    (t.name || "").toLowerCase().includes(transportationFilter.toLowerCase())
  );

  const filteredFreightChargeTypes = freightChargeTypes.filter((f) =>
    (f.name || "").toLowerCase().includes(freightChargeFilter.toLowerCase())
  );

  const filteredFreightTypes = freightTypes.filter((f) =>
    (f.name || "").toLowerCase().includes(freightTypeFilter.toLowerCase())
  );

  const filteredMachineStatuses = machineStatuses.filter((s) =>
    (s.statusName || "").toLowerCase().includes(machineStatusFilter.toLowerCase())
  );

  const filteredPaperSizes = paperSizes.filter((ps) =>
    (ps.name || "").toLowerCase().includes(paperSizeFilter.toLowerCase())
  );

  const filteredPrinters = printers
    .filter((p) =>
      (p.machineName || "").toLowerCase().includes(printerFilter.machineName.toLowerCase())
    )
    .map((p) => {
      if (!printerFilter.printerName.trim()) return p;
      return {
        ...p,
        printerNames: (p.printerNames || []).filter((name) =>
          name.toLowerCase().includes(printerFilter.printerName.toLowerCase())
        ),
      };
    })
    .filter((p) => !printerFilter.printerName.trim() || p.printerNames.length > 0);

  const filteredInspections = inspections
    .map((group) => {
      const matchSlNo = String(group.slNo || "").toLowerCase().includes(iqcFilter.slNo.toLowerCase());
      const matchDesc = (group.description || "").toLowerCase().includes(iqcFilter.description.toLowerCase());
      if (!matchSlNo || !matchDesc) return null;

      const matchedParams = (group.parameters || []).filter((p) => {
        const matchQP = (p.qualityParameter || "").toLowerCase().includes(iqcFilter.qualityParameter.toLowerCase());
        const matchSpec = (p.specification || "").toLowerCase().includes(iqcFilter.specification.toLowerCase());
        const matchUom = (p.uom || "").toLowerCase().includes(iqcFilter.uom.toLowerCase());
        const matchTol = (p.tolerance || "").toLowerCase().includes(iqcFilter.tolerance.toLowerCase());
        return matchQP && matchSpec && matchUom && matchTol;
      });

      if (matchedParams.length === 0) return null;
      return { ...group, parameters: matchedParams };
    })
    .filter(Boolean);

  const filteredMachines = machines.filter((m) => {
    const matchName = (m.machineName || "").toLowerCase().includes(machineFilter.machineName.toLowerCase());
    const upsStr = Array.isArray(m.ups) ? m.ups.join(", ") : String(m.ups || "");
    const matchUps = upsStr.toLowerCase().includes(machineFilter.ups.toLowerCase());
    const matchFixed =
      machineFilter.fixedStatus === "all" ||
      (machineFilter.fixedStatus === "fixed" && m.fixed) ||
      (machineFilter.fixedStatus === "flexible" && !m.fixed);
    return matchName && matchUps && matchFixed;
  });

  const filteredCapacityMachines = machines.filter((m) => {
    const matchName = (m.machineName || "").toLowerCase().includes(capacityFilter.machineName.toLowerCase());
    const capVal = String(machineCapacity[m._id] || "");
    const matchCap = !capacityFilter.capacity || capVal.includes(capacityFilter.capacity);
    return matchName && matchCap;
  });

  const filteredActivities = activities.filter((a) => {
    const matchName = (a.activityName || "").toLowerCase().includes(activityFilter.activityName.toLowerCase());
    if (!activityFilter.machineName.trim()) return matchName;
    const machNames = (a.machines || [])
      .map((m) => (m?.machineName ? m.machineName : machines.find((mach) => mach._id === (m?._id || m))?.machineName))
      .filter(Boolean)
      .join(", ");
    const matchMach = machNames.toLowerCase().includes(activityFilter.machineName.toLowerCase());
    return matchName && matchMach;
  });

  const filteredLocations = locations.filter((l) => {
    const matchName = (l.locationName || "").toLowerCase().includes(locationFilter.locationName.toLowerCase());
    const matchAddress = (l.address || "").toLowerCase().includes(locationFilter.address.toLowerCase());
    return matchName && matchAddress;
  });
  const deferredMaterialFilter = useDeferredValue(materialFilter);
  const deferredSearchMaterialCode = useDeferredValue(searchMaterialCode);

  const filteredMaterials = useMemo(() => {
    if (activeSection !== "materials" || !showMaterialList) return [];
    const f = deferredMaterialFilter;
    const codeSearch = (deferredSearchMaterialCode || f.code || "").toLowerCase();
    const desc = f.description.toLowerCase();
    const group = f.group.toLowerCase();
    const mill = f.mill.toLowerCase();
    const gsm = f.gsm.toLowerCase();
    const paper = f.paperSize.toLowerCase();
    const length = f.length.toLowerCase();
    const width = f.width.toLowerCase();

    return materials.filter(
      (m) =>
        String(m.code || "").toLowerCase().includes(codeSearch) &&
        String(m.description || "").toLowerCase().includes(desc) &&
        String(m.group || "").toLowerCase().includes(group) &&
        String(m.mill || "").toLowerCase().includes(mill) &&
        String(m.gsm || "").toLowerCase().includes(gsm) &&
        String(m.paperSize || "").toLowerCase().includes(paper) &&
        String(m.length || "").toLowerCase().includes(length) &&
        String(m.width || "").toLowerCase().includes(width)
    );
  }, [materials, activeSection, showMaterialList, deferredMaterialFilter, deferredSearchMaterialCode]);

  // ---- pagination (Items + Materials) ----
  useEffect(() => {
    setItemPage(1);
  }, [itemFilter, searchItemCode, showItemList, activeSection, itemPageSize]);
  useEffect(() => {
    setMaterialPage(1);
  }, [materialFilter, searchMaterialCode, showMaterialList, activeSection, materialPageSize]);

  const itemTotalPages = Math.max(1, Math.ceil(filteredItems.length / itemPageSize));
  const safeItemPage = Math.min(itemPage, itemTotalPages);
  const pagedItems = filteredItems.slice((safeItemPage - 1) * itemPageSize, safeItemPage * itemPageSize);

  const materialTotalPages = Math.max(1, Math.ceil(filteredMaterials.length / materialPageSize));
  const safeMaterialPage = Math.min(materialPage, materialTotalPages);
  const pagedMaterials = filteredMaterials.slice(
    (safeMaterialPage - 1) * materialPageSize,
    safeMaterialPage * materialPageSize
  );

  const renderPaperGroup = () => (
    <motion.div className="pro-card">
      <div className="pro-card-header">
        <span><Layers size={18} /> Paper Group &amp; GSM</span>
      </div>

      <div className="pro-grid">
        <input
          className="pro-input"
          placeholder="Paper Group (e.g. Maplitho)"
          value={newPaperGroup.group}
          onChange={(e) => setNewPaperGroup({ ...newPaperGroup, group: e.target.value })}
        />
        <input
          className="pro-input"
          placeholder="GSM values, comma separated (e.g. 70,80,100)"
          value={newPaperGroup.gsmText}
          onChange={(e) => setNewPaperGroup({ ...newPaperGroup, gsmText: e.target.value })}
        />
      </div>

      <button className="pro-btn primary" onClick={addPaperGroup}>
        <PlusCircle size={16} /> Add Paper Group
      </button>

      <div style={scrollContainerStyle}>
        <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
          {paperGroups.map((r) => (
            <li key={r._id} className="d-flex justify-content-between align-items-center">
              {editingId === r._id ? (
                <>
                  <div className="pro-grid">
                    <input
                      className="pro-input"
                      value={editingData.group || ""}
                      onChange={(e) => setEditingData({ ...editingData, group: e.target.value })}
                    />
                    <input
                      className="pro-input"
                      placeholder="GSM values, comma separated"
                      value={editingData.gsmText || ""}
                      onChange={(e) => setEditingData({ ...editingData, gsmText: e.target.value })}
                    />
                  </div>
                  <button className="pro-btn primary" onClick={() => savePaperGroup(r._id)}>Save</button>
                  <button className="pro-btn" onClick={() => { setEditingId(null); setEditingData({}); }}>Cancel</button>
                </>
              ) : (
                <>
                  <span>
                    <strong>{r.group}</strong> • GSM: {(r.gsms || []).join(", ") || "-"}
                  </span>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      className="pro-btn"
                      onClick={() => {
                        setEditingId(r._id);
                        setEditingData({ group: r.group, gsmText: (r.gsms || []).join(", ") });
                      }}
                    >
                      Edit
                    </button>
                    <button className="pro-btn" onClick={() => deletePaperGroup(r._id)}>Delete</button>
                  </div>
                </>
              )}
            </li>
          ))}
          {paperGroups.length === 0 && (
            <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
              No paper groups added yet
            </li>
          )}
        </ul>
      </div>
    </motion.div>
  );

  return (
    <motion.div
      className="pro-container ad-root"
      initial={{ opacity: 0, y: 25 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
    >
      <style>{AD_CSS}</style>

      {/* ===================== MESSAGE BOX ===================== */}
      {msgBox && (
        <div
          className="ad-msg-overlay"
          onMouseDown={(e) => { if (e.target === e.currentTarget) closeMsg(false); }}
        >
          <div className={`ad-msg-box ${msgBox.type}`}>
            <div className="ad-msg-ico">
              {msgBox.type === "success" ? "✓" : msgBox.type === "error" ? "✕" : msgBox.type === "confirm" ? "?" : "!"}
            </div>
            <h3>
              {msgBox.type === "success"
                ? "Success"
                : msgBox.type === "error"
                ? "Something went wrong"
                : msgBox.type === "confirm"
                ? "Are you sure?"
                : "Please check"}
            </h3>
            <p>{msgBox.message}</p>
            <div className="ad-msg-actions">
              {msgBox.kind === "confirm" ? (
                <>
                  <button type="button" className="ad-msg-btn" onClick={() => closeMsg(false)}>Cancel</button>
                  <button type="button" className="ad-msg-btn danger" onClick={() => closeMsg(true)}>Yes, Delete</button>
                </>
              ) : (
                <button type="button" className="ad-msg-btn primary" onClick={() => closeMsg(true)} autoFocus>OK</button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="pro-header">
        <div className="ad-brand">
          <div className="ad-emblem">
            <Factory size={22} />
          </div>
          <div>
            <h1>Admin Control Center</h1>
            <p>Manage master data used across the ERP</p>
          </div>
        </div>
        <label className="ad-master-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={masterSearch}
            onChange={(event) => setMasterSearch(event.target.value)}
            placeholder="Search masters..."
            aria-label="Search masters"
          />
          {masterSearch && (
            <button type="button" className="ad-master-search-clear" onClick={() => setMasterSearch("")} aria-label="Clear master search">
              <X size={16} />
            </button>
          )}
        </label>
      </div>

      <div className="admin-section-tabs">
        {filteredMasterSections.map(({ id, label, icon: Icon }, idx) => (
          <button
            key={id}
            type="button"
            className={`admin-section-tab ${activeSection === id ? "active" : ""}`}
            onClick={() => openSection(id)}
          >
            <span className={`ad-tab-ico ${TAB_TINTS[idx % TAB_TINTS.length]}`}>
              <Icon size={17} />
            </span>
            <span>{label}</span>
          </button>
        ))}
        {filteredMasterSections.length === 0 && (
          <div className="ad-master-empty">No masters found for “{masterSearch}”.</div>
        )}
      </div>

      {!activeSection && (
        <div className="ad-hint">👆 Click any card above to open its form</div>
      )}

      {/* ===================== MASTER FORM POPUP ===================== */}
      {activeSection && (() => {
        const meta = masterSections.find((x) => x.id === activeSection);
        const metaIdx = masterSections.findIndex((x) => x.id === activeSection);
        const MetaIcon = meta ? meta.icon : Layers;
        return (
      <div className="ad-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeSection(); }}>
        <div className={`ad-modal ${activeSection === "cardTrackerMaster" ? "ad-modal-wide" : ""}`}>

          {/* LEFT: brand panel */}
          <div className="ad-left">
            <div className="ad-left-top">
              <span className="ad-left-label">Admin Control Center</span>
            </div>
            <div className="ad-left-center">
              <div className="ad-left-emblem"><MetaIcon size={34} /></div>
              <h2>{meta ? meta.label : ""}</h2>
              <p>Add, edit and manage these master records</p>
            </div>
            <div className="ad-left-bottom">
              <b>{metaIdx + 1} / {masterSections.length}</b>
              <small>master forms</small>
            </div>
            <span className="ad-planet ad-planet-1"></span>
            <span className="ad-planet ad-planet-2"></span>
          </div>

          {/* RIGHT: the section form + stored records */}
          <div className="ad-right">
            <button type="button" className="ad-close" onClick={closeSection} aria-label="Close">✕</button>

      {activeSection === "cardTrackerMaster" && <CardTrackerAdminMaster />}
      {activeSection === "paperGroupMaster" && renderPaperGroup()}

      {/* 1. PRIORITIES */}
      {activeSection === "priorities" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Activity size={18} /> Priorities
            </span>
          </div>

          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Priority Name"
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addPriority}>
              <PlusCircle size={16} /> Add
            </button>
          </div>

          <div
            className="material-toggle"
            onClick={() => setShowPriorityList(!showPriorityList)}
          >
            {showPriorityList ? "Hide Priorities ▲" : "Show Priorities ▼"}
          </div>

          {showPriorityList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Priorities
                  </span>
                  {priorityFilter && (
                    <button
                      type="button"
                      onClick={() => setPriorityFilter("")}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <input
                  style={filterInputStyle}
                  placeholder="Filter by Priority Name..."
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                />
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredPriorities.map((p) => (
                    <li key={p._id} className="d-flex justify-content-between align-items-center">
                      {editingId === p._id ? (
                        <>
                          <input
                            className="pro-input"
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                          />
                          <button
                            className="pro-btn primary"
                            onClick={() => updateMaster("priorities", p._id, { name: editingValue })}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>{p.name}</span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(p._id);
                                setEditingValue(p.name);
                              }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("priorities", p._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredPriorities.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching priorities found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 2. BRANCH MASTER */}
      {activeSection === "branch" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <MapPin size={18} /> Branch Master
            </span>
          </div>

          <div className="pro-grid">
            <input
              className="pro-input"
              placeholder="Branch Code"
              value={newBranch.branchCode}
              onChange={(e) => setNewBranch({ ...newBranch, branchCode: e.target.value })}
            />
            <textarea
              className="pro-input"
              placeholder="Dispatch Address"
              value={newBranch.dispatchAddress}
              onChange={(e) => setNewBranch({ ...newBranch, dispatchAddress: e.target.value })}
            />
          </div>

          <button className="pro-btn primary" onClick={addBranch}>
            Add Branch
          </button>

          <div className="material-toggle" onClick={() => setShowBranchList(!showBranchList)}>
            {showBranchList ? "Hide Branches ▲" : "Show Branches ▼"}
          </div>

          {showBranchList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Branches
                  </span>
                  {(branchFilter.branchCode || branchFilter.dispatchAddress) && (
                    <button
                      type="button"
                      onClick={() => setBranchFilter({ branchCode: "", dispatchAddress: "" })}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Branch Code..."
                    value={branchFilter.branchCode}
                    onChange={(e) => setBranchFilter({ ...branchFilter, branchCode: e.target.value })}
                  />
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Dispatch Address..."
                    value={branchFilter.dispatchAddress}
                    onChange={(e) => setBranchFilter({ ...branchFilter, dispatchAddress: e.target.value })}
                  />
                </div>
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredBranches.map((b) => (
                    <li key={b._id} className="d-flex justify-content-between align-items-center">
                      {editingId === b._id ? (
                        <>
                          <div className="pro-grid">
                            <input
                              className="pro-input"
                              value={editingData.branchCode || ""}
                              onChange={(e) =>
                                setEditingData({ ...editingData, branchCode: e.target.value })
                              }
                            />
                            <textarea
                              className="pro-input"
                              value={editingData.dispatchAddress || ""}
                              onChange={(e) =>
                                setEditingData({ ...editingData, dispatchAddress: e.target.value })
                              }
                            />
                          </div>
                          <button
                            className="pro-btn primary"
                            onClick={() => updateMaster("branch", b._id, editingData)}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            <strong>{b.branchCode}</strong> • {b.dispatchAddress}
                          </span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(b._id);
                                setEditingData({
                                  branchCode: b.branchCode,
                                  dispatchAddress: b.dispatchAddress,
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("branch", b._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredBranches.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching branches found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 3. INNER PACKING */}
      {activeSection === "innerPacking" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Package size={18} /> Inner Packing
            </span>
          </div>

          <div className="pro-grid">
            {[
              ["type", "Type"],
              ["leavesPerInner", "Leaves Per Inner"],
              ["innerPack", "Inner Pack"],
              ["outerPack", "Outer Pack"],
              ["innerPerOuter", "Inner Per Outer"],
            ].map(([key, placeholder]) => (
              <input
                key={key}
                className="pro-input"
                placeholder={placeholder}
                value={newInnerPacking[key]}
                onChange={(e) => setNewInnerPacking({ ...newInnerPacking, [key]: e.target.value })}
              />
            ))}
          </div>

          <button className="pro-btn primary" onClick={addInnerPacking}>
            Add Inner Packing
          </button>

          <div
            className="material-toggle"
            onClick={() => setShowInnerPackingList(!showInnerPackingList)}
          >
            {showInnerPackingList ? "Hide Inner Packing ▲" : "Show Inner Packing ▼"}
          </div>

          {showInnerPackingList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Inner Packing
                  </span>
                  {Object.values(innerPackingFilter).some((v) => v) && (
                    <button
                      type="button"
                      onClick={() =>
                        setInnerPackingFilter({
                          type: "",
                          leavesPerInner: "",
                          innerPack: "",
                          outerPack: "",
                          innerPerOuter: "",
                        })
                      }
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  {[
                    ["type", "Filter Type..."],
                    ["leavesPerInner", "Filter Leaves/Inner..."],
                    ["innerPack", "Filter Inner Pack..."],
                    ["outerPack", "Filter Outer Pack..."],
                    ["innerPerOuter", "Filter Inner/Outer..."],
                  ].map(([key, placeholder]) => (
                    <input
                      key={key}
                      style={filterInputStyle}
                      placeholder={placeholder}
                      value={innerPackingFilter[key]}
                      onChange={(e) =>
                        setInnerPackingFilter({ ...innerPackingFilter, [key]: e.target.value })
                      }
                    />
                  ))}
                </div>
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredInnerPackings.map((i) => (
                    <li key={i._id} className="d-flex justify-content-between align-items-center">
                      {editingId === i._id ? (
                        <>
                          <div className="pro-grid">
                            {["type", "leavesPerInner", "innerPack", "outerPack", "innerPerOuter"].map(
                              (key) => (
                                <input
                                  key={key}
                                  className="pro-input"
                                  value={editingData[key] || ""}
                                  onChange={(e) =>
                                    setEditingData({ ...editingData, [key]: e.target.value })
                                  }
                                />
                              )
                            )}
                          </div>
                          <button
                            className="pro-btn primary"
                            onClick={() => updateMaster("inner-packing", i._id, editingData)}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            <strong>{i.type}</strong> • {i.leavesPerInner} • {i.innerPack} •{" "}
                            {i.outerPack} • {i.innerPerOuter}
                          </span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(i._id);
                                setEditingData({
                                  type: i.type,
                                  leavesPerInner: i.leavesPerInner,
                                  innerPack: i.innerPack,
                                  outerPack: i.outerPack,
                                  innerPerOuter: i.innerPerOuter,
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="pro-btn"
                              onClick={() => deleteMaster("inner-packing", i._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredInnerPackings.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching inner packing records found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 4. ITEMS */}
      {activeSection === "items" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Package size={18} /> Items
            </span>
          </div>

          <div className="pro-grid" key={newItemKey}>
            <AddableSelect
              placeholder="Unique Code"
              value={newItem.uniqueCode}
              options={uniqueCodes}
              onChange={(v) => {
                const custs = [...new Set(items.filter((i) => i.uniqueCode === v).map((i) => i.customerName).filter(Boolean))];
                setNewItem({
                  ...newItem,
                  uniqueCode: v,
                  customerName: custs.length === 1 ? custs[0] : "",
                  description: "", materialType: "", colorFront: "", colorBack: "",
                  wasteQty: "", jobSize: "", inkDetails: "",
                  paperGroup: "", paperSize: "", gsm: "", finish: "", specification: "",
                });
              }}
            />

            <input
              className="pro-input"
              placeholder="Item Code (SFG Code)"
              value={newItem.itemCode}
              onChange={(e) => setNewItem({ ...newItem, itemCode: e.target.value })}
            />

            <AddableSelect
              placeholder="Customer Name"
              value={newItem.customerName}
              options={optionsFor("customerName")}
              disabled={!newItem.uniqueCode}
              noAdd
              onChange={(v) => setNewItem({ ...newItem, customerName: v })}
            />

            {[
              ["description", "Description"],
              ["materialType", "Material Type"],
              ["colorFront", "Front Colors"],
              ["colorBack", "Back Colors"],
              ["wasteQty", "Waste Quantity"],
              ["jobSize", "Job Size"],
              ["inkDetails", "Ink Details"],
              ["paperGroup", "Group"],
              ["paperSize", "Paper Size"],
              ["gsm", "GSM"],
              ["finish", "Finish"],
              ["specification", "Specification"],
            ].map(([key, placeholder]) => (
              <AddableSelect
                key={key}
                placeholder={placeholder}
                value={newItem[key]}
                options={optionsFor(key)}
                disabled={!newItem.customerName}
                maxLength={key === "description" ? 41 : undefined}
                onChange={(v) => setNewItem({ ...newItem, [key]: v })}
              />
            ))}
          </div>

          {/* Attach PDF + Add Item + Upload Excel on one line */}
          <div style={{ margin: "12px 0", display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <label className="pro-btn" style={{ cursor: "pointer", display: "inline-block" }}>
              {newItemPdf ? `📄 ${newItemPdf.name}` : "Attach PDF (optional)"}
              <input
                type="file"
                accept=".pdf"
                style={{ display: "none" }}
                onChange={(e) => setNewItemPdf(e.target.files[0] || null)}
              />
            </label>

            <button className="pro-btn primary" onClick={addItem}>
              Add Item
            </button>

            <label style={uploadLabelStyle}>
              📥 Upload Excel
              <input
                type="file"
                accept=".xlsx,.xls"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  setUploadingItems(true);
                  setUploadResult(null);
                  const formData = new FormData();
                  formData.append("file", file);
                  try {
                    const res = await axios.post(
                      `${BASE_URL}/api/master/items/bulk-upload`,
                      formData,
                      {
                        headers: {
                          Authorization: `Bearer ${token}`,
                          "Content-Type": "multipart/form-data",
                        },
                      }
                    );
                    setUploadResult(res.data);
                    refreshMaster("items");
                  } catch (err) {
                    setUploadResult({ error: err.response?.data?.message || "Upload failed" });
                  } finally {
                    setUploadingItems(false);
                    e.target.value = "";
                  }
                }}
              />
            </label>
            <button type="button" className="pro-btn" onClick={exportItemsToExcel}>
              📤 Export Excel
            </button>

            {uploadingItems && <span style={{ fontSize: "13px", color: "#0b3a45" }}>Uploading...</span>}
          </div>

          {uploadResult && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "12px",
                marginBottom: "10px",
                background: uploadResult.error ? "#fef2f2" : "#f0fdf4",
                border: `1px solid ${uploadResult.error ? "#fca5a5" : "#86efac"}`,
                fontSize: "13px",
                color: uploadResult.error ? "#dc2626" : "#16a34a",
              }}
            >
              {uploadResult.error
                ? `❌ ${uploadResult.error}`
                : `✅ Inserted: ${uploadResult.inserted} | Updated: ${uploadResult.updated || 0} | Skipped (duplicates): ${uploadResult.skipped}${
                    uploadResult.errors?.length ? ` | Errors: ${uploadResult.errors.length}` : ""
                  }`}
            </div>
          )}

          <div className="material-toggle" onClick={() => setShowItemList(!showItemList)}>
            {showItemList ? "Hide Stored Items ▲" : "Show Stored Items ▼"}
          </div>

          {showItemList && (
            <>
              {/* Field-by-Field Filters for Items */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Items by Respective Fields
                  </span>
                  {(searchItemCode || Object.values(itemFilter).some((v) => v)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchItemCode("");
                        setItemFilter({
                          itemCode: "",
                          customerName: "",
                          description: "",
                          materialType: "",
                          colorFront: "",
                          colorBack: "",
                          wasteQty: "",
                          jobSize: "",
                          inkDetails: "",
                        });
                      }}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear Filters
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  {[
                    ["itemCode", "Item Code..."],
                    ["customerName", "Customer Name..."],
                    ["description", "Description..."],
                    ["materialType", "Material Type..."],
                    ["jobSize", "Job Size..."],
                    ["colorFront", "Front Colors..."],
                    ["colorBack", "Back Colors..."],
                    ["wasteQty", "Waste Qty..."],
                    ["inkDetails", "Ink Details..."],
                  ].map(([key, placeholder]) => (
                    <input
                      key={key}
                      style={filterInputStyle}
                      placeholder={placeholder}
                      value={key === "itemCode" ? (searchItemCode || itemFilter.itemCode) : itemFilter[key]}
                      onChange={(e) => {
                        if (key === "itemCode") {
                          setSearchItemCode(e.target.value);
                        }
                        setItemFilter({ ...itemFilter, [key]: e.target.value });
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {pagedItems.map((i) => (
                    <li key={i._id} className="d-flex justify-content-between align-items-center">
                      {editingId === i._id ? (
                        <>
                          <div className="pro-grid">
                            {[
                              "itemCode",
                              "customerName",
                              "description",
                              "materialType",
                              "colorFront",
                              "colorBack",
                              "wasteQty",
                              "jobSize",
                              "inkDetails",
                              "paperGroup",
                              "paperSize",
                              "gsm",
                              "finish",
                              "specification",
                            ].map((key) => (
                              <input
                                key={key}
                                className="pro-input"
                                placeholder={key}
                                maxLength={key === "description" ? 41 : undefined}
                                value={editingData[key] || ""}
                                onChange={(e) =>
                                  setEditingData({ ...editingData, [key]: e.target.value })
                                }
                              />
                            ))}
                          </div>
                          <button
                            className="pro-btn primary"
                            onClick={() => updateMaster("items", i._id, editingData)}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            <strong>{i.itemCode}</strong> • {i.customerName} • {i.description} •{" "}
                            {i.materialType} • {i.colorFront} • {i.colorBack} • {i.wasteQty} •{" "}
                            {i.jobSize} • {i.paperGroup || "-"} • {i.paperSize || "-"} • {i.gsm || "-"} •{" "}
                            {i.finish || "-"} • {i.specification || "-"}
                          </span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button type="button" className="pro-btn" onClick={() => setFileCheckItem(i)}>File Check</button>
                            {(i.artworkVersions?.length > 0 || i.pdfPath) && (
                              <a
                                href={`${BASE_URL}${i.artworkVersions?.length ? i.artworkVersions[i.artworkVersions.length - 1].filePath : i.pdfPath}`}
                                target="_blank"
                                rel="noreferrer"
                                className="pro-btn"
                              >
                                View PDF
                              </a>
                            )}
                            <label className="pro-btn" style={{ cursor: "pointer" }}>
                              Upload PDF
                              <input
                                type="file"
                                accept=".pdf"
                                style={{ display: "none" }}
                                onChange={async (e) => {
                                  const file = e.target.files[0];
                                  if (!file) return;
                                  const formData = new FormData();
                                  formData.append("pdf", file);
                                  await axios.post(
                                    `${BASE_URL}/api/master/items/${i.itemCode}/pdf`,
                                    formData,
                                    {
                                      headers: {
                                        Authorization: `Bearer ${token}`,
                                        "Content-Type": "multipart/form-data",
                                      },
                                    }
                                  );
                                  fetchMasters();
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(i._id);
                                setEditingData({
                                  itemCode: i.itemCode,
                                  customerName: i.customerName,
                                  description: i.description,
                                  materialType: i.materialType,
                                  colorFront: i.colorFront,
                                  colorBack: i.colorBack,
                                  wasteQty: i.wasteQty,
                                  jobSize: i.jobSize,
                                  inkDetails: i.inkDetails,
                                  paperGroup: i.paperGroup,
                                  paperSize: i.paperSize,
                                  gsm: i.gsm,
                                  finish: i.finish,
                                  specification: i.specification,
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("items", i._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredItems.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching items found
                    </li>
                  )}
                </ul>
              </div>

              <Pager
                page={safeItemPage}
                totalPages={itemTotalPages}
                total={filteredItems.length}
                pageSize={itemPageSize}
                onPage={setItemPage}
                onPageSize={setItemPageSize}
              />
              {fileCheckItem && (
                <div className="ad-msg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setFileCheckItem(null); }}>
                  <div className="ad-msg-box" style={{ width: "min(620px, 94vw)", maxWidth: 620, textAlign: "left" }}>
                    <button type="button" className="ad-close" onClick={() => setFileCheckItem(null)} aria-label="Close">×</button>
                    <h3 style={{ color: "#0b3a45" }}>File Check: {fileCheckItem.itemCode}</h3>
                    <p>Open the original upload and the specimen-marked artwork.</p>
                    {(fileCheckItem.artworkVersions || []).length ? (
                      <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                        {fileCheckItem.artworkVersions.map((version, index) => {
                          const filename = String(version.filePath || "").split("/").pop().split("?")[0];
                          const isPdf = /\.pdf$/i.test(filename || version.fileName || "");
                          const specimenUrl = `${BASE_URL}${version.filePath}`;
                          const originalUrl = isPdf
                            ? `${BASE_URL}/api/master/items/artwork-originals/${encodeURIComponent(filename)}`
                            : specimenUrl;
                          return (
                            <li key={`${version.version || index}-${version.filePath}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                              <span><strong>Version {version.version || index + 1}</strong> · {version.fileName || filename || "Artwork"}</span>
                              <span style={{ display: "flex", gap: 8 }}>
                                <a className="pro-btn" href={originalUrl} target="_blank" rel="noreferrer">Original upload</a>
                                {isPdf && <a className="pro-btn" href={specimenUrl} target="_blank" rel="noreferrer">Specimen copy</a>}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : fileCheckItem.pdfPath ? (
                      <a className="pro-btn" href={`${BASE_URL}${fileCheckItem.pdfPath}`} target="_blank" rel="noreferrer">Open uploaded PDF</a>
                    ) : <p>No artwork files are available for this product code.</p>}
                  </div>
                </div>
              )}
            </>
          )}
        </motion.div>
      )}

      {/* 5. TRANSPORTATION */}
      {activeSection === "transportation" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Factory size={18} /> Transportation
            </span>
          </div>

          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Transportation Name"
              value={newTransportation}
              onChange={(e) => setNewTransportation(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addTransportation}>
              <PlusCircle size={16} /> Add
            </button>
          </div>

          <div
            className="material-toggle"
            onClick={() => setShowTransportationList(!showTransportationList)}
          >
            {showTransportationList
              ? "Hide Stored Transportations ▲"
              : "Show Stored Transportations ▼"}
          </div>

          {showTransportationList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Transportation
                  </span>
                  {transportationFilter && (
                    <button
                      type="button"
                      onClick={() => setTransportationFilter("")}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <input
                  style={filterInputStyle}
                  placeholder="Filter by Transportation Name..."
                  value={transportationFilter}
                  onChange={(e) => setTransportationFilter(e.target.value)}
                />
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredTransportations.map((t) => (
                    <li key={t._id} className="d-flex justify-content-between align-items-center">
                      {editingId === t._id ? (
                        <>
                          <input
                            className="pro-input"
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                          />
                          <button
                            className="pro-btn primary"
                            onClick={() =>
                              updateMaster("transportations", t._id, { name: editingValue })
                            }
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>{t.name}</span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(t._id);
                                setEditingValue(t.name);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="pro-btn"
                              onClick={() => deleteMaster("transportations", t._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredTransportations.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching transportation records found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* IMPRESSION WASTE % */}
      {activeSection === "impWaste" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Activity size={18} /> Impression Waste %</span>
          </div>

          <div className="activity-name-field" style={{ marginBottom: "10px" }}>
            <label>Allowed waste % over Planner Impression</label>
            <input
              className="pro-input"
              type="text" inputMode="decimal"
              min="0"
              step="any"
              placeholder="e.g. 5"
              value={impWaste}
              onChange={(e) => setImpWaste(e.target.value)}
            />
          </div>

          <button className="pro-btn primary" onClick={saveImpWaste}>
            Save
          </button>

          <p style={{ marginTop: 12, fontSize: 13, color: "#5b6676", fontWeight: 600 }}>
            Production Entry allows total Production Impression up to Planner Impression + this %. Total Qty activities use their own waste % in Activity Validation.
          </p>
        </motion.div>
      )}

      {/* ACTIVITY VALIDATION (Impression / Total Qty) */}
      {activeSection === "activityValidation" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Activity size={18} /> Activity Validation</span>
          </div>

          <p style={{ marginBottom: 10, fontSize: 13, color: "#5b6676", fontWeight: 600 }}>
            Choose how Production Entry validates each activity. <b>Impression</b> = Planner Impression + waste %
            (current behaviour). <b>Total Qty</b> = Planner Total Qty of the work order + the Total Qty Waste % set below.
          </p>

          <div style={tableScrollContainerStyle}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={stickyThStyle}>Sl No</th>
                  <th style={stickyThStyle}>Activity</th>
                  <th style={stickyThStyle}>Validate Based On</th>
                </tr>
              </thead>
              <tbody>
                {activities.map((a, idx) => (
                  <tr key={a._id}>
                    <td style={tdStyle}>{idx + 1}</td>
                    <td style={{ ...tdStyle, fontWeight: 800 }}>{a.activityName}</td>
                    <td style={tdStyle}>
                      <select
                        className="pro-input"
                        value={qtyValidationActs.includes(String(a._id)) ? "qty" : "imp"}
                        onChange={(e) =>
                          setQtyValidationActs((prev) =>
                            e.target.value === "qty"
                              ? [...new Set([...prev, String(a._id)])]
                              : prev.filter((id) => id !== String(a._id))
                          )
                        }
                      >
                        <option value="imp">Impression (Planner Impression)</option>
                        <option value="qty">Total Qty (Planner Total Qty)</option>
                      </select>
                    </td>
                  </tr>
                ))}
                {activities.length === 0 && (
                  <tr>
                    <td colSpan={3} style={{ padding: 14, textAlign: "center", color: "#5b6676" }}>
                      No activities found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 12 }}>
            <div className="activity-name-field" style={{ marginBottom: 10 }}>
              <label>Total Qty Waste % (allowed over Planner Total Qty)</label>
              <input
                className="pro-input"
                type="text" inputMode="decimal"
                min="0"
                step="any"
                placeholder="e.g. 3"
                value={qtyWaste}
                onChange={(e) => setQtyWaste(e.target.value)}
              />
            </div>
            <button className="pro-btn primary" onClick={saveActivityValidation}>
              Save
            </button>
          </div>
        </motion.div>
      )}


      {activeSection === "summaryDisplay" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Layers size={18} /> Summary Report Display</span>
          </div>

          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <button
              type="button"
              className={`pro-btn ${summaryTab === "floor" ? "primary" : ""}`}
              onClick={() => setSummaryTab("floor")}
            >
              Production Summary
            </button>
            <button
              type="button"
              className={`pro-btn ${summaryTab === "perso" ? "primary" : ""}`}
              onClick={() => setSummaryTab("perso")}
            >
              Perso Summary
            </button>
          </div>

          {summaryTab === "floor" && (
            <>
              <p style={{ marginBottom: 10, fontSize: 13, color: "#5b6676", fontWeight: 600 }}>
                Tick the machines that should appear under each activity in the Production Summary Report
                (and its Excel export). Unticked machines are hidden. New activities and machines show by default.
              </p>

              <div style={scrollContainerStyle}>
                {activities
                  .filter(
                    (a) =>
                      !String(a.activityName || "")
                        .toLowerCase()
                        .replace(/[^a-z0-9]/g, "")
                        .includes("persoprinting")
                  )
                  .map((a) => {
                  const ids = activityMachineIds(a);
                  const shown = ids.filter((mId) => !summaryHidden.includes(`${a._id}__${mId}`)).length;
                  return (
                    <div key={a._id} className="machine-picker" style={{ marginBottom: 10 }}>
                      <div className="picker-header">
                        <span><b>{a.activityName}</b></span>
                        <strong>{shown} / {ids.length} shown</strong>
                      </div>
                      <div style={{ display: "flex", gap: 8, margin: "6px 0" }}>
                        <button type="button" className="pro-btn" onClick={() => setActivitySummary(a, true)}>
                          Show all
                        </button>
                        <button type="button" className="pro-btn" onClick={() => setActivitySummary(a, false)}>
                          Hide all
                        </button>
                      </div>
                      <div className="machine-grid">
                        {ids.map((mId) => {
                          const m = machines.find((x) => String(x._id) === mId);
                          if (!m) return null;
                          const visible = !summaryHidden.includes(`${a._id}__${mId}`);
                          return (
                            <label key={mId} className={`machine-tile ${visible ? "selected" : ""}`}>
                              <input
                                type="checkbox"
                                checked={visible}
                                onChange={() => toggleSummaryPair(a._id, mId)}
                              />
                              <span>{m.machineName}</span>
                            </label>
                          );
                        })}
                        {ids.length === 0 && <span style={{ color: "#5b6676" }}>No machines in this activity</span>}
                      </div>
                    </div>
                  );
                })}
                {activities.length === 0 && (
                  <div style={{ padding: 14, textAlign: "center", color: "#5b6676" }}>No activities found</div>
                )}
              </div>

              <div style={{ marginTop: 12 }}>
                <button className="pro-btn primary" onClick={saveSummaryDisplay}>Save</button>
              </div>
            </>
          )}

          {summaryTab === "perso" && (
            <>
              <p style={{ marginBottom: 10, fontSize: 13, color: "#5b6676", fontWeight: 600 }}>
                Tick the printers that should appear under each machine in the Perso Production Summary Report
                (and its Excel export). Unticked printers are hidden. New printers show by default.
              </p>

              <div style={scrollContainerStyle}>
                {persoMachineList.map((p) => {
                  const names = p.printerNames || [];
                  const shown = names.filter((n) => !persoHidden.includes(`${p.machineName}__${n}`)).length;
                  return (
                    <div key={p._id} className="machine-picker" style={{ marginBottom: 10 }}>
                      <div className="picker-header">
                        <span><b>{p.machineName}</b></span>
                        <strong>{shown} / {names.length} shown</strong>
                      </div>
                      <div style={{ display: "flex", gap: 8, margin: "6px 0" }}>
                        <button type="button" className="pro-btn" onClick={() => setMachinePerso(p, true)}>
                          Show all
                        </button>
                        <button type="button" className="pro-btn" onClick={() => setMachinePerso(p, false)}>
                          Hide all
                        </button>
                      </div>
                      <div className="machine-grid">
                        {names.map((n) => {
                          const visible = !persoHidden.includes(`${p.machineName}__${n}`);
                          return (
                            <label key={n} className={`machine-tile ${visible ? "selected" : ""}`}>
                              <input
                                type="checkbox"
                                checked={visible}
                                onChange={() => togglePersoPair(p.machineName, n)}
                              />
                              <span>{n === "-" ? "No printer" : n}</span>
                            </label>
                          );
                        })}
                        {names.length === 0 && <span style={{ color: "#5b6676" }}>No printers for this machine</span>}
                      </div>
                    </div>
                  );
                })}
                {persoMachineList.length === 0 && (
                  <div style={{ padding: 14, textAlign: "center", color: "#5b6676" }}>No machines found</div>
                )}
              </div>

              <div style={{ marginTop: 12 }}>
                <button className="pro-btn primary" onClick={savePersoDisplay}>Save</button>
              </div>
            </>
          )}
        </motion.div>
      )}

      {activeSection === "spAudit" && <SapAuditPanel token={token} showAlert={showAlert} />}

      {/* PLATE REQUEST REASONS */}
      {activeSection === "plateReasons" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Layers size={18} /> Plate Request Reasons</span>
          </div>

          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Reason"
              value={newPlateReason}
              onChange={(e) => setNewPlateReason(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addPlateReason}>
              <PlusCircle size={16} /> Add
            </button>
          </div>

          <div style={scrollContainerStyle}>
            <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
              {plateReasons.map((r) => (
                <li key={r._id} className="d-flex justify-content-between align-items-center">
                  {editingId === r._id ? (
                    <>
                      <input
                        className="pro-input"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                      />
                      <button className="pro-btn primary" onClick={() => savePlateReason(r._id)}>
                        Save
                      </button>
                      <button
                        className="pro-btn"
                        onClick={() => { setEditingId(null); setEditingValue(""); }}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <span>{r.name}</span>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          className="pro-btn"
                          onClick={() => { setEditingId(r._id); setEditingValue(r.name); }}
                        >
                          Edit
                        </button>
                        <button className="pro-btn" onClick={() => deletePlateReason(r._id)}>
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
              {plateReasons.length === 0 && (
                <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                  No reasons added yet
                </li>
              )}
            </ul>
          </div>
        </motion.div>
      )}

      {/* PLATE MASTER */}
      {activeSection === "plateMaster" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Layers size={18} /> Plate Master</span>
          </div>

          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Plate (e.g. A3 CTP Plate)"
              value={newPlateMaster}
              onChange={(e) => setNewPlateMaster(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addPlateMaster}>
              <PlusCircle size={16} /> Add
            </button>
          </div>

          <div style={scrollContainerStyle}>
            <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
              {plateMasters.map((p) => (
                <li key={p._id} className="d-flex justify-content-between align-items-center">
                  {editingId === p._id ? (
                    <>
                      <input
                        className="pro-input"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                      />
                      <button className="pro-btn primary" onClick={() => savePlateMaster(p._id)}>
                        Save
                      </button>
                      <button
                        className="pro-btn"
                        onClick={() => { setEditingId(null); setEditingValue(""); }}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <span>{p.name}</span>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          className="pro-btn"
                          onClick={() => { setEditingId(p._id); setEditingValue(p.name); }}
                        >
                          Edit
                        </button>
                        <button className="pro-btn" onClick={() => deletePlateMaster(p._id)}>
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
              {plateMasters.length === 0 && (
                <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                  No plates added yet
                </li>
              )}
            </ul>
          </div>
        </motion.div>
      )}

      {/* LAMINATION MASTER */}
      {activeSection === "laminationMaster" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Layers size={18} /> Lamination Master</span>
          </div>
          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Lamination (e.g. Gloss, Matt)"
              value={newLamination}
              onChange={(e) => setNewLamination(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addLamination}>
              <PlusCircle size={16} /> Add
            </button>
          </div>
          <div style={scrollContainerStyle}>
            <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
              {laminations.map((item) => (
                <li key={item._id} className="d-flex justify-content-between align-items-center">
                  {editingId === item._id ? (
                    <>
                      <input className="pro-input" value={editingValue} onChange={(e) => setEditingValue(e.target.value)} />
                      <button className="pro-btn primary" onClick={() => saveLamination(item._id)}>Save</button>
                      <button className="pro-btn" onClick={() => { setEditingId(null); setEditingValue(""); }}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <span>{item.name}</span>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button className="pro-btn" onClick={() => { setEditingId(item._id); setEditingValue(item.name); }}>Edit</button>
                        <button className="pro-btn" onClick={() => deleteLamination(item._id)}>Delete</button>
                      </div>
                    </>
                  )}
                </li>
              ))}
              {laminations.length === 0 && (
                <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>No laminations added yet</li>
              )}
            </ul>
          </div>
        </motion.div>
      )}

      {activeSection === "gradeMaster" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Layers size={18} /> Grade Master</span>
          </div>
          <div className="pro-form-row">
            <input className="pro-input" placeholder="Grade (e.g. 300 GSM Art Card)" value={newGrade} onChange={(e) => setNewGrade(e.target.value)} />
            <button className="pro-btn primary" onClick={addGrade}><PlusCircle size={16} /> Add</button>
          </div>
          <div style={scrollContainerStyle}>
            <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
              {grades.map((item) => (
                <li key={item._id} className="d-flex justify-content-between align-items-center">
                  {editingId === item._id ? (
                    <>
                      <input className="pro-input" value={editingValue} onChange={(e) => setEditingValue(e.target.value)} />
                      <button className="pro-btn primary" onClick={() => saveGrade(item._id)}>Save</button>
                      <button className="pro-btn" onClick={() => { setEditingId(null); setEditingValue(""); }}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <span>{item.name}</span>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button className="pro-btn" onClick={() => { setEditingId(item._id); setEditingValue(item.name); }}>Edit</button>
                        <button className="pro-btn" onClick={() => deleteGrade(item._id)}>Delete</button>
                      </div>
                    </>
                  )}
                </li>
              ))}
              {grades.length === 0 && <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>No grades added yet</li>}
            </ul>
          </div>
        </motion.div>
      )}

      {/* SUPPLIER MASTER */}
      {activeSection === "supplier" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Factory size={18} /> Supplier Master</span>
          </div>

          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Supplier Name"
              value={newSupplier}
              onChange={(e) => setNewSupplier(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addSupplier}>
              <PlusCircle size={16} /> Add
            </button>
          </div>

          <div className="material-toggle" onClick={() => setShowSupplierList(!showSupplierList)}>
            {showSupplierList ? "Hide Suppliers ▲" : "Show Suppliers ▼"}
          </div>

          {showSupplierList && (
            <>
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Suppliers
                  </span>
                  {supplierFilter && (
                    <button type="button" onClick={() => setSupplierFilter("")} style={clearBtnStyle}>
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <input
                  style={filterInputStyle}
                  placeholder="Filter by Supplier Name..."
                  value={supplierFilter}
                  onChange={(e) => setSupplierFilter(e.target.value)}
                />
              </div>

              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredSuppliers.map((s) => (
                    <li key={s._id} className="d-flex justify-content-between align-items-center">
                      {editingId === s._id ? (
                        <>
                          <input
                            className="pro-input"
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                          />
                          <button
                            className="pro-btn primary"
                            onClick={() => updateMaster("suppliers", s._id, { name: editingValue })}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>{s.name}</span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => { setEditingId(s._id); setEditingValue(s.name); }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("suppliers", s._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredSuppliers.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching suppliers found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 6. FREIGHT CHARGE TYPE */}
      {activeSection === "freightCharge" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Layers size={18} /> Freight Charge Type
            </span>
          </div>

          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Freight Charge Type"
              value={newFreightCharge}
              onChange={(e) => setNewFreightCharge(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addFreightCharge}>
              Add
            </button>
          </div>

          <div
            className="material-toggle"
            onClick={() => setShowFreightChargeList(!showFreightChargeList)}
          >
            {showFreightChargeList ? "Hide ▲" : "Show ▼"}
          </div>

          {showFreightChargeList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Freight Charge Types
                  </span>
                  {freightChargeFilter && (
                    <button
                      type="button"
                      onClick={() => setFreightChargeFilter("")}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <input
                  style={filterInputStyle}
                  placeholder="Filter by Freight Charge Type..."
                  value={freightChargeFilter}
                  onChange={(e) => setFreightChargeFilter(e.target.value)}
                />
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredFreightChargeTypes.map((f) => (
                    <li key={f._id} className="d-flex justify-content-between align-items-center">
                      {editingId === f._id ? (
                        <>
                          <input
                            className="pro-input"
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                          />
                          <button
                            className="pro-btn primary"
                            onClick={() =>
                              updateMaster("freight-charge-types", f._id, { name: editingValue })
                            }
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>{f.name}</span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(f._id);
                                setEditingValue(f.name);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="pro-btn"
                              onClick={() => deleteMaster("freight-charge-types", f._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredFreightChargeTypes.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching freight charge types found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 7. FREIGHT TYPE */}
      {activeSection === "freightType" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Layers size={18} /> Freight Type
            </span>
          </div>

          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Freight Type"
              value={newFreightType}
              onChange={(e) => setNewFreightType(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addFreightType}>
              Add
            </button>
          </div>

          <div
            className="material-toggle"
            onClick={() => setShowFreightTypeList(!showFreightTypeList)}
          >
            {showFreightTypeList ? "Hide ▲" : "Show ▼"}
          </div>

          {showFreightTypeList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Freight Types
                  </span>
                  {freightTypeFilter && (
                    <button
                      type="button"
                      onClick={() => setFreightTypeFilter("")}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <input
                  style={filterInputStyle}
                  placeholder="Filter by Freight Type..."
                  value={freightTypeFilter}
                  onChange={(e) => setFreightTypeFilter(e.target.value)}
                />
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredFreightTypes.map((f) => (
                    <li key={f._id} className="d-flex justify-content-between align-items-center">
                      {editingId === f._id ? (
                        <>
                          <input
                            className="pro-input"
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                          />
                          <button
                            className="pro-btn primary"
                            onClick={() =>
                              updateMaster("freight-types", f._id, { name: editingValue })
                            }
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>{f.name}</span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(f._id);
                                setEditingValue(f.name);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="pro-btn"
                              onClick={() => deleteMaster("freight-types", f._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredFreightTypes.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching freight types found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 8. MACHINE STATUS */}
      {activeSection === "machineStatus" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Activity size={18} /> Machine Status
            </span>
          </div>

          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Machine Status"
              value={newMachineStatus}
              onChange={(e) => setNewMachineStatus(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addMachineStatus}>
              <PlusCircle size={16} /> Add
            </button>
          </div>

          <div
            className="material-toggle"
            onClick={() => setShowMachineStatusList(!showMachineStatusList)}
          >
            {showMachineStatusList ? "Hide Machine Status ▲" : "Show Machine Status ▼"}
          </div>

          {showMachineStatusList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Machine Statuses
                  </span>
                  {machineStatusFilter && (
                    <button
                      type="button"
                      onClick={() => setMachineStatusFilter("")}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <input
                  style={filterInputStyle}
                  placeholder="Filter by Status Name..."
                  value={machineStatusFilter}
                  onChange={(e) => setMachineStatusFilter(e.target.value)}
                />
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredMachineStatuses.map((s) => (
                    <li key={s._id} className="d-flex justify-content-between align-items-center">
                      {editingId === s._id ? (
                        <>
                          <input
                            className="pro-input"
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                          />
                          <button
                            className="pro-btn primary"
                            onClick={() =>
                              updateMaster("machine-status", s._id, { statusName: editingValue })
                            }
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>{s.statusName}</span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(s._id);
                                setEditingValue(s.statusName);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="pro-btn"
                              onClick={() => deleteMaster("machine-status", s._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredMachineStatuses.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching machine statuses found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 9. PAPER SIZE */}
      {activeSection === "paperSize" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Layers size={18} /> Paper Size
            </span>
          </div>
          <div className="pro-form-row">
            <input
              className="pro-input"
              placeholder="Paper Size (e.g. A4, A3)"
              value={newPaperSize}
              onChange={(e) => setNewPaperSize(e.target.value)}
            />
            <input
              className="pro-input"
              type="text" inputMode="decimal"
              placeholder="Wastage"
              value={newPaperWastage}
              onChange={(e) => setNewPaperWastage(e.target.value)}
            />
            <input
              className="pro-input"
              type="text" inputMode="decimal"
              placeholder="Rate"
              value={newPaperRate}
              onChange={(e) => setNewPaperRate(e.target.value)}
            />
            <button className="pro-btn primary" onClick={addPaperSize}>
              <PlusCircle size={16} /> Add
            </button>
          </div>
          <div className="material-toggle" onClick={() => setShowPaperSizeList(!showPaperSizeList)}>
            {showPaperSizeList ? "Hide Paper Sizes ▲" : "Show Paper Sizes ▼"}
          </div>

          {showPaperSizeList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Paper Sizes
                  </span>
                  {paperSizeFilter && (
                    <button
                      type="button"
                      onClick={() => setPaperSizeFilter("")}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <input
                  style={filterInputStyle}
                  placeholder="Filter by Paper Size (e.g. A4, A3)..."
                  value={paperSizeFilter}
                  onChange={(e) => setPaperSizeFilter(e.target.value)}
                />
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredPaperSizes.map((ps) => (
                    <li key={ps._id} className="d-flex justify-content-between align-items-center">
                      {editingId === ps._id ? (
                        <>
                          <input
                            className="pro-input"
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                          />
                          <input
                            className="pro-input"
                            type="text" inputMode="decimal"
                            placeholder="Wastage"
                            value={editingData.wastage ?? ""}
                            onChange={(e) => setEditingData({ ...editingData, wastage: e.target.value })}
                          />
                          <input
                            className="pro-input"
                            type="text" inputMode="decimal"
                            placeholder="Rate"
                            value={editingData.rate ?? ""}
                            onChange={(e) => setEditingData({ ...editingData, rate: e.target.value })}
                          />
                          <button
                            className="pro-btn primary"
                            onClick={() =>
                              updateMaster("paper-sizes", ps._id, {
                                name: editingValue,
                                wastage: Number(editingData.wastage) || 0,
                                rate: Number(editingData.rate) || 0,
                              })
                            }
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            <strong>{ps.name}</strong> • Wastage: {ps.wastage ?? 0} • Rate: {ps.rate ?? 0}
                          </span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(ps._id);
                                setEditingValue(ps.name);
                                setEditingData({ wastage: ps.wastage ?? 0, rate: ps.rate ?? 0 });
                              }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("paper-sizes", ps._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredPaperSizes.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching paper sizes found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 10. PRINTER MASTER */}
      {activeSection === "printerName" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Factory size={18} /> Printer Master
            </span>
          </div>

          <div className="pro-grid">
            <select
              className="pro-input"
              value={newPrinter.machineName}
              onChange={(e) => setNewPrinter({ ...newPrinter, machineName: e.target.value })}
            >
              <option value="">Select Machine</option>
              {machines.map((m) => (
                <option key={m._id} value={m.machineName}>
                  {m.machineName}
                </option>
              ))}
            </select>
            <input
              className="pro-input"
              placeholder="Printer Name"
              value={newPrinter.printerName}
              onChange={(e) => setNewPrinter({ ...newPrinter, printerName: e.target.value })}
            />
            <button className="pro-btn primary" onClick={addPrinter}>
              <PlusCircle size={16} /> Add Printer
            </button>
          </div>

          <div className="material-toggle" onClick={() => setShowPrinterList(!showPrinterList)}>
            {showPrinterList ? "Hide Printers ▲" : "Show Printers ▼"}
          </div>

          {showPrinterList && (
            <>
              {/* Field Filter */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Printers
                  </span>
                  {(printerFilter.machineName || printerFilter.printerName) && (
                    <button
                      type="button"
                      onClick={() => setPrinterFilter({ machineName: "", printerName: "" })}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Machine Name..."
                    value={printerFilter.machineName}
                    onChange={(e) => setPrinterFilter({ ...printerFilter, machineName: e.target.value })}
                  />
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Printer Name..."
                    value={printerFilter.printerName}
                    onChange={(e) => setPrinterFilter({ ...printerFilter, printerName: e.target.value })}
                  />
                </div>
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredPrinters.map((p) => (
                    <li key={p._id}>
                      <div style={{ fontWeight: 800, color: "#0b3a45", marginBottom: "8px" }}>
                        {p.machineName}
                      </div>
                      <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                        {p.printerNames.map((name, idx) => (
                          <li
                            key={idx}
                            className="d-flex justify-content-between align-items-center"
                            style={{ marginBottom: "6px" }}
                          >
                            {editingId === `${p._id}_${idx}` ? (
                              <>
                                <input
                                  className="pro-input"
                                  value={editingValue}
                                  onChange={(e) => setEditingValue(e.target.value)}
                                />
                                <div style={{ display: "flex", gap: "8px", marginLeft: "8px" }}>
                                  <button
                                    className="pro-btn primary"
                                    onClick={async () => {
                                      await axios.post(
                                        `${BASE_URL}/api/master/printers/rename`,
                                        { machineName: p.machineName, oldName: name, newName: editingValue },
                                        { headers: { Authorization: `Bearer ${token}` } }
                                      );
                                      setEditingId(null);
                                      setEditingValue("");
                                    
                                      refreshMaster("printers");
                                    }}
                                  >
                                    Save
                                  </button>
                                  <button
                                    className="pro-btn"
                                    onClick={() => {
                                      setEditingId(null);
                                      setEditingValue("");
                                    }}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </>
                            ) : (
                              <>
                                <span>{name}</span>
                                <div style={{ display: "flex", gap: "8px" }}>
                                  <button
                                    className="pro-btn"
                                    onClick={() => {
                                      setEditingId(`${p._id}_${idx}`);
                                      setEditingValue(name);
                                    }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    className="pro-btn"
                                    onClick={async () => {
                                      if (!(await askConfirm(`Delete "${name}" from ${p.machineName}?`)))
                                        return;
                                      await axios.post(
                                        `${BASE_URL}/api/master/printers/remove`,
                                        { machineName: p.machineName, printerName: name },
                                        { headers: { Authorization: `Bearer ${token}` } }
                                      );
                                      refreshMaster("printers");
                                    }}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </>
                            )}
                          </li>
                        ))}
                        {p.printerNames.length === 0 && (
                          <li style={{ color: "#8a94a3", fontSize: "0.85rem" }}>No matching printers</li>
                        )}
                      </ul>
                    </li>
                  ))}
                  {filteredPrinters.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching printers found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 11. RM-IQC TESTING SPECIFICATIONS */}
      {activeSection === "inspection" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Layers size={18} /> RM-IQC Testing Specifications
            </span>
          </div>

          <div style={{ margin: "12px 0", display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <label style={uploadLabelStyle}>
              📥 Upload Excel
              <input
                type="file"
                accept=".xlsx,.xls"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  setUploadingInspections(true);
                  setInspectionUploadResult(null);
                  const formData = new FormData();
                  formData.append("file", file);
                  try {
                    const res = await axios.post(
                      `${BASE_URL}/api/master/rm-iqc/bulk-upload`,
                      formData,
                      {
                        headers: {
                          Authorization: `Bearer ${token}`,
                          "Content-Type": "multipart/form-data",
                        },
                      }
                    );
                    setInspectionUploadResult(res.data);
                    refreshMaster("rm-iqc");
                  } catch (err) {
                    setInspectionUploadResult({ error: err.response?.data?.message || "Upload failed" });
                  } finally {
                    setUploadingInspections(false);
                    e.target.value = "";
                  }
                }}
              />
            </label>
            {uploadingInspections && <span style={{ fontSize: "13px", color: "#0b3a45" }}>Uploading...</span>}
          </div>

          {inspectionUploadResult && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "12px",
                marginBottom: "10px",
                background: inspectionUploadResult.error ? "#fef2f2" : "#f0fdf4",
                border: `1px solid ${inspectionUploadResult.error ? "#fca5a5" : "#86efac"}`,
                fontSize: "13px",
                color: inspectionUploadResult.error ? "#dc2626" : "#16a34a",
              }}
            >
              {inspectionUploadResult.error
                ? `❌ ${inspectionUploadResult.error}`
                : `✅ Inserted: ${inspectionUploadResult.inserted} | Skipped (duplicates): ${
                    inspectionUploadResult.skipped
                  }${inspectionUploadResult.errors?.length ? ` | Errors: ${inspectionUploadResult.errors.length}` : ""}`}
            </div>
          )}

          <div className="material-toggle" onClick={() => setShowInspectionList(!showInspectionList)}>
            {showInspectionList ? "Hide Specs ▲" : "Show Specs ▼"}
          </div>

          {showInspectionList && (
            <>
              {/* Field-by-Field Filters for RM-IQC */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter RM-IQC Specifications
                  </span>
                  {Object.values(iqcFilter).some((v) => v) && (
                    <button
                      type="button"
                      onClick={() =>
                        setIqcFilter({
                          slNo: "",
                          description: "",
                          qualityParameter: "",
                          specification: "",
                          uom: "",
                          tolerance: "",
                        })
                      }
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  {[
                    ["slNo", "Filter Sl. No..."],
                    ["description", "Filter Description..."],
                    ["qualityParameter", "Filter Quality Param..."],
                    ["specification", "Filter Specification..."],
                    ["uom", "Filter UOM..."],
                    ["tolerance", "Filter Tolerance..."],
                  ].map(([key, placeholder]) => (
                    <input
                      key={key}
                      style={filterInputStyle}
                      placeholder={placeholder}
                      value={iqcFilter[key]}
                      onChange={(e) => setIqcFilter({ ...iqcFilter, [key]: e.target.value })}
                    />
                  ))}
                </div>
              </div>

              {/* Scrollable Table Records with Sticky Header */}
              <div style={tableScrollContainerStyle}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={stickyThStyle}>Sl. No</th>
                      <th style={stickyThStyle}>Description</th>
                      <th style={stickyThStyle}>Quality Parameter</th>
                      <th style={stickyThStyle}>Specification</th>
                      <th style={stickyThStyle}>UOM</th>
                      <th style={stickyThStyle}>Tol.</th>
                      <th style={stickyThStyle}>Action</th>
                    </tr>
                  </thead>
                  {filteredInspections.map((group) => (
                    <tbody key={group._id}>
                      {group.parameters.map((p, idx) => (
                        <tr key={idx}>
                          {idx === 0 && (
                            <>
                              <td style={tdStyle} rowSpan={group.parameters.length}>
                                {group.slNo}
                              </td>
                              <td style={tdStyle} rowSpan={group.parameters.length}>
                                {group.description}
                              </td>
                            </>
                          )}
                          <td style={tdStyle}>{p.qualityParameter}</td>
                          <td style={tdStyle}>{p.specification}</td>
                          <td style={tdStyle}>{p.uom}</td>
                          <td style={tdStyle}>{p.tolerance}</td>
                          {idx === 0 && (
                            <td style={tdStyle} rowSpan={group.parameters.length}>
                              <button className="pro-btn" onClick={() => deleteMaster("rm-iqc", group._id)}>
                                Delete
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  ))}
                  {filteredInspections.length === 0 && (
                    <tbody>
                      <tr>
                        <td colSpan={7} style={{ padding: "14px", textAlign: "center", color: "#5b6676" }}>
                          No matching inspection specifications found
                        </td>
                      </tr>
                    </tbody>
                  )}
                </table>
              </div>
            </>
          )}
        </motion.div>
      )}
    
          {/* GST MASTER */}
      {activeSection === "gstMaster" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Layers size={18} /> GST Master
            </span>
          </div>

          <div className="activity-builder">
            <div className="activity-name-field">
              <label>Machine</label>
              <select
                className="pro-input"
                value={newGst.machineId}
                onChange={(e) => setNewGst({ ...newGst, machineId: e.target.value })}
              >
                <option value="">Select Machine</option>
                {machines.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.machineName}
                  </option>
                ))}
              </select>
            </div>

            {renderTaxPicker(
              newGst.taxes,
              (name) => setNewGst((prev) => ({ ...prev, taxes: toggleTaxType(prev.taxes, name) })),
              (name, val) => setNewGst((prev) => ({ ...prev, taxes: { ...prev.taxes, [name]: val } }))
            )}
          </div>

          <button className="pro-btn primary" onClick={addGst}>
            Add GST
          </button>

          <div className="material-toggle" onClick={() => setShowGstList(!showGstList)}>
            {showGstList ? "Hide Stored GST ▲" : "Show Stored GST ▼"}
          </div>

          {showGstList && (
            <div style={scrollContainerStyle}>
              <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                {gstTaxes.map((g) => (
                  <li key={g._id} className="d-flex justify-content-between align-items-center">
                    {editingId === g._id ? (
                      <>
                        <div className="activity-builder edit-mode">
                          <div className="activity-name-field">
                            <label>Machine</label>
                            <strong>{g.machineName}</strong>
                          </div>
                          {renderTaxPicker(
                            editingData.taxes || {},
                            (name) =>
                              setEditingData((prev) => ({ ...prev, taxes: toggleTaxType(prev.taxes || {}, name) })),
                            (name, val) =>
                              setEditingData((prev) => ({ ...prev, taxes: { ...(prev.taxes || {}), [name]: val } }))
                          )}
                        </div>
                        <button className="pro-btn primary" onClick={() => saveGst(g._id)}>
                          Save
                        </button>
                        <button
                          className="pro-btn"
                          onClick={() => {
                            setEditingId(null);
                            setEditingData({});
                          }}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span>
                          <strong>{g.machineName}</strong> •{" "}
                          {(g.taxes || []).map((t) => `${t.name} ${t.rate}%`).join(" • ") || "-"}
                        </span>
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button
                            className="pro-btn"
                            onClick={() => {
                              setEditingId(g._id);
                              setEditingData({
                                taxes: Object.fromEntries((g.taxes || []).map((t) => [t.name, t.rate])),
                              });
                            }}
                          >
                            Edit
                          </button>
                          <button className="pro-btn" onClick={() => deleteGst(g._id)}>
                            Delete
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
                {gstTaxes.length === 0 && (
                  <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                    No GST records found
                  </li>
                )}
              </ul>
            </div>
          )}
        </motion.div>
      )}
      {/* INDENT ROUTING */}
      {activeSection === "indentRouting" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><MapPin size={18} /> Indent Routing</span>
          </div>

          <p style={{ marginBottom: 10, fontSize: 13, color: "#5b6676", fontWeight: 600 }}>
            Choose which user locations' indents a user receives in Purchase Order &gt; Order Requests.
            This is the location of the person who raised the indent, not the requested location.
            Users without a rule receive indents from all locations.
          </p>

          <div className="activity-builder">
            <div className="activity-name-field">
              <label>User</label>
              <SearchableSelect
                placeholder="Select User"
                value={routingUser}
                options={routingUsers.map((u) => ({
                  value: String(u._id),
                  label:
                    u.name +
                    (routingRules.some((r) => String(r.user) === String(u._id)) ? " (rule set)" : ""),
                }))}
                onChange={(id) => {
                  setRoutingUser(id);
                  const rule = routingRules.find((r) => String(r.user) === id);
                  setRoutingLocs(rule ? (rule.locations || []).map(String) : []);
                }}
              />
            </div>

            <div className="machine-picker">
              <div className="picker-header">
                <span>User locations this user receives indents from</span>
                <strong>{routingLocs.length} selected</strong>
              </div>
              <div style={{ display: "flex", gap: 8, margin: "6px 0" }}>
                <button
                  type="button"
                  className="pro-btn"
                  onClick={() => setRoutingLocs(locations.map((l) => String(l._id)))}
                >
                  Select All
                </button>
                <button type="button" className="pro-btn" onClick={() => setRoutingLocs([])}>
                  Clear
                </button>
              </div>
              <div className="machine-grid">
                {locations.map((l) => {
                  const id = String(l._id);
                  const selected = routingLocs.includes(id);
                  return (
                    <label key={id} className={`machine-tile ${selected ? "selected" : ""}`}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() =>
                          setRoutingLocs((prev) =>
                            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                          )
                        }
                      />
                      <span>{l.locationName}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <button className="pro-btn primary" onClick={saveRouting}>
            Save Routing
          </button>

          <div style={scrollContainerStyle}>
            <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
              {routingRules.map((r) => (
                <li key={r._id} className="d-flex justify-content-between align-items-center">
                  <span>
                    <strong>{r.userName}</strong> •{" "}
                    {(r.locations || [])
                      .map((id) => locations.find((l) => String(l._id) === String(id))?.locationName)
                      .filter(Boolean)
                      .join(", ") || "No locations (receives nothing)"}
                  </span>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      className="pro-btn"
                      onClick={() => {
                        setRoutingUser(String(r.user));
                        setRoutingLocs((r.locations || []).map(String));
                      }}
                    >
                      Edit
                    </button>
                    <button className="pro-btn" onClick={() => deleteRouting(r.user)}>
                      Delete
                    </button>
                  </div>
                </li>
              ))}
              {routingRules.length === 0 && (
                <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                  No routing rules yet. Every user receives all locations.
                </li>
              )}
            </ul>
          </div>
        </motion.div>
      )}

      {/* ROLES MASTER */}
      {activeSection === "roles" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span><Activity size={18} /> Roles</span>
          </div>

          <div className="activity-builder">
            <div className="activity-name-field">
              <label>Role Name</label>
              <input
                className="pro-input"
                placeholder="e.g. QC Head"
                value={newRole.name}
                onChange={(e) => setNewRole({ ...newRole, name: e.target.value })}
              />
            </div>
            <div className="machine-picker">
              <div className="picker-header">
                <span>Modules this role can open</span>
                <strong>{newRole.modules.length} selected</strong>
              </div>
              <div className="machine-grid">
                {getAllModules().filter((m) => m.to !== "/internal-register" && m.to !== "/admin").map((m) => (
                  <label key={m.to} className={`machine-tile ${newRole.modules.includes(m.to) ? "selected" : ""}`}>
                    <input type="checkbox" checked={newRole.modules.includes(m.to)} onChange={() => toggleRoleModule(setNewRole, m.to)} />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <button className="pro-btn primary" onClick={addRole}>
            <PlusCircle size={16} /> Add Role
          </button>

          <div className="material-toggle" onClick={() => setShowRoleList(!showRoleList)}>
            {showRoleList ? "Hide Stored Roles ▲" : "Show Stored Roles ▼"}
          </div>

          {showRoleList && (
            <div style={scrollContainerStyle}>
              <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                {roles.map((r) => (
                  <li key={r._id} className="d-flex justify-content-between align-items-center">
                    {editingId === r._id ? (
                      <>
                        <div className="activity-builder edit-mode">
                          <div className="activity-name-field"><label>Role</label><strong>{r.name}</strong></div>
                          <div className="machine-grid">
                            {getAllModules().filter((m) => m.to !== "/internal-register" && m.to !== "/admin").map((m) => (
                              <label key={m.to} className={`machine-tile ${(editingData.modules || []).includes(m.to) ? "selected" : ""}`}>
                                <input type="checkbox" checked={(editingData.modules || []).includes(m.to)} onChange={() => toggleRoleModule(setEditingData, m.to)} />
                                <span>{m.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                        <button className="pro-btn primary" onClick={() => saveRole(r._id)}>Save</button>
                        <button className="pro-btn" onClick={() => { setEditingId(null); setEditingData({}); }}>Cancel</button>
                      </>
                    ) : (
                      <>
                        <span><strong>{r.name}</strong> • {(r.modules || []).length} modules</span>
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button className="pro-btn" onClick={() => { setEditingId(r._id); setEditingData({ modules: r.modules || [] }); }}>Edit</button>
                          <button className="pro-btn" onClick={() => removeRole(r._id)}>Delete</button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
                {roles.length === 0 && (
                  <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>No custom roles yet</li>
                )}
              </ul>
            </div>
          )}
        </motion.div>
      )}
        {/* MAIL SETTINGS (Indent / Perso Production / Floor Production) */}
      {activeSection === "indentMail" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Activity size={18} /> Mail Settings
            </span>
          </div>

          <div className="activity-name-field" style={{ marginBottom: "10px" }}>
            <label>Report</label>
            <select
              className="pro-input"
              value={mailKey}
              disabled={editingMailKey !== null}
              onChange={(e) => {
                setMailKey(e.target.value);
                setMailLocation("");
                setMailSettings({ ...mailSettings, machineIds: [], sendTime: mailDefaultTime(e.target.value), dailyEnabled: e.target.value === "recordChat", instantEnabled: e.target.value === "recordChat" });
              }}
            >
              {MAIL_REPORTS.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {(mailKey === "floorProduction" || mailKey === "persoProduction" || mailKey === "dispatchReport" || mailKey === "inhouseOrder") && (
            <div className="activity-name-field" style={{ marginBottom: "10px" }}>
              <label>User Location (blank = all locations)</label>
              <select
                className="pro-input"
                value={mailLocation}
                disabled={editingMailKey !== null}
                onChange={(e) => {
                  setMailLocation(e.target.value);
                  setMailSettings((prev) => ({ ...prev, machineIds: [] }));
                }}
              >
                <option value="">All Locations</option>
                {locations.map((l) => (
                  <option key={l._id} value={l.locationName}>
                    {l.locationName}
                  </option>
                ))}
              </select>
            </div>
          )}



          <div className="activity-name-field" style={{ marginBottom: "10px" }}>
            <label>{mailKey === "recordChat" ? "Daily digest TO / first message fallback (comma separated emails)" : "TO (comma separated emails)"}</label>
            <textarea
              className="pro-input"
              rows="2"
              placeholder="a@company.com, b@company.com"
              value={mailSettings.toText}
              onChange={(e) => setMailSettings({ ...mailSettings, toText: e.target.value })}
            />
          </div>

          <div className="activity-name-field" style={{ marginBottom: "10px" }}>
            <label>{mailKey === "recordChat" ? "CC (copied on chat emails)" : "CC (comma separated emails)"}</label>
            <textarea
              className="pro-input"
              rows="2"
              placeholder="c@company.com, d@company.com"
              value={mailSettings.ccText}
              onChange={(e) => setMailSettings({ ...mailSettings, ccText: e.target.value })}
            />
          </div>

          {mailKey === "recordChat" && (
            <div className="activity-name-field" style={{ marginBottom: "12px", display: "grid", gap: 8 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input type="checkbox" checked={!!mailSettings.dailyEnabled} onChange={(e) => setMailSettings((prev) => ({ ...prev, dailyEnabled: e.target.checked }))} />
                Send one daily email with chats from the previous 24 hours
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input type="checkbox" checked={!!mailSettings.instantEnabled} onChange={(e) => setMailSettings((prev) => ({ ...prev, instantEnabled: e.target.checked }))} />
                Email the other participant on every new message or reply
              </label>
            </div>
          )}

          {!["inhouseOrder", "outsourceOrder", "sapCodeRequest"].includes(mailKey) && (
            <div className="activity-name-field" style={{ marginBottom: "12px" }}>
              <label>Send Time (every day)</label>
              <input
                className="pro-input"
                type="time"
                value={mailSettings.sendTime}
                onChange={(e) => setMailSettings({ ...mailSettings, sendTime: e.target.value })}
              />
            </div>
          )}

          {(mailKey === "floorProduction" || mailKey === "persoProduction") && (
            <div className="machine-picker" style={{ marginBottom: "12px" }}>
              <div className="picker-header">
                <span>Machines to include in mail (none ticked = all machines)</span>
                <strong>{(mailSettings.machineIds || []).length} selected</strong>
              </div>
              <div style={{ display: "flex", gap: 8, margin: "6px 0" }}>
                <button
                  type="button"
                  className="pro-btn"
                  onClick={() => setMailSettings((prev) => ({ ...prev, machineIds: mailMachineOptions(mailKey).map((m) => m._id) }))}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className="pro-btn"
                  onClick={() => setMailSettings((prev) => ({ ...prev, machineIds: [] }))}
                >
                  Clear
                </button>
              </div>
              <div className="machine-grid">
                {mailMachineOptions(mailKey).map((m) => {
                  const selected = (mailSettings.machineIds || []).includes(m._id);
                  return (
                    <label key={m._id} className={`machine-tile ${selected ? "selected" : ""}`}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() =>
                          setMailSettings((prev) => ({
                            ...prev,
                            machineIds: (prev.machineIds || []).includes(m._id)
                              ? prev.machineIds.filter((id) => id !== m._id)
                              : [...(prev.machineIds || []), m._id],
                          }))
                        }
                      />
                      <span>{m.machineName}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

                   {mailKey === "inhouseOrder" && (() => {
            const emails = [...new Set(parseEmails(mailSettings.toText).map((e) => e.toLowerCase()))]; // TO only
            const q = typeUserSearch.trim().toLowerCase();
            const visible = q ? emails.filter((e) => e.includes(q)) : emails;
            const popupSel = openTypeUser ? mailUserTypes[openTypeUser] || [] : [];

            return (
              <div className="machine-picker" style={{ marginBottom: "12px" }}>
                <div className="picker-header">
                  <span>Product types per TO user (click a user to choose; none ticked = all)</span>
                  <strong>{emails.length} users</strong>
                </div>
                <div style={{ fontSize: 12, color: "#5b6676", fontWeight: 600, margin: "4px 0 6px" }}>
                  CC users always receive all product types.
                </div>

                {emails.length === 0 && (
                  <div style={{ padding: 8, color: "#5b6676" }}>
                    Enter TO emails above, then click a user to pick product types.
                  </div>
                )}

                {emails.length > 5 && (
                  <input
                    className="pro-input"
                    style={{ width: "100%", marginBottom: 8 }}
                    placeholder="Search user email..."
                    value={typeUserSearch}
                    onChange={(e) => setTypeUserSearch(e.target.value)}
                  />
                )}

                {/* compact user rows */}
                <div style={{ maxHeight: 220, overflowY: "auto", paddingRight: 4 }}>
                  {visible.map((email) => {
                    const sel = mailUserTypes[email] || [];
                    return (
                      <div
                        key={email}
                        onClick={() => setOpenTypeUser(email)}
                        style={{
                          display: "flex", alignItems: "center", justifyContent: "space-between",
                          gap: 8, padding: "8px 12px", marginBottom: 6, cursor: "pointer",
                          borderRadius: 8, background: "#fff", border: "1px solid #e3e7ec",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "#fdeee8")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = "#fff")}
                      >
                        <strong style={{ fontSize: 13, wordBreak: "break-all" }}>{email}</strong>
                        <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", color: sel.length ? "#15803d" : "#5b6676" }}>
                          {sel.length ? `${sel.length} / ${allProductTypes.length} types` : "All types"} ▸
                        </span>
                      </div>
                    );
                  })}
                  {visible.length === 0 && emails.length > 0 && (
                    <div style={{ padding: 8, color: "#5b6676", textAlign: "center" }}>No matching user</div>
                  )}
                </div>

                {/* product type popup */}
                {openTypeUser && (
                  <div
                    className="ad-msg-overlay"
                    onMouseDown={(e) => { if (e.target === e.currentTarget) setOpenTypeUser(null); }}
                  >
                    <div className="ad-msg-box" style={{ width: 640, textAlign: "left" }}>
                      <h3 style={{ fontSize: 16, wordBreak: "break-all" }}>{openTypeUser}</h3>
                      <p style={{ margin: "4px 0 10px", fontSize: 12.5 }}>
                        Select the product types this user should receive. None ticked = all.{" "}
                        <b>{popupSel.length} selected</b>
                      </p>

                      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                        <button type="button" className="pro-btn"
                          onClick={() => setMailUserTypes((p) => ({ ...p, [openTypeUser]: allProductTypes }))}>
                          Select All
                        </button>
                        <button type="button" className="pro-btn"
                          onClick={() => setMailUserTypes((p) => ({ ...p, [openTypeUser]: [] }))}>
                          Clear
                        </button>
                      </div>

                      <div style={{ maxHeight: 300, overflowY: "auto", paddingRight: 4 }}>
                        <div
                          className="machine-grid"
                          style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}
                        >
                          {allProductTypes.map((t) => (
                            <label key={t} className={`machine-tile ${popupSel.includes(t) ? "selected" : ""}`}>
                              <input
                                type="checkbox"
                                checked={popupSel.includes(t)}
                                onChange={() => toggleUserType(openTypeUser, t)}
                              />
                              <span>{t}</span>
                            </label>
                          ))}
                          {allProductTypes.length === 0 && (
                            <span style={{ color: "#5b6676" }}>No product types found in Items master</span>
                          )}
                        </div>
                      </div>

                      <div className="ad-msg-actions" style={{ marginTop: 14 }}>
                        <button type="button" className="ad-msg-btn primary" onClick={() => setOpenTypeUser(null)}>
                          Done
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <div style={{ display: "flex", gap: "8px" }}>
            <button className="pro-btn primary" onClick={saveMailSettings}>
              {editingMailKey ? "Update Settings" : "Save Settings"}
            </button>
            {editingMailKey && (
              <button className="pro-btn" onClick={() => clearMailForm()}>
                Cancel
              </button>
            )}
          </div>

          <div className="material-toggle" onClick={() => setShowMailList(!showMailList)}>
            {showMailList ? "Hide Stored Mail Settings ▲" : "Show Stored Mail Settings ▼"}
          </div>

          {showMailList && (
            <div style={scrollContainerStyle}>
              <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                {mailList.map((m) => (
                  <li key={m.key} className="d-flex justify-content-between align-items-center">
                    <span>
                      <strong>{mailLabel(m.key.split("::")[0])}</strong>
                      {!["outsourceOrder", "sapCodeRequest"].includes(m.key.split("::")[0]) &&
                        (m.key.includes("::") ? ` • Location: ${m.key.split("::")[1]}` : " • All Locations")}
                      {!["inhouseOrder", "outsourceOrder"].includes(m.key.split("::")[0]) && ` • Time: ${m.sendTime}`} • TO:{" "}
                      {(m.toEmails || []).join(", ") || "-"} • CC: {(m.ccEmails || []).join(", ") || "-"} • Machines:{" "}
                      {(m.machineIds || []).length ? `${m.machineIds.length} selected` : "All"}
                    </span>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        className="pro-btn"
                        onClick={() => {
                          setMailKey(m.key.split("::")[0]);
                          setMailLocation(m.key.split("::")[1] || "");
                          setMailSettings({
                            toText: (m.toEmails || []).join(", "),
                            ccText: (m.ccEmails || []).join(", "),
                            sendTime: m.sendTime,
                            machineIds: (m.machineIds || []).map(String),
                            dailyEnabled: m.dailyEnabled ?? m.key.split("::")[0] === "recordChat",
                            instantEnabled: m.instantEnabled ?? m.key.split("::")[0] === "recordChat",
                          });
                          setMailUserTypes(
                            Object.fromEntries((m.userTypes || []).map((u) => [u.email, u.productTypes || []]))
                          );
                          setEditingMailKey(m.key);
                        }}
                      >
                        Edit
                      </button>
                      <button className="pro-btn" onClick={() => deleteMailSettings(m.key)}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
                {mailList.length === 0 && (
                  <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                    No stored mail settings found
                  </li>
                )}
              </ul>
            </div>
          )}
        </motion.div>
      )}
      {/* 12. MACHINES */}
      {activeSection === "machines" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Factory size={18} /> Machines
            </span>
          </div>

          <input
            className="pro-input"
            style={{ marginBottom: "10px" }}
            value={newMachine.machineName}
            onChange={(e) => setNewMachine({ ...newMachine, machineName: e.target.value })}
            placeholder="Machine name"
          />

          <input
            className="pro-input"
            style={{ marginBottom: "10px" }}
            placeholder="Enter UPS values, comma separated (e.g. 1,2,4,8)"
            value={newMachineUpsText}
            onChange={(e) => setNewMachineUpsText(e.target.value)}
          />

          <div className="pro-form-row">
            <label style={{ display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" }}>
              <input
                type="checkbox"
                checked={newMachine.fixed}
                onChange={(e) => setNewMachine({ ...newMachine, fixed: e.target.checked })}
              />
              Fixed
            </label>
            <button className="pro-btn primary" onClick={addMachine}>
              <PlusCircle size={16} /> Add
            </button>
          </div>

          <div className="material-toggle" onClick={() => setShowMachineList(!showMachineList)}>
            {showMachineList ? "Hide Machines ▲" : "Show Machines ▼"}
          </div>

          {showMachineList && (
            <>
              {/* Field Filter for Machines */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Machines
                  </span>
                  {(machineFilter.machineName || machineFilter.ups || machineFilter.fixedStatus !== "all") && (
                    <button
                      type="button"
                      onClick={() => setMachineFilter({ machineName: "", ups: "", fixedStatus: "all" })}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Machine Name..."
                    value={machineFilter.machineName}
                    onChange={(e) => setMachineFilter({ ...machineFilter, machineName: e.target.value })}
                  />
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by UPS (e.g. 1, 2)..."
                    value={machineFilter.ups}
                    onChange={(e) => setMachineFilter({ ...machineFilter, ups: e.target.value })}
                  />
                  <select
                    style={filterInputStyle}
                    value={machineFilter.fixedStatus}
                    onChange={(e) => setMachineFilter({ ...machineFilter, fixedStatus: e.target.value })}
                  >
                    <option value="all">All Types (Fixed & Flexible)</option>
                    <option value="fixed">Fixed Only</option>
                    <option value="flexible">Flexible Only</option>
                  </select>
                </div>
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredMachines.map((m) => (
                    <li key={m._id} className="d-flex justify-content-between align-items-center">
                      {editingId === m._id ? (
                        <>
                          <input
                            className="pro-input"
                            value={editingData.machineName || ""}
                            onChange={(e) => setEditingData({ ...editingData, machineName: e.target.value })}
                          />
                          <input
                            className="pro-input"
                            placeholder="Enter UPS values, comma separated (e.g. 1,2,4,8)"
                            value={editingUpsText}
                            onChange={(e) => setEditingUpsText(e.target.value)}
                          />
                          <button
                            className="pro-btn primary"
                            onClick={() =>
                              updateMaster("machine", m._id, {
                                ...editingData,
                                ups: parseUpsInput(editingUpsText),
                              })
                            }
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            {m.machineName} • UPS: {Array.isArray(m.ups) && m.ups.length ? m.ups.join(", ") : "-"}
                            {" • "}
                            <strong style={{ color: m.fixed ? "#16a34a" : "#8a5a00" }}>
                              {m.fixed ? "Fixed" : "Flexible"}
                            </strong>
                          </span>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <label style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "13px" }}>
                              <input
                                type="checkbox"
                                checked={!!m.fixed}
                                onChange={() => toggleMachineFixed(m)}
                              />
                              Fixed
                            </label>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(m._id);
                                setEditingData({
                                  machineName: m.machineName,
                                  ups: Array.isArray(m.ups) ? m.ups : [],
                                  fixed: m.fixed || false,
                                });
                                setEditingUpsText(Array.isArray(m.ups) ? m.ups.join(",") : "");
                              }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("machine", m._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredMachines.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching machines found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 13. MACHINE CAPACITY */}
      {activeSection === "machineCapacity" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Factory size={18} /> Machine Capacity
            </span>
          </div>

          <div
            className="material-toggle"
            onClick={() => setShowMachineCapacity(!showMachineCapacity)}
          >
            {showMachineCapacity ? "Hide Machine Capacity ▲" : "Show Machine Capacity ▼"}
          </div>

          {showMachineCapacity && (
            <>
              {/* Field Filter for Machine Capacity */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Machine Capacities
                  </span>
                  {(capacityFilter.machineName || capacityFilter.capacity) && (
                    <button
                      type="button"
                      onClick={() => setCapacityFilter({ machineName: "", capacity: "" })}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Machine Name..."
                    value={capacityFilter.machineName}
                    onChange={(e) => setCapacityFilter({ ...capacityFilter, machineName: e.target.value })}
                  />
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Capacity (/hr)..."
                    value={capacityFilter.capacity}
                    onChange={(e) => setCapacityFilter({ ...capacityFilter, capacity: e.target.value })}
                  />
                </div>
              </div>

              {/* Scrollable Table Records with Sticky Header */}
              <div style={tableScrollContainerStyle}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={stickyThStyle}>Machine Name</th>
                      <th style={stickyThStyle}>Stored Capacity</th>
                      <th style={stickyThStyle}>Edit Capacity</th>
                      <th style={stickyThStyle}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCapacityMachines.map((m) => (
                      <tr key={m._id}>
                        <td style={tdStyle}>{m.machineName}</td>
                        <td style={tdStyle}>
                          {machineCapacity[m._id] ? (
                            <span style={{ color: "#0b3a45", fontWeight: "700" }}>
                              {machineCapacity[m._id]} /hr
                            </span>
                          ) : (
                            <span style={{ color: "#8a94a3" }}>Not set</span>
                          )}
                        </td>
                        <td style={tdStyle}>
                          <input
                            type="text" inputMode="decimal"
                            placeholder="Enter capacity"
                            value={machineCapacity[m._id] || ""}
                            onChange={(e) =>
                              setMachineCapacity({
                                ...machineCapacity,
                                [m._id]: e.target.value,
                              })
                            }
                            style={inputStyle}
                          />
                        </td>
                        <td style={tdStyle}>
                          <button
                            onClick={async () => {
                              try {
                                await axios.post(`${BASE_URL}/api/capacity`, {
                                  machineId: m._id,
                                  capacityPerHour: machineCapacity[m._id],
                                });
                                fetchMachineCapacity();
                                showAlert("Capacity saved successfully");
                              } catch (err) {
                                console.error(err);
                                showAlert("Error saving capacity");
                              }
                            }}
                            style={btnStyle}
                          >
                            Save
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredCapacityMachines.length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ padding: "14px", textAlign: "center", color: "#5b6676" }}>
                          No matching machines found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* ITEM STAGES */}
      {activeSection === "itemStages" && (() => {
        const rows = itemStages.filter((r) =>
          (r.itemName || "").toLowerCase().includes(itemStageFilter.toLowerCase())
        );
        const maxStages = Math.max(1, ...rows.map((r) => (r.stages || []).length));

        return (
          <motion.div className="pro-card">
            <div className="pro-card-header">
              <span><Layers size={18} /> Item Stages</span>
            </div>

            <div className="activity-builder">
              <div className="activity-name-field">
                <label>Item (Material Type)</label>
                <select
                  className="pro-input"
                  value={newItemStage.itemName}
                  onChange={(e) => setNewItemStage({ ...newItemStage, itemName: e.target.value })}
                >
                  <option value="">Select item</option>
                  {materialTypeOptions.map((mt) => (
                    <option key={mt.label} value={mt.label} disabled={mt.added}>
                      {mt.label}{mt.added ? " (already added)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              {renderStagePicker(newItemStage.stages, setNewItemStage)}
            </div>

            <button className="pro-btn primary" onClick={addItemStage}>
              <PlusCircle size={16} /> Add Item Stages
            </button>

            <div className="material-toggle" onClick={() => setShowItemStageList(!showItemStageList)}>
              {showItemStageList ? "Hide Stored Item Stages ▲" : "Show Stored Item Stages ▼"}
            </div>

            {showItemStageList && (
              <>
                <div style={filterBoxStyle}>
                  <div style={filterTitleStyle}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <Filter size={14} /> Filter Items
                    </span>
                    {itemStageFilter && (
                      <button type="button" onClick={() => setItemStageFilter("")} style={clearBtnStyle}>
                        <X size={12} /> Clear
                      </button>
                    )}
                  </div>
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Item..."
                    value={itemStageFilter}
                    onChange={(e) => setItemStageFilter(e.target.value)}
                  />
                </div>

                <div style={tableScrollContainerStyle}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr>
                        <th style={stickyThStyle}>Sl No</th>
                        <th style={stickyThStyle}>Item</th>
                        {Array.from({ length: maxStages }, (_, i) => (
                          <th key={i} style={stickyThStyle}>Stage {i + 1}</th>
                        ))}
                        <th style={stickyThStyle}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, idx) => {
                        const ids = stageIdsOf(r);
                        if (editingId === r._id) {
                          return (
                            <tr key={r._id}>
                              <td style={tdStyle}>{idx + 1}</td>
                              <td style={tdStyle} colSpan={maxStages + 2}>
                                <strong>{r.itemName}</strong>
                                {renderStagePicker(editingData.stages || [], setEditingData)}
                                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                                  <button className="pro-btn primary" onClick={() => saveItemStage(r._id)}>Save</button>
                                  <button className="pro-btn" onClick={() => { setEditingId(null); setEditingData({}); }}>Cancel</button>
                                </div>
                              </td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={r._id}>
                            <td style={tdStyle}>{idx + 1}</td>
                            <td style={{ ...tdStyle, fontWeight: 800 }}>{r.itemName}</td>
                            {Array.from({ length: maxStages }, (_, i) => (
                              <td key={i} style={tdStyle}>
                                {ids[i] ? activityNameById(ids[i]) : "—"}
                              </td>
                            ))}
                            <td style={tdStyle}>
                              <div style={{ display: "flex", gap: 8 }}>
                                <button className="pro-btn"
                                  onClick={() => { setEditingId(r._id); setEditingData({ stages: ids }); }}>
                                  Edit
                                </button>
                                <button className="pro-btn" onClick={() => deleteItemStage(r._id)}>Delete</button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {rows.length === 0 && (
                        <tr>
                          <td colSpan={maxStages + 3} style={{ padding: 14, textAlign: "center", color: "#5b6676" }}>
                            No item stages found
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </motion.div>
        );
      })()}

      {/* 14. ACTIVITIES */}
      {activeSection === "activities" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Activity size={18} /> Activities
            </span>
          </div>

          <div className="activity-builder">
            <div className="activity-name-field">
              <label>Activity Name</label>
              <input
                className="pro-input"
                placeholder="Enter activity name"
                value={newActivity.activityName}
                onChange={(e) => setNewActivity({ ...newActivity, activityName: e.target.value })}
              />
            </div>

            <div className="machine-picker">
              <div className="picker-header">
                <span>Machines</span>
                <strong>{newActivity.machines.length} selected</strong>
              </div>

              <div className="machine-grid">
                {machines.map((m) => {
                  const selected = newActivity.machines.includes(m._id);

                  return (
                    <label
                      key={m._id}
                      className={`machine-tile ${selected ? "selected" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => handleActivityMachineChange(m._id)}
                      />
                      <span>{m.machineName}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <button className="pro-btn primary" onClick={addActivity}>
            Add Activity
          </button>

          <div
            className="material-toggle"
            onClick={() => setShowActivityList(!showActivityList)}
          >
            {showActivityList ? "Hide Stored Activities ▲" : "Show Stored Activities ▼"}
          </div>

          {showActivityList && (
            <>
              {/* Field Filter for Activities */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Activities
                  </span>
                  {(activityFilter.activityName || activityFilter.machineName) && (
                    <button
                      type="button"
                      onClick={() => setActivityFilter({ activityName: "", machineName: "" })}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Activity Name..."
                    value={activityFilter.activityName}
                    onChange={(e) => setActivityFilter({ ...activityFilter, activityName: e.target.value })}
                  />
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Assigned Machine..."
                    value={activityFilter.machineName}
                    onChange={(e) => setActivityFilter({ ...activityFilter, machineName: e.target.value })}
                  />
                </div>
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredActivities.map((a) => (
                    <li key={a._id} className="d-flex justify-content-between align-items-center">
                      {editingId === a._id ? (
                        <>
                          <div className="activity-builder edit-mode">
                            <div className="activity-name-field">
                              <label>Activity Name</label>
                              <input
                                className="pro-input"
                                value={editingData.activityName || ""}
                                onChange={(e) =>
                                  setEditingData({ ...editingData, activityName: e.target.value })
                                }
                              />
                            </div>

                            <div className="machine-picker">
                              <div className="picker-header">
                                <span>Machines</span>
                                <strong>{editingData.machines?.length || 0} selected</strong>
                              </div>

                              <div className="machine-grid">
                                {machines.map((m) => {
                                  const selected = editingData.machines?.includes(m._id);

                                  return (
                                    <label
                                      key={m._id}
                                      className={`machine-tile ${selected ? "selected" : ""}`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selected}
                                        onChange={() => {
                                          setEditingData((prev) => ({
                                            ...prev,
                                            machines: prev.machines.includes(m._id)
                                              ? prev.machines.filter((id) => id !== m._id)
                                              : [...prev.machines, m._id],
                                          }));
                                        }}
                                      />
                                      <span>{m.machineName}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                          <button
                            className="pro-btn primary"
                            onClick={() => updateMaster("activities", a._id, editingData)}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            {a.activityName} •{" "}
                            {a.machines
                              ?.map((m) => {
                                if (m?.machineName) return m.machineName;
                                const machine = machines.find((mach) => mach._id === (m._id || m));
                                return machine?.machineName;
                              })
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(a._id);
                                setEditingData({
                                  activityName: a.activityName,
                                  machines: a.machines?.map((m) => (m._id ? m._id : m)) || [],
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("activities", a._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredActivities.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching activities found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 15. LOCATIONS */}
      {activeSection === "locations" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <MapPin size={18} /> Locations
            </span>
          </div>

          <div className="pro-grid">
            <input
              className="pro-input"
              placeholder="Location Name"
              value={newLocation.locationName}
              onChange={(e) => setNewLocation({ ...newLocation, locationName: e.target.value })}
            />
            <textarea
              className="pro-input"
              placeholder="Address"
              value={newLocation.address}
              onChange={(e) => setNewLocation({ ...newLocation, address: e.target.value })}
            />
          </div>

          <div className="machine-picker" style={{ margin: "10px 0" }}>
            <div className="picker-header">
              <span>Machines at this location</span>
              <strong>{newLocation.machines.length} selected</strong>
            </div>
            <div className="machine-grid">
              {machines.map((m) => {
                const selected = newLocation.machines.includes(m._id);
                return (
                  <label key={m._id} className={`machine-tile ${selected ? "selected" : ""}`}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleLocationMachine(setNewLocation, m._id)}
                    />
                    <span>{m.machineName}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <button className="pro-btn primary" onClick={addLocation}>
            <PlusCircle size={16} /> Add
          </button>

          <div
            className="material-toggle"
            onClick={() => setShowLocationList(!showLocationList)}
          >
            {showLocationList ? "Hide Stored Locations ▲" : "Show Stored Locations ▼"}
          </div>

          {showLocationList && (
            <>
              {/* Field Filter for Locations */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Locations
                  </span>
                  {(locationFilter.locationName || locationFilter.address) && (
                    <button
                      type="button"
                      onClick={() => setLocationFilter({ locationName: "", address: "" })}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Location Name..."
                    value={locationFilter.locationName}
                    onChange={(e) => setLocationFilter({ ...locationFilter, locationName: e.target.value })}
                  />
                  <input
                    style={filterInputStyle}
                    placeholder="Filter by Address..."
                    value={locationFilter.address}
                    onChange={(e) => setLocationFilter({ ...locationFilter, address: e.target.value })}
                  />
                </div>
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {filteredLocations.map((l) => (
                    <li key={l._id} className="d-flex justify-content-between align-items-center">
                      {editingId === l._id ? (
                        <>
                          <div style={{ flex: 1 }}>
                          <div className="pro-grid">
                            <input
                              className="pro-input"
                              value={editingData.locationName || ""}
                              onChange={(e) =>
                                setEditingData({ ...editingData, locationName: e.target.value })
                              }
                            />
                            <textarea
                              className="pro-input"
                              value={editingData.address || ""}
                              onChange={(e) =>
                                setEditingData({ ...editingData, address: e.target.value })
                              }
                            />
                          </div>

                          <div className="machine-picker" style={{ margin: "10px 0" }}>
                            <div className="picker-header">
                              <span>Machines at this location</span>
                              <strong>{editingData.machines?.length || 0} selected</strong>
                            </div>
                            <div className="machine-grid">
                              {machines.map((m) => {
                                const selected = editingData.machines?.includes(m._id);
                                return (
                                  <label key={m._id} className={`machine-tile ${selected ? "selected" : ""}`}>
                                    <input
                                      type="checkbox"
                                      checked={!!selected}
                                      onChange={() => toggleLocationMachine(setEditingData, m._id)}
                                    />
                                    <span>{m.machineName}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                          </div>
                          <button
                            className="pro-btn primary"
                            onClick={() => updateMaster("location", l._id, editingData)}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            <strong>{l.locationName}</strong> • {l.address} •{" "}
                            {(l.machines || [])
                              .map((id) => machines.find((m) => m._id === (id._id || id))?.machineName)
                              .filter(Boolean)
                              .join(", ") || "No machines"}
                          </span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(l._id);
                                setEditingData({
                                  locationName: l.locationName,
                                  address: l.address,
                                  machines: (l.machines || []).map((m) => m._id || m),
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("location", l._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredLocations.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching locations found
                    </li>
                  )}
                </ul>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* 16. MATERIALS */}
      {activeSection === "materials" && (
        <motion.div className="pro-card">
          <div className="pro-card-header">
            <span>
              <Layers size={18} /> Materials
            </span>
          </div>

          <div className="pro-grid">
            {[
              ["code", "Code"],
              ["description", "Description"],
              ["group", "Group"],
              ["mill", "Mill"],
              ["gsm", "GSM"],
              ["paperSize", "PaperSize"],
              ["length", "Length"],
              ["width", "Width"],
            ].map(([key, placeholder]) => (
              <input
                key={key}
                className="pro-input"
                placeholder={placeholder}
                value={newMaterial[key]}
                onChange={(e) => setNewMaterial({ ...newMaterial, [key]: e.target.value })}
              />
            ))}
          </div>

          <button className="pro-btn primary" onClick={addMaterial}>
            Add Material
          </button>

          <div style={{ margin: "12px 0", display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <label style={uploadLabelStyle}>
              📥 Upload Excel
              <input
                type="file"
                accept=".xlsx,.xls"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  setUploadingMaterials(true);
                  setMaterialUploadResult(null);
                  const formData = new FormData();
                  formData.append("file", file);
                  try {
                    const res = await axios.post(
                      `${BASE_URL}/api/master/materials/bulk-upload`,
                      formData,
                      {
                        headers: {
                          Authorization: `Bearer ${token}`,
                          "Content-Type": "multipart/form-data",
                        },
                      }
                    );
                    setMaterialUploadResult(res.data);
                   refreshMaster("materials");
                  } catch (err) {
                    setMaterialUploadResult({ error: err.response?.data?.message || "Upload failed" });
                  } finally {
                    setUploadingMaterials(false);
                    e.target.value = "";
                  }
                }}
              />
            </label>
            {uploadingMaterials && <span style={{ fontSize: "13px", color: "#0b3a45" }}>Uploading...</span>}
          </div>

          {materialUploadResult && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "12px",
                marginBottom: "10px",
                background: materialUploadResult.error ? "#fef2f2" : "#f0fdf4",
                border: `1px solid ${materialUploadResult.error ? "#fca5a5" : "#86efac"}`,
                fontSize: "13px",
                color: materialUploadResult.error ? "#dc2626" : "#16a34a",
              }}
            >
              {materialUploadResult.error
                ? `❌ ${materialUploadResult.error}`
                : `✅ Inserted: ${materialUploadResult.inserted} | Updated: ${
                    materialUploadResult.updated || 0
                  }${materialUploadResult.errors?.length ? ` | Errors: ${materialUploadResult.errors.length}` : ""}`}
            </div>
          )}

          <div
            className="material-toggle"
            onClick={() => setShowMaterialList(!showMaterialList)}
          >
            {showMaterialList ? "Hide Stored Materials ▲" : "Show Stored Materials ▼"}
          </div>

          {showMaterialList && (
            <>
              {/* Field-by-Field Filters for Materials */}
              <div style={filterBoxStyle}>
                <div style={filterTitleStyle}>
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={14} /> Filter Materials by Respective Fields
                  </span>
                  {(searchMaterialCode || Object.values(materialFilter).some((v) => v)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchMaterialCode("");
                        setMaterialFilter({
                          code: "",
                          description: "",
                          group: "",
                          mill: "",
                          gsm: "",
                          paperSize: "",
                          length: "",
                          width: "",
                        });
                      }}
                      style={clearBtnStyle}
                    >
                      <X size={12} /> Clear Filters
                    </button>
                  )}
                </div>
                <div style={filterGridStyle}>
                  {[
                    ["code", "Code..."],
                    ["description", "Description..."],
                    ["group", "Group..."],
                    ["mill", "Mill..."],
                    ["gsm", "GSM..."],
                    ["paperSize", "Paper Size..."],
                    ["length", "Length..."],
                    ["width", "Width..."],
                  ].map(([key, placeholder]) => (
                    <input
                      key={key}
                      style={filterInputStyle}
                      placeholder={placeholder}
                      value={key === "code" ? (searchMaterialCode || materialFilter.code) : materialFilter[key]}
                      onChange={(e) => {
                        if (key === "code") {
                          setSearchMaterialCode(e.target.value);
                        }
                        setMaterialFilter({ ...materialFilter, [key]: e.target.value });
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Scrollable Records */}
              <div style={scrollContainerStyle}>
                <ul className="pro-list" style={{ margin: 0, padding: 0 }}>
                  {pagedMaterials.map((m) => (
                    <li key={m._id} className="d-flex justify-content-between align-items-center">
                      {editingId === m._id ? (
                        <>
                          <div className="pro-grid">
                            {[
                              "code",
                              "description",
                              "group",
                              "mill",
                              "gsm",
                              "paperSize",
                              "length",
                              "width",
                            ].map((key) => (
                              <input
                                key={key}
                                className="pro-input"
                                value={editingData[key] || ""}
                                onChange={(e) =>
                                  setEditingData({ ...editingData, [key]: e.target.value })
                                }
                              />
                            ))}
                          </div>
                          <button
                            className="pro-btn primary"
                            onClick={() => updateMaster("materials", m._id, editingData)}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            <strong>{m.code}</strong> • {m.description} • {m.group} • {m.mill} •{" "}
                            {m.gsm} • {m.paperSize} • {m.length} • {m.width}
                          </span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="pro-btn"
                              onClick={() => {
                                setEditingId(m._id);
                                setEditingData({
                                  code: m.code,
                                  description: m.description,
                                  group: m.group,
                                  mill: m.mill,
                                  gsm: m.gsm,
                                  paperSize: m.paperSize,
                                  length: m.length,
                                  width: m.width,
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button className="pro-btn" onClick={() => deleteMaster("materials", m._id)}>
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                  {filteredMaterials.length === 0 && (
                    <li style={{ padding: "10px", color: "#5b6676", textAlign: "center" }}>
                      No matching materials found
                    </li>
                  )}
                </ul>
              </div>

              <Pager
                page={safeMaterialPage}
                totalPages={materialTotalPages}
                total={filteredMaterials.length}
                pageSize={materialPageSize}
                onPage={setMaterialPage}
                onPageSize={setMaterialPageSize}
              />
            </>
          )}
        </motion.div>
      )}
          </div>
        </div>
      </div>
        );
      })()}
    </motion.div>
  );
}

export default AdminDashboard;

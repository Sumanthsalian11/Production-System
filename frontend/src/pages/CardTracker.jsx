import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toastLib from "react-hot-toast";
import { jwtDecode } from "jwt-decode";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Database,
  Download,
  Eye,
  Factory,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderKanban,
  Info,
  Layers,
  LayoutDashboard,
  Link2,
  Minus,
  PackageCheck,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Star,
  Trash2,
  Truck,
  Upload,
  UploadCloud,
  UserPlus,
  X,
} from "lucide-react";
import BASE_URL from "../config/api";

/* ---------- API (same token / BASE_URL as the rest of the app) ---------- */
const API = `${BASE_URL}/api`;
const authCfg = (extra = {}) => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` }, ...extra });
const fail = (e) => {
  if (e?.response?.status === 401 || e?.response?.status === 403) {
    const m = e.response.data?.error || e.response.data?.message;
    return new Error(m || "Session expired. Please log in again.");
  }
  if (!e?.response) return new Error("Cannot reach server. Check your connection.");
  const d = e.response.data;
  return Object.assign(new Error(d?.error || d?.message || e.message), { data: d });
};
const api = {
  get: (p) => axios.get(API + p, authCfg()).then((r) => r.data).catch((e) => { throw fail(e); }),
  put: (p, body) => axios.put(API + p, body, authCfg()).then((r) => r.data).catch((e) => { throw fail(e); }),
  upload: (p, form) => axios.post(API + p, form, authCfg({ timeout: 0 })).then((r) => r.data).catch((e) => { throw fail(e); }),
  del: (p) => axios.delete(API + p, authCfg()).then((r) => r.data).catch((e) => { throw fail(e); }),
};

// stable function (it is listed in useEffect dependency arrays below)
const toast = (m) => {
  const msg = typeof m === "string" ? m : m?.message || String(m);
  if (/fail|error|invalid|not |cannot|could not|missing|expired|denied|too large|no sheet/i.test(msg)) toastLib.error(msg, { duration: 5000 });
  else if (/loaded|deleted|started|saved|reset|imported/i.test(msg)) toastLib.success(msg, { duration: 3500 });
  else toastLib(msg, { duration: 4000 });
};

/* ---------- small helpers ---------- */
const DAY = 864e5;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const p2 = (n) => String(n).padStart(2, "0");
const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN");
const fd = (ms) => { if (ms == null) return ""; const d = new Date(ms); return `${p2(d.getUTCDate())}-${MON[d.getUTCMonth()]}-${d.getUTCFullYear()}`; };
const fdt = (ms) => { const d = new Date(ms); return `${fd(ms)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sumBy = (a, f) => a.reduce((t, x) => t + f(x), 0);
const minPd = (rows) => rows.reduce((m, r) => (r.pd != null && (m == null || r.pd < m) ? r.pd : m), null);
const clone = (o) => JSON.parse(JSON.stringify(o));
const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const splitList = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);
const QUEUE_PAGE_SIZE = 200;

const TABS = [
  ["sum", "Stage Summary"],
  ["pro", "Production Pending"],
  ["ful", "Fulfilment Pending"],
  ["dis", "Dispatch Pending"],
];
const TAB_ICONS = {
  sum: LayoutDashboard,
  pro: Factory,
  ful: PackageCheck,
  dis: Truck,
};

const Chip = ({ tone = "mt", icon: Icon, children }) => (
  <span className={`ct-chip t-${tone}`}>
    {Icon && <Icon size={12} strokeWidth={2.3} aria-hidden="true" />}
    <span>{children}</span>
  </span>
);
const TAT_TONE = { Breach: "wr", "Due <=24h": "am", OK: "ok", "No TAT": "mt" };
const TAT_ICON = { Breach: AlertOctagon, "Due <=24h": Clock, OK: CheckCircle2, "No TAT": Minus };

function CardTrackerInner({ user, adminMasterOnly = false }) {
  const fileRef = useRef(null);
  const tatRef = useRef(null);
  const customerRef = useRef(null);
  const [boot, setBoot] = useState(null);
  const [datasetId, setDatasetId] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adminMasterTab, setAdminMasterTab] = useState("tracker");
  const [dragOn, setDragOn] = useState(false);
  const [tab, setTab] = useState("sum");
  const [asOn, setAsOn] = useState(nowLocal);
  const [flt, setFlt] = useState({ bank: "", bk: "", fu: "all", br: false, q: "" });
  const [searchDraft, setSearchDraft] = useState("");
  const [queuePage, setQueuePage] = useState(0);
  const [top6, setTop6] = useState(false);
  const [view, setView] = useState("sap");   // "sap" = as per SAP entries, "phy" = as per physical dispatch
  const [cfg, setCfg] = useState(null);       // working copy of the configuration (Admin Master edits it live)
  const [customerToAdd, setCustomerToAdd] = useState("");
  const [mapSearch, setMapSearch] = useState("");
  const [mapOnlyUnmapped, setMapOnlyUnmapped] = useState(false);
  const [tatSearch, setTatSearch] = useState("");
  const [savedJson, setSavedJson] = useState("");
  const [ver, setVer] = useState(0);          // bumps when the configuration is replaced
  const dirtyRef = useRef(false);             // unsaved Admin Master edits must survive an upload / dataset refresh
  const forceCfgRef = useRef(false);

  const loadBoot = useCallback(async (selectId) => {
    const b = await api.get("/card-tracker/config");
    setBoot(b);
    setDatasetId((cur) => selectId ?? (b.datasets.some((d) => d.id === cur) ? cur : b.datasets[0]?.id ?? null));
    return b;
  }, []);

  useEffect(() => { loadBoot().catch((e) => toast(e.message)); }, [loadBoot]);

  useEffect(() => {
    if (!boot?.config) return;
    if (dirtyRef.current && !forceCfgRef.current) return;
    forceCfgRef.current = false;
    setCfg(clone(boot.config));
    setSavedJson(JSON.stringify(boot.config));
    setTop6(!!boot.config.rules?.top6);
    setVer((v) => v + 1);
  }, [boot]);

  useEffect(() => {
    if (!datasetId) { setData(null); return; }
    setLoading(true);
    api.get(`/card-tracker/datasets/${datasetId}`)
      .then((d) => setData(d))
      .catch((e) => { setData(null); toast(e.message); })
      .finally(() => setLoading(false));
  }, [datasetId]);

  useEffect(() => {
    const timer = setTimeout(() => setFlt((current) => current.q === searchDraft ? current : { ...current, q: searchDraft }), 160);
    return () => clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => { setQueuePage(0); }, [tab, flt, datasetId, view]);

  const rows = data?.rows;
  const bankNames = useMemo(() => [...new Set((rows || []).map((r) => r.cust))].sort(), [rows]);
  const AO = useMemo(() => Date.parse(`${asOn}Z`) || Date.now(), [asOn]);
  const dirty = !!cfg && JSON.stringify(cfg) !== savedJson;
  dirtyRef.current = dirty;

  /* ---------- rules engine (everything comes from the configuration) ---------- */
  const engine = useMemo(() => {
    if (!cfg) return null;
    const thr = Number(cfg.rules.threshold) || 0;
    const dc = splitList(cfg.rules.dcStatuses).map((s) => s.toLowerCase());
    const dpList = splitList(cfg.rules.dispatchedStatuses || "Matched");
    const dp = dpList.map((s) => s.toLowerCase());
    const isDispatched = (r) => dp.includes(r.del.trim().toLowerCase());
    const dpText = `Delivery Status ${dpList.join(", ")}`;
    const mapIdx = new Map(cfg.map.map((m) => [m[0], [m[1], m[2]]]));
    let ren = null;
    try { if (cfg.orderTypes.renewalPattern) ren = new RegExp(cfg.orderTypes.renewalPattern, "i"); } catch { ren = null; }
    const { defaultLabel, renewalLabel } = cfg.orderTypes;
    const tatByBank = new Map();
    cfg.tat.forEach((tat) => {
      if (!tatByBank.has(tat[0])) tatByBank.set(tat[0], []);
      tatByBank.get(tat[0]).push(tat);
    });
    const resolvedTat = new Map();

    const tatFor = (r) => {
      const m = mapIdx.get(r.cust);
      if (!m || !m[0]) return null;
      const isRenewal = !!(ren && ren.test(r.fn));
      const cacheKey = `${r.cust}\u0000${isRenewal ? "renewal" : "default"}`;
      if (resolvedTat.has(cacheKey)) return resolvedTat.get(cacheKey);
      const od = isRenewal ? renewalLabel : defaultLabel;
      const bankRows = tatByBank.get(m[0]) || [];
      const f = (product, order) => bankRows.find((t) => (!product || t[1] === product) && (!order || t[2] === order));
      const match = f(m[1], od) || f(m[1], defaultLabel) || f(null, od) || f(null, null) || null;
      resolvedTat.set(cacheKey, match);
      return match;
    };

    const enr = (r) => {
      const out = { ...r, bk: r.fq <= thr ? 1 : 2, ag: r.ts == null ? 0 : (AO - r.ts) / 36e5, tt: "No TAT", due: "" };
      const t = tatFor(r);
      if (t && r.pd != null) {
        const [h, m] = (t[4] || "17:30").split(":");
        const due = r.pd + t[3] * DAY + (+h * 60 + +m) * 6e4;
        const d = AO - due;
        out.tt = d > 0 ? "Breach" : -d < DAY ? "Due <=24h" : "OK";
        out.due = fdt(due);
      }
      return out;
    };

    const prio = cfg.priorities.map(([label, pat]) => { let re = null; try { re = new RegExp(pat, "i"); } catch { re = null; } return [label, re]; });
    return { thr, dc, enr, prio, isDispatched, dpText };
  }, [cfg, AO]);

  // P = QC completed is 0 or below file qty; D = QC started and delivery status is one of the "DC pending" statuses
  const S = useMemo(() => {
    if (!engine || !rows) return null;
    // Physical view (Fulfilment + Dispatch only) lists dispatched rows, as set in Card Tracker Master
    const base = view === "phy" ? rows.filter(engine.isDispatched) : rows;
    return {
      P: rows.filter((r) => r.qc < r.fq).map(engine.enr), // Production always follows SAP entries
      D: base.filter((r) => r.qc > 0 && (view === "phy" || engine.dc.includes(r.del.toLowerCase()))).map(engine.enr),
    };
  }, [engine, rows, view]);

  // Dispatched, but QC or fulfilment entry still pending in SAP
  const missed = useMemo(() => (!engine || !rows ? [] : rows.filter((r) =>
    engine.isDispatched(r) && (r.qc < r.fq || !(r.ful > 0)))), [engine, rows]);

  const orderedQueues = useMemo(() => {
    if (!S) return { P: [], D: [] };
    const pdv = (r) => r.pd ?? Infinity;
    return {
      P: [...S.P].sort((a, b) => a.bk - b.bk || pdv(a) - pdv(b) || cmp(a.cust, b.cust) || cmp(a.pa, b.pa) || cmp(a.fa, b.fa)),
      D: [...S.D].sort((a, b) => pdv(a) - pdv(b) || cmp(a.cust, b.cust) || cmp(a.pa, b.pa) || cmp(a.fa, b.fa)),
    };
  }, [S]);

  const filteredQueues = useMemo(() => {
    const q = flt.q.trim().toLowerCase();
    const matches = (r, kind) =>
      (!flt.bank || r.cust === flt.bank) &&
      (!flt.bk || String(r.bk) === flt.bk) &&
      (kind === "P" || flt.fu === "all" || (flt.fu === "Yes") === (r.ful > 0)) &&
      (!flt.br || r.tt === "Breach") &&
      (!q || (r.fn + r.pa + r.fa).toLowerCase().includes(q));
    return {
      P: orderedQueues.P.filter((row) => matches(row, "P")),
      D: orderedQueues.D.filter((row) => matches(row, "D")),
    };
  }, [orderedQueues, flt]);

  const summaryAggregates = useMemo(() => {
    const stageLists = S ? { P: S.P, F: S.D.filter((r) => !(r.ful > 0)), D: S.D.filter((r) => r.ful > 0) } : null;
    if (!stageLists || !rows) return { banks: [], stages: { P: null, F: null, D: null } };
    const makeStat = () => ({ parents: new Set(), cards: 0, oldest: null });
    const totals = { P: makeStat(), F: makeStat(), D: makeStat() };
    const banks = new Map();
    for (const key of ["P", "F", "D"]) {
      const cardQty = (r) => key === "P" ? r.fq - r.qc : r.fq;
      for (const r of stageLists[key]) {
        let bank = banks.get(r.cust);
        if (!bank) { bank = { P: makeStat(), F: makeStat(), D: makeStat() }; banks.set(r.cust, bank); }
        for (const stat of [bank[key], totals[key]]) {
          stat.parents.add(r.pa);
          stat.cards += cardQty(r);
          if (r.pd != null && (stat.oldest == null || r.pd < stat.oldest)) stat.oldest = r.pd;
        }
      }
    }
    const finish = (stat) => ({ pa: stat.parents.size, c: stat.cards, o: stat.oldest });
    return {
      banks: [...banks.entries()].sort(([a], [b]) => cmp(a, b)).map(([name, stats]) => ({ name, stats: { P: finish(stats.P), F: finish(stats.F), D: finish(stats.D) } })),
      stages: { P: finish(totals.P), F: finish(totals.F), D: finish(totals.D) },
    };
  }, [S, rows]);

  const dispatchAggregates = useMemo(() => {
    if (!S || !engine || !cfg) return { dates: [], keys: [], rows: [], totals: {}, total: 0 };
    const groups = {}, dates = new Set(), labelCache = {};
    const labelFor = (row) => {
      if (labelCache[row.cust]) return labelCache[row.cust];
      for (const [label, re] of engine.prio) if (re && re.test(row.cust)) return (labelCache[row.cust] = label);
      return (labelCache[row.cust] = "OTHERS");
    };
    S.D.forEach((row) => {
      if (row.pd == null) return;
      const key = top6 || !cfg.priorities.length ? row.cust : labelFor(row); // no priority rules: one line per customer
      const group = (groups[key] = groups[key] || { total: 0, byDate: {} });
      group.byDate[row.pd] = (group.byDate[row.pd] || 0) + row.fq;
      group.total += row.fq;
      dates.add(row.pd);
    });
    const keys = top6
      ? Object.keys(groups).sort((a, b) => groups[b].total - groups[a].total).slice(0, 6)
      : cfg.priorities.length ? cfg.priorities.map((priority) => priority[0]).concat(groups.OTHERS ? ["OTHERS"] : []) : Object.keys(groups).sort(cmp);
    const totals = {};
    let total = 0;
    const resultRows = keys.map((key) => {
      const group = groups[key] || { total: 0, byDate: {} };
      total += group.total;
      return { key, total: group.total, byDate: group.byDate };
    });
    const orderedDates = [...dates].sort((a, b) => a - b);
    orderedDates.forEach((date) => {
      totals[date] = resultRows.reduce((sum, row) => sum + (row.byDate[date] || 0), 0);
    });
    return { dates: orderedDates, keys, rows: resultRows, totals, total };
  }, [S, engine, top6, cfg?.priorities]);

  /* ---------- actions ---------- */
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const r = await api.upload("/card-tracker/datasets", form);
      await loadBoot(r.dataset.id);
      toast(`Loaded ${fmt(r.dataset.row_count)} rows from ${r.dataset.file_name}`);
    } catch (e) {
      toast(e.message);
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const removeDataset = async () => {
    const d = boot.datasets.find((x) => x.id === datasetId);
    if (!d || !window.confirm(`Delete tracker data "${d.file_name}" permanently?`)) return;
    try { await api.del(`/card-tracker/datasets/${d.id}`); setDatasetId(null); await loadBoot(); toast("Dataset deleted"); }
    catch (e) { toast(e.message); }
  };

  const saveCfg = async () => {
    setSaving(true);
    try {
      const r = await api.put("/card-tracker/config", { ...cfg, rules: { ...cfg.rules, top6 } });
      setCfg(clone(r.config));
      setSavedJson(JSON.stringify(r.config));
      setVer((v) => v + 1);
      toast("Settings saved");
    } catch (e) { toast(e.message); } finally { setSaving(false); }
  };

  // TAT master from a sheet: columns A-E = Bank, Product, Order type, T+N, TAT time (a header row is skipped)
  const importTat = async (file) => {
    if (!file) return;
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: true });
      const normalizeHeader = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const headerIndex = data.findIndex((row) => row.some((value) => ["bank", "bankname", "customer", "customername", "tatbank"].includes(normalizeHeader(value))));
      const header = headerIndex >= 0 ? data[headerIndex].map(normalizeHeader) : [];
      const findColumn = (names, fallback) => {
        const index = header.findIndex((value) => names.includes(value));
        return index >= 0 ? index : fallback;
      };
      const col = {
        bank: findColumn(["bank", "bankname", "tatbank"], 0),
        product: findColumn(["product", "productname"], 1),
        order: findColumn(["ordertype", "type"], 2),
        days: findColumn(["tn", "tatdays", "days"], 3),
        time: findColumn(["tattime", "cutofftime", "time"], 4),
        customer: header.findIndex((value) => ["customer", "customername", "customernamefiletrack"].includes(value)),
      };
      const toTime = (v) => {
        if (typeof v === "number") { const s = Math.round((v % 1) * 1440); return `${p2(Math.floor(s / 60))}:${p2(s % 60)}`; }
        const m = String(v).match(/(\d{1,2}):(\d{2})/);
        return m ? `${p2(m[1])}:${m[2]}` : "";
      };
      const rows = data.filter((_, index) => index !== headerIndex);
      const list = rows
        .filter((r) => String(r[col.bank]).trim() && String(r[col.days]).trim() !== "" && Number.isFinite(Number(r[col.days])))
        .map((r) => [String(r[col.bank]).trim(), String(r[col.product]).trim(), String(r[col.order]).trim(), Number(r[col.days]), toTime(r[col.time])]);
      if (!list.length) return toast("No TAT rows found. Columns: Bank, Product, Order type, T+N, TAT time");
      const importedMappings = col.customer >= 0 ? rows
        .filter((r) => String(r[col.customer] || "").trim() && String(r[col.bank] || "").trim())
        .map((r) => [String(r[col.customer]).trim(), String(r[col.bank]).trim(), String(r[col.product] || "").trim()]) : [];
      upd((c) => {
        c.tat = list;
        if (importedMappings.length) {
          const byCustomer = new Map(c.map.map((m) => [m[0], m]));
          importedMappings.forEach(([customer, bank, product]) => byCustomer.set(customer, [customer, bank, product]));
          c.map = [...byCustomer.values()];
          const importedNames = new Set(importedMappings.map(([customer]) => customer));
          c.mapHidden = (c.mapHidden || []).filter((customer) => !importedNames.has(customer));
        }
      });
      toast(`Imported ${list.length} TAT rows${importedMappings.length ? ` and ${importedMappings.length} customer mappings` : ""}. Press Save settings to keep them`);
    } catch (e) { toast(`Could not read the file: ${e.message}`); }
    if (tatRef.current) tatRef.current.value = "";
  };

  const importCustomerNames = async (file) => {
    if (!file) return;
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true });
      const normalizeHeader = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const headerIndex = data.findIndex((row) => row.some((value) => ["customer", "customername", "customernamefiletrack"].includes(normalizeHeader(value))));
      let columnIndex = -1;
      let startIndex = 0;
      if (headerIndex >= 0) {
        columnIndex = data[headerIndex].findIndex((value) => ["customer", "customername", "customernamefiletrack"].includes(normalizeHeader(value)));
        startIndex = headerIndex + 1;
      } else {
        const usedColumns = [...new Set(data.flatMap((row) => row.map((value, index) => String(value || "").trim() ? index : -1).filter((index) => index >= 0)))];
        if (usedColumns.length !== 1) return toast("Use a one-column customer list or include a Customer Name column header.");
        columnIndex = usedColumns[0];
      }
      const names = [...new Set(data.slice(startIndex).map((row) => String(row[columnIndex] || "").trim()).filter(Boolean))];
      if (!names.length) return toast("No customer names found in the uploaded file.");
      const existing = new Set(cfg.map.map((row) => row[0].toLowerCase()));
      const newNames = names.filter((name) => !existing.has(name.toLowerCase()));
      upd((c) => {
        newNames.forEach((name) => c.map.push([name, "", ""]));
        const imported = new Set(names.map((name) => name.toLowerCase()));
        c.mapHidden = (c.mapHidden || []).filter((name) => !imported.has(name.toLowerCase()));
      });
      toast(`Imported ${newNames.length} new customer name(s). Assign Bank and Product, then save settings.`);
    } catch (e) { toast(`Could not read the customer list: ${e.message}`); }
    if (customerRef.current) customerRef.current.value = "";
  };

  const upd = (fn) => setCfg((c) => { const n = clone(c); fn(n); return n; });

  /* ---------- gates ---------- */
  if (!boot || !cfg) {
    return (
      <div className="ck-card ct-loading-card">
        <div className="ct-loading-spinner" aria-hidden="true" />
        <div>
          <div className="ct-loading-title">Loading Card Job Tracker</div>
          <p className="mt">Fetching configuration and available datasets…</p>
        </div>
      </div>
    );
  }

  const isAdmin = user.is_admin;
  const tabs = TABS;
  const activeDs = boot.datasets.find((d) => d.id === datasetId);
  const hasActiveQueueFilters = !!(flt.bank || flt.bk || (tab === "ful" && flt.fu !== "all") || flt.br || searchDraft);
  const resetQueueFilters = () => {
    setFlt({ bank: "", bk: "", fu: "all", br: false, q: "" });
    setSearchDraft("");
  };

  const heroHeader = (
    <header className="ct-hero no-print">
      <div className="ct-hero-brand">
        <div className="ct-hero-emblem" aria-hidden="true">
          <CreditCard size={22} strokeWidth={2.2} />
        </div>
        <div>
          <div className="ct-hero-title-row">
            <h1>Card Job Tracker</h1>
            {activeDs && (
              <span className="ct-live-pill" title="Active File Track dataset loaded">
                <span className="ct-live-dot" aria-hidden="true" />
                <span>Live Dataset</span>
              </span>
            )}
            {isAdmin && dirty && (
              <span className="ct-chip t-am">Unsaved config</span>
            )}
          </div>
          <p className="ct-hero-sub">
            File Track SLA monitor across Production QC, Fulfilment &amp; Dispatch pipelines
          </p>
        </div>
      </div>

      <div className="ct-hero-actions">
        {isAdmin && dirty && (
          <button className="pri" disabled={saving} onClick={saveCfg}>
            <Save size={15} aria-hidden="true" />
            <span>{saving ? "Saving..." : "Save settings"}</span>
          </button>
        )}
        {isAdmin && data && (
          <button className="dg" onClick={removeDataset}>
            <Trash2 size={15} aria-hidden="true" />
            <span>Delete dataset</span>
          </button>
        )}
        <button className="pri" disabled={busy} onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden="true" />
          <span>{busy ? "Uploading..." : "Upload File Track (.xlsx)"}</span>
        </button>
        <input ref={fileRef} type="file" accept=".xlsx,.xlsm,.xls,.csv" hidden onChange={(e) => upload(e.target.files?.[0])} />
      </div>
    </header>
  );

  const toolbar = (
    <>
      {heroHeader}
      <div className="ct-toolbar no-print">
        <div className="ct-toolbar-controls">
          {boot.datasets.length > 0 && (
            <label className="ct-field-dataset">
              <span className="ct-lbl"><Database size={13} aria-hidden="true" /> Dataset</span>
              <select value={datasetId ?? ""} onChange={(e) => setDatasetId(e.target.value)}>
                {boot.datasets.map((d) => <option key={d.id} value={d.id}>{d.file_name} | {fmt(d.row_count)} rows</option>)}
              </select>
            </label>
          )}
          <label className="ct-field-ason">
            <span className="ct-lbl"><CalendarClock size={13} aria-hidden="true" /> As on</span>
            <input type="datetime-local" value={asOn} onChange={(e) => e.target.value && setAsOn(e.target.value)} />
          </label>
          {activeDs && (
            <div className="ct-ds-meta" title={`Sheet: ${activeDs.sheet_name || "-"}`}>
              <span className="ct-meta-pill"><FileSpreadsheet size={12} aria-hidden="true" /> {fmt(activeDs.row_count)} rows</span>
              {activeDs.min_date && activeDs.max_date && (
                <span className="ct-meta-pill subtle">{activeDs.min_date} → {activeDs.max_date}</span>
              )}
              {activeDs.sheet_name && (
                <span className="ct-meta-pill subtle">Sheet: {activeDs.sheet_name}</span>
              )}
              {activeDs.previous_file_name && (
                <span className="ct-meta-pill subtle" title={`Previous snapshot: ${activeDs.previous_file_name}`}>
                  Previous: {activeDs.previous_file_name}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );

  const setupMissing = [
    cfg.rules.threshold ? "" : "qty bucket cut-off",
    splitList(cfg.rules.dcStatuses).length ? "" : "\"DC pending\" delivery statuses",
  ].filter(Boolean);
  const setupBanner = setupMissing.length > 0 && (
    <div className="ct-warn no-print" role="alert">
      <div className="ct-warn-ico" aria-hidden="true"><AlertTriangle size={18} /></div>
      <div>
        <b>Setup incomplete:</b> {setupMissing.join(", ")} not set yet.{" "}
        <span className="ct-warn-hint">
          {isAdmin ? "Fill them in Admin Dashboard > Card Tracker Master." : "Ask an administrator to set them in Admin Dashboard > Card Tracker Master."}
        </span>
      </div>
    </div>
  );

  const tabCountFor = (k) => {
    if (!S) return null;
    if (k === "pro") return S.P.length;
    if (k === "ful") return S.D.length;
    return null;
  };

  const showViewSwitch = !!data && !!S && tab !== "pro";

  const tabBar = (
    <div className="ct-nav-shell no-print">
      <div className="tabs" role="tablist" aria-label="Tracker stages">
        {tabs.map(([k, l]) => {
          const Icon = TAB_ICONS[k];
          const cnt = tabCountFor(k);
          const active = tab === k;
          return (
            <button key={k} type="button" role="tab" aria-selected={active} className={active ? "on" : ""} onClick={() => setTab(k)}>
              <Icon size={15} aria-hidden="true" />
              <span>{view === "phy" && k === "ful" ? "Dispatched Files" : view === "phy" && k === "dis" ? "Dispatched Matrix" : l}</span>
              {cnt != null && <span className="ct-tab-count">{fmt(cnt)}</span>}
            </button>
          );
        })}
      </div>

      {showViewSwitch && (
        <div className="ct-view-switch" role="group" aria-label="Tracker view">
          <span className="ct-view-label">Perspective</span>
          <div className="ct-seg">
            <button type="button" aria-pressed={view === "sap"} className={view === "sap" ? "on" : ""} onClick={() => setView("sap")}>
              <Eye size={13} aria-hidden="true" />
              <span>Dispatch pending</span>
            </button>
            <button type="button" aria-pressed={view === "phy"} className={view === "phy" ? "on" : ""} onClick={() => setView("phy")}>
              <CheckCheck size={13} aria-hidden="true" />
              <span>Dispatched</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  /* ---------- Dispatched Logic Master ---------- */
  const vDispatchedMaster = () => (
      <div className="ck-card">
        <div className="ct-card-head">
          <div className="ct-card-title">
            <span className="ct-icon-box ok"><Truck size={16} aria-hidden="true" /></span>
            <div>
              <h3>Dispatched Logic</h3>
              <p className="ct-card-sub">Used only by the Dispatched view. Dispatch pending uses Card Tracker Master.</p>
            </div>
          </div>
          <div className="ck-row">
            {dirty && <span className="ct-chip t-am">Unsaved changes</span>}
            <button className="sm pri" disabled={!dirty || saving} onClick={saveCfg}>
              <Save size={14} aria-hidden="true" />
              <span>{saving ? "Saving…" : "Save settings"}</span>
            </button>
          </div>
        </div>
        <div className="ct-g2" style={{ marginBottom: 0 }}>
          <label style={{ marginBottom: 0 }}>Delivery Status treated as "Dispatched" (comma separated)
            <input value={cfg.rules.dispatchedStatuses || ""} placeholder="Matched" onChange={(e) => upd((c) => { c.rules.dispatchedStatuses = e.target.value; })} />
          </label>
        </div>
      </div>
  );

  /* ---------- Admin Master (works without data too) ---------- */
  const vAdmin = () => {
    const hiddenCustomers = new Set(cfg.mapHidden || []);
    const allCustomerNames = [...new Set(cfg.map.map((m) => m[0]).concat((rows || []).map((r) => r.cust), cfg.mapHidden || []).filter(Boolean))].sort();
    const custNames = allCustomerNames.filter((name) => !hiddenCustomers.has(name));
    const availableCustomers = allCustomerNames.filter((name) => hiddenCustomers.has(name));
    const newCustomerName = customerToAdd.trim();
    const mapIdx = new Map(cfg.map.map((m) => [m[0], m]));
    const banks = [...new Set(cfg.tat.map((t) => t[0]))].sort();
    const products = [...new Set(cfg.tat.map((t) => t[1]).filter(Boolean))].sort();
    const unmapped = cfg.tat.length ? custNames.filter((name) => !mapIdx.get(name)?.[1]) : [];
    const mapQ = mapSearch.trim().toLowerCase();
    const visibleCustNames = custNames.filter((name) => {
      const row = mapIdx.get(name) || [name, "", ""];
      const isUnmapped = cfg.tat.length > 0 && !row[1];
      if (mapOnlyUnmapped && !isUnmapped) return false;
      if (mapQ && !`${name} ${row[1]} ${row[2]}`.toLowerCase().includes(mapQ)) return false;
      return true;
    });
    const tatQ = tatSearch.trim().toLowerCase();
    const visibleTatRows = cfg.tat
      .map((t, origIdx) => ({ t, origIdx }))
      .filter(({ t }) => !tatQ || `${t[0]} ${t[1]} ${t[2]}`.toLowerCase().includes(tatQ));

    const setMap = (name, idx, value) => upd((c) => {
      let row = c.map.find((item) => item[0] === name);
      if (!row) { row = [name, "", ""]; c.map.push(row); }
      row[idx] = value;
    });
    const sel = (options, value, onChange) => (
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {["", ...options].map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    );

    return <>
      <div className="ct-master-bar">
        <div className="ct-master-stats">
          <span className="ct-meta-pill"><Layers size={12} aria-hidden="true" /> {custNames.length} Customers</span>
          <span className="ct-meta-pill"><Clock size={12} aria-hidden="true" /> {cfg.tat.length} TAT rules</span>
          <span className="ct-meta-pill"><Star size={12} aria-hidden="true" /> {cfg.priorities.length} Priorities</span>
          {dirty ? <span className="ct-chip t-am">Unsaved changes</span> : <span className="ct-chip t-ok">All saved</span>}
        </div>
        <button className="sm pri" disabled={!dirty || saving} onClick={saveCfg}>
          <Save size={14} aria-hidden="true" />
          <span>{saving ? "Saving…" : "Save settings"}</span>
        </button>
      </div>

      {unmapped.length > 0 && (
        <div className="ct-warn" role="alert">
          <div className="ct-warn-ico" aria-hidden="true"><AlertTriangle size={18} /></div>
          <div>
            <b>{unmapped.length} customer name(s) not mapped to the TAT master</b> (no TAT shown): {unmapped.join("; ")}
          </div>
        </div>
      )}

      <div className="ct-g2">
        <div className="ck-card">
          <div className="ct-card-head">
            <div className="ct-card-title">
              <span className="ct-icon-box ac"><Sliders size={16} aria-hidden="true" /></span>
              <div>
                <h3>Rules</h3>
                <p className="ct-card-sub">Bucket threshold &amp; delivery status criteria</p>
              </div>
            </div>
          </div>
          <label>Qty bucket cut-off on File Qty (&lt;= goes to Bucket 1)
            <input type="text" inputMode="decimal" min="1" value={cfg.rules.threshold || ""} onChange={(e) => upd((c) => { c.rules.threshold = Number(e.target.value) || 0; })} />
          </label>
          <label>Delivery Status treated as "DC pending" (comma separated)
            <input value={cfg.rules.dcStatuses} onChange={(e) => upd((c) => { c.rules.dcStatuses = e.target.value; })} />
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
            <button className="sm pri" disabled={!dirty || saving} onClick={saveCfg}>
              <Save size={14} aria-hidden="true" />
              <span>{saving ? "Saving…" : "Save settings"}</span>
            </button>
          </div>
        </div>

        <div className="ck-card">
          <div className="ct-card-head">
            <div className="ct-card-title">
              <span className="ct-icon-box am"><Star size={16} aria-hidden="true" /></span>
              <div>
                <h3>Priority Customers (dispatch matrix)</h3>
                <p className="ct-card-sub">Label + regex matched on the customer name</p>
              </div>
            </div>
            <span className="ct-meta-pill">{cfg.priorities.length} rules</span>
          </div>
          <div className="scroll" style={{ maxHeight: 240 }}>
            <table className="ct-table">
              <thead><tr><th>Label</th><th>Regex pattern</th><th style={{ width: 64 }} /></tr></thead>
              <tbody>
                {cfg.priorities.map((p, i) => (
                  <tr key={`${ver}-${i}`}>
                    <td><input value={p[0]} placeholder="Label" onChange={(e) => upd((c) => { c.priorities[i][0] = e.target.value; })} /></td>
                    <td><input value={p[1]} placeholder="Regex pattern" onChange={(e) => upd((c) => { c.priorities[i][1] = e.target.value; })} /></td>
                    <td style={{ textAlign: "right" }}>
                      <button className="sm dg ct-icon-btn" title="Delete priority" aria-label="Delete priority" onClick={() => upd((c) => { c.priorities.splice(i, 1); })}>
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!cfg.priorities.length && (
                  <tr><td colSpan={3} className="mt" style={{ textAlign: "center", padding: 18 }}>No priority rules configured yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <button className="sm" style={{ marginTop: 10 }} onClick={() => upd((c) => { c.priorities.push(["", ""]); })}>
            <Plus size={14} aria-hidden="true" />
            <span>Add priority</span>
          </button>
        </div>
      </div>

      <div className="ck-card">
        <div className="ct-card-head">
          <div className="ct-card-title">
            <span className="ct-icon-box ac"><Link2 size={16} aria-hidden="true" /></span>
            <div>
              <h3>Customer → TAT master mapping</h3>
              <p className="ct-card-sub">Map File Track customer names to TAT master bank &amp; product</p>
            </div>
          </div>
          <div className="ck-row" style={{ gap: 6 }}>
            <span className="ct-meta-pill">{custNames.length} listed</span>
            {unmapped.length > 0 && <span className="ct-chip t-am">{unmapped.length} unmapped</span>}
          </div>
        </div>

        <div className="ct-master-subbar">
          <div className="ck-row" style={{ justifyContent: "space-between" }}>
            <div className="ck-row">
              <button className="sm" onClick={() => customerRef.current?.click()}>
                <Upload size={14} aria-hidden="true" />
                <span>Import customer names</span>
              </button>
              <input ref={customerRef} type="file" accept=".xlsx,.xlsm,.xls,.csv" hidden onChange={(e) => importCustomerNames(e.target.files?.[0])} />
              <span className="mt">Upload a one-column customer list or a sheet with a Customer Name header.</span>
            </div>
            <div className="ck-row">
              <div className="ct-mini-search">
                <Search size={13} className="ct-mini-search-ico" aria-hidden="true" />
                <input value={mapSearch} placeholder="Filter customers…" onChange={(e) => setMapSearch(e.target.value)} />
                {mapSearch && (
                  <button type="button" className="ct-mini-clear" aria-label="Clear customer filter" onClick={() => setMapSearch("")}>
                    <X size={12} />
                  </button>
                )}
              </div>
              {cfg.tat.length > 0 && (
                <label className={`ct-check ct-check-pill sm ${mapOnlyUnmapped ? "active" : ""}`}>
                  <input type="checkbox" checked={mapOnlyUnmapped} onChange={(e) => setMapOnlyUnmapped(e.target.checked)} />
                  <span>Unmapped only</span>
                </label>
              )}
            </div>
          </div>
          <div className="ck-row ct-add-row">
            <input
              list="ct-hidden-customers"
              placeholder="Enter customer name as it appears in File Track"
              value={customerToAdd}
              onChange={(e) => setCustomerToAdd(e.target.value)}
            />
            <datalist id="ct-hidden-customers">{availableCustomers.map((name) => <option key={name} value={name} />)}</datalist>
            <button className="sm" disabled={!newCustomerName || custNames.includes(newCustomerName)} onClick={() => {
              upd((c) => {
                c.mapHidden = (c.mapHidden || []).filter((name) => name !== newCustomerName);
                if (!c.map.some((row) => row[0] === newCustomerName)) c.map.push([newCustomerName, "", ""]);
              });
              setCustomerToAdd("");
            }}>
              <UserPlus size={14} aria-hidden="true" />
              <span>Add customer mapping</span>
            </button>
          </div>
        </div>

        <div className="scroll" style={{ maxHeight: 340 }}>
          <table className="ct-table">
            <thead><tr><th>Customer name (File Track)</th><th>TAT master bank</th><th>Product</th><th style={{ width: 64 }} /></tr></thead>
            <tbody>
              {visibleCustNames.map((name) => {
                const row = mapIdx.get(name) || [name, "", ""];
                const isUnmapped = cfg.tat.length > 0 && !row[1];
                return <tr key={name} className={isUnmapped ? "ct-row-unmapped" : ""}>
                  <td>
                    <span className="ct-cust-cell">
                      {isUnmapped && <span className="ct-dot am" title="Not mapped to TAT master bank" />}
                      <span>{name}</span>
                    </span>
                  </td>
                  <td>{sel(banks, row[1], (value) => setMap(name, 1, value))}</td>
                  <td>{sel(products, row[2], (value) => setMap(name, 2, value))}</td>
                  <td style={{ textAlign: "right" }}>
                    <button className="sm dg ct-icon-btn" title="Remove mapping" aria-label="Remove mapping" onClick={() => upd((c) => {
                      c.map = c.map.filter((item) => item[0] !== name);
                      c.mapHidden = [...new Set([...(c.mapHidden || []), name])];
                    })}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </td>
                </tr>;
              })}
              {!visibleCustNames.length && (
                <tr><td colSpan={4} className="mt" style={{ textAlign: "center", padding: 20 }}>
                  {custNames.length ? "No customers match your filter." : "No customer names yet. Import a list or upload a File Track report."}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ck-card" style={{ marginBottom: 0 }}>
        <div className="ct-card-head">
          <div className="ct-card-title">
            <span className="ct-icon-box ok"><Clock size={16} aria-hidden="true" /></span>
            <div>
              <h3>TAT master (T+N and cut-off time of the first lot)</h3>
              <p className="ct-card-sub">Columns: Bank, Product, Order type, T+N, TAT time. Add an optional Customer Name column to import mappings in bulk.</p>
            </div>
          </div>
          <div className="ck-row">
            <div className="ct-mini-search">
              <Search size={13} className="ct-mini-search-ico" aria-hidden="true" />
              <input value={tatSearch} placeholder="Filter bank / product…" onChange={(e) => setTatSearch(e.target.value)} />
              {tatSearch && (
                <button type="button" className="ct-mini-clear" aria-label="Clear TAT filter" onClick={() => setTatSearch("")}>
                  <X size={12} />
                </button>
              )}
            </div>
            <span className="ct-meta-pill">{cfg.tat.length} rows</span>
            <button className="sm" onClick={() => tatRef.current?.click()}>
              <FileSpreadsheet size={14} aria-hidden="true" />
              <span>Import TAT master from Excel</span>
            </button>
            <input ref={tatRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => importTat(e.target.files?.[0])} />
          </div>
        </div>
        <div className="scroll" style={{ maxHeight: 420 }}>
          <table className="ct-table">
            <thead><tr><th>Bank</th><th>Product</th><th>Order type</th><th>T+N</th><th>TAT time</th><th style={{ width: 64 }} /></tr></thead>
            <tbody>
              {visibleTatRows.map(({ t, origIdx }) => (
                <tr key={`${ver}-${origIdx}`}>
                  <td><input value={t[0]} onChange={(e) => upd((c) => { c.tat[origIdx][0] = e.target.value; })} /></td>
                  <td><input value={t[1]} onChange={(e) => upd((c) => { c.tat[origIdx][1] = e.target.value; })} /></td>
                  <td><input value={t[2]} onChange={(e) => upd((c) => { c.tat[origIdx][2] = e.target.value; })} /></td>
                  <td><input type="text" inputMode="decimal" min="0" style={{ width: 76 }} value={t[3]} onChange={(e) => upd((c) => { c.tat[origIdx][3] = Number(e.target.value) || 0; })} /></td>
                  <td><input type="time" value={t[4]} onChange={(e) => upd((c) => { c.tat[origIdx][4] = e.target.value; })} /></td>
                  <td style={{ textAlign: "right" }}>
                    <button className="sm dg ct-icon-btn" title="Delete TAT row" aria-label="Delete TAT row" onClick={() => upd((c) => { c.tat.splice(origIdx, 1); })}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
              {!visibleTatRows.length && (
                <tr><td colSpan={6} className="mt" style={{ textAlign: "center", padding: 20 }}>
                  {cfg.tat.length ? "No TAT rows match your filter." : "No TAT rows configured. Import from Excel or add a row below."}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <button className="sm" style={{ marginTop: 10 }} onClick={() => upd((c) => { c.tat.push(["", "", cfg.orderTypes.defaultLabel, 0, "17:30"]); })}>
          <Plus size={14} aria-hidden="true" />
          <span>Add TAT row</span>
        </button>
      </div>
    </>;
  };

  if (adminMasterOnly) return (
    <>
      <div className="ct-nav-shell ct-nav-compact">
        <div className="tabs" role="tablist" aria-label="Card Tracker Master sections">
          <button type="button" role="tab" aria-selected={adminMasterTab === "tracker"} className={adminMasterTab === "tracker" ? "on" : ""} onClick={() => setAdminMasterTab("tracker")}>
            <Sliders size={14} aria-hidden="true" />
            <span>Card Tracker</span>
          </button>
          <button type="button" role="tab" aria-selected={adminMasterTab === "dispatch"} className={adminMasterTab === "dispatch" ? "on" : ""} onClick={() => setAdminMasterTab("dispatch")}>
            <Truck size={14} aria-hidden="true" />
            <span>Dispatch Logic</span>
          </button>
        </div>
      </div>
      {adminMasterTab === "dispatch" ? vDispatchedMaster() : vAdmin()}
    </>
  );


  /* ---------- data gates ---------- */
  if (!boot.datasets.length) {
    return <>{toolbar}{tabBar}{setupBanner}
      <div className={`ct-drop ${dragOn ? "on" : ""}`}
        role="button" tabIndex={0}
        onClick={() => !busy && fileRef.current?.click()}
        onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !busy) { e.preventDefault(); fileRef.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); setDragOn(true); }} onDragLeave={() => setDragOn(false)}
        onDrop={(e) => { e.preventDefault(); setDragOn(false); upload(e.dataTransfer.files?.[0]); }}>
        <div className="ct-drop-ico" aria-hidden="true">
          <UploadCloud size={30} strokeWidth={2} />
        </div>
        <h3>Upload the File Track report (.xlsx) to begin</h3>
        <p className="mt">Drop the file here or click to browse. Uploaded columns are read using the saved File Track setup.</p>
        <div className="ct-drop-formats">
          <span>.xlsx</span><span>.xlsm</span><span>.xls</span><span>.csv</span>
        </div>
        <div className="ct-drop-steps" aria-hidden="true">
          <span><b>1.</b> Upload workbook</span>
          <ArrowRight size={13} />
          <span><b>2.</b> Auto-apply TAT &amp; buckets</span>
          <ArrowRight size={13} />
          <span><b>3.</b> Track &amp; print checklists</span>
        </div>
      </div></>;
  }
  if (loading || !data || !S) {
    return <>{toolbar}{tabBar}{setupBanner}
      <div className="ck-card ct-loading-card">
        {loading && <div className="ct-loading-spinner" aria-hidden="true" />}
        <div>
          <div className="ct-loading-title">{loading ? "Loading tracker rows…" : "No data to show"}</div>
          <p className="mt">{loading ? "Preparing production, fulfilment, and dispatch queues." : "Select a dataset or upload a new File Track workbook."}</p>
        </div>
      </div>
    </>;
  }

  /* ---------- Production / Fulfilment pending ---------- */
  const queueRows = (kind) => {
    return kind === "pro" ? filteredQueues.P : filteredQueues.D;
  };

  const exportXlsx = (kind) => {
    const L = queueRows(kind);
    const o = L.map((r) => ({
      "Process Date": fd(r.pd), "Bank name": r.cust, "File name": r.fn, "Perso Audit Sheet No": r.pa, "File Audit Sheet No": r.fa,
      Qty: r.fq, "QC Qty": r.qc, "Ageing (Hrs)": Math.round(r.ag), "Qty bucket": r.bk === 1 ? `<=${engine.thr}` : `>${engine.thr}`,
      "TAT status": r.tt, "TAT due": r.due, "Completed Status": "",
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(o), "Checklist");
    XLSX.writeFile(wb, `Tracker_${view === "phy" && kind !== "pro" ? "Physical" : "SAP"}_${kind === "pro" ? "Production" : "Fulfilment"}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const vQueue = (kind) => {
    const K = kind === "pro";
    const banks = bankNames;
    const L = queueRows(kind);
    const totalInQueue = K ? S.P.length : S.D.length;
    const pageCount = Math.max(1, Math.ceil(L.length / QUEUE_PAGE_SIZE));
    const shown = L.slice(queuePage * QUEUE_PAGE_SIZE, (queuePage + 1) * QUEUE_PAGE_SIZE);
    const printRowsByPa = new Map();
    L.forEach((r) => {
      // Keep rows without a parent audit sheet separate; only merge explicit matching numbers.
      const paKey = String(r.pa ?? "").trim();
      const key = paKey ? paKey : `__row_${r.i}`;
      const existing = printRowsByPa.get(key);
      if (existing) existing.fq += r.fq;
      else printRowsByPa.set(key, { ...r });
    });
    const printRows = [...printRowsByPa.values()];
    const printSplitIndex = Math.ceil(printRows.length / 2);
    const printLeftRows = printRows.slice(0, printSplitIndex);
    const printRightRows = printRows.slice(printSplitIndex);
    const printRowCount = Math.max(printLeftRows.length, printRightRows.length);
    const stx = (r) => (!K && view === "phy" ? "Dispatched" : K ? (r.qc === 0 ? "QC Pending" : "Partial QC") : (r.ful > 0 ? "Fulfilled - DC pending" : "Fulfilment pending"));
    const stxTone = (r) => (!K && view === "phy" ? "ok" : K ? (r.qc === 0 ? "wr" : "am") : (r.ful > 0 ? "ok" : "am"));

    const body = [];
    let g = [];
    const flush = () => {
      if (g.length) body.push(
        <tr className="ct-subrow" key={`s${g[0].i}`}>
          <td colSpan={5}>Parent {g[0].pa} - {g.length} file(s) - Qty {fmt(sumBy(g, (r) => r.fq))}</td>
          <td className="no-print" colSpan={6} />
        </tr>);
      g = [];
    };
    shown.forEach((r) => {
      if (g.length && g[0].pa !== r.pa) flush();
      g.push(r);
      const TatIcon = TAT_ICON[r.tt];
      const rowSlaClass = r.tt === "Breach" ? "ct-row-breach" : r.tt === "Due <=24h" ? "ct-row-due" : "";
      body.push(
        <tr key={r.i} className={rowSlaClass}>
          <td className="ct-mono">{fd(r.pd)}</td>
          <td><b>{r.cust}</b></td>
          <td className="ct-fn no-print" title={r.fn}>{r.fn}</td>
          <td className="ct-mono">{r.pa}</td>
          <td className="ct-mono no-print">{r.fa}</td>
          <td className="ct-num ct-mono">{fmt(r.fq)}</td>
          <td className="ct-num ct-mono">{Math.round(r.ag)}</td>
          <td className="no-print"><span className={`ct-status-pill t-${stxTone(r)}`}>{stx(r)}</span></td>
          <td className="no-print"><span className="ct-bucket-pill">{r.bk === 1 ? `<=${engine.thr}` : `>${engine.thr}`}</span></td>
          <td className="no-print ct-num ct-mono">{fmt(r.qc)}</td>
          <td className="no-print">
            <span className="ct-tat-cell">
              <Chip tone={TAT_TONE[r.tt]} icon={TatIcon}>{r.tt}</Chip>
              {r.due && <span className="ct-due-txt">{r.due}</span>}
            </span>
          </td>
        </tr>);
    });
    flush();

    return <>
      <div className="ck-card ct-filter-card no-print">
        <div className="ct-filter-top">
          <div className="ct-filter-heading">
            <Filter size={14} aria-hidden="true" />
            <span>Queue Filters</span>
            <span className="ct-meta-pill subtle">
              {L.length === totalInQueue ? `${fmt(L.length)} records` : `${fmt(L.length)} of ${fmt(totalInQueue)} shown`}
            </span>
          </div>
          {hasActiveQueueFilters && (
            <button type="button" className="sm" onClick={resetQueueFilters}>
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
        <div className="ck-row ct-filter-row" style={{ alignItems: "flex-end" }}>
          <label>
            <span className="ct-lbl"><Building2 size={13} aria-hidden="true" /> Bank</span>
            <select value={flt.bank} onChange={(e) => setFlt({ ...flt, bank: e.target.value })}>
              <option value="">All banks</option>{banks.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label>
            <span className="ct-lbl"><Layers size={13} aria-hidden="true" /> Qty bucket</span>
            <select value={flt.bk} onChange={(e) => setFlt({ ...flt, bk: e.target.value })}>
              <option value="">All qty buckets</option>
              <option value="1">Bucket 1: File Qty &lt;= {engine.thr}</option>
              <option value="2">Bucket 2: File Qty &gt; {engine.thr}</option>
            </select>
          </label>
          {!K && (
            <label>
              <span className="ct-lbl"><PackageCheck size={13} aria-hidden="true" /> Fulfilment</span>
              <select value={flt.fu} onChange={(e) => setFlt({ ...flt, fu: e.target.value })}>
                <option value="all">Fulfilment: All</option><option value="Yes">Fulfilment: Yes</option><option value="No">Fulfilment: No</option>
              </select>
            </label>
          )}
          <label className="ct-search-wrap" style={{ flex: 1, minWidth: 220 }}>
            <span className="ct-lbl"><Search size={13} aria-hidden="true" /> Search</span>
            <div className="ct-input-ico-box">
              <Search size={15} className="ct-input-ico" aria-hidden="true" />
              <input value={searchDraft} placeholder="Search file / audit sheet" onChange={(e) => setSearchDraft(e.target.value)} />
              {searchDraft && (
                <button
                  type="button"
                  className="ct-input-clear"
                  aria-label="Clear search"
                  onClick={() => { setSearchDraft(""); setFlt((c) => ({ ...c, q: "" })); }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </label>
          <label className={`ct-check ct-check-pill ${flt.br ? "active-wr" : ""}`}>
            <input type="checkbox" checked={flt.br} onChange={(e) => setFlt({ ...flt, br: e.target.checked })} />
            <AlertCircle size={14} aria-hidden="true" />
            <span>TAT breach only</span>
          </label>
          <div className="ct-filter-actions">
            <button onClick={() => exportXlsx(kind)}>
              <Download size={15} aria-hidden="true" />
              <span>Export xlsx</span>
            </button>
            <button className="pri" onClick={() => window.print()}>
              <Printer size={15} aria-hidden="true" />
              <span>Print checklist</span>
            </button>
          </div>
        </div>
      </div>

      <div className="kpis no-print">
        <div className="kpi">
          <div className="kpi-header"><span className="kl">Files</span><span className="kpi-ico ac"><FileText size={16} aria-hidden="true" /></span></div>
          <div className="kv">{fmt(L.length)}</div>
          <div className="ks">{hasActiveQueueFilters ? `Filtered from ${fmt(totalInQueue)}` : "Total in queue"}</div>
        </div>
        <div className="kpi info">
          <div className="kpi-header"><span className="kl">{!K && view === "phy" ? "Dispatched cards" : "Pending cards"}</span><span className="kpi-ico info"><CreditCard size={16} aria-hidden="true" /></span></div>
          <div className="kv">{fmt(sumBy(L, (r) => (K ? r.fq - r.qc : r.fq)))}</div>
          <div className="ks">{K ? "File Qty minus QC Qty" : view === "phy" ? "Matched dispatched qty" : "Total File Qty pending"}</div>
        </div>
        <div className="kpi am">
          <div className="kpi-header"><span className="kl">Parent audit sheets</span><span className="kpi-ico am"><FolderKanban size={16} aria-hidden="true" /></span></div>
          <div className="kv">{fmt(new Set(L.map((r) => r.pa)).size)}</div>
          <div className="ks">Distinct Perso audit lots</div>
        </div>
        <div className="kpi wr">
          <div className="kpi-header"><span className="kl">Oldest process date</span><span className="kpi-ico wr"><CalendarClock size={16} aria-hidden="true" /></span></div>
          <div className="kv">{fd(minPd(L)) || "-"}</div>
          <div className="ks">Earliest active lot date</div>
        </div>
      </div>

      <div className="ck-card ct-table-card no-print" style={{ marginBottom: 0 }}>
        <div className="ct-card-head" style={{ marginBottom: 12 }}>
          <div className="ct-card-title">
            <span className={`ct-icon-box ${K ? "am" : "info"}`}>
              {K ? <Factory size={16} aria-hidden="true" /> : <PackageCheck size={16} aria-hidden="true" />}
            </span>
            <div>
              <h3>{K ? "Production Pending Queue" : view === "phy" ? "Dispatched Files" : "Fulfilment Pending Queue"}</h3>
              <p className="ct-card-sub">Sorted by {K ? "qty bucket, oldest process date & customer" : "oldest process date & customer"} · SLA breaches highlighted</p>
            </div>
          </div>
          <div className="ct-legend">
            <span className="ct-legend-item"><span className="ct-dot wr" /> Breach</span>
            <span className="ct-legend-item"><span className="ct-dot am" /> Due &le;24h</span>
          </div>
        </div>

        <div className="scroll" style={{ maxHeight: "68vh" }}>
          <table className="ct-table">
            <thead><tr>
              <th>Process Date</th><th>Bank name</th><th className="no-print">File name</th><th>Perso Audit Sheet No</th><th className="no-print">File Audit Sheet No</th>
              <th className="ct-num">Qty</th><th className="ct-num">Ageing (Hrs)</th><th className="no-print">Completed Status</th>
              <th className="no-print">Bucket</th><th className="no-print ct-num">QC Qty</th><th className="no-print">TAT</th>
            </tr></thead>
            <tbody>{body.length ? body : (
              <tr>
                <td colSpan={11} className="ct-empty-row">
                  <div className="ct-empty-box">
                    <Search size={22} aria-hidden="true" />
                    <div>Nothing matches the current selection.</div>
                    {hasActiveQueueFilters && (
                      <button type="button" className="sm" onClick={resetQueueFilters}>
                        <RotateCcw size={13} aria-hidden="true" />
                        <span>Reset all filters</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}</tbody>
          </table>
        </div>

        {L.length > QUEUE_PAGE_SIZE && (
          <div className="ct-pager">
            <span className="ct-pager-info">
              Showing <b>{fmt(queuePage * QUEUE_PAGE_SIZE + 1)}–{fmt(Math.min((queuePage + 1) * QUEUE_PAGE_SIZE, L.length))}</b> of <b>{fmt(L.length)}</b> records
            </span>
            <div className="ck-row">
              <button className="sm" disabled={queuePage === 0} onClick={() => setQueuePage((page) => Math.max(0, page - 1))}>
                <ChevronLeft size={14} aria-hidden="true" />
                <span>Previous</span>
              </button>
              <span className="ct-pager-page">Page {fmt(queuePage + 1)} of {fmt(pageCount)}</span>
              <button className="sm" disabled={queuePage + 1 >= pageCount} onClick={() => setQueuePage((page) => Math.min(pageCount - 1, page + 1))}>
                <span>Next</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="ct-print-only">
        <table className="ct-table">
          <thead><tr>
            <th>Process Date</th><th>Bank name</th><th>Perso Audit Sheet No</th><th className="ct-num">Qty</th><th className="ct-num">Ageing (Hrs)</th>
            <th className="ct-print-right-start">Process Date</th><th>Bank name</th><th>Perso Audit Sheet No</th><th className="ct-num">Qty</th><th className="ct-num">Ageing (Hrs)</th>
          </tr></thead>
          <tbody>{printRowCount ? Array.from({ length: printRowCount }, (_, i) => {
            const cells = (r, side) => r ? <>
              <td className={`ct-mono ${side === "right" ? "ct-print-right-start" : ""}`}>{fd(r.pd)}</td>
              <td><b>{r.cust}</b></td>
              <td className="ct-mono">{r.pa}</td>
              <td className="ct-num ct-mono">{fmt(r.fq)}</td>
              <td className="ct-num ct-mono">{Math.round(r.ag)}</td>
            </> : <td colSpan={5} className={side === "right" ? "ct-print-right-start" : ""} />;
            return <tr key={`print-${i}`}>{cells(printLeftRows[i], "left")}{cells(printRightRows[i], "right")}</tr>;
          }) : <tr><td colSpan={10} className="mt ct-empty-row">Nothing matches the current selection.</td></tr>}</tbody>
        </table>
      </div>
    </>;
  };

  /* ---------- View switch ---------- */
  const exportMissed = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(missed.map((r) => ({
      "Process Date": fd(r.pd), "Bank name": r.cust, "File name": r.fn, "Perso Audit Sheet No": r.pa,
      "File Audit Sheet No": r.fa, Qty: r.fq, "QC Qty": r.qc, "Fulfilment Qty": r.ful, "Courier Qty": r.courier, "Delivery Status": r.del,
    }))), "SAP pending");
    XLSX.writeFile(wb, `Tracker_SAP_Entry_Pending_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const viewBar = view === "phy" && missed.length > 0 && (
    <div className="ct-info-strip ct-info-amber no-print">
      <AlertTriangle size={15} className="ct-info-ico" aria-hidden="true" />
      <span><b>{fmt(missed.length)}</b> dispatched file(s) still have SAP entries pending. They are left out of this view.</span>
      <button className="sm" style={{ marginLeft: "auto" }} onClick={exportMissed}><Download size={14} aria-hidden="true" /><span>Export list</span></button>
    </div>
  );

/* ---------- Stage Summary ---------- */
  const vSummary = () => {
    const nm = { P: "Production pending", F: "Fulfilment pending", D: view === "phy" ? "Dispatched" : "Dispatch pending" };
    const stageMeta = {
      P: { step: "01", tone: "am", tag: "Stage 1 · QC Queue", Icon: Factory, targetTab: "pro", cta: "Open production queue" },
      F: { step: "02", tone: "info", tag: "Stage 2 · Fulfilment", Icon: PackageCheck, targetTab: "ful", cta: "Open fulfilment queue" },
      D: { step: "03", tone: "ok", tag: view === "phy" ? "Stage 3 · Completed" : "Stage 3 · Ready for DC", Icon: Truck, targetTab: "dis", cta: view === "phy" ? "Open dispatched matrix" : "Open dispatch matrix" },
    };
    const totalPipelineCards = (summaryAggregates.stages.P?.c || 0) + (summaryAggregates.stages.F?.c || 0) + (summaryAggregates.stages.D?.c || 0);
    const lines = [];
    summaryAggregates.banks.forEach(({ name, stats }) => {
      const c = [stats.P, stats.F, stats.D];
      if (c.every((x) => !x.pa)) return;
      lines.push(
        <tr key={name}>
          <td className="ct-bank-col ct-sticky-col"><b>{name}</b></td>
          {c.map((x, i) => x.pa
            ? [
              <td key={`a${i}`} className="ct-num ct-mono ct-grp-start">{fmt(x.pa)}</td>,
              <td key={`b${i}`} className="ct-num ct-mono"><b>{fmt(x.c)}</b></td>,
              <td key={`c${i}`} className="ct-mono">{fd(x.o)}</td>,
            ]
            : [
              <td key={`a${i}`} className="ct-num ct-dash ct-grp-start">—</td>,
              <td key={`b${i}`} className="ct-num ct-dash">—</td>,
              <td key={`c${i}`} className="ct-dash">—</td>,
            ])}
        </tr>);
    });
    const stg = summaryAggregates.stages;

    return <>
      <div className="ct-stage-grid">
        {Object.keys(stageMeta).map((k) => {
          const s = summaryAggregates.stages[k];
          const { step, tone, tag, Icon, targetTab, cta } = stageMeta[k];
          const pctShare = totalPipelineCards > 0 ? Math.round(((s.c || 0) / totalPipelineCards) * 100) : 0;
          return (
            <div className={`ck-card ct-stage-card st-${tone}`} key={k}>
              <div className="ct-stage-head">
                <div className="ct-card-title">
                  <span className={`ct-icon-box ${tone}`}><Icon size={18} aria-hidden="true" /></span>
                  <div>
                    <div className="ct-stage-title">{nm[k]}</div>
                    <span className="ct-stage-tag">{tag}</span>
                  </div>
                </div>
                <span className={`ct-step-badge st-${tone}`}>{step}</span>
              </div>
              <div className="ct-stage-kpis">
                <div className="ct-mini-kpi">
                  <div className="kl">{view === "phy" && k === "D" ? "Dispatched parent sheets" : "Pending parent sheets"}</div>
                  <div className="kv">{fmt(s.pa)}</div>
                </div>
                <div className="ct-mini-kpi">
                  <div className="kl">{view === "phy" && k === "D" ? "Dispatched cards" : "Pending cards"}</div>
                  <div className="kv">{fmt(s.c)}</div>
                </div>
                <div className="ct-mini-kpi">
                  <div className="kl">Oldest data date</div>
                  <div className="kv ct-kv-date">{fd(s.o) || "-"}</div>
                </div>
              </div>
              <div className="ct-stage-foot">
                <div className="ct-stage-share">
                  <div className="ct-share-bar"><span style={{ width: `${pctShare}%` }} /></div>
                  <span className="ct-share-txt">{pctShare}% of cards</span>
                </div>
                <button type="button" className="ct-stage-link" onClick={() => setTab(targetTab)}>
                  <span>{cta}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="ct-info-strip">
        <Info size={15} className="ct-info-ico" aria-hidden="true" />
        <span>
          Completed items removed. <b>Production</b> = QC Qty is 0 or below File Qty. <b>Fulfilment</b> = QC done, DC pending, fulfilment not confirmed. {view === "phy" ? <><b>Dispatched</b> = {engine.dpText}.</> : <><b>Dispatch</b> = QC done, DC pending, fulfilment confirmed.</>}
        </span>
      </div>

      <div className="ck-card ct-table-card" style={{ marginBottom: 0 }}>
        <div className="ct-card-head" style={{ marginBottom: 12 }}>
          <div className="ct-card-title">
            <span className="ct-icon-box ac"><LayoutDashboard size={16} aria-hidden="true" /></span>
            <div>
              <h3>Bank-wise Stage Breakdown</h3>
              <p className="ct-card-sub">Consolidated parent sheets, card volume, and oldest lot per bank</p>
            </div>
          </div>
          <span className="ct-meta-pill">{fmt(lines.length)} active banks</span>
        </div>
        <div className="scroll">
          <table className="ct-table ct-summary-table">
            <thead>
              <tr>
                <th rowSpan={2} className="ct-bank-col ct-sticky-col">Bank</th>
                <th colSpan={3} className="ct-grp-th ct-grp-am ct-grp-start">Production</th>
                <th colSpan={3} className="ct-grp-th ct-grp-info ct-grp-start">Fulfilment</th>
                <th colSpan={3} className="ct-grp-th ct-grp-ok ct-grp-start">{view === "phy" ? "Dispatched" : "Dispatch"}</th>
              </tr>
              <tr>{[0, 1, 2].flatMap((i) => [
                <th key={`p${i}`} className="ct-num ct-grp-start">Parent sheets</th>,
                <th key={`c${i}`} className="ct-num">Cards</th>,
                <th key={`o${i}`}>Oldest</th>,
              ])}</tr>
            </thead>
            <tbody>
              {lines.length ? lines : <tr><td colSpan={10} className="mt ct-empty-row">No pending items found across any bank.</td></tr>}
              {lines.length > 0 && (
                <tr className="ct-tot-row">
                  <td className="ct-bank-col ct-sticky-col"><b>Total</b></td>
                  {[stg.P, stg.F, stg.D].flatMap((s, i) => [
                    <td key={`tp${i}`} className="ct-num ct-mono ct-grp-start"><b>{fmt(s?.pa || 0)}</b></td>,
                    <td key={`tc${i}`} className="ct-num ct-mono"><b>{fmt(s?.c || 0)}</b></td>,
                    <td key={`to${i}`} className="ct-mono"><b>{fd(s?.o) || "—"}</b></td>,
                  ])}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>;
  };

  /* ---------- Dispatch Pending matrix ---------- */
  const vDispatch = () => {
    const { dates: d, rows: matrixRows, totals: tot, total: tt } = dispatchAggregates;
    const lines = matrixRows.map((row) => {
      return <tr key={row.key}>
        <td className="ct-sticky-col"><b>{row.key}</b></td>
        {d.map((x) => <td key={x} className="ct-num ct-mono">{row.byDate[x] ? fmt(row.byDate[x]) : ""}</td>)}
        <td className="ct-num ct-mono ct-col-tot"><b>{row.total ? fmt(row.total) : ""}</b></td>
      </tr>;
    });
    return <>
      <div className="ck-card ct-filter-card no-print">
        <div className="ck-row" style={{ justifyContent: "space-between", gap: 14 }}>
          <label className={`ct-check ct-check-pill ${top6 ? "active" : ""}`}>
            <input type="checkbox" checked={top6} onChange={(e) => setTop6(e.target.checked)} />
            <Star size={14} aria-hidden="true" />
            <span>Top 6 by pending qty (instead of Priority Customers)</span>
          </label>
          <div className="ct-inline-info">
            <Info size={14} aria-hidden="true" />
            <span>{view === "phy" ? `Dispatched = ${engine.dpText}.` : `Dispatch pending = QC done and DC pending (${cfg.rules.dcStatuses}).`} Sum of File Qty by Process Date.</span>
          </div>
        </div>
      </div>

      <div className="ck-card ct-table-card" style={{ marginBottom: 0 }}>
        <div className="ct-card-head">
          <div className="ct-card-title">
            <span className="ct-icon-box ok"><Truck size={16} aria-hidden="true" /></span>
            <div>
              <h3>{view === "phy" ? "Dispatched Matrix" : "Dispatch Pending Matrix"}</h3>
              <p className="ct-card-sub">{top6 ? "Top 6 customers ranked by pending dispatch quantity" : cfg.priorities.length ? "Grouped by configured Priority Customers" : "By customer name"}</p>
            </div>
          </div>
          <div className="ck-row">
            <span className="ct-meta-pill subtle">{fmt(d.length)} dates</span>
            <span className="ct-meta-pill">{fmt(tt)} total cards</span>
          </div>
        </div>
        <div className="scroll">
          <table className="ct-table">
            <thead>
              <tr>
                <th className="ct-sticky-col">Customer name</th>
                {d.map((x) => <th key={x} className="ct-num">{fd(x)}</th>)}
                <th className="ct-num ct-col-tot">Total</th>
              </tr>
            </thead>
            <tbody>
              {lines.length ? lines : <tr><td colSpan={d.length + 2} className="mt ct-empty-row">No dispatch records found for the current view.</td></tr>}
              <tr className="ct-tot-row">
                <td className="ct-sticky-col"><b>Total</b></td>
                {d.map((x) => <td key={x} className="ct-num ct-mono"><b>{fmt(tot[x] || 0)}</b></td>)}
                <td className="ct-num ct-mono ct-col-tot"><b>{fmt(tt)}</b></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>;
  };

  return <>
    {toolbar}
    {tabBar}
    {setupBanner}
    {tab !== "pro" && viewBar}
    {tab === "sum" ? vSummary() : tab === "dis" ? vDispatch() : vQueue(tab === "ful" ? "ful" : "pro")}
  </>;
}

const CSS = `
/* Card Tracker styles: every rule is scoped under .ctk-root so nothing leaks into the rest of the app */
.ctk-root {
  box-sizing: border-box;
  padding: 6px 4px 28px;
  color: var(--tx);
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.5;
  color-scheme: light;
  --font-sans: 'Inter', ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  --font-display: 'Plus Jakarta Sans', 'Inter', ui-sans-serif, system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --sf: #ffffff;
  --sf2: #f7fafa;
  --sf-hover: #eef7f6;
  --zebra: #f9fbfb;
  --on-ac: #ffffff;
  --tx: #112224;
  --tx-muted: #334e52;
  --mt: #5f7a7e;
  --mt-light: #8ea5a8;
  --bd: #d2e0e0;
  --bd2: #e3ecec;
  --ac: #0d9488;
  --ac-h: #0f766e;
  --ac2: #e6f7f5;
  --ac-bd: #99e2d8;
  --ac-gradient: linear-gradient(135deg, #14b8a6 0%, #0f766e 100%);
  --ac-gradient-hover: linear-gradient(135deg, #0d9488 0%, #115e59 100%);
  --ac-ring: rgba(13, 148, 136, 0.2);
  --ac-glow: 0 8px 20px -6px rgba(13, 148, 136, 0.42);
  --th-bg: #edf5f5;
  --th-tx: #143337;
  --ok: #059669;
  --ok-bg: #ecfdf5;
  --ok-bd: #a7f3d0;
  --info: #0284c7;
  --info-bg: #e0f2fe;
  --info-bd: #bae6fd;
  --am: #d97706;
  --am-bg: #fffbeb;
  --am-bd: #fde68a;
  --wr: #e11d48;
  --wb: #fff1f2;
  --wb-bd: #fecdd3;
  --sh-xs: 0 1px 2px 0 rgba(12, 35, 40, 0.04);
  --sh-sm: 0 1px 3px 0 rgba(12, 35, 40, 0.06), 0 1px 2px -1px rgba(12, 35, 40, 0.04);
  --sh: 0 4px 12px -2px rgba(12, 35, 40, 0.07), 0 2px 5px -2px rgba(12, 35, 40, 0.04);
  --sh-md: 0 12px 26px -6px rgba(12, 35, 40, 0.12), 0 4px 10px -4px rgba(12, 35, 40, 0.05);
  --rad-sm: 8px;
  --rad-md: 12px;
  --rad-lg: 16px;
  --rad-full: 9999px;
  --trans: 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.ctk-root *, .ctk-root *::before, .ctk-root *::after { box-sizing: border-box; }
.ctk-root button, .ctk-root input, .ctk-root select { font-family: inherit; font-size: inherit; line-height: inherit; }
.ctk-root ::-webkit-scrollbar { width: 8px; height: 8px; }
.ctk-root ::-webkit-scrollbar-track { background: transparent; }
.ctk-root ::-webkit-scrollbar-thumb { background: var(--bd); border-radius: var(--rad-full); border: 2px solid transparent; background-clip: padding-box; }
.ctk-root ::-webkit-scrollbar-thumb:hover { background: var(--mt-light); background-clip: padding-box; }

.ctk-root h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-family: var(--font-display);
  font-size: 15.5px;
  font-weight: 750;
  letter-spacing: -0.02em;
  color: var(--tx);
  line-height: 1.3;
}
.ctk-root p { margin: 0; }
.ctk-root .mt { color: var(--mt); font-size: 12.5px; }
.ctk-root .ct-mono { font-family: var(--font-mono); font-size: 12px; font-variant-numeric: tabular-nums; }

/* Cards & headers */
.ctk-root .ck-card {
  position: relative;
  display: block;
  margin: 0 0 18px;
  padding: 20px 22px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-lg);
  background: var(--sf);
  box-shadow: var(--sh-sm);
  transition: border-color var(--trans), box-shadow var(--trans);
}
.ctk-root .ck-card:hover { border-color: var(--bd); }
.ctk-root .ck-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ctk-root .ct-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--bd2);
}
.ctk-root .ct-card-title { display: flex; align-items: center; gap: 11px; min-width: 0; }
.ctk-root .ct-card-sub { margin-top: 2px; font-size: 12px; color: var(--mt); font-weight: 500; }
.ctk-root .ct-icon-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  flex-shrink: 0;
  border: 1px solid transparent;
}
.ctk-root .ct-icon-box.ac { background: var(--ac2); color: var(--ac); border-color: var(--ac-bd); }
.ctk-root .ct-icon-box.ok { background: var(--ok-bg); color: var(--ok); border-color: var(--ok-bd); }
.ctk-root .ct-icon-box.info { background: var(--info-bg); color: var(--info); border-color: var(--info-bd); }
.ctk-root .ct-icon-box.am { background: var(--am-bg); color: var(--am); border-color: var(--am-bd); }
.ctk-root .ct-icon-box.wr { background: var(--wb); color: var(--wr); border-color: var(--wb-bd); }

/* Hero Command Header */
.ctk-root .ct-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
  padding: 16px 20px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-lg);
  background: linear-gradient(135deg, #ffffff 0%, #f1faf9 65%, #e6f7f5 100%);
  box-shadow: var(--sh-sm);
}
.ctk-root .ct-hero-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.ctk-root .ct-hero-emblem {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 13px;
  background: var(--ac-gradient);
  color: var(--on-ac);
  box-shadow: var(--ac-glow);
  flex-shrink: 0;
}
.ctk-root .ct-hero-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.ctk-root .ct-hero h1 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.025em;
  color: var(--tx);
  line-height: 1.2;
}
.ctk-root .ct-hero-sub {
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--mt);
  font-weight: 500;
}
.ctk-root .ct-hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.ctk-root .ct-live-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: var(--rad-full);
  background: var(--ok-bg);
  border: 1px solid var(--ok-bd);
  color: var(--ok);
  font-size: 11px;
  font-weight: 750;
}
.ctk-root .ct-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ok);
  box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.2);
}

/* Toolbar */
.ctk-root .ct-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 14px;
  padding: 13px 18px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-lg);
  background: var(--sf);
  box-shadow: var(--sh-xs);
}
.ctk-root .ct-toolbar-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
  flex: 1 1 440px;
  min-width: 0;
}
.ctk-root .ct-toolbar-controls > label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--mt);
}
.ctk-root .ct-field-dataset { flex: 1 1 260px; max-width: 420px; min-width: 210px; }
.ctk-root .ct-field-ason { flex: 0 0 auto; min-width: 205px; }
.ctk-root .ct-toolbar-controls > label select,
.ctk-root .ct-toolbar-controls > label input { min-height: 36px; margin-top: 2px; }
.ctk-root .ct-lbl {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--tx-muted);
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.ctk-root .ct-ds-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding-bottom: 3px;
}
.ctk-root .ct-meta-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  padding: 3px 10px;
  border-radius: var(--rad-full);
  background: var(--ac2);
  color: var(--ac-h);
  border: 1px solid var(--ac-bd);
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
}
.ctk-root .ct-meta-pill.subtle {
  background: var(--sf2);
  color: var(--mt);
  border-color: var(--bd2);
  font-weight: 600;
}

/* Unified Navigation & Perspective Switcher */
.ctk-root .ct-nav-shell {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}
.ctk-root .ct-nav-shell.ct-nav-compact { margin-bottom: 14px; }
.ctk-root .tabs {
  display: inline-flex;
  gap: 5px;
  flex-wrap: wrap;
  padding: 5px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-lg);
  background: var(--sf);
  box-shadow: var(--sh-sm);
}
.ctk-root .tabs button {
  min-height: 36px;
  padding: 6px 14px;
  border: 0;
  border-radius: var(--rad-md);
  background: transparent;
  color: var(--tx-muted);
  font-size: 13px;
  font-weight: 600;
  box-shadow: none;
  cursor: pointer;
}
.ctk-root .tabs button:hover { color: var(--ac); background: var(--ac2); transform: none; }
.ctk-root .tabs button.on {
  background: var(--ac-gradient);
  color: var(--on-ac);
  font-weight: 700;
  box-shadow: var(--ac-glow);
}
.ctk-root .tabs button.on:hover { background: var(--ac-gradient-hover); color: var(--on-ac); }
.ctk-root .ct-tab-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--rad-full);
  background: var(--sf2);
  border: 1px solid var(--bd2);
  color: var(--tx-muted);
  font-size: 11px;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
.ctk-root .tabs button.on .ct-tab-count {
  background: rgba(255, 255, 255, 0.22);
  border-color: rgba(255, 255, 255, 0.35);
  color: var(--on-ac);
}

.ctk-root .ct-view-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 5px 4px 12px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-lg);
  background: var(--sf);
  box-shadow: var(--sh-sm);
}
.ctk-root .ct-view-label {
  font-size: 11px;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--mt);
}
.ctk-root .ct-seg {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: var(--rad-md);
  background: var(--sf2);
  border: 1px solid var(--bd2);
}
.ctk-root .ct-seg button {
  min-height: 30px;
  padding: 4px 12px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--tx-muted);
  font-size: 12px;
  font-weight: 650;
  box-shadow: none;
}
.ctk-root .ct-seg button:hover { color: var(--tx); background: var(--sf); transform: none; }
.ctk-root .ct-seg button.on {
  background: var(--tx);
  color: var(--sf);
  box-shadow: var(--sh-xs);
}

/* Buttons */
.ctk-root button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 38px;
  padding: 7px 16px;
  border: 1px solid var(--bd);
  border-radius: var(--rad-md);
  background: var(--sf);
  color: var(--tx);
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  box-shadow: var(--sh-xs);
  transition: all var(--trans);
}
.ctk-root button:hover {
  background: var(--sf2);
  border-color: var(--ac-bd);
  color: var(--ac);
  box-shadow: var(--sh-sm);
}
.ctk-root button:active { transform: translateY(1px); }
.ctk-root button.pri {
  background: var(--ac-gradient);
  color: var(--on-ac);
  border-color: transparent;
  box-shadow: var(--ac-glow), inset 0 1px 0 rgba(255, 255, 255, 0.2);
}
.ctk-root button.pri:hover {
  background: var(--ac-gradient-hover);
  color: var(--on-ac);
  border-color: transparent;
  transform: translateY(-1px);
}
.ctk-root button.sm { min-height: 32px; padding: 4px 12px; font-size: 12px; border-radius: var(--rad-sm); font-weight: 600; }
.ctk-root button.ct-icon-btn { width: 32px; padding: 0; }
.ctk-root button.dg { color: var(--wr); border-color: var(--wb-bd); background: var(--sf); }
.ctk-root button.dg:hover { background: var(--wb); border-color: var(--wr); color: var(--wr); }
.ctk-root button:disabled { opacity: 0.48; cursor: not-allowed; pointer-events: none; box-shadow: none; }

/* Inputs & Labels */
.ctk-root label {
  display: block;
  margin-bottom: 14px;
  color: var(--tx-muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.ctk-root input, .ctk-root select {
  width: 100%;
  min-height: 38px;
  margin-top: 5px;
  padding: 7px 12px;
  border: 1px solid var(--bd);
  border-radius: var(--rad-md);
  outline: none;
  background: var(--sf);
  color: var(--tx);
  font-size: 13px;
  font-weight: 500;
  transition: border-color var(--trans), box-shadow var(--trans);
}
.ctk-root input:hover, .ctk-root select:hover { border-color: var(--ac-bd); }
.ctk-root input:focus, .ctk-root select:focus { border-color: var(--ac); box-shadow: 0 0 0 3px var(--ac-ring); }
.ctk-root select {
  cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%235f7a7e' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.7' d='M6 8l4 4 4-4'/%3E%3C/svg%3E");
  background-position: right 10px center;
  background-repeat: no-repeat;
  background-size: 16px;
  padding-right: 32px;
  appearance: none;
  -webkit-appearance: none;
}
.ctk-root input[type="checkbox"] { width: 16px; min-height: 16px; height: 16px; margin: 0; accent-color: var(--ac); cursor: pointer; }

.ctk-root .ct-input-ico-box { position: relative; margin-top: 5px; }
.ctk-root .ct-input-ico-box input { margin-top: 0; padding-left: 34px; padding-right: 30px; }
.ctk-root .ct-input-ico {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--mt-light);
  pointer-events: none;
}
.ctk-root .ct-input-clear {
  position: absolute;
  right: 7px;
  top: 50%;
  transform: translateY(-50%);
  width: 22px;
  height: 22px;
  min-height: 22px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--sf2);
  color: var(--mt);
  box-shadow: none;
}
.ctk-root .ct-input-clear:hover { background: var(--bd2); color: var(--tx); transform: translateY(-50%); box-shadow: none; }

.ctk-root .ct-mini-search {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-width: 190px;
}
.ctk-root .ct-mini-search input {
  min-height: 32px;
  margin-top: 0;
  padding: 4px 28px 4px 28px;
  font-size: 12px;
  border-radius: var(--rad-sm);
}
.ctk-root .ct-mini-search-ico {
  position: absolute;
  left: 9px;
  color: var(--mt-light);
  pointer-events: none;
}
.ctk-root .ct-mini-clear {
  position: absolute;
  right: 6px;
  width: 20px;
  height: 20px;
  min-height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--sf2);
  color: var(--mt);
  box-shadow: none;
}
.ctk-root .ct-mini-clear:hover { background: var(--bd2); color: var(--tx); transform: none; box-shadow: none; }

.ctk-root .ct-check { display: inline-flex; align-items: center; gap: 8px; margin: 0; white-space: nowrap; cursor: pointer; user-select: none; }
.ctk-root .ct-check-pill {
  min-height: 38px;
  padding: 0 13px;
  border: 1px solid var(--bd);
  border-radius: var(--rad-md);
  background: var(--sf2);
  color: var(--tx-muted);
  font-size: 12.5px;
  font-weight: 650;
  transition: all var(--trans);
}
.ctk-root .ct-check-pill.sm { min-height: 32px; padding: 0 10px; font-size: 12px; border-radius: var(--rad-sm); }
.ctk-root .ct-check-pill:hover { border-color: var(--ac-bd); color: var(--tx); }
.ctk-root .ct-check-pill.active {
  background: var(--ac2);
  border-color: var(--ac);
  color: var(--ac-h);
}
.ctk-root .ct-check-pill.active-wr {
  background: var(--wb);
  border-color: var(--wr);
  color: var(--wr);
}

/* Filter Card */
.ctk-root .ct-filter-card { padding: 14px 18px; margin-bottom: 16px; }
.ctk-root .ct-filter-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 11px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--bd2);
}
.ctk-root .ct-filter-heading {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 750;
  color: var(--tx-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.ctk-root .ct-filter-heading svg { color: var(--ac); }
.ctk-root .ct-filter-row { gap: 12px; }
.ctk-root .ct-filter-row label { flex: 1 1 155px; margin: 0; }
.ctk-root .ct-filter-row label.ct-check { flex: 0 0 auto; }
.ctk-root .ct-filter-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

/* Warning & Info Banners */
.ctk-root .ct-warn {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px 16px;
  border: 1px solid var(--am-bd);
  border-left: 4px solid var(--am);
  border-radius: var(--rad-md);
  background: var(--am-bg);
  color: #7c4a03;
  font-size: 13px;
  box-shadow: var(--sh-xs);
}
.ctk-root .ct-warn-ico {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: rgba(217, 119, 6, 0.14);
  color: var(--am);
  flex-shrink: 0;
}
.ctk-root .ct-warn-hint { opacity: 0.9; }
.ctk-root .ct-info-strip {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 16px;
  padding: 10px 14px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-md);
  background: var(--sf2);
  color: var(--tx-muted);
  font-size: 12.5px;
  line-height: 1.45;
}
.ctk-root .ct-info-strip.ct-info-amber {
  background: var(--am-bg);
  border-color: var(--am-bd);
  color: #7c4a03;
}
.ctk-root .ct-info-strip.ct-info-amber .ct-info-ico { color: var(--am); }
.ctk-root .ct-info-ico { color: var(--ac); flex-shrink: 0; }
.ctk-root .ct-inline-info {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--mt);
  font-size: 12.5px;
  font-weight: 500;
}
.ctk-root .ct-inline-info svg { color: var(--ac); flex-shrink: 0; }

/* Stage Summary Cards */
.ctk-root .ct-stage-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 14px;
}
@media (max-width: 1080px) {
  .ctk-root .ct-stage-grid { grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); }
}
.ctk-root .ct-stage-card {
  --stage-ac: var(--ac);
  margin-bottom: 0;
  padding: 18px 20px 15px;
  background: linear-gradient(180deg, var(--sf) 0%, var(--sf2) 100%);
  overflow: hidden;
}
.ctk-root .ct-stage-card::before {
  content: "";
  position: absolute;
  inset: 0 0 auto 0;
  height: 4px;
  background: var(--stage-ac);
}
.ctk-root .ct-stage-card.st-am { --stage-ac: var(--am); }
.ctk-root .ct-stage-card.st-info { --stage-ac: var(--info); }
.ctk-root .ct-stage-card.st-ok { --stage-ac: var(--ok); }
.ctk-root .ct-stage-card:hover { transform: translateY(-2px); box-shadow: var(--sh); }
.ctk-root .ct-stage-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}
.ctk-root .ct-step-badge {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: var(--rad-full);
  border: 1px solid var(--bd2);
  background: var(--sf);
  color: var(--mt);
}
.ctk-root .ct-step-badge.st-am { color: var(--am); border-color: var(--am-bd); background: var(--am-bg); }
.ctk-root .ct-step-badge.st-info { color: var(--info); border-color: var(--info-bd); background: var(--info-bg); }
.ctk-root .ct-step-badge.st-ok { color: var(--ok); border-color: var(--ok-bd); background: var(--ok-bg); }
.ctk-root .ct-stage-title {
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 750;
  color: var(--tx);
  letter-spacing: -0.02em;
}
.ctk-root .ct-stage-tag { font-size: 11.5px; font-weight: 650; color: var(--mt); }
.ctk-root .ct-stage-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--bd2);
}
.ctk-root .ct-mini-kpi { min-width: 0; }
.ctk-root .ct-mini-kpi .kl {
  color: var(--mt);
  font-size: 10.5px;
  font-weight: 750;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  line-height: 1.25;
}
.ctk-root .ct-mini-kpi .kv {
  margin-top: 5px;
  color: var(--tx);
  font-size: 20px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
  line-height: 1.15;
}
.ctk-root .ct-mini-kpi .kv.ct-kv-date { font-size: 14.5px; padding-top: 3px; }
.ctk-root .ct-stage-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 14px;
  padding-top: 11px;
  border-top: 1px dashed var(--bd2);
}
.ctk-root .ct-stage-share {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}
.ctk-root .ct-share-bar {
  flex: 1;
  max-width: 90px;
  height: 6px;
  border-radius: var(--rad-full);
  background: var(--bd2);
  overflow: hidden;
}
.ctk-root .ct-share-bar span {
  display: block;
  height: 100%;
  border-radius: var(--rad-full);
  background: var(--stage-ac);
  transition: width 0.35s ease;
}
.ctk-root .ct-share-txt {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 650;
  color: var(--mt);
  white-space: nowrap;
}
.ctk-root .ct-stage-link {
  min-height: 26px;
  padding: 2px 8px;
  border: 0;
  border-radius: var(--rad-sm);
  background: transparent;
  color: var(--ac-h);
  font-size: 12px;
  font-weight: 700;
  box-shadow: none;
}
.ctk-root .ct-stage-link:hover {
  background: var(--ac2);
  color: var(--ac);
  box-shadow: none;
}

/* KPI Strip (Production / Fulfilment Pending) */
.ctk-root .kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
  gap: 14px;
  margin: 0 0 16px;
}
.ctk-root .kpi {
  --kpi-accent: var(--ac);
  position: relative;
  min-width: 0;
  padding: 16px 18px 14px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-lg);
  background: linear-gradient(180deg, var(--sf) 0%, var(--sf2) 100%);
  box-shadow: var(--sh-sm);
  overflow: hidden;
  overflow: clip; /* stops the corner circle making the card scroll sideways */
  transition: transform var(--trans), box-shadow var(--trans), border-color var(--trans);
}
.ctk-root .kpi::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 4px; background: var(--kpi-accent); }
.ctk-root .kpi::after {
  content: "";
  position: absolute;
  right: -24px;
  top: -24px;
  width: 84px;
  height: 84px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--kpi-accent) 9%, transparent);
  pointer-events: none;
}
.ctk-root .kpi:hover { transform: translateY(-2px); box-shadow: var(--sh); border-color: var(--ac-bd); }
.ctk-root .kpi.info { --kpi-accent: var(--info); }
.ctk-root .kpi.am { --kpi-accent: var(--am); }
.ctk-root .kpi.wr { --kpi-accent: var(--wr); }
.ctk-root .kpi-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ctk-root .kpi-ico {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  flex-shrink: 0;
}
.ctk-root .kpi-ico.ac { background: var(--ac2); color: var(--ac); }
.ctk-root .kpi-ico.info { background: var(--info-bg); color: var(--info); }
.ctk-root .kpi-ico.am { background: var(--am-bg); color: var(--am); }
.ctk-root .kpi-ico.wr { background: var(--wb); color: var(--wr); }
.ctk-root .kpi .kl {
  color: var(--mt);
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}
.ctk-root .kpi .kv {
  margin-top: 8px;
  color: var(--tx);
  font-size: 24px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
  line-height: 1.15;
}
.ctk-root .kpi .ks {
  margin-top: 5px;
  color: var(--mt);
  font-size: 11.5px;
  font-weight: 500;
}

/* Grids & Master Layout */
.ctk-root .ct-g2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 16px; margin-bottom: 18px; }
.ctk-root .ct-g2 > .ck-card { margin-bottom: 0; }
.ctk-root .ct-master-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
  padding: 10px 14px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-md);
  background: var(--sf2);
}
.ctk-root .ct-master-stats { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ctk-root .ct-master-subbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
  padding: 12px 14px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-md);
  background: var(--sf2);
}
.ctk-root .ct-add-row input { flex: 1 1 260px; margin-top: 0; min-height: 34px; }
.ctk-root .ct-cust-cell { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
.ctk-root .ct-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
.ctk-root .ct-dot.am { background: var(--am); box-shadow: 0 0 0 3px var(--am-bg); }
.ctk-root .ct-dot.wr { background: var(--wr); box-shadow: 0 0 0 3px var(--wb); }
.ctk-root .ct-row-unmapped td { background: color-mix(in srgb, var(--am-bg) 45%, var(--sf)) !important; }
.ctk-root .ct-legend { display: flex; align-items: center; gap: 14px; font-size: 12px; font-weight: 600; color: var(--mt); }
.ctk-root .ct-legend-item { display: inline-flex; align-items: center; gap: 6px; }

/* Tables */
.ctk-root .ct-table-card { padding: 18px 20px; }
.ctk-root .scroll {
  overflow: auto;
  max-height: 600px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-md);
  background: var(--sf);
  box-shadow: var(--sh-xs);
}
.ctk-root table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 12.5px; }
.ctk-root td, .ctk-root th { padding: 9px 13px; border-bottom: 1px solid var(--bd2); white-space: nowrap; text-align: left; }
.ctk-root td input, .ctk-root td select { margin-top: 0; min-height: 34px; padding: 4px 10px; }
.ctk-root th {
  position: sticky;
  top: 0;
  z-index: 5;
  background: var(--th-bg);
  color: var(--th-tx);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  border-bottom: 2px solid var(--ac);
}
.ctk-root .ct-summary-table thead tr:first-child th { border-bottom: 1px solid var(--bd); text-align: center; }
.ctk-root .ct-summary-table thead tr:first-child th.ct-bank-col { text-align: left; border-bottom: 2px solid var(--ac); }
.ctk-root .ct-summary-table thead tr:nth-child(2) th { top: 33px; z-index: 4; }
.ctk-root .ct-grp-th.ct-grp-am { background: #fef3c7; color: #92400e; }
.ctk-root .ct-grp-th.ct-grp-info { background: #e0f2fe; color: #075985; }
.ctk-root .ct-grp-th.ct-grp-ok { background: #d1fae5; color: #065f46; }
.ctk-root .ct-grp-start { border-left: 2px solid var(--bd2); }
.ctk-root .ct-dash { color: var(--mt-light); }

.ctk-root tbody tr:nth-child(even) td { background: var(--zebra); }
.ctk-root tbody tr.ct-row-breach td { background: color-mix(in srgb, var(--wb) 45%, var(--sf)); }
.ctk-root tbody tr.ct-row-breach td:first-child { box-shadow: inset 3px 0 0 var(--wr); }
.ctk-root tbody tr.ct-row-due td { background: color-mix(in srgb, var(--am-bg) 40%, var(--sf)); }
.ctk-root tbody tr.ct-row-due td:first-child { box-shadow: inset 3px 0 0 var(--am); }
.ctk-root tbody tr:hover td { background: var(--sf-hover); }
.ctk-root tbody tr:last-child td { border-bottom: 0; }
.ctk-root .ct-num { text-align: right; font-variant-numeric: tabular-nums; }
.ctk-root .ct-fn { max-width: 340px; overflow: hidden; text-overflow: ellipsis; }
.ctk-root .ct-subrow td { display: none; background: var(--ac2) !important; font-weight: 650; }
.ctk-root .ct-empty-row { text-align: center; padding: 32px 16px !important; font-weight: 600; color: var(--mt); }
.ctk-root .ct-empty-box {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: var(--mt);
}
.ctk-root .ct-empty-box svg { color: var(--mt-light); }
.ctk-root .ct-print-only { display: none; }
.ctk-root .ct-print-only .ct-table { width: 100%; table-layout: fixed; font-size: 7px; }
.ctk-root .ct-print-only th,
.ctk-root .ct-print-only td { white-space: normal !important; overflow-wrap: anywhere; word-break: normal; line-height: 1.2; padding: 4px 3px !important; }
.ctk-root .ct-print-only .ct-print-right-start { border-left: 2px solid #777 !important; }
.ctk-root .ct-print-only th:nth-child(10n + 1), .ctk-root .ct-print-only td:nth-child(10n + 1),
.ctk-root .ct-print-only th:nth-child(10n + 6), .ctk-root .ct-print-only td:nth-child(10n + 6) { width: 10%; }
.ctk-root .ct-print-only th:nth-child(10n + 2), .ctk-root .ct-print-only td:nth-child(10n + 2),
.ctk-root .ct-print-only th:nth-child(10n + 7), .ctk-root .ct-print-only td:nth-child(10n + 7) { width: 12%; }
.ctk-root .ct-print-only th:nth-child(10n + 3), .ctk-root .ct-print-only td:nth-child(10n + 3),
.ctk-root .ct-print-only th:nth-child(10n + 8), .ctk-root .ct-print-only td:nth-child(10n + 8) { width: 14%; }
.ctk-root .ct-print-only th:nth-child(10n + 4), .ctk-root .ct-print-only td:nth-child(10n + 4),
.ctk-root .ct-print-only th:nth-child(10n + 9), .ctk-root .ct-print-only td:nth-child(10n + 9),
.ctk-root .ct-print-only th:nth-child(10n + 5), .ctk-root .ct-print-only td:nth-child(10n + 5),
.ctk-root .ct-print-only th:nth-child(10n + 10), .ctk-root .ct-print-only td:nth-child(10n + 10) { width: 7%; }
.ctk-root .ct-sticky-col { position: sticky; left: 0; z-index: 3; background: var(--sf); border-right: 1px solid var(--bd2); }
.ctk-root thead th.ct-sticky-col { z-index: 6; background: var(--th-bg); }
.ctk-root tbody tr:nth-child(even) td.ct-sticky-col { background: var(--zebra); }
.ctk-root tbody tr:hover td.ct-sticky-col { background: var(--sf-hover); }
.ctk-root .ct-col-tot {
  position: sticky;
  right: 0;
  z-index: 3;
  background: color-mix(in srgb, var(--ac2) 55%, var(--sf)) !important;
  border-left: 2px solid var(--bd);
}
.ctk-root thead th.ct-col-tot { z-index: 6; background: #dff1ef !important; }
.ctk-root tr.ct-tot-row td {
  position: sticky;
  bottom: 0;
  z-index: 4;
  background: var(--ac2) !important;
  color: var(--tx);
  border-top: 2px solid var(--ac);
  border-bottom: 0;
  font-size: 13px;
}
.ctk-root tr.ct-tot-row td.ct-sticky-col { z-index: 7; background: var(--ac2) !important; }
.ctk-root tr.ct-tot-row td.ct-col-tot { z-index: 7; background: var(--ac2) !important; }

/* Pagination Bar */
.ctk-root .ct-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--bd2);
}
.ctk-root .ct-pager-info { font-size: 12.5px; color: var(--mt); }
.ctk-root .ct-pager-info b { color: var(--tx); }
.ctk-root .ct-pager-page {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 650;
  color: var(--tx-muted);
  padding: 0 4px;
}

/* Badges & Chips */
.ctk-root .ct-note { color: var(--mt); font-size: 12.5px; margin: 6px 0; }
.ctk-root .ct-limit-note { display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; }
.ctk-root .ct-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: var(--rad-full);
  font-size: 11.5px;
  font-weight: 700;
  border: 1px solid transparent;
  white-space: nowrap;
}
.ctk-root .ct-chip.t-ok { background: var(--ok-bg); color: var(--ok); border-color: var(--ok-bd); }
.ctk-root .ct-chip.t-am { background: var(--am-bg); color: var(--am); border-color: var(--am-bd); }
.ctk-root .ct-chip.t-wr { background: var(--wb); color: var(--wr); border-color: var(--wb-bd); }
.ctk-root .ct-chip.t-mt { background: var(--sf2); color: var(--mt); border-color: var(--bd2); }
.ctk-root .ct-tat-cell { display: inline-flex; align-items: center; gap: 7px; }
.ctk-root .ct-due-txt { font-family: var(--font-mono); font-size: 11.5px; color: var(--mt); }
.ctk-root .ct-status-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: var(--rad-full);
  font-size: 11.5px;
  font-weight: 650;
  border: 1px solid transparent;
}
.ctk-root .ct-status-pill.t-ok { background: var(--ok-bg); color: var(--ok); border-color: var(--ok-bd); }
.ctk-root .ct-status-pill.t-am { background: var(--am-bg); color: var(--am); border-color: var(--am-bd); }
.ctk-root .ct-status-pill.t-wr { background: var(--wb); color: var(--wr); border-color: var(--wb-bd); }
.ctk-root .ct-bucket-pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: var(--rad-sm);
  background: var(--sf2);
  border: 1px solid var(--bd2);
  color: var(--tx-muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 600;
}

/* Dropzone & Loading */
.ctk-root .ct-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  border: 2px dashed var(--ac-bd);
  border-radius: var(--rad-lg);
  padding: 54px 24px;
  text-align: center;
  background: linear-gradient(180deg, var(--sf) 0%, var(--sf2) 100%);
  box-shadow: var(--sh-sm);
  cursor: pointer;
  transition: all var(--trans);
}
.ctk-root .ct-drop-ico {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 62px;
  height: 62px;
  border-radius: 18px;
  background: var(--ac2);
  color: var(--ac);
  border: 1px solid var(--ac-bd);
  transition: all var(--trans);
}
.ctk-root .ct-drop.on, .ctk-root .ct-drop:hover {
  border-color: var(--ac);
  background: var(--ac2);
  box-shadow: var(--sh);
}
.ctk-root .ct-drop.on .ct-drop-ico, .ctk-root .ct-drop:hover .ct-drop-ico {
  background: var(--ac-gradient);
  color: var(--on-ac);
  border-color: transparent;
  box-shadow: var(--ac-glow);
  transform: translateY(-2px);
}
.ctk-root .ct-drop h3 { justify-content: center; font-size: 17px; }
.ctk-root .ct-drop-formats { display: flex; gap: 6px; margin-top: 4px; }
.ctk-root .ct-drop-formats span {
  padding: 2px 9px;
  border-radius: var(--rad-full);
  background: var(--sf);
  border: 1px solid var(--bd2);
  color: var(--mt);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
}
.ctk-root .ct-drop-steps {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  margin-top: 10px;
  padding: 7px 14px;
  border-radius: var(--rad-full);
  background: var(--sf);
  border: 1px solid var(--bd2);
  color: var(--tx-muted);
  font-size: 12px;
}
.ctk-root .ct-drop-steps svg { color: var(--ac); }

.ctk-root .ct-loading-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 22px 24px;
}
.ctk-root .ct-loading-title { font-family: var(--font-display); font-weight: 750; color: var(--tx); font-size: 15px; }
.ctk-root .ct-loading-spinner {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 3px solid var(--ac-bd);
  border-top-color: var(--ac);
  animation: ctSpin 0.8s linear infinite;
  flex-shrink: 0;
}
@keyframes ctSpin { to { transform: rotate(360deg); } }

@media print {
  @page { size: A4 landscape; margin: 8mm; }
  body * { visibility: hidden !important; }
  .ctk-root, .ctk-root * { visibility: visible !important; }
  .ctk-root { position: absolute; left: 0; top: 0; width: 100%; background: #fff !important; color: #000 !important; font-size: 10px; }
  .ctk-root .no-print { display: none !important; }
  .ctk-root .ct-print-only { display: block !important; }
  .ctk-root .scroll { max-height: none !important; border: 0; box-shadow: none; }
  .ctk-root .ct-subrow td { display: table-cell; }
  .ctk-root th { position: static; }
  .ctk-root .ct-sticky-col { position: static; }
  .ctk-root .ct-fn { max-width: 260px; }
  .ctk-root .ck-card { border: 0; box-shadow: none; padding: 0; }
  .ctk-root .ct-status-pill { border: 1px solid #999; background: transparent !important; color: #000 !important; }
}
`;

/* ---------- page ---------- */
export default function CardTracker() {
  const user = useMemo(() => {
    try { return { is_admin: String(jwtDecode(localStorage.getItem("token") || "").role || "").toUpperCase() === "ADMIN" }; }
    catch { return { is_admin: false }; }
  }, []);
  return (
    <div className="ctk-root">
      <style>{CSS}</style>
      <CardTrackerInner user={user} />
    </div>
  );
}

export function CardTrackerDispatchedMaster() {
  const user = useMemo(() => ({ is_admin: true }), []);
  return (
    <div className="ctk-root">
      <style>{CSS}</style>
      <CardTrackerInner user={user} adminMasterOnly="dispatched" />
    </div>
  );
}

export function CardTrackerAdminMaster() {
  const user = useMemo(() => ({ is_admin: true }), []);
  return (
    <div className="ctk-root">
      <style>{CSS}</style>
      <CardTrackerInner user={user} adminMasterOnly />
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import BASE_URL from "../config/api";

/* =====================================================================
   Machine Utilization dashboard
   Same data source as the Production page (ProductionTrack):
   GET /api/production-real  (+ /api/master/machines for the machine list)
   One record = one WO / shift / machine status entry. The hours come from
   productionFromTime -> productionToTime, impressions from productionImpression.
   ===================================================================== */

const DEFAULT_RATED = 20000; // impressions per hour (editable on the page)
const DEFAULT_MACHINE = "concept1"; // pre-selected machine (matched ignoring case / spaces)
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COLORS = {
  prod: "#1D9E75", mr: "#378ADD", mt: "#7F77DD", bd: "#E24B4A", idle: "#B4B2A9",
  util: "#EF9F27", day: "#EF9F27", night: "#534AB7", bench: "#E24B4A", ok: "#1D9E75",
};

/* ---------- pure helpers ---------- */
const pad2 = (n) => String(n).padStart(2, "0");
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString("en-IN");
const h1 = (n) => (Number(n) || 0).toFixed(1);
const pc = (n) => (isFinite(n) ? n.toFixed(1) + "%" : "–");
const normName = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");

const durationMins = (from, to) => {
  if (!from || !to) return 0;
  const [fh, fm] = String(from).split(":").map(Number);
  const [th, tm] = String(to).split(":").map(Number);
  let m = th * 60 + tm - (fh * 60 + fm);
  if (!isFinite(m)) return 0;
  if (m < 0) m += 24 * 60; // crosses midnight (equal times = 0)
  return m;
};

// machine status -> time bucket (Production / Working count as production, same as the Production page)
const classify = (status) => {
  const s = String(status || "").trim().toLowerCase();
  if (s === "production" || s === "working") return "p";
  if (s.includes("make")) return "mr";
  if (s.includes("maint")) return "mt";
  if (s.includes("break")) return "bd";
  return "idle";
};

// records from /api/production-real -> one row per (record x machine)
const toKey = (dt) => `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
const parseKey = (s) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const dateLabel = (key, withYear) =>
  `${key.slice(8, 10)}-${MONTHS[Number(key.slice(5, 7)) - 1]}${withYear ? "-" + key.slice(0, 4) : ""}`;

const buildRows = (list, machineNameById) => {
  const rows = [];
  (list || []).forEach((it) => {
    const d = String(it.productionDate || "").slice(0, 10); // "YYYY-MM-DD"
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    const hrs = durationMins(it.productionFromTime, it.productionToTime) / 60;
    const bucket = classify(it.machineStatus);
    const woNo = Number(it.workOrder) > 0 ? String(it.workOrder) : null; // WO 0 = Off Day
    const sh = /night/i.test(String(it.shift || "")) ? "Night" : "Day";

    const macs = new Map();
    (it.machiness || []).forEach((p) => {
      const m = p.machineId;
      const id = String((m && m._id) || m || "");
      const name = (m && m.machineName) || machineNameById.get(id) || "Unassigned";
      if (!macs.has(name)) macs.set(name, id);
    });
    if (!macs.size) macs.set("Unassigned", "");

    macs.forEach((_, name) => {
      rows.push({
        d, wo: woNo, sh,
        cu: woNo ? String(it.customerName || "").trim() || null : null,
        jb: woNo ? String(it.jobDescription || it.productType || "").trim() || null : null,
        mc: name,
        imp: Number(it.productionImpression) || 0,
        p: 0, mr: 0, mt: 0, bd: 0, idle: 0,
        [bucket]: hrs,
      });
    });
  });
  return rows;
};

const niceStep = (range, count = 5) => {
  const raw = range / count || 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nf * p;
};

/* ---------- multi select (empty = All) ---------- */
function MultiSelect({ label, allLabel, options, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const toggle = (v) => {
    const next = new Set(selected);
    next.has(v) ? next.delete(v) : next.add(v);
    onChange(next);
  };
  return (
    <div ref={ref} className="mu-ms">
      <span className="mu-l">{label}</span>
      <button type="button" className="mu-sum" onClick={() => setOpen((o) => !o)}>
        <span>{selected.size ? `${selected.size} selected` : allLabel}</span>
        <span className="mu-caret">▾</span>
      </button>
      {open && (
        <div className="mu-menu">
          {options.length === 0 && <div className="mu-none">No options</div>}
          {options.map((v) => (
            <label key={v}>
              <input type="checkbox" checked={selected.has(v)} onChange={() => toggle(v)} /> {v}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- SVG chart (bars + lines, two y axes, hover tooltip) ---------- */
function Chart({ labels, series, left, right, height = 340 }) {
  const wrapRef = useRef(null);
  const [w, setW] = useState(900);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const set = () => setW(Math.max(320, el.clientWidth));
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mt = 12, mb = 52, ml = 60, mr = right ? 60 : 14;
  const iw = w - ml - mr, ih = height - mt - mb;
  const n = labels.length;
  const band = iw / Math.max(n, 1);
  const bars = series.filter((s) => s.type === "bar");
  const lines = series.filter((s) => s.type === "line");
  const stackSum = labels.map((_, i) => bars.reduce((a, s) => a + (Number(s.data[i]) || 0), 0));

  const maxOf = (key) => {
    let m = key === "y" ? Math.max(0, ...stackSum) : 0;
    lines.filter((s) => (s.axis || "y") === key).forEach((s) => s.data.forEach((v) => { if (v != null && v > m) m = v; }));
    return m;
  };
  const mk = (cfg, key) => {
    const min = cfg.min ?? 0;
    let max = cfg.max ?? maxOf(key);
    if (!(max > min)) max = min + 1;
    const step = niceStep(max - min);
    if (cfg.max == null) max = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = min; v <= max + 1e-9; v += step) ticks.push(+v.toFixed(6));
    return { min, max, ticks, y: (v) => mt + ih - ((v - min) / (max - min)) * ih, fmt: cfg.fmt || ((v) => v) };
  };
  const L = mk(left, "y");
  const R = right ? mk(right, "y2") : null;
  const cx = (i) => ml + band * (i + 0.5);
  const scaleOf = (s) => (s.axis === "y2" && R ? R : L);

  const segments = (s) => {
    const out = [];
    let cur = [];
    s.data.forEach((v, i) => {
      if (v == null) { if (cur.length) out.push(cur); cur = []; } else cur.push([i, v]);
    });
    if (cur.length) out.push(cur);
    return out;
  };

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - ml) / band);
    setHover(i >= 0 && i < n ? i : null);
  };

  const barW = Math.min(band * 0.7, 40);

  return (
    <div className="mu-chart" ref={wrapRef} style={{ height: height + 28 }}>
      <div className="mu-legend">
        {series.map((s) => (
          <span key={s.label}>
            <i style={{ background: s.dash ? "transparent" : s.color, borderTop: s.dash ? `2px dashed ${s.color}` : "none", height: s.type === "line" ? 2 : 10 }} />
            {s.label}
          </span>
        ))}
      </div>
      <svg width={w} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {L.ticks.map((t) => (
          <g key={"l" + t}>
            <line x1={ml} x2={ml + iw} y1={L.y(t)} y2={L.y(t)} stroke="#e9ecf0" />
            <text x={ml - 6} y={L.y(t) + 4} textAnchor="end" fontSize="11" fill="#667085">{L.fmt(t)}</text>
          </g>
        ))}
        {R && R.ticks.map((t) => (
          <text key={"r" + t} x={ml + iw + 6} y={R.y(t) + 4} fontSize="11" fill="#667085">{R.fmt(t)}</text>
        ))}
        {left.title && (
          <text transform={`translate(13,${mt + ih / 2}) rotate(-90)`} textAnchor="middle" fontSize="11" fill="#667085">{left.title}</text>
        )}
        {R && right.title && (
          <text transform={`translate(${w - 12},${mt + ih / 2}) rotate(-90)`} textAnchor="middle" fontSize="11" fill="#667085">{right.title}</text>
        )}

        {hover != null && (
          <rect x={ml + band * hover} y={mt} width={band} height={ih} fill="rgba(37,99,235,.07)" />
        )}

        {labels.map((lb, i) => (
          <text key={lb} transform={`translate(${cx(i)},${height - mb + 12}) rotate(-60)`} textAnchor="end" fontSize="10" fill="#667085">{lb}</text>
        ))}

        {labels.map((_, i) => {
          let cum = 0;
          return bars.map((s) => {
            const raw = s.data[i];
            if (raw == null) return null;
            const v = Number(raw) || 0;
            const y1 = L.y(cum + v), y0 = L.y(cum);
            cum += v;
            if (y0 - y1 <= 0) return null;
            return <rect key={s.label + i} x={cx(i) - barW / 2} y={y1} width={barW} height={y0 - y1} fill={s.color} />;
          });
        })}

        {lines.map((s) => {
          const sc = scaleOf(s);
          return segments(s).map((seg, k) => {
            const pts = seg.map(([i, v]) => `${cx(i)},${sc.y(v)}`).join(" ");
            return (
              <g key={s.label + k}>
                {s.fill && seg.length > 1 && (
                  <polygon
                    points={`${cx(seg[0][0])},${sc.y(sc.min)} ${pts} ${cx(seg[seg.length - 1][0])},${sc.y(sc.min)}`}
                    fill={s.color} opacity="0.18"
                  />
                )}
                {seg.length > 1 && (
                  <polyline points={pts} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash ? "6 4" : undefined} />
                )}
                {s.points !== 0 && seg.map(([i, v]) => <circle key={i} cx={cx(i)} cy={sc.y(v)} r={s.points || 3} fill={s.color} />)}
              </g>
            );
          });
        })}

        <rect x={ml} y={mt} width={iw} height={ih} fill="transparent" />
      </svg>

      {hover != null && (
        <div className="mu-tip" style={{ left: Math.min(cx(hover) + 12, w - 190), top: 40 }}>
          <b>{labels[hover]}</b>
          {series.map((s) => {
            const v = s.data[hover];
            if (v == null) return null;
            return (
              <div key={s.label}>
                <i style={{ background: s.color }} />
                {s.label}: {s.tip ? s.tip(v) : fmt(v)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- page ---------- */
export default function MachineUtilization() {
  const token = localStorage.getItem("token");
  const now = new Date();
  const monthStart = () => toKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = () => toKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(monthEnd());
  // any range can be picked; if "to" is before "from" they are swapped
  const lo = from <= to ? from : to;
  const hi = from <= to ? to : from;
  const [woQ, setWoQ] = useState("");
  const [inclSun, setInclSun] = useState(true);
  const [rated, setRated] = useState(DEFAULT_RATED);
  const [selCu, setSelCu] = useState(new Set());
  const [selJb, setSelJb] = useState(new Set());
  const [selMc, setSelMc] = useState(new Set());
  const [selSh, setSelSh] = useState(new Set());

  const [records, setRecords] = useState([]);
  const [masterMachines, setMasterMachines] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reqId = useRef(0);
  const defaultApplied = useRef(false);

  const auth = { headers: { Authorization: `Bearer ${token}` } };

  // machine master (for the machine list + id -> name)
  useEffect(() => {
    if (!token) return;
    axios.get(`${BASE_URL}/api/master/machines`, auth)
      .then((r) => setMasterMachines(Array.isArray(r.data) ? r.data : []))
      .catch((e) => console.error("Error fetching machines:", e));
  }, [token]);

  // pre-select Concept1 once the machine list is known
  useEffect(() => {
    if (defaultApplied.current || !masterMachines.length) return;
    const hit = masterMachines.find((m) => normName(m.machineName) === DEFAULT_MACHINE);
    defaultApplied.current = true;
    if (hit) setSelMc(new Set([hit.machineName]));
  }, [masterMachines]);

  const load = async () => {
    if (!token) return;
    const my = ++reqId.current;
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${BASE_URL}/api/production-real`, {
        ...auth,
        params: { from: lo, to: hi, slim: 1 },
      });
      if (my !== reqId.current) return;
      setRecords(Array.isArray(res.data) ? res.data : res.data?.data || []);
    } catch (e) {
      if (my !== reqId.current) return;
      console.error("Error fetching production records:", e);
      setError(e.response?.data?.message || "Could not load production data");
      setRecords([]);
    } finally {
      if (my === reqId.current) setLoading(false);
    }
  };
  useEffect(() => { load(); }, [lo, hi, token]);

  const machineNameById = useMemo(
    () => new Map(masterMachines.map((m) => [String(m._id), m.machineName])),
    [masterMachines]
  );
  const rows = useMemo(() => buildRows(records, machineNameById), [records, machineNameById]);

  // machine scope first (decides which days "have data" and the capacity), then the other filters
  const scoped = useMemo(() => rows.filter((r) => !selMc.size || selMc.has(r.mc)), [rows, selMc]);

  const opts = useMemo(() => {
    const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return {
      cu: uniq(scoped.map((r) => r.cu)),
      jb: uniq(scoped.map((r) => r.jb)),
      sh: ["Day", "Night"],
      mc: uniq([...masterMachines.map((m) => m.machineName), ...rows.map((r) => r.mc)]),
    };
  }, [scoped, rows, masterMachines]);

  const view = useMemo(() => {
    const q = woQ.trim();
    const multiYear = lo.slice(0, 4) !== hi.slice(0, 4);
    const days = []; // [key, isSunday]
    const dt = parseKey(lo);
    for (let i = 0; i < 366 && toKey(dt) <= hi; i++, dt.setDate(dt.getDate() + 1)) {
      if (inclSun || dt.getDay() !== 0) days.push([toKey(dt), dt.getDay() === 0]);
    }

    // machines that have data on each day (machine scope only)
    const dayMachines = new Map();
    scoped.forEach((r) => {
      if (!dayMachines.has(r.d)) dayMachines.set(r.d, new Set());
      dayMachines.get(r.d).add(r.mc);
    });
    const nScope = new Set(scoped.map((r) => r.mc)).size || 1;

    const ok = (r) =>
      (!selCu.size || selCu.has(r.cu)) &&
      (!selJb.size || selJb.has(r.jb)) &&
      (!selSh.size || selSh.has(r.sh)) &&
      (!q || (r.wo || "").includes(q));

    const R = days.map(([n, isSun]) => {
      const has = dayMachines.has(n);
      const mcount = has ? dayMachines.get(n).size : nScope;
      const x = {
        n, d: dateLabel(n, false) + (multiYear ? "-" + n.slice(2, 4) : ""), sun: isSun, has,
        capH: 24 * mcount, bench: rated * 24 * mcount,
        day: 0, night: 0, p: 0, mr: 0, mt: 0, bd: 0, idle: 0, wo: new Set(),
      };
      scoped.forEach((r) => {
        if (r.d !== n || !ok(r)) return;
        x[r.sh === "Day" ? "day" : "night"] += r.imp;
        ["p", "mr", "mt", "bd", "idle"].forEach((k) => { x[k] += r[k]; });
        if (r.wo) x.wo.add(r.wo);
      });
      x.imp = x.day + x.night;
      return x;
    });

    const A = R.filter((x) => x.has);
    const S = (k) => A.reduce((a, x) => a + x[k], 0);
    const lastDay = scoped.reduce((a, r) => (r.d > a ? r.d : a), "");
    return {
      R, A, S, lastDay,
      imp: S("imp"), p: S("p"),
      wos: new Set(A.flatMap((x) => [...x.wo])).size,
      benchData: A.reduce((a, x) => a + x.bench, 0),
      benchAll: R.reduce((a, x) => a + x.bench, 0),
      capData: S("capH"),
    };
  }, [scoped, lo, hi, woQ, inclSun, rated, selCu, selJb, selSh]);

  const { R, A, S, imp, p, wos, benchData, benchAll, capData, lastDay } = view;
  const benchPerDay = rated * 24;
  const monthLabel = lo === hi ? dateLabel(lo, true) : `${dateLabel(lo, true)} to ${dateLabel(hi, true)}`;
  const machineTitle = selMc.size ? [...selMc].join(", ") : "All Machines";

  const kpis = [
    ["Work orders", wos], ["Impressions", fmt(imp)], ["Benchmark (days with data)", fmt(benchData)],
    ["% of benchmark", pc((imp / benchData) * 100)], ["Period completion", pc((imp / benchAll) * 100)],
    ["Period benchmark", fmt(benchAll)], ["Production hrs", h1(p) + " h"],
    ["Utilization (time)", pc((p / capData) * 100)], ["Speed efficiency", p ? pc((imp / (p * rated)) * 100) : "–"],
    ["Breakdown hrs", h1(S("bd")) + " h"], ["Make-ready hrs", h1(S("mr")) + " h"], ["Idle hrs", h1(S("idle")) + " h"],
  ];

  const labels = R.map((x) => x.d);
  const hasV = (x, v) => (x.has ? v : null);
  let ca = 0, cb = 0;
  const cumA = R.map((x) => (x.has ? (ca += x.imp) : null));
  const cumB = R.map((x) => (cb += x.bench));
  const maxCap = Math.max(24, ...R.map((x) => x.capH));

  const reset = () => {
    setWoQ(""); setFrom(monthStart()); setTo(monthEnd()); setInclSun(true); setRated(DEFAULT_RATED);
    setSelCu(new Set()); setSelJb(new Set()); setSelSh(new Set());
    const hit = masterMachines.find((m) => normName(m.machineName) === DEFAULT_MACHINE);
    setSelMc(hit ? new Set([hit.machineName]) : new Set());
  };

  return (
    <div className="mu-page">
      <style>{CSS}</style>
      <div className="mu-wrap">
        <div className="mu-head">
          <div>
            <h1>{machineTitle} – Machine Utilization, {monthLabel}</h1>
            <div className="mu-sub">
              {lastDay ? `Data available up to ${dateLabel(lastDay, true)}` : "No data in this date range"} · {A.length} of {R.length} days in view have data · Impressions = Day + Night shift
            </div>
          </div>
          <button type="button" className="mu-btn" onClick={load} disabled={loading}>{loading ? "Loading…" : "↻ Refresh"}</button>
        </div>

        {error && <div className="mu-err">{error}</div>}

        <div className="mu-f">
          <div>
            <label className="mu-l" htmlFor="mu-wo">Search WO#</label>
            <input id="mu-wo" type="text" placeholder="Search WO#" value={woQ} onChange={(e) => setWoQ(e.target.value)} />
          </div>
          <MultiSelect label="Customers" allLabel="All Customers" options={opts.cu} selected={selCu} onChange={setSelCu} />
          <MultiSelect label="Jobs" allLabel="All Jobs" options={opts.jb} selected={selJb} onChange={setSelJb} />
          <MultiSelect label="Machines" allLabel="All Machines" options={opts.mc} selected={selMc} onChange={setSelMc} />
          <MultiSelect label="Shift" allLabel="All Shift" options={opts.sh} selected={selSh} onChange={setSelSh} />
          <div>
            <label className="mu-l" htmlFor="mu-from">From date</label>
            <input id="mu-from" type="date" value={from}
              onChange={(e) => e.target.value && setFrom(e.target.value)} />
          </div>
          <div>
            <label className="mu-l" htmlFor="mu-to">To date</label>
            <input id="mu-to" type="date" value={to}
              onChange={(e) => e.target.value && setTo(e.target.value)} />
          </div>
          <div>
            <label className="mu-l" htmlFor="mu-rated">Rated impr/hr</label>
            <input id="mu-rated" type="number" min="1" value={rated} onChange={(e) => setRated(Math.max(1, Number(e.target.value) || DEFAULT_RATED))} />
          </div>
          <div><button type="button" className="mu-btn" onClick={reset}>Reset filters</button></div>
        </div>

        <div className="mu-opt">
          <label><input type="checkbox" checked={inclSun} onChange={(e) => setInclSun(e.target.checked)} /> Include Sundays (weekly off) in available time &amp; benchmark</label>
          <span>
            Benchmark = {fmt(rated)} impr/hr × 24 h = {fmt(benchPerDay)}/day per machine · Utilization % = production hrs ÷ 24 h per machine per day. With a customer/job/WO filter, hours and impressions are only those of the selection, measured against the full machine day.
          </span>
        </div>

        {loading && !records.length ? (
          <div className="mu-card">Loading production data…</div>
        ) : (
          <>
            <div className="mu-kpis">
              {kpis.map((k) => (
                <div className="mu-k" key={k[0]}><span>{k[0]}</span><b>{k[1]}</b></div>
              ))}
            </div>

            <div className="mu-card">
              <h2>Date-wise machine time (hours) &amp; utilization %</h2>
              <p>Where the 24 hours went each day. Line = production hours as % of available hours.</p>
              <Chart
                labels={labels}
                left={{ title: "Hours", max: maxCap }}
                right={{ title: "Utilization %", min: 0, max: 100 }}
                series={[
                  { type: "bar", label: "Production", data: R.map((x) => hasV(x, x.p)), color: COLORS.prod, tip: (v) => h1(v) + " h" },
                  { type: "bar", label: "Make-ready", data: R.map((x) => hasV(x, x.mr)), color: COLORS.mr, tip: (v) => h1(v) + " h" },
                  { type: "bar", label: "Maintenance", data: R.map((x) => hasV(x, x.mt)), color: COLORS.mt, tip: (v) => h1(v) + " h" },
                  { type: "bar", label: "Breakdown", data: R.map((x) => hasV(x, x.bd)), color: COLORS.bd, tip: (v) => h1(v) + " h" },
                  { type: "bar", label: "Idle", data: R.map((x) => hasV(x, x.idle)), color: COLORS.idle, tip: (v) => h1(v) + " h" },
                  { type: "line", label: "Utilization %", axis: "y2", data: R.map((x) => hasV(x, +((x.p / x.capH) * 100).toFixed(1))), color: COLORS.util, points: 4, tip: (v) => v + "%" },
                ]}
              />
            </div>

            <div className="mu-card">
              <h2>Date-wise impressions vs {fmt(benchPerDay)}/day benchmark</h2>
              <p>Bars = Day + Night impressions. Dashed line = daily benchmark. Green line (right axis) = % of benchmark achieved.</p>
              <Chart
                labels={labels}
                left={{ title: "Impressions", min: 0, fmt: (v) => v / 1000 + "k" }}
                right={{ title: "% of benchmark", min: 0, max: 125 }}
                series={[
                  { type: "bar", label: "Day shift", data: R.map((x) => hasV(x, x.day)), color: COLORS.day },
                  { type: "bar", label: "Night shift", data: R.map((x) => hasV(x, x.night)), color: COLORS.night },
                  { type: "line", label: `Benchmark (${fmt(benchPerDay / 1000)}k)`, data: R.map((x) => x.bench), color: COLORS.bench, dash: true, points: 0 },
                  { type: "line", label: "% of benchmark", axis: "y2", data: R.map((x) => hasV(x, +((x.imp / x.bench) * 100).toFixed(1))), color: COLORS.ok, points: 4, tip: (v) => v + "%" },
                ]}
              />
            </div>

            <div className="mu-card">
              <h2>Cumulative impressions vs cumulative benchmark</h2>
              <p>How much of the period's benchmark capacity has been achieved so far.</p>
              <Chart
                labels={labels}
                left={{ title: "Impressions", min: 0, fmt: (v) => v / 1e6 + "M" }}
                series={[
                  { type: "line", label: "Cumulative benchmark", data: cumB, color: COLORS.bench, dash: true, points: 0 },
                  { type: "line", label: "Cumulative actual", data: cumA, color: COLORS.ok, fill: true, points: 3 },
                ]}
              />
            </div>

            <div className="mu-card mu-sc">
              <h2>Daily summary</h2>
              <table>
                <thead>
                  <tr>
                    <th>Date</th><th>Work orders</th><th>Day impr.</th><th>Night impr.</th><th>Total impr.</th>
                    <th>% of {fmt(benchPerDay / 1000)}k</th><th>Prod h</th><th>Make-ready h</th><th>Breakdown h</th><th>Idle h</th><th>Util %</th>
                  </tr>
                </thead>
                <tbody>
                  {R.map((x) =>
                    x.has ? (
                      <tr key={x.n}>
                        <td>{x.d}{x.sun ? " (Sun)" : ""}</td>
                        <td>{[...x.wo].join(", ") || "–"}</td>
                        <td>{fmt(x.day)}</td><td>{fmt(x.night)}</td><td>{fmt(x.imp)}</td>
                        <td>{pc((x.imp / x.bench) * 100)}</td>
                        <td>{h1(x.p)}</td><td>{h1(x.mr)}</td><td>{h1(x.bd)}</td><td>{h1(x.idle)}</td>
                        <td>{pc((x.p / x.capH) * 100)}</td>
                      </tr>
                    ) : (
                      <tr key={x.n} className="mu-muted">
                        <td>{x.d}{x.sun ? " (Sun)" : ""}</td>
                        <td colSpan={10} style={{ textAlign: "center" }}>no data yet</td>
                      </tr>
                    )
                  )}
                  <tr className="mu-total">
                    <td><b>Total</b></td><td>{wos}</td><td>{fmt(S("day"))}</td><td>{fmt(S("night"))}</td><td>{fmt(imp)}</td>
                    <td>{pc((imp / benchData) * 100)}</td><td>{h1(p)}</td><td>{h1(S("mr"))}</td><td>{h1(S("bd"))}</td><td>{h1(S("idle"))}</td>
                    <td>{pc((p / capData) * 100)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const CSS = `
.mu-page{--bg:#f6f7f9;--card:#fff;--tx:#1b1f27;--mu:#667085;--bd:#e3e6eb;background:var(--bg);color:var(--tx);font:14px/1.45 system-ui,"Segoe UI",Arial,sans-serif;padding:20px;min-height:100%}
.mu-page *{box-sizing:border-box}
.mu-wrap{max-width:1150px;margin:auto}
.mu-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px}
.mu-page h1{font-size:20px;margin:0}
.mu-sub{color:var(--mu);margin:2px 0 0}
.mu-err{background:#fdecee;border:1px solid #f3b8be;color:#a71d2a;border-radius:8px;padding:8px 12px;margin-bottom:12px}
.mu-f{background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:12px 14px;margin-bottom:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;align-items:end}
.mu-l{display:block;font-size:11px;font-weight:600;letter-spacing:.04em;color:var(--mu);text-transform:uppercase;margin-bottom:4px}
.mu-f input[type=text],.mu-f input[type=date],.mu-f input[type=month],.mu-f input[type=number],.mu-sum{width:100%;height:34px;border:1px solid var(--bd);border-radius:8px;background:var(--card);color:var(--tx);padding:0 10px;font:inherit;display:flex;align-items:center}
.mu-sum{cursor:pointer;justify-content:space-between;text-align:left}
.mu-caret{color:var(--mu)}
.mu-ms{position:relative}
.mu-menu{position:absolute;z-index:30;top:58px;left:0;min-width:100%;max-height:240px;overflow:auto;background:var(--card);border:1px solid var(--bd);border-radius:8px;padding:6px;box-shadow:0 6px 18px rgba(0,0,0,.15)}
.mu-menu label{display:flex;gap:6px;align-items:center;font-size:13px;color:var(--tx);padding:3px 4px;white-space:nowrap;cursor:pointer}
.mu-none{color:var(--mu);font-size:12px;padding:4px}
.mu-btn{height:34px;border:1px solid var(--bd);border-radius:8px;background:var(--card);color:var(--tx);cursor:pointer;font:inherit;padding:0 12px;white-space:nowrap}
.mu-btn:disabled{opacity:.6;cursor:default}
.mu-opt{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px;color:var(--mu);font-size:12px}
.mu-opt label{color:var(--tx);font-size:13px;display:flex;align-items:center;gap:6px}
.mu-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.mu-k,.mu-card{background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:12px 14px}
.mu-k b{display:block;font-size:22px;margin-top:2px}
.mu-k span{color:var(--mu);font-size:12px}
.mu-card{margin-bottom:14px}
.mu-card h2{font-size:15px;margin:0 0 2px}
.mu-card p{margin:0 0 8px;color:var(--mu);font-size:12px}
.mu-chart{position:relative;width:100%}
.mu-legend{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--mu);margin-bottom:4px}
.mu-legend span{display:inline-flex;align-items:center;gap:5px}
.mu-legend i{display:inline-block;width:12px}
.mu-tip{position:absolute;z-index:10;pointer-events:none;background:var(--card);border:1px solid var(--bd);border-radius:8px;padding:6px 10px;font-size:12px;box-shadow:0 4px 14px rgba(0,0,0,.15);min-width:150px}
.mu-tip i{display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:2px}
.mu-sc{overflow-x:auto}
.mu-page table{width:100%;border-collapse:collapse;font-size:13px}
.mu-page th,.mu-page td{padding:6px 8px;text-align:right;border-bottom:1px solid var(--bd)}
.mu-page th:first-child,.mu-page td:first-child{text-align:left}
.mu-muted{color:var(--mu)}
.mu-total td{font-weight:600}
`;
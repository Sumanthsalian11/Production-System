import { useEffect, useId, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Download,
  Eye,
  Filter,
  Gauge,
  Layers,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import BASE_URL from "../config/api";
import XLSX from "xlsx-js-style"; // same as xlsx but it also writes colours / fonts / borders
import { saveAs } from "file-saver";

/* =====================================================================
   Machine Utilization dashboard
   Same data source as the Production page (ProductionTrack):
   GET /api/production-real  (+ /api/master/machines, /api/capacity)
   One record = one WO / shift / machine status entry. The hours come from
   productionFromTime -> productionToTime, impressions from productionImpression.
   ===================================================================== */

const DEFAULT_MACHINE = "concept1"; // pre-selected machine (matched ignoring case / spaces)
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const COLORS = {
  prod: "#0f766e",   // Deep emerald teal
  mr: "#d97706",     // Warm amber
  mt: "#2563eb",     // Cobalt blue
  bd: "#dc2626",     // Signal crimson
  idle: "#cbd5e1",   // Cool slate mist
  util: "#1e293b",   // Deep slate ink
  day: "#1d4ed8",    // Royal blue
  night: "#7c3aed",  // Deep violet
  bench: "#78716c",  // Warm stone
  ok: "#059669",     // Emerald green
};

/* ---------- pure helpers ---------- */
const pad2 = (n) => String(n).padStart(2, "0");
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString("en-IN");
const h1 = (n) => (Number(n) || 0).toFixed(1);
const pc = (n) => (isFinite(n) ? n.toFixed(1) + "%" : "–");
const normName = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");

const fmtCompact = (v) => {
  const n = Number(v) || 0;
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e6) return +(n / 1e6).toFixed(2) + "M";
  if (abs >= 1e3) return +(n / 1e3).toFixed(1) + "k";
  return fmt(n);
};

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
    const acts = new Map(); // machine name -> activity name (Process)
    (it.machiness || []).forEach((p) => {
      const m = p.machineId;
      const id = String((m && m._id) || m || "");
      const name = (m && m.machineName) || machineNameById.get(id) || "Unassigned";
      if (!macs.has(name)) macs.set(name, id);
      if (!acts.has(name)) acts.set(name, String((p.activityId && p.activityId.activityName) || "").trim());
    });
    if (!macs.size) macs.set("Unassigned", "");

    macs.forEach((_, name) => {
      rows.push({
        d,
        wo: woNo,
        sh,
        cu: woNo ? String(it.customerName || "").trim() || null : null,
        locations: Array.isArray(it.userLocations) ? it.userLocations : [],
        jb: woNo ? String(it.jobDescription || it.productType || "").trim() || null : null,
        mc: name,
        ac: acts.get(name) || "",
        imp: Number(it.productionImpression) || 0,
        p: 0,
        mr: 0,
        mt: 0,
        bd: 0,
        idle: 0,
        [bucket]: hrs,
        statusHours: { [String(it.machineStatus || "").trim()]: hrs },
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

const csvEscape = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/* ---------- searchable multi select (empty = All) ---------- */
function MultiSelect({ label, allLabel, options, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => searchRef.current?.focus(), 0);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((v) => v.toLowerCase().includes(q));
  }, [options, query]);

  const toggle = (v) => {
    const next = new Set(selected);
    next.has(v) ? next.delete(v) : next.add(v);
    onChange(next);
  };

  const selectAllFiltered = () => {
    const next = new Set(selected);
    filtered.forEach((v) => next.add(v));
    onChange(next);
  };

  const clearAll = (e) => {
    e?.stopPropagation();
    onChange(new Set());
  };

  const selectedList = [...selected];
  const summaryText =
    selectedList.length === 0
      ? allLabel
      : selectedList.length === 1
        ? selectedList[0]
        : `${selectedList[0]} +${selectedList.length - 1}`;

  return (
    <div ref={ref} className="mu-ms">
      <span className="mu-l">{label}</span>
      <div className="mu-ms-box">
        <button
          type="button"
          className={`mu-sum${selected.size ? " is-active" : ""}`}
          onClick={() =>
            setOpen((o) => {
              if (o) setQuery("");
              return !o;
            })
          }
          title={selectedList.length ? selectedList.join(", ") : allLabel}
          aria-expanded={open}
        >
          <span className="mu-sum-text">{summaryText}</span>
          <span className="mu-sum-right">
            {selected.size > 0 && (
              <span
                role="button"
                tabIndex={-1}
                className="mu-ms-clear"
                onClick={clearAll}
                title={`Clear ${label.toLowerCase()}`}
              >
                <X size={12} />
              </span>
            )}
            <ChevronDown size={14} className={`mu-caret${open ? " is-open" : ""}`} />
          </span>
        </button>

        {open && (
          <div className="mu-menu">
            {options.length > 5 && (
              <div className="mu-menu-search">
                <Search size={13} />
                <input
                  ref={searchRef}
                  type="text"
                  placeholder={`Search ${label.toLowerCase()}...`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button type="button" onClick={() => setQuery("")} aria-label="Clear search">
                    <X size={12} />
                  </button>
                )}
              </div>
            )}
            {options.length > 0 && (
              <div className="mu-menu-actions">
                <button type="button" onClick={selectAllFiltered} disabled={!filtered.length}>
                  Select all{query ? " shown" : ""}
                </button>
                <button type="button" onClick={clearAll} disabled={!selected.size}>
                  Clear ({selected.size})
                </button>
              </div>
            )}
            <div className="mu-menu-list">
              {filtered.length === 0 && (
                <div className="mu-none">{options.length ? "No matches" : "No options"}</div>
              )}
              {filtered.map((v) => {
                const checked = selected.has(v);
                return (
                  <label key={v} className={checked ? "is-checked" : ""}>
                    <input type="checkbox" checked={checked} onChange={() => toggle(v)} />
                    <span className="mu-chk-box">{checked && <Check size={11} strokeWidth={3} />}</span>
                    <span className="mu-chk-label">{v}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Interactive SVG chart with Legend Filter ---------- */
function Chart({
  labels,
  series,
  left,
  right,
  height = 340,
  hiddenKeys: controlledHidden,
  onHiddenChange,
  showTotalInTip = true,
  totalFormatter,
}) {
  const wrapRef = useRef(null);
  const uid = useId().replace(/:/g, "");
  const [w, setW] = useState(900);
  const [hover, setHover] = useState(null);
  const [internalHidden, setInternalHidden] = useState(() => new Set());

  const hidden = controlledHidden ?? internalHidden;
  const setHidden = (updater) => {
    const next = typeof updater === "function" ? updater(hidden) : updater;
    if (onHiddenChange) onHiddenChange(next);
    else setInternalHidden(next);
  };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const set = () => setW(Math.max(320, el.clientWidth));
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const seriesKey = (s) => s.key || s.label;

  const toggleSeries = (key, e) => {
    if (e?.shiftKey) {
      soloSeries(key);
      return;
    }
    setHidden((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const soloSeries = (key) => {
    const allKeys = series.map(seriesKey);
    const othersHidden = allKeys.filter((k) => k !== key);
    const isAlreadySolo =
      !hidden.has(key) && othersHidden.every((k) => hidden.has(k));
    setHidden(isAlreadySolo ? new Set() : new Set(othersHidden));
  };

  const showAll = () => setHidden(new Set());

  const visibleSeries = useMemo(
    () => series.filter((s) => !hidden.has(seriesKey(s))),
    [series, hidden]
  );

  // Replay entrance animations when data range, filters, or legend toggles change (never on hover/resize)
  const animKey = useMemo(() => {
    let sum = 0;
    visibleSeries.forEach((s) => {
      s.data.forEach((v) => {
        if (v != null) sum += Number(v) || 0;
      });
    });
    return `${labels.length}-${labels[0] || ""}-${labels[labels.length - 1] || ""}-${visibleSeries.map(seriesKey).join("|")}-${Math.round(sum * 10)}`;
  }, [labels, visibleSeries]);

  const clipId = `mu-clip-${uid}`;

  const hasRightAxis = Boolean(right && visibleSeries.some((s) => s.axis === "y2"));
  const mt = 14;
  const mb = 56;
  const ml = 62;
  const mr = hasRightAxis ? 58 : 16;
  const iw = Math.max(80, w - ml - mr);
  const ih = height - mt - mb;
  const n = labels.length;
  const band = iw / Math.max(n, 1);

  const bars = visibleSeries.filter((s) => s.type === "bar");
  const lines = visibleSeries.filter((s) => s.type === "line");
  const stackSum = labels.map((_, i) =>
    bars.reduce((a, s) => a + (Number(s.data[i]) || 0), 0)
  );

  const maxOf = (key) => {
    let m = key === "y" ? Math.max(0, ...stackSum) : 0;
    lines
      .filter((s) => (s.axis || "y") === key)
      .forEach((s) =>
        s.data.forEach((v) => {
          if (v != null && v > m) m = v;
        })
      );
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
    if (cfg.max != null && !ticks.some((tick) => Math.abs(tick - max) < 1e-9)) ticks.push(max);
    return {
      min,
      max,
      ticks,
      y: (v) => mt + ih - ((v - min) / (max - min)) * ih,
      fmt: cfg.fmt || ((v) => v),
    };
  };

  const L = mk(left, "y");
  const R = hasRightAxis ? mk(right, "y2") : null;
  const cx = (i) => ml + band * (i + 0.5);
  const scaleOf = (s) => (s.axis === "y2" && R ? R : L);

  const segments = (s) => {
    const out = [];
    let cur = [];
    s.data.forEach((v, i) => {
      if (v == null) {
        if (cur.length) out.push(cur);
        cur = [];
      } else cur.push([i, v]);
    });
    if (cur.length) out.push(cur);
    return out;
  };

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - ml) / band);
    setHover(i >= 0 && i < n ? i : null);
  };

  const barW = Math.min(band * 0.68, 38);
  const labelStep = band < 24 ? Math.ceil(24 / Math.max(band, 1)) : 1;
  const hiddenCount = series.filter((s) => hidden.has(seriesKey(s))).length;

  // Determine top-most bar index per column for rounded top caps
  const topBarIdx = labels.map((_, i) => {
    for (let b = bars.length - 1; b >= 0; b--) {
      if (Number(bars[b].data[i]) > 0) return b;
    }
    return -1;
  });

  const hoveredBarTotal =
    hover != null && bars.length > 0
      ? bars.reduce((sum, s) => sum + (Number(s.data[hover]) || 0), 0)
      : null;

  const hoverHasAnyValue =
    hover != null && visibleSeries.some((s) => s.data[hover] != null);

  return (
    <div className="mu-chart" ref={wrapRef}>
      <div className="mu-legend-bar">
        <div className="mu-legend" role="group" aria-label="Chart legend filter">
          {series.map((s) => {
            const k = seriesKey(s);
            const isHidden = hidden.has(k);
            return (
              <button
                key={k}
                type="button"
                className={`mu-leg-btn${isHidden ? " is-off" : ""}`}
                onClick={(e) => toggleSeries(k, e)}
                onDoubleClick={() => soloSeries(k)}
                aria-pressed={!isHidden}
                title={
                  isHidden
                    ? `Click to show "${s.label}" · Double-click to isolate`
                    : `Click to hide "${s.label}" · Double-click to isolate`
                }
              >
                <i
                  className={s.type === "line" ? "is-line" : "is-bar"}
                  style={{
                    background: s.dash ? "transparent" : s.color,
                    borderTop: s.dash ? `2px dashed ${s.color}` : "none",
                  }}
                />
                <span>{s.label}</span>
              </button>
            );
          })}
          {hiddenCount > 0 && (
            <button type="button" className="mu-leg-reset" onClick={showAll}>
              <Eye size={12} /> Show all ({series.length})
            </button>
          )}
        </div>
        <span className="mu-leg-hint">Click to toggle · Double-click to isolate</span>
      </div>

      {visibleSeries.length === 0 ? (
        <div className="mu-chart-empty" style={{ height }}>
          <Filter size={18} />
          <span>All series are hidden by legend filter</span>
          <button type="button" className="mu-btn mu-btn-sm" onClick={showAll}>
            Show all series
          </button>
        </div>
      ) : (
        <div className="mu-svg-wrap">
          <svg width={w} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
            <defs>
              <clipPath id={clipId}>
                <rect
                  key={`rev-${animKey}`}
                  className="mu-line-reveal"
                  x={ml - 6}
                  y={mt - 10}
                  width={iw + 12}
                  height={ih + 20}
                  style={{ transformOrigin: `${ml}px 0px` }}
                />
              </clipPath>
            </defs>

            {/* Horizontal grid & left Y axis */}
            {L.ticks.map((t, idx) => (
              <g key={"l" + t}>
                <line
                  x1={ml}
                  x2={ml + iw}
                  y1={L.y(t)}
                  y2={L.y(t)}
                  stroke={idx === 0 ? "#cbd5e1" : "#e8edf2"}
                  strokeDasharray={idx === 0 ? undefined : "3 3"}
                />
                <text
                  x={ml - 8}
                  y={L.y(t) + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="600"
                  fill="#5b6676"
                >
                  {L.fmt(t)}
                </text>
              </g>
            ))}

            {/* Right Y axis */}
            {R &&
              R.ticks.map((t) => (
                <text
                  key={"r" + t}
                  x={ml + iw + 8}
                  y={R.y(t) + 4}
                  fontSize="11"
                  fontWeight="600"
                  fill="#5b6676"
                >
                  {R.fmt(t)}
                </text>
              ))}

            {left.title && (
              <text
                transform={`translate(14,${mt + ih / 2}) rotate(-90)`}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#334155"
              >
                {left.title}
              </text>
            )}

            {R && right.title && (
              <text
                transform={`translate(${w - 12},${mt + ih / 2}) rotate(-90)`}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#334155"
              >
                {right.title}
              </text>
            )}

            {/* Hover column & crosshair */}
            {hover != null && (
              <g>
                <rect
                  x={ml + band * hover}
                  y={mt}
                  width={band}
                  height={ih}
                  fill="rgba(15, 23, 42, 0.045)"
                  rx="3"
                />
                <line
                  x1={cx(hover)}
                  x2={cx(hover)}
                  y1={mt}
                  y2={mt + ih}
                  stroke="rgba(15, 23, 42, 0.22)"
                  strokeDasharray="3 3"
                />
              </g>
            )}

            {/* X axis labels */}
            {labels.map((lb, i) => {
              const show =
                labelStep === 1 ||
                i % labelStep === 0 ||
                (i === n - 1 && i % labelStep > labelStep / 2);
              if (!show) return null;
              return (
                <text
                  key={lb + i}
                  transform={`translate(${cx(i)},${height - mb + 12}) rotate(-52)`}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight={hover === i ? "700" : "550"}
                  fill={hover === i ? "#0f172a" : "#64748b"}
                >
                  {lb}
                </text>
              );
            })}

            {/* Stacked Bars */}
            <g key={`bars-${animKey}`}>
              {labels.map((_, i) => {
                let cum = 0;
                const delay = Math.min(i * 14, 280);
                return bars.map((s, bIdx) => {
                  const raw = s.data[i];
                  if (raw == null) return null;
                  const v = Number(raw) || 0;
                  const y1 = L.y(cum + v);
                  const y0 = L.y(cum);
                  cum += v;
                  const h = y0 - y1;
                  if (h <= 0) return null;
                  const isTop = topBarIdx[i] === bIdx && h >= 4;
                  const isDimmed = hover != null && hover !== i;
                  return (
                    <rect
                      key={seriesKey(s) + i}
                      className="mu-bar"
                      x={cx(i) - barW / 2}
                      y={y1}
                      width={barW}
                      height={h}
                      rx={isTop ? 3 : 0}
                      fill={s.color}
                      opacity={isDimmed ? 0.68 : 1}
                      style={{
                        transformOrigin: `${cx(i)}px ${mt + ih}px`,
                        animationDelay: `${delay}ms`,
                      }}
                    />
                  );
                });
              })}
            </g>

            {/* Lines & Area fills */}
            <g key={`lines-${animKey}`} clipPath={`url(#${clipId})`}>
              {lines.map((s) => {
                const sc = scaleOf(s);
                return segments(s).map((seg, k) => {
                  const pts = seg.map(([i, v]) => `${cx(i)},${sc.y(v)}`).join(" ");
                  return (
                    <g key={seriesKey(s) + k}>
                      {s.fill && seg.length > 1 && (
                        <polygon
                          className="mu-area"
                          points={`${cx(seg[0][0])},${sc.y(sc.min)} ${pts} ${cx(seg[seg.length - 1][0])},${sc.y(sc.min)}`}
                          fill={s.color}
                          opacity="0.14"
                        />
                      )}
                      {seg.length > 1 && (
                        <polyline
                          points={pts}
                          fill="none"
                          stroke={s.color}
                          strokeWidth="2.25"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={s.dash ? "6 4" : undefined}
                        />
                      )}
                      {s.points !== 0 &&
                        seg.map(([i, v]) => {
                          const isHovered = hover === i;
                          return (
                            <circle
                              key={i}
                              className="mu-dot"
                              cx={cx(i)}
                              cy={sc.y(v)}
                              r={isHovered ? (s.points || 3.5) + 2.2 : s.points || 3.5}
                              fill={s.color}
                              stroke="#ffffff"
                              strokeWidth={isHovered ? 2.2 : 1.2}
                            />
                          );
                        })}
                    </g>
                  );
                });
              })}
            </g>

            <rect x={ml} y={mt} width={iw} height={ih} fill="transparent" />
          </svg>

          {hover != null && (
            <div
              className="mu-tip"
              style={{
                left: cx(hover) > w * 0.62 ? Math.max(8, cx(hover) - 216) : Math.min(cx(hover) + 14, w - 216),
                top: 18,
              }}
            >
              <div className="mu-tip-head">{labels[hover]}</div>
              {!hoverHasAnyValue ? (
                <div className="mu-tip-empty">No production logged</div>
              ) : (
                <>
                  {visibleSeries.map((s) => {
                    const v = s.data[hover];
                    if (v == null) return null;
                    return (
                      <div key={seriesKey(s)} className="mu-tip-row">
                        <span className="mu-tip-name">
                          <i style={{ background: s.color }} />
                          {s.label}
                        </span>
                        <b>{s.tip ? s.tip(v) : fmt(v)}</b>
                      </div>
                    );
                  })}
                  {showTotalInTip && bars.length > 1 && hoveredBarTotal > 0 && (
                    <div className="mu-tip-total">
                      <span>Total</span>
                      <b>{totalFormatter ? totalFormatter(hoveredBarTotal) : fmt(hoveredBarTotal)}</b>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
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

  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(monthEnd);
  const lo = from <= to ? from : to;
  const hi = from <= to ? to : from;

  const [woQ, setWoQ] = useState("");
  const [inclSun, setInclSun] = useState(true);
  const [selCu, setSelCu] = useState(new Set());
  const [selJb, setSelJb] = useState(new Set());
  const [selMc, setSelMc] = useState(new Set());
  const [selSh, setSelSh] = useState(new Set());
  const [selLoc, setSelLoc] = useState(new Set());

  // Per-chart legend filters (Chart 1 synced with the Status Breakdown Legend strip)
  const [timeHidden, setTimeHidden] = useState(new Set());
  const [impHidden, setImpHidden] = useState(new Set());

  const [onlyDataDays, setOnlyDataDays] = useState(false);

  const [records, setRecords] = useState([]);
  const [masterMachines, setMasterMachines] = useState([]);
  const [masterStatuses, setMasterStatuses] = useState([]);
  const [machineCapacities, setMachineCapacities] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reqId = useRef(0);
  const defaultApplied = useRef(false);
  const locationDefaultApplied = useRef(false);

  useEffect(() => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    axios
      .get(`${BASE_URL}/api/master/machines`, { headers })
      .then((r) => {
        const list = Array.isArray(r.data) ? r.data : [];
        setMasterMachines(list);
        if (!defaultApplied.current && list.length) {
          defaultApplied.current = true;
          const hit = list.find((m) => normName(m.machineName) === DEFAULT_MACHINE) || list[0];
          if (hit) setSelMc(new Set([hit.machineName]));
        }
      })
      .catch((e) => console.error("Error fetching machines:", e));
    axios.get(`${BASE_URL}/api/master/machine-status`, { headers })
      .then((r) => setMasterStatuses(Array.isArray(r.data) ? r.data.map((s) => s.statusName).filter(Boolean) : []))
      .catch((e) => console.error("Error fetching machine statuses:", e));
    axios
      .get(`${BASE_URL}/api/capacity`, { headers })
      .then((r) => {
        const capacities = {};
        (Array.isArray(r.data) ? r.data : []).forEach((item) => {
          capacities[String(item.machineId)] = Number(item.capacityPerHour) || 0;
        });
        setMachineCapacities(capacities);
      })
      .catch((e) => console.error("Error fetching machine capacities:", e));
  }, [token]);

  const load = async () => {
    if (!token) return;
    const my = ++reqId.current;
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${BASE_URL}/api/production-real`, {
        headers: { Authorization: `Bearer ${token}` },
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

  useEffect(() => {
    if (!token) return undefined;
    const my = ++reqId.current;
    let cancelled = false;
    Promise.resolve().then(async () => {
      if (cancelled) return;
      setLoading(true);
      setError("");
      try {
        const res = await axios.get(`${BASE_URL}/api/production-real`, {
          headers: { Authorization: `Bearer ${token}` },
          params: { from: lo, to: hi, slim: 1 },
        });
        if (cancelled || my !== reqId.current) return;
        setRecords(Array.isArray(res.data) ? res.data : res.data?.data || []);
      } catch (e) {
        if (cancelled || my !== reqId.current) return;
        console.error("Error fetching production records:", e);
        setError(e.response?.data?.message || "Could not load production data");
        setRecords([]);
      } finally {
        if (!cancelled && my === reqId.current) setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [lo, hi, token]);

  const machineNameById = useMemo(
    () => new Map(masterMachines.map((m) => [String(m._id), m.machineName])),
    [masterMachines]
  );

  const capacityByName = useMemo(() => {
    const capacities = new Map();
    masterMachines.forEach((machine) => {
      capacities.set(machine.machineName, machineCapacities[String(machine._id)] || 0);
    });
    return capacities;
  }, [masterMachines, machineCapacities]);

  const rows = useMemo(() => buildRows(records, machineNameById), [records, machineNameById]);
  const tableStatuses = useMemo(() => {
    const names = [...masterStatuses, ...records.map((r) => r.machineStatus).filter(Boolean)];
    return [...new Map(names.map((name) => [String(name).trim().toLowerCase(), String(name).trim()])).values()]
      .filter((name) => !["production", "working"].includes(name.toLowerCase()));
  }, [masterStatuses, records]);
  const scoped = useMemo(
    () => rows.filter((r) => (!selMc.size || selMc.has(r.mc)) && (!selLoc.size || r.locations.some((loc) => selLoc.has(loc)))),
    [rows, selMc, selLoc]
  );

  const opts = useMemo(() => {
    const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return {
      cu: uniq(scoped.map((r) => r.cu)),
      jb: uniq(scoped.map((r) => r.jb)),
      sh: ["Day", "Night"],
      loc: uniq(rows.flatMap((r) => r.locations)),
      mc: uniq([...masterMachines.map((m) => m.machineName), ...rows.map((r) => r.mc)]),
    };
  }, [scoped, rows, masterMachines]);

  useEffect(() => {
    if (locationDefaultApplied.current || !opts.loc.length) return;
    locationDefaultApplied.current = true;
    const manipal = opts.loc.find((location) => normName(location) === "manipalspdp");
    if (manipal) setSelLoc(new Set([manipal]));
  }, [opts.loc]);

  const view = useMemo(() => {
    const q = woQ.trim();
    const multiYear = lo.slice(0, 4) !== hi.slice(0, 4);
    const days = [];
    const dt = parseKey(lo);
    for (let i = 0; i < 366 && toKey(dt) <= hi; i++, dt.setDate(dt.getDate() + 1)) {
      if (inclSun || dt.getDay() !== 0) days.push([toKey(dt), dt.getDay() === 0]);
    }

    const dayMachines = new Map();
    scoped.forEach((r) => {
      if (!dayMachines.has(r.d)) dayMachines.set(r.d, new Set());
      dayMachines.get(r.d).add(r.mc);
    });
    const nScope = new Set(scoped.map((r) => r.mc)).size || 1;
    const scopeMachines = new Set([
      ...(selMc.size ? selMc : masterMachines.map((machine) => machine.machineName)),
      ...scoped.map((r) => r.mc),
    ]);
    const capacityFor = (machines) =>
      [...machines].reduce((sum, name) => sum + (capacityByName.get(name) || 0), 0);

    const ok = (r) =>
      (!selCu.size || selCu.has(r.cu)) &&
      (!selJb.size || selJb.has(r.jb)) &&
      (!selSh.size || selSh.has(r.sh)) &&
      (!selLoc.size || r.locations.some((loc) => selLoc.has(loc))) &&
      (!q || (r.wo || "").includes(q));

    const R = days.map(([n, isSun]) => {
      const has = dayMachines.has(n);
      const mcount = has ? dayMachines.get(n).size : nScope;
      const x = {
        n,
        d: dateLabel(n, false) + (multiYear ? "-" + n.slice(2, 4) : ""),
        sun: isSun,
        has,
        capH: 24 * mcount,
        bench: 24 * capacityFor(has ? dayMachines.get(n) : scopeMachines),
        day: 0,
        night: 0,
        p: 0,
        mr: 0,
        mt: 0,
        bd: 0,
        idle: 0,
        statusHours: {},
        wo: new Set(),
      };
      scoped.forEach((r) => {
        if (r.d !== n || !ok(r)) return;
        x[r.sh === "Day" ? "day" : "night"] += r.imp;
        ["p", "mr", "mt", "bd", "idle"].forEach((k) => {
          x[k] += r[k];
        });
        Object.entries(r.statusHours || {}).forEach(([status, hours]) => {
          x.statusHours[status] = (x.statusHours[status] || 0) + hours;
        });
        if (r.wo) x.wo.add(r.wo);
      });
      x.imp = x.day + x.night;
      return x;
    });

    const A = R.filter((x) => x.has);
    const S = (k) => A.reduce((a, x) => a + x[k], 0);
    const lastDay = scoped.reduce((a, r) => (r.d > a ? r.d : a), "");
    const speedDenom = scoped.reduce(
      (sum, r) => sum + (ok(r) ? r.p * (capacityByName.get(r.mc) || 0) : 0),
      0
    );
    return {
      R,
      A,
      S,
      lastDay,
      imp: S("imp"),
      p: S("p"),
      wos: new Set(A.flatMap((x) => [...x.wo])).size,
      benchData: A.reduce((a, x) => a + x.bench, 0),
      benchAll: R.reduce((a, x) => a + x.bench, 0),
      capData: S("capH"),
      speedDenom,
    };
  }, [scoped, lo, hi, woQ, inclSun, selCu, selJb, selSh, selLoc, capacityByName, selMc, masterMachines]);

  const { R, A, S, imp, p, wos, benchData, benchAll, capData, speedDenom, lastDay } = view;

  const scopedMachineNames = new Set([
    ...(selMc.size ? selMc : masterMachines.map((machine) => machine.machineName)),
    ...scoped.map((r) => r.mc),
  ]);
  const ratedPerHour = [...scopedMachineNames].reduce(
    (sum, name) => sum + (capacityByName.get(name) || 0),
    0
  );
  const benchPerDay = ratedPerHour * 24;

  const pctBenchData = benchData ? (imp / benchData) * 100 : NaN;
  const pctPeriodComp = benchAll ? (imp / benchAll) * 100 : NaN;
  const pctTimeUtil = capData ? (p / capData) * 100 : NaN;
  const pctSpeedEff = speedDenom ? (imp / speedDenom) * 100 : NaN;

  const mrHrs = S("mr");
  const mtHrs = S("mt");
  const bdHrs = S("bd");
  const idleHrs = S("idle");
  const totalLoggedHrs = p + mrHrs + mtHrs + bdHrs + idleHrs;

  const dayImp = S("day");
  const nightImp = S("night");

  const kpis = [
    {
      label: "Work orders",
      value: wos,
      sub: `${A.length} active production day${A.length === 1 ? "" : "s"}`,
      icon: Layers,
      tone: "slate",
    },
    {
      label: "Impressions",
      value: fmt(imp),
      sub: `Day ${fmtCompact(dayImp)} · Night ${fmtCompact(nightImp)}`,
      icon: BarChart3,
      tone: "blue",
    },
    {
      label: "Benchmark (days with data)",
      value: fmt(benchData),
      sub: `${A.length} day${A.length === 1 ? "" : "s"} × ${fmt(benchPerDay)}/day`,
      icon: Target,
      tone: "teal",
    },
    {
      label: "% of benchmark",
      value: pc(pctBenchData),
      sub: `${fmt(imp)} / ${fmt(benchData)} (days w/ data)`,
      progress: isFinite(pctBenchData) ? Math.min(100, Math.max(0, pctBenchData)) : 0,
      icon: TrendingUp,
      tone: "emerald",
    },
    {
      label: "Period completion",
      value: pc(pctPeriodComp),
      sub: `${fmt(imp)} / ${fmt(benchAll)} period target`,
      progress: isFinite(pctPeriodComp) ? Math.min(100, Math.max(0, pctPeriodComp)) : 0,
      icon: TrendingUp,
      tone: "emerald",
    },
    {
      label: "Period benchmark",
      value: fmt(benchAll),
      sub: `${R.length} day${R.length === 1 ? "" : "s"} × ${fmt(benchPerDay)}/day`,
      icon: Calendar,
      tone: "slate",
    },
    {
      label: "Production hrs",
      value: `${h1(p)} h`,
      sub: totalLoggedHrs ? `${pc((p / totalLoggedHrs) * 100)} of logged hrs` : "–",
      icon: Clock,
      tone: "teal",
    },
    {
      label: "Utilization (time)",
      value: pc(pctTimeUtil),
      sub: `${h1(p)} h prod / ${h1(capData)} h avail`,
      progress: isFinite(pctTimeUtil) ? Math.min(100, Math.max(0, pctTimeUtil)) : 0,
      icon: Gauge,
      tone: "teal",
    },
    {
      label: "Speed efficiency",
      value: pc(pctSpeedEff),
      sub: speedDenom ? `vs ${fmt(ratedPerHour)} impr/hr rated` : "No production hours",
      progress: isFinite(pctSpeedEff) ? Math.min(100, Math.max(0, pctSpeedEff)) : 0,
      icon: Activity,
      tone: "violet",
    },
    {
      label: "Breakdown hrs",
      value: `${h1(bdHrs)} h`,
      sub: totalLoggedHrs ? `${pc((bdHrs / totalLoggedHrs) * 100)} of logged hrs` : "–",
      icon: AlertTriangle,
      tone: "red",
    },
    {
      label: "Make-ready hrs",
      value: `${h1(mrHrs)} h`,
      sub: totalLoggedHrs ? `${pc((mrHrs / totalLoggedHrs) * 100)} of logged hrs` : "–",
      icon: SlidersHorizontal,
      tone: "amber",
    },
    {
      label: "Idle hrs",
      value: `${h1(idleHrs)} h`,
      sub: totalLoggedHrs ? `${pc((idleHrs / totalLoggedHrs) * 100)} of logged hrs` : "–",
      icon: PauseCircle,
      tone: "stone",
    },
  ];

  // Quick date presets
  const presets = useMemo(() => {
    const base = new Date();
    const today = toKey(base);
    const d7 = new Date(base);
    d7.setDate(d7.getDate() - 6);
    const d30 = new Date(base);
    d30.setDate(d30.getDate() - 29);
    const mStart = toKey(new Date(base.getFullYear(), base.getMonth(), 1));
    const mEnd = toKey(new Date(base.getFullYear(), base.getMonth() + 1, 0));
    const pmStart = toKey(new Date(base.getFullYear(), base.getMonth() - 1, 1));
    const pmEnd = toKey(new Date(base.getFullYear(), base.getMonth(), 0));
    return [
      { id: "today", label: "Today", from: today, to: today },
      { id: "7d", label: "Last 7d", from: toKey(d7), to: today },
      { id: "30d", label: "Last 30d", from: toKey(d30), to: today },
      { id: "thisM", label: "This month", from: mStart, to: mEnd },
      { id: "lastM", label: "Last month", from: pmStart, to: pmEnd },
    ];
  }, []);

  const applyPreset = (p) => {
    setFrom(p.from);
    setTo(p.to);
  };

  const labels = R.map((x) => x.d);
  const hasV = (x, v) => (x.has ? v : null);
  const maxCap = Math.max(24, ...R.map((x) => x.capH));

  const reset = () => {
    setWoQ("");
    setFrom(monthStart());
    setTo(monthEnd());
    setInclSun(true);
    setSelCu(new Set());
    setSelJb(new Set());
    setSelSh(new Set());
    setTimeHidden(new Set());
    setImpHidden(new Set());
    const hit = masterMachines.find((m) => normName(m.machineName) === DEFAULT_MACHINE) || masterMachines[0];
    setSelMc(hit ? new Set([hit.machineName]) : new Set());
    const manipal = opts.loc.find((location) => normName(location) === "manipalspdp");
    setSelLoc(manipal ? new Set([manipal]) : new Set());
  };

  const hasActiveFilters =
    Boolean(woQ.trim()) ||
    selCu.size > 0 ||
    selJb.size > 0 ||
    selSh.size > 0 ||
    selLoc.size > 0 ||
    !inclSun ||
    timeHidden.size > 0 ||
    impHidden.size > 0;

  const tableRows = onlyDataDays ? A : R;

  const exportCsv = () => {
    const headers = [
      "Date",
      "Sunday",
      "Work Orders",
      "Day Impressions",
      "Night Impressions",
      "Total Impressions",
      "% of Benchmark",
      "Production hrs",
      "Make-ready hrs",
      "Maintenance hrs",
      "Breakdown hrs",
      "Idle hrs",
      "Utilization %",
    ];
    const lines = [headers.map(csvEscape).join(",")];
    tableRows.forEach((x) => {
      if (!x.has) {
        lines.push([x.d, x.sun ? "Yes" : "No", "No data", 0, 0, 0, "", 0, 0, 0, 0, 0, ""].map(csvEscape).join(","));
      } else {
        lines.push(
          [
            x.d,
            x.sun ? "Yes" : "No",
            [...x.wo].join(" | ") || "-",
            Math.round(x.day),
            Math.round(x.night),
            Math.round(x.imp),
            x.bench ? ((x.imp / x.bench) * 100).toFixed(1) + "%" : "",
            h1(x.p),
            h1(x.mr),
            h1(x.mt),
            h1(x.bd),
            h1(x.idle),
            x.capH ? ((x.p / x.capH) * 100).toFixed(1) + "%" : "",
          ]
            .map(csvEscape)
            .join(",")
        );
      }
    });
    lines.push(
      [
        "TOTAL",
        "",
        wos,
        Math.round(dayImp),
        Math.round(nightImp),
        Math.round(imp),
        pc(pctBenchData),
        h1(p),
        h1(mrHrs),
        h1(mtHrs),
        h1(bdHrs),
        h1(idleHrs),
        pc(pctTimeUtil),
      ]
        .map(csvEscape)
        .join(",")
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `machine-utilization_${lo}_to_${hi}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Second Excel export: Process (= Activity) wise utilization, same filters / numbers as the dashboard
  const exportProcessExcel = () => {
    const q = woQ.trim();
    const okRow = (r) =>
      (!selCu.size || selCu.has(r.cu)) &&
      (!selJb.size || selJb.has(r.jb)) &&
      (!selSh.size || selSh.has(r.sh)) &&
      (!selLoc.size || r.locations.some((loc) => selLoc.has(loc))) &&
      (!q || (r.wo || "").includes(q));

    // days per month inside the selected dates (follows "Include Sundays")
    const dayKeys = new Set(R.map((x) => x.n));
    const monthDays = new Map();
    R.forEach((x) => {
      const k = x.n.slice(0, 7);
      monthDays.set(k, (monthDays.get(k) || 0) + 1);
    });
    const months = [...monthDays.keys()].sort();
    const monthLabel = (k) => `${MONTHS[Number(k.slice(5, 7)) - 1]}-${k.slice(2, 4)}`;
    const monthSerial = (k) => Math.round((Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, 1) - Date.UTC(1899, 11, 30)) / 86400000);
    const nM = months.length;

    // one unit per machine + activity (Process = activity)
    const units = new Map();
    scoped.forEach((r) => {
      if (!okRow(r) || !dayKeys.has(r.d)) return;
      const ac = r.ac || "Unassigned";
      const key = `${r.mc}||${ac}`;
      let u = units.get(key);
      if (!u) units.set(key, (u = { mc: r.mc, ac, locs: new Map(), imp: {}, tp: {}, tt: {} }));
      const eligible = selLoc.size ? r.locations.filter((l) => selLoc.has(l)) : r.locations;
      const loc = eligible[0] || "-";
      u.locs.set(loc, (u.locs.get(loc) || 0) + 1);
      const mk = r.d.slice(0, 7);
      u.imp[mk] = (u.imp[mk] || 0) + r.imp;
      // Time Utilization (same as Production page) = (production + make-ready time) / total logged time
      u.tp[mk] = (u.tp[mk] || 0) + r.p + r.mr;
      u.tt[mk] = (u.tt[mk] || 0) + r.p + r.mr + r.mt + r.bd + r.idle;
    });

    const list = [...units.values()]
      .map((u) => {
        const loc = [...u.locs.entries()].sort((a, b) => b[1] - a[1])[0][0];
        const perHr = capacityByName.get(u.mc) || 0; // rated impressions per hour
        const cap = perHr * 24 * 30; // installed capacity / month = rate per hour x 24 x 30
        // Util % = impressions / (rated impr per hour x 24 x days in month); blank when no capacity is set
        const utils = months.map((k) => (perHr ? (u.imp[k] || 0) / (perHr * 24 * monthDays.get(k)) : null));
        const tutils = months.map((k) => (u.tt[k] ? (u.tp[k] || 0) / u.tt[k] : null));
        return { ...u, loc, cap, perHr, utils, tutils };
      })
      .sort((a, b) => a.loc.localeCompare(b.loc) || a.ac.localeCompare(b.ac) || a.mc.localeCompare(b.mc));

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
        n: e.machines.size,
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
      const col = (c) => XLSX.utils.encode_col(c);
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
        const addr = XLSX.utils.encode_cell({ r, c });
        if (v == null || v === "") ws[addr] = { t: "s", v: "", s: s || body12 };
        else ws[addr] = { t: typeof v === "number" ? "n" : "s", v, ...(z ? { z } : {}), s: s || body12 };
      };
      const putF = (r, c, f, v, z, s) => {
        if (c > maxC) maxC = c;
        const isNum = typeof v === "number";
        ws[XLSX.utils.encode_cell({ r, c })] = { t: isNum ? "n" : "s", f, v: v == null ? "" : v, ...(z ? { z } : {}), s: s || body12 };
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
      const b3 = (rr, cc, z) => ({ font: F, alignment: { horizontal: "left", vertical: "center" }, border: edge(rr, cc) });

      const fixed = ["Location", "PC", "Machine Name", "Process", "Installed Capacity Per Month", "UOM"];
      fixed.forEach((h, c) => {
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
      const tail = [[isU ? "Average Utilization (%)" : "Average Time Utilization (%)", cAvg], ["Remarks", cRem]];
      tail.forEach(([h, c]) => {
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
            put(r, cProd(i), +(u.tp[m] || 0).toFixed(4), "0.0", b3(r, cProd(i)));
            put(r, cTot(i), +(u.tt[m] || 0).toFixed(4), "0.0", b3(r, cTot(i)));
            putF(r, cVal(i), `IFERROR(${A(r, cProd(i))}/${A(r, cTot(i))},"")`, u.tutils[i], "0%", b3(r, cVal(i)));
          });
          putF(r, cAvg, `IFERROR(AVERAGE(${A(r, cVal(0))}:${A(r, cVal(nM - 1))}),"")`, avgOf(u.tutils), "0%", b3(r, cAvg));
        }
        put(r, cRem, "", null, b3(r, cRem));
        r++;
      });

      ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(r - 1, 0), c: maxC } });
      ws["!merges"] = merges;
      const fw = [18, 34, 28, 24, 26, 12];
      ws["!cols"] = Array.from({ length: maxC + 1 }, (_, c) => ({ wch: fw[c] || (c === cAvg ? 22 : c === cRem ? 14 : 13) }));
      ws["!rows"] = [{ hpt: 43.5 }];
      return ws;
    };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, buildSheet(true), "Utilization");
    XLSX.utils.book_append_sheet(wb, buildSheet(false), "Time Utilization");
    const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(new Blob([buffer], { type: "application/octet-stream" }), `Machine_Utilization_Process_${lo}_to_${hi}.xlsx`);
  };

  const utilBadgeClass = (val) => {
    if (!isFinite(val)) return "";
    if (val >= 75) return "is-good";
    if (val >= 45) return "is-mid";
    return "is-low";
  };

  return (
    <div className="mu-page">
      <style>{CSS}</style>
      <div className="mu-wrap">
        {error && <div className="mu-err">{error}</div>}

        {/* Filter Bar */}
        <section className="mu-filter-panel">
          <div className="mu-filter-top">
            <div className="mu-filter-title">
              <SlidersHorizontal size={14} />
              <div>
                <strong>Dashboard filters</strong>
                <span>
                  {lastDay ? `Data logged up to ${dateLabel(lastDay, true)}` : "No data in this date range"} ·{" "}
                  <b>{A.length}</b> of <b>{R.length}</b> days have data · Rated: <b>{fmt(ratedPerHour)}</b> impr/hr
                </span>
              </div>
            </div>
            <div className="mu-filter-actions">
              <div className="mu-presets" role="group" aria-label="Quick date presets">
                {presets.map((pr) => {
                  const active = lo === pr.from && hi === pr.to;
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      className={`mu-preset${active ? " is-active" : ""}`}
                      onClick={() => applyPreset(pr)}
                    >
                      {pr.label}
                    </button>
                  );
                })}
              </div>
              <button type="button" className="mu-btn mu-btn-sm mu-refresh" onClick={load} disabled={loading} title="Refresh data">
                <RefreshCw size={13} className={loading ? "mu-spin" : ""} />
                {loading ? "Refreshing" : "Refresh"}
              </button>
            </div>
          </div>

          <div className="mu-f">
            <div>
              <label className="mu-l" htmlFor="mu-wo">Search WO#</label>
              <div className="mu-input-icon">
                <Search size={13} />
                <input
                  id="mu-wo"
                  type="text"
                  placeholder="Enter WO#"
                  value={woQ}
                  onChange={(e) => setWoQ(e.target.value)}
                />
                {woQ && (
                  <button type="button" className="mu-input-clr" onClick={() => setWoQ("")} aria-label="Clear WO search">
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
            <MultiSelect label="Customers" allLabel="All Customers" options={opts.cu} selected={selCu} onChange={setSelCu} />
            <MultiSelect label="Jobs" allLabel="All Jobs" options={opts.jb} selected={selJb} onChange={setSelJb} />
            <MultiSelect label="Machines" allLabel="All Machines" options={opts.mc} selected={selMc} onChange={setSelMc} />
            <MultiSelect label="Locations" allLabel="All Locations" options={opts.loc} selected={selLoc} onChange={setSelLoc} />
            <MultiSelect label="Shift" allLabel="All Shifts" options={opts.sh} selected={selSh} onChange={setSelSh} />
            <div>
              <label className="mu-l" htmlFor="mu-from">From date</label>
              <input
                id="mu-from"
                type="date"
                value={from}
                onChange={(e) => e.target.value && setFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="mu-l" htmlFor="mu-to">To date</label>
              <input
                id="mu-to"
                type="date"
                value={to}
                onChange={(e) => e.target.value && setTo(e.target.value)}
              />
            </div>
            <div className="mu-f-reset">
              <button type="button" className="mu-btn mu-btn-reset" onClick={reset}>
                <RotateCcw size={13} /> Reset
              </button>
            </div>
          </div>

          <div className="mu-opt">
            <label>
              <input type="checkbox" checked={inclSun} onChange={(e) => setInclSun(e.target.checked)} />
              Include Sundays in available time &amp; benchmark
            </label>
            <div className="mu-opt-right">
              <span>
                <b>Daily benchmark:</b> {fmt(benchPerDay)} impressions (Capacity × 24 h) · Filters scope production while machine availability stays a full day.
              </span>
            </div>
          </div>

          {hasActiveFilters && (
            <div className="mu-chips">
              <span className="mu-chips-label">Active:</span>
              {woQ.trim() && (
                <button type="button" className="mu-chip" onClick={() => setWoQ("")}>
                  WO: {woQ.trim()} <X size={11} />
                </button>
              )}
              {selCu.size > 0 && (
                <button type="button" className="mu-chip" onClick={() => setSelCu(new Set())}>
                  Customers: {selCu.size === 1 ? [...selCu][0] : `${selCu.size} selected`} <X size={11} />
                </button>
              )}
              {selJb.size > 0 && (
                <button type="button" className="mu-chip" onClick={() => setSelJb(new Set())}>
                  Jobs: {selJb.size === 1 ? [...selJb][0] : `${selJb.size} selected`} <X size={11} />
                </button>
              )}
              {selSh.size > 0 && (
                <button type="button" className="mu-chip" onClick={() => setSelSh(new Set())}>
                  Shift: {[...selSh].join(", ")} <X size={11} />
                </button>
              )}
              {!inclSun && (
                <button type="button" className="mu-chip" onClick={() => setInclSun(true)}>
                  Sundays excluded <X size={11} />
                </button>
              )}
              {(timeHidden.size > 0 || impHidden.size > 0) && (
                <button
                  type="button"
                  className="mu-chip"
                  onClick={() => {
                    setTimeHidden(new Set());
                    setImpHidden(new Set());
                  }}
                >
                  Legend filters active <X size={11} />
                </button>
              )}
              <button type="button" className="mu-chip-clear" onClick={reset}>
                Reset all
              </button>
            </div>
          )}
        </section>

        {loading && !records.length ? (
          <div className="mu-card mu-loading">
            <RefreshCw size={18} className="mu-spin" />
            <span>Loading machine utilization data…</span>
          </div>
        ) : (
          <>
            {/* Empty banner when filter yields 0 active days */}
            {!loading && A.length === 0 && (
              <div className="mu-empty-banner">
                <div>
                  <strong>No matching production records found</strong>
                  <span>Try widening the date range, choosing another machine, or clearing active filters.</span>
                </div>
                <button type="button" className="mu-btn" onClick={reset}>
                  <RotateCcw size={13} /> Reset filters
                </button>
              </div>
            )}

            {/* KPI Cards */}
            <div className="mu-kpis">
              {kpis.map((k) => {
                const Icon = k.icon;
                return (
                  <div className={`mu-k tone-${k.tone}`} key={k.label}>
                    <div className="mu-k-top">
                      <span>{k.label}</span>
                      <span className="mu-k-ico">
                        <Icon size={14} />
                      </span>
                    </div>
                    <b>{k.value}</b>
                    {k.progress != null && (
                      <div className="mu-k-bar">
                        <div style={{ width: `${k.progress}%` }} />
                      </div>
                    )}
                    <div className="mu-k-sub">{k.sub}</div>
                  </div>
                );
              })}
            </div>

            {/* Chart 1: Machine Time & Utilization % */}
            <div className="mu-card">
              <div className="mu-card-head">
                <div>
                  <h2>Date-wise machine time (hours) &amp; utilization %</h2>
                  <p>Daily 24-hour breakdown by machine status. Line = production hours as % of available hours.</p>
                </div>
              </div>
              <Chart
                labels={labels}
                left={{
                  title: "Hours",
                  min: 0,
                  max: timeHidden.size === 0 ? maxCap : undefined,
                  fmt: (v) => (Number.isInteger(v) ? v : v.toFixed(1)),
                }}
                right={{ title: "Utilization %", min: 0, max: 100, fmt: (v) => v + "%" }}
                hiddenKeys={timeHidden}
                onHiddenChange={setTimeHidden}
                totalFormatter={(v) => h1(v) + " h"}
                series={[
                  { type: "bar", label: "Production", data: R.map((x) => hasV(x, x.p)), color: COLORS.prod, tip: (v) => h1(v) + " h" },
                  { type: "bar", label: "Make-ready", data: R.map((x) => hasV(x, x.mr)), color: COLORS.mr, tip: (v) => h1(v) + " h" },
                  { type: "bar", label: "Maintenance", data: R.map((x) => hasV(x, x.mt)), color: COLORS.mt, tip: (v) => h1(v) + " h" },
                  { type: "bar", label: "Breakdown", data: R.map((x) => hasV(x, x.bd)), color: COLORS.bd, tip: (v) => h1(v) + " h" },
                  { type: "bar", label: "Idle", data: R.map((x) => hasV(x, x.idle)), color: COLORS.idle, tip: (v) => h1(v) + " h" },
                  { type: "line", label: "Utilization %", axis: "y2", data: R.map((x) => hasV(x, +((x.p / x.capH) * 100).toFixed(1))), color: COLORS.util, points: 3.5, tip: (v) => v + "%" },
                ]}
              />
            </div>

            {/* Chart 2: Impressions vs Benchmark */}
            <div className="mu-card">
              <div className="mu-card-head">
                <div>
                  <h2>Date-wise impressions vs {fmt(benchPerDay)}/day benchmark</h2>
                  <p>Stacked bars = Day + Night shift impressions. Dashed line = daily benchmark. Green line = % of benchmark achieved.</p>
                </div>
              </div>
              <Chart
                labels={labels}
                left={{ title: "Impressions", min: 0, fmt: fmtCompact }}
                right={{ title: "% of benchmark", min: 0, max: 125, fmt: (v) => v + "%" }}
                hiddenKeys={impHidden}
                onHiddenChange={setImpHidden}
                series={[
                  { type: "bar", label: "Day shift", data: R.map((x) => hasV(x, x.day)), color: COLORS.day },
                  { type: "bar", label: "Night shift", data: R.map((x) => hasV(x, x.night)), color: COLORS.night },
                  { type: "line", key: "benchmark", label: `Benchmark (${fmtCompact(benchPerDay)})`, data: R.map((x) => x.bench), color: COLORS.bench, dash: true, points: 0 },
                  { type: "line", label: "% of benchmark", axis: "y2", data: R.map((x) => hasV(x, x.bench ? +((x.imp / x.bench) * 100).toFixed(1) : null)), color: COLORS.ok, points: 3.5, tip: (v) => v + "%" },
                ]}
              />
            </div>

            {/* Daily Summary Table */}
            <div className="mu-card">
              <div className="mu-table-head">
                <div>
                  <h2>Daily summary</h2>
                  <p>
                    Showing {tableRows.length} of {R.length} day{R.length === 1 ? "" : "s"} ({A.length} with production data)
                  </p>
                </div>
                <div className="mu-table-tools">
                  <button
                    type="button"
                    className={`mu-pill-toggle${onlyDataDays ? " is-active" : ""}`}
                    onClick={() => setOnlyDataDays((v) => !v)}
                  >
                    <Filter size={12} />
                    {onlyDataDays ? "Active days only" : "Show active days only"}
                  </button>
                  <button type="button" className="mu-btn mu-btn-sm" onClick={exportProcessExcel} disabled={!R.length} title="Process wise utilization Excel">
                    <Download size={13} /> Excel (Process)
                  </button>
                  <button type="button" className="mu-btn mu-btn-sm" onClick={exportCsv} disabled={!R.length}>
                    <Download size={13} /> CSV
                  </button>
                </div>
              </div>

              <div className="mu-sc">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Work orders</th>
                      <th>Day impr.</th>
                      <th>Night impr.</th>
                      <th>Total impr.</th>
                      <th>% of {fmtCompact(benchPerDay)}</th>
                      <th>Prod h</th>
                      {tableStatuses.map((status) => <th key={status}>{status} h</th>)}
                      <th>Util %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.map((x) => {
                      const benchPct = x.bench ? (x.imp / x.bench) * 100 : NaN;
                      const utilPct = x.capH ? (x.p / x.capH) * 100 : NaN;
                      const woList = [...x.wo];
                      return x.has ? (
                        <tr key={x.n}>
                          <td>
                            <span className="mu-td-date">
                              {x.d}
                              {x.sun && <span className="mu-sun-tag">Sun</span>}
                            </span>
                          </td>
                          <td className="mu-td-wo" title={woList.join(", ") || "Off Day"}>
                            {woList.length ? (
                              woList.length > 3 ? (
                                `${woList.slice(0, 3).join(", ")} +${woList.length - 3}`
                              ) : (
                                woList.join(", ")
                              )
                            ) : (
                              <span className="mu-muted">–</span>
                            )}
                          </td>
                          <td>{fmt(x.day)}</td>
                          <td>{fmt(x.night)}</td>
                          <td><b>{fmt(x.imp)}</b></td>
                          <td>
                            <span className={`mu-badge ${utilBadgeClass(benchPct)}`}>{pc(benchPct)}</span>
                          </td>
                          <td>{h1(x.p)}</td>
                          {tableStatuses.map((status) => {
                            const hours = Object.entries(x.statusHours).find(([name]) => name.toLowerCase() === status.toLowerCase())?.[1] || 0;
                            return <td key={status} className={status.toLowerCase().includes("break") && hours > 0 ? "mu-td-bd" : ""}>{h1(hours)}</td>;
                          })}
                          <td>
                            <span className={`mu-badge ${utilBadgeClass(utilPct)}`}>{pc(utilPct)}</span>
                          </td>
                        </tr>
                      ) : (
                        <tr key={x.n} className="mu-muted-row">
                          <td>
                            <span className="mu-td-date">
                              {x.d}
                              {x.sun && <span className="mu-sun-tag">Sun</span>}
                            </span>
                          </td>
                          <td colSpan={8 + tableStatuses.length} className="mu-no-data-cell">
                            no data logged
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="mu-total">
                      <td><b>Total</b></td>
                      <td>{wos} WO{wos === 1 ? "" : "s"}</td>
                      <td>{fmt(dayImp)}</td>
                      <td>{fmt(nightImp)}</td>
                      <td>{fmt(imp)}</td>
                      <td>{pc(pctBenchData)}</td>
                      <td>{h1(p)}</td>
                      {tableStatuses.map((status) => <td key={status}>{h1(A.reduce((sum, row) => sum + (Object.entries(row.statusHours).find(([name]) => name.toLowerCase() === status.toLowerCase())?.[1] || 0), 0))}</td>)}
                      <td>{pc(pctTimeUtil)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const CSS = `
.mu-page{--bg:#e6ecf2;--card:#ffffff;--tx:#1f2937;--mu:#5b6676;--bd:#dbe2ea;--bd-soft:#eef1f4;--field:#cfd6de;--accent:#0f5560;--teal:#0b3a45;--teal-soft:#e3f1f4;background:var(--bg);color:var(--tx);font:14px/1.5 Inter,ui-sans-serif,system-ui,"Segoe UI",Arial,sans-serif;padding:18px 22px 32px;min-height:100vh}
.mu-page *{box-sizing:border-box}
.mu-wrap{max-width:1480px;margin:auto}

/* Buttons */
.mu-btn{height:38px;display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--field);border-radius:9px;background:var(--card);color:var(--tx);cursor:pointer;font:600 12px/1 Inter,ui-sans-serif,system-ui,"Segoe UI",Arial,sans-serif;padding:0 13px;white-space:nowrap;transition:transform .14s,box-shadow .14s,border-color .14s,background .14s}
.mu-btn:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 4px 12px rgba(16,24,40,.08);border-color:#a9b4c0;background:#f8fafc}
.mu-btn:disabled{opacity:.55;cursor:default}
.mu-btn-sm{height:32px;padding:0 10px;font-size:11px;border-radius:8px}
.mu-refresh{border-color:var(--teal);background:linear-gradient(135deg,#0f5560,#0b3a45);color:#ffffff;padding:0 13px;box-shadow:0 2px 8px rgba(11,58,69,.18)}
.mu-refresh:hover:not(:disabled){border-color:#0b3a45;background:linear-gradient(135deg,#136774,#0f4956);color:#ffffff}
.mu-btn-reset{width:100%}
.mu-spin{animation:mu-spin .85s linear infinite}
@keyframes mu-spin{to{transform:rotate(360deg)}}

.mu-err{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;border-radius:10px;padding:11px 14px;margin-bottom:14px;font-size:13px;font-weight:550}

/* Filter Panel */
.mu-filter-panel{background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:15px 18px;margin-bottom:15px;box-shadow:0 1px 3px rgba(16,24,40,.05)}
.mu-filter-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.mu-filter-title{display:flex;align-items:center;gap:9px;color:var(--teal)}
.mu-filter-title strong{display:block;font-size:13px;color:var(--tx);line-height:1.2}
.mu-filter-title span{display:block;font-size:11px;color:var(--mu)}
.mu-filter-title span b{color:var(--tx);font-weight:700}
.mu-filter-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.mu-presets{display:flex;flex-wrap:wrap;gap:6px}
.mu-preset{height:28px;padding:0 10px;border-radius:999px;border:1px solid var(--bd);background:#f8fafc;color:var(--mu);font:600 11px/1 Inter,sans-serif;cursor:pointer;transition:all .14s}
.mu-preset:hover{border-color:#b6c2cf;color:var(--tx);background:#eef2f6}
.mu-preset.is-active{background:var(--teal);color:#ffffff;border-color:var(--teal)}

.mu-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:11px;align-items:end}
.mu-l{display:block;font-size:10px;font-weight:750;letter-spacing:.07em;color:var(--mu);text-transform:uppercase;margin-bottom:5px}
.mu-f input[type=text],.mu-f input[type=date],.mu-sum{width:100%;height:38px;border:1px solid var(--field);border-radius:9px;background:#ffffff;color:var(--tx);padding:0 10px;font:inherit;font-size:13px;display:flex;align-items:center;transition:border-color .15s,box-shadow .15s}
.mu-f input:hover,.mu-sum:hover{border-color:#a9b4c0}
.mu-f input:focus,.mu-sum:focus-visible{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px rgba(15,85,96,.13)}
.mu-input-icon{position:relative;display:flex;align-items:center}
.mu-input-icon>svg{position:absolute;left:10px;color:#8a94a3;pointer-events:none}
.mu-input-icon input{padding-left:30px!important;padding-right:26px!important}
.mu-input-clr{position:absolute;right:7px;border:0;background:transparent;color:var(--mu);cursor:pointer;display:flex;padding:3px;border-radius:6px}
.mu-input-clr:hover{background:#eef1f4;color:var(--tx)}

/* Searchable MultiSelect */
.mu-ms{position:relative}
.mu-ms-box{position:relative}
.mu-sum{cursor:pointer;justify-content:space-between;text-align:left;gap:6px}
.mu-sum.is-active{border-color:var(--accent);background:var(--teal-soft);color:var(--teal)}
.mu-sum-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:550}
.mu-sum-right{display:inline-flex;align-items:center;gap:4px;flex-shrink:0}
.mu-ms-clear{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:5px;color:var(--mu);cursor:pointer}
.mu-ms-clear:hover{background:rgba(15,85,96,.14);color:var(--teal)}
.mu-caret{color:var(--mu);transition:transform .16s}
.mu-caret.is-open{transform:rotate(180deg)}
.mu-menu{position:absolute;z-index:40;top:calc(100% + 6px);left:0;min-width:100%;width:max-content;max-width:290px;background:var(--card);border:1px solid var(--field);border-radius:11px;box-shadow:0 14px 32px rgba(16,24,40,.14);overflow:hidden}
.mu-menu-search{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid var(--bd-soft);background:#f8fafc;color:var(--mu)}
.mu-menu-search input{border:0;background:transparent;outline:none;font:inherit;font-size:12px;color:var(--tx);width:100%;height:auto!important;padding:0!important}
.mu-menu-search button{border:0;background:transparent;color:var(--mu);cursor:pointer;display:flex;padding:2px}
.mu-menu-actions{display:flex;justify-content:space-between;padding:5px 8px;border-bottom:1px solid var(--bd-soft);background:#ffffff}
.mu-menu-actions button{border:0;background:transparent;color:var(--accent);font:650 11px/1.4 Inter,sans-serif;cursor:pointer;padding:2px 4px;border-radius:5px}
.mu-menu-actions button:hover:not(:disabled){background:var(--teal-soft)}
.mu-menu-actions button:disabled{color:#94a3b8;cursor:default}
.mu-menu-list{max-height:230px;overflow:auto;padding:5px}
.mu-menu-list label{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--tx);padding:6px 7px;border-radius:7px;cursor:pointer;user-select:none}
.mu-menu-list label:hover{background:#f1f5f9}
.mu-menu-list label.is-checked{background:var(--teal-soft);color:var(--teal);font-weight:600}
.mu-menu-list input{position:absolute;opacity:0;pointer-events:none}
.mu-chk-box{width:15px;height:15px;border-radius:4px;border:1.5px solid #cbd5e1;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:#fff;color:#fff;transition:all .12s}
.mu-menu-list label.is-checked .mu-chk-box{background:var(--accent);border-color:var(--accent)}
.mu-chk-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mu-none{color:var(--mu);font-size:12px;padding:8px;text-align:center}

.mu-opt{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:12px;padding-top:11px;border-top:1px dashed var(--bd);color:var(--mu);font-size:11px}
.mu-opt label{color:var(--tx);font-size:12px;font-weight:600;display:flex;align-items:center;gap:7px;cursor:pointer}
.mu-opt input{accent-color:var(--accent);width:14px;height:14px}
.mu-opt-right b{color:var(--tx)}

.mu-chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--bd-soft)}
.mu-chips-label{font-size:11px;font-weight:700;color:var(--mu);margin-right:2px}
.mu-chip{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;border:1px solid #b9d6dd;background:var(--teal-soft);color:var(--teal);font:600 11px/1 Inter,sans-serif;cursor:pointer}
.mu-chip:hover{background:#d4eaef}
.mu-chip-clear{border:0;background:transparent;color:var(--mu);font:650 11px/1 Inter,sans-serif;cursor:pointer;padding:4px 6px;text-decoration:underline}
.mu-chip-clear:hover{color:var(--tx)}

/* Empty & Loading */
.mu-loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:38px;color:var(--mu);font-weight:600}
.mu-empty-banner{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;padding:14px 18px;margin-bottom:14px;border-radius:12px;border:1px solid #fed7aa;background:#fff7ed;color:#9a3412}
.mu-empty-banner strong{display:block;font-size:13px}
.mu-empty-banner span{font-size:12px;color:#c2410c}

/* KPI Grid */
.mu-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-bottom:15px}
.mu-k,.mu-card{position:relative;background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:15px 17px;box-shadow:0 1px 3px rgba(16,24,40,.05)}
.mu-k{display:flex;flex-direction:column;justify-content:space-between;min-height:92px;padding:13px 14px;transition:transform .14s,box-shadow .14s}
.mu-k:hover{transform:translateY(-1px);box-shadow:0 4px 12px rgba(16,24,40,.08)}
.mu-k:before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:3px;border-radius:0 4px 4px 0;background:#94a3b8}
.mu-k.tone-teal:before{background:#0f766e}
.mu-k.tone-emerald:before{background:#059669}
.mu-k.tone-blue:before{background:#1d4ed8}
.mu-k.tone-violet:before{background:#7c3aed}
.mu-k.tone-amber:before{background:#d97706}
.mu-k.tone-red:before{background:#dc2626}
.mu-k.tone-stone:before{background:#94a3b8}
.mu-k-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.mu-k-top>span:first-child{color:var(--mu);font-size:11px;font-weight:700;letter-spacing:.02em}
.mu-k-ico{width:26px;height:26px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;background:#f1f5f9;color:var(--mu);flex-shrink:0}
.mu-k.tone-teal .mu-k-ico{background:#e6f6f4;color:#0f766e}
.mu-k.tone-emerald .mu-k-ico{background:#e7f8f1;color:#059669}
.mu-k.tone-blue .mu-k-ico{background:#eaf0fd;color:#1d4ed8}
.mu-k.tone-violet .mu-k-ico{background:#f2ecfe;color:#7c3aed}
.mu-k.tone-amber .mu-k-ico{background:#fef3e2;color:#d97706}
.mu-k.tone-red .mu-k-ico{background:#fdeaea;color:#dc2626}
.mu-k b{display:block;font-size:clamp(17px,1.45vw,21px);letter-spacing:-.03em;margin-top:5px;color:var(--tx);line-height:1.2;font-variant-numeric:tabular-nums}
.mu-k-bar{height:4px;background:#eef1f4;border-radius:999px;margin-top:7px;overflow:hidden}
.mu-k-bar>div{height:100%;border-radius:999px;background:var(--accent);transition:width .3s ease}
.mu-k.tone-emerald .mu-k-bar>div{background:#059669}
.mu-k.tone-violet .mu-k-bar>div{background:#7c3aed}
.mu-k-sub{margin-top:5px;font-size:11px;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* Cards & Charts */
.mu-card{margin-bottom:15px;padding:17px 19px}
.mu-card h2{font-size:14px;letter-spacing:-.01em;margin:0 0 2px;color:var(--tx);font-weight:750}
.mu-card p{margin:0 0 11px;color:var(--mu);font-size:11.5px}

/* Chart + Interactive Legend */
.mu-chart{position:relative;width:100%}
.mu-svg-wrap{position:relative;width:100%}
.mu-chart svg{display:block;overflow:visible}
.mu-chart svg text{font-family:Inter,ui-sans-serif,system-ui,"Segoe UI",Arial,sans-serif}
.mu-legend-bar{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px}
.mu-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.mu-leg-btn{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;border:1px solid var(--bd);background:#f8fafc;color:var(--tx);font:600 12px/1 Inter,sans-serif;cursor:pointer;transition:all .14s;user-select:none}
.mu-leg-btn:hover{border-color:#b6c2cf;background:#eef2f6;transform:translateY(-1px)}
.mu-leg-btn.is-off{opacity:.44;background:transparent;border-style:dashed;text-decoration:line-through}
.mu-leg-btn i.is-bar{display:inline-block;width:10px;height:10px;border-radius:3px}
.mu-leg-btn i.is-line{display:inline-block;width:13px;height:2.5px;border-radius:2px}
.mu-leg-reset{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;border:1px solid #b9d6dd;background:var(--teal-soft);color:var(--teal);font:650 11px/1 Inter,sans-serif;cursor:pointer}
.mu-leg-reset:hover{background:#d4eaef}
.mu-leg-hint{font-size:11px;color:#8a94a3}
.mu-chart-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--mu);background:#f8fafc;border:1px dashed var(--field);border-radius:10px;font-size:13px}

/* Chart Animations */
.mu-bar{animation:mu-bar-rise 480ms cubic-bezier(.22,1,.36,1) backwards;transition:opacity 140ms ease}
@keyframes mu-bar-rise{
  from{transform:scaleY(0);opacity:.25}
  to{transform:scaleY(1);opacity:1}
}
.mu-line-reveal{animation:mu-reveal-x 680ms cubic-bezier(.22,1,.36,1) both}
@keyframes mu-reveal-x{
  from{transform:scaleX(0)}
  to{transform:scaleX(1)}
}
.mu-area{animation:mu-area-fade 720ms ease both}
@keyframes mu-area-fade{
  from{opacity:0}
  to{opacity:.14}
}
.mu-dot{transition:r 160ms cubic-bezier(.22,1,.36,1),stroke-width 160ms ease}

/* Tooltip */
.mu-tip{position:absolute;z-index:15;pointer-events:none;background:rgba(255,255,255,.98);backdrop-filter:blur(6px);border:1px solid var(--field);border-radius:10px;padding:9px 12px;font-size:12px;color:var(--tx);box-shadow:0 10px 26px rgba(16,24,40,.14);min-width:196px;animation:mu-tip-in 140ms cubic-bezier(.22,1,.36,1);transition:left 110ms ease-out}
@keyframes mu-tip-in{
  from{opacity:0;transform:translateY(4px) scale(.98)}
  to{opacity:1;transform:translateY(0) scale(1)}
}
.mu-tip-head{font-weight:750;font-size:12px;padding-bottom:5px;margin-bottom:5px;border-bottom:1px solid var(--bd-soft);color:var(--tx)}
.mu-tip-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:2px 0;font-variant-numeric:tabular-nums}
.mu-tip-name{display:inline-flex;align-items:center;gap:6px;color:var(--mu)}
.mu-tip-name i{display:inline-block;width:9px;height:9px;border-radius:2px}
.mu-tip-total{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:5px;padding-top:5px;border-top:1px dashed var(--bd);font-variant-numeric:tabular-nums}
.mu-tip-empty{color:var(--mu);font-size:11.5px;padding:2px 0}

/* Table */
.mu-table-head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:10px}
.mu-table-head p{margin:0}
.mu-table-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mu-pill-toggle{height:32px;display:inline-flex;align-items:center;gap:6px;padding:0 11px;border-radius:8px;border:1px solid var(--field);background:#f8fafc;color:var(--tx);font:600 11px/1 Inter,sans-serif;cursor:pointer;transition:all .14s}
.mu-pill-toggle:hover{border-color:#a9b4c0;background:#eef2f6}
.mu-pill-toggle.is-active{background:var(--accent);color:#fff;border-color:var(--accent)}
.mu-sc{overflow-x:auto;border:1px solid var(--bd);border-radius:10px}
.mu-page table{width:100%;border-collapse:separate;border-spacing:0;font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.mu-page th,.mu-page td{padding:9px 11px;text-align:right;border-bottom:1px solid var(--bd-soft)}
.mu-page th{position:sticky;top:0;background:#f8fafc;color:var(--mu);font-size:10px;text-transform:uppercase;letter-spacing:.05em;font-weight:750;z-index:1;border-bottom:1px solid var(--bd)}
.mu-page tbody tr:hover:not(.mu-total):not(.mu-muted-row){background:#f8fafc}
.mu-page th:first-child,.mu-page td:first-child,.mu-page th:nth-child(2),.mu-page td:nth-child(2){text-align:left}
.mu-td-date{display:inline-flex;align-items:center;gap:6px;font-weight:600}
.mu-sun-tag{padding:1px 5px;border-radius:4px;background:#fef3c7;color:#92400e;font-size:9.5px;font-weight:700;text-transform:uppercase}
.mu-td-wo{max-width:210px;overflow:hidden;text-overflow:ellipsis;color:#334155}
.mu-td-bd{color:#dc2626;font-weight:650}
.mu-badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;background:#f1f5f9;color:#334155}
.mu-badge.is-good{background:#dcfce7;color:#166534}
.mu-badge.is-mid{background:#fef3c7;color:#92400e}
.mu-badge.is-low{background:#fee2e2;color:#991b1b}
.mu-muted{color:#94a3b8}
.mu-muted-row{color:#94a3b8;background:#fafbfc}
.mu-no-data-cell{text-align:center!important;font-style:italic;font-size:11px}
.mu-total td{font-weight:750;background:#eef2f6;color:var(--tx);border-bottom:0;border-top:1px solid var(--bd)}

.mu-page :focus-visible{outline:3px solid rgba(15,85,96,.25);outline-offset:2px}

@media(max-width:1180px){
  .mu-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media(max-width:1000px){
  .mu-page{padding:16px}
}
@media(max-width:640px){
  .mu-page{padding:12px}
  .mu-f{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
  .mu-f-reset{grid-column:1/-1}
  .mu-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .mu-k{min-height:86px;padding:12px}
  .mu-card{padding:13px}
  .mu-leg-hint{display:none}
}
@media(max-width:420px){
  .mu-f{grid-template-columns:1fr}
}

/* Visual refinement: preserve the existing dashboard content and controls. */
.mu-page{--bg:#f1f4f7;--bd:#dce4eb;--field:#c8d3dd;--accent:#155e63;--teal:#103f47;--teal-soft:#e8f2f2;background:radial-gradient(ellipse at 12% -12%,rgba(209,228,230,.62),transparent 32%),radial-gradient(ellipse at 94% 2%,rgba(225,232,241,.62),transparent 28%),var(--bg);padding:24px clamp(14px,2.2vw,32px) 40px}
.mu-wrap{max-width:1540px}
.mu-filter-panel{background:linear-gradient(145deg,#fff 0%,#fbfcfd 72%,#f6fafb 100%);border-color:#d9e2e8;border-radius:17px;padding:19px 21px;margin-bottom:19px;box-shadow:0 5px 18px rgba(18,42,58,.055),0 1px 2px rgba(18,42,58,.035)}
.mu-filter-title{gap:11px}
.mu-filter-title>svg{width:16px;height:16px;padding:8px;border-radius:10px;background:linear-gradient(145deg,#e5f1f1,#f0f6f6);color:#155e63;box-sizing:content-box}
.mu-filter-title strong{font-size:14px;letter-spacing:-.02em}
.mu-filter-title span{margin-top:3px;line-height:1.5}
.mu-f{gap:12px}
.mu-f input[type=text],.mu-f input[type=date],.mu-sum{height:40px;border-radius:10px;background:#fbfcfd}
.mu-f input:focus,.mu-sum:focus-visible{background:#fff}
.mu-preset{height:30px;padding:0 11px}
.mu-preset.is-active{background:linear-gradient(135deg,#155e63,#103f47);border-color:#103f47;box-shadow:0 3px 8px rgba(16,63,71,.19)}
.mu-btn{border-radius:10px}
.mu-refresh{background:linear-gradient(135deg,#176b70,#103f47);box-shadow:0 4px 11px rgba(16,63,71,.22)}
.mu-k,.mu-card{background:linear-gradient(155deg,#fff 0%,#fff 68%,#fbfcfd 100%);border-color:#dce4eb;border-radius:16px;box-shadow:0 3px 10px rgba(18,42,58,.05),0 1px 2px rgba(18,42,58,.035)}
.mu-k{min-height:102px;padding:15px 16px;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}
.mu-k:hover{transform:translateY(-2px);border-color:#c3d1dc;box-shadow:0 9px 22px rgba(18,42,58,.1)}
.mu-k:before{top:16px;bottom:16px;width:4px}
.mu-k-top>span:first-child{font-size:10.5px;letter-spacing:.055em;text-transform:uppercase}
.mu-k b{font-size:clamp(18px,1.55vw,23px);margin-top:7px}
.mu-k-bar{height:5px;margin-top:9px}
.mu-card{margin-bottom:19px;padding:21px 23px}
.mu-card-head{padding-bottom:14px;margin-bottom:14px;border-bottom:1px solid #e9eef2}
.mu-card h2{font-size:15px;letter-spacing:-.025em}
.mu-card p{margin-top:3px;margin-bottom:0;font-size:12px;line-height:1.55}
.mu-legend-bar{margin-bottom:13px}
.mu-leg-btn{padding:6px 10px;border-color:#e0e7ec;background:#f8fafb}
.mu-leg-btn:hover{border-color:#bfced7;background:#f0f6f6}
.mu-sc{border-color:#dfe6ec;border-radius:12px;background:#fff;box-shadow:0 1px 3px rgba(18,42,58,.035)}
.mu-page th{background:#f4f7f9;color:#536273}
.mu-page th,.mu-page td{padding:10px 12px}
.mu-page tbody tr:nth-child(even):not(.mu-total):not(.mu-muted-row){background:#fbfcfd}
.mu-page tbody tr:hover:not(.mu-total):not(.mu-muted-row){background:#edf5f5}
.mu-total td{background:#edf3f5}

@media(prefers-reduced-motion:reduce){
  .mu-page *{scroll-behavior:auto!important;animation-duration:.01ms!important;transition-duration:.01ms!important}
}
`;
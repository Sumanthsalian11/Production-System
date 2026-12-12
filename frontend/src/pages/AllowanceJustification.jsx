import { useEffect, useState } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import { jwtDecode } from "jwt-decode";
import BASE_URL from "../config/api";
import {
  FiAlertTriangle, FiFilter, FiX, FiList, FiEdit3, FiCheck, FiEye,
} from "react-icons/fi";

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN");

const truncateText = (text, length = 25) => {
  if (!text) return "-";
  return text.length > length ? text.substring(0, length) + "..." : text;
};

function AllowanceJustification() {
  const token = localStorage.getItem("token");
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const [isAdmin] = useState(() => {
    try {
      return String(jwtDecode(token || "").role || "").toLowerCase() === "admin";
    } catch {
      return false;
    }
  });

  const [rows, setRows] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [expandedCell, setExpandedCell] = useState(null);
  const [filters, setFilters] = useState({
    status: "",
    workOrder: "",
    userLocation: "",
    checkType: "",
    dateFrom: "",
    dateTo: "",
  });

  const load = async (activeFilters = filters) => {
    setLoading(true);
    try {
      const params = {};
      const { userLocation, ...otherFilters } = activeFilters;
      Object.entries(otherFilters).forEach(([k, v]) => {
        if (v) params[k] = v;
      });
      if (userLocation) params.location = userLocation;
      const res = await axios.get(`${BASE_URL}/api/allowance-justification`, { ...auth, params });
      setRows(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Could not load allowance records", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => load(filters), 300);
    return () => clearTimeout(timer);
  }, [filters]);

  useEffect(() => {
    if (!isAdmin) return;
    axios
      .get(`${BASE_URL}/api/production-real/filter-options`, auth)
      .then((res) => setLocations(Array.isArray(res.data?.locations) ? res.data.locations : []))
      .catch((err) => console.error("Could not load locations:", err));
  }, [isAdmin]);

  const handleFilter = (e) => {
    const { name, value } = e.target;
    setFilters((current) => ({ ...current, [name]: value }));
  };

  const clearFilters = () => {
    setFilters({ status: "", workOrder: "", userLocation: "", checkType: "", dateFrom: "", dateTo: "" });
  };

  const justify = async (row) => {
    const { value, isConfirmed } = await Swal.fire({
      title: `WO ${row.workOrder} - ${row.activityName}`,
      html: `<div style="text-align:left;font-size:13px">
        ${row.checkType === "IMPRESSION" ? "Impression" : "Qty"} allowed limit: <b>${fmt(row.allowedLimit)}</b><br/>
        Total entered: <b>${fmt(row.totalValue)}</b><br/>
        Production UPS: <b>${fmt(row.productionUps)}</b><br/>
        Crossed by: <b style="color:#c00">${fmt(row.excess)}</b>
      </div>`,
      input: "textarea",
      inputLabel: "Justification",
      inputPlaceholder: "Why was the allowance crossed?",
      inputValue: row.justification || "",
      showCancelButton: true,
      confirmButtonText: "Save",
      confirmButtonColor: "#e4572e",
      inputValidator: (v) =>
        !v || v.trim().length < 5 ? "Enter a justification (minimum 5 characters)" : undefined,
    });
    if (!isConfirmed) return;

    try {
      await axios.put(
        `${BASE_URL}/api/allowance-justification/${row._id}/justify`,
        { justification: value.trim() },
        auth
      );
      Swal.fire({ toast: true, position: "top", icon: "success", title: "Justification saved", showConfirmButton: false, timer: 2500 });
      load();
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not save justification", "error");
    }
  };

  const pendingRows = rows.filter((r) => r.status !== "JUSTIFIED");
  const justifiedRows = rows.filter((r) => r.status === "JUSTIFIED");
  const pending = pendingRows.length;

  // double click a row -> show every production entry of that work order
  const [detail, setDetail] = useState(null); // { row, entries }
  const [detailLoading, setDetailLoading] = useState(false);

  const hasActivity = (entry, actId) =>
    (entry.machiness || []).some(
      (p) => String(p.activityId?._id || p.activityId) === String(actId)
    );

  const openEntries = async (row) => {
    setDetail({ row, entries: [] });
    setDetailLoading(true);
    try {
      const res = await axios.get(`${BASE_URL}/api/production-real`, {
        ...auth,
        params: { workOrderExact: row.workOrder },
      });
      const list = Array.isArray(res.data) ? res.data : res.data.data || [];
      list.sort(
        (a, b) =>
          new Date(a.productionDate) - new Date(b.productionDate) ||
          new Date(a.createdAt) - new Date(b.createdAt)
      );
      setDetail({ row, entries: list.filter((e) => hasActivity(e, row.activityId)) });
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Could not load the entries of this work order", "error");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="container mt-2 production-dashboard-page">
      <style>{`
        /* =====================================================================
           SAME THEME AS THE PRODUCTION PAGE (teal / orange enterprise look)
           ===================================================================== */
        .production-dashboard-page.container {
          --brand: #e4572e;
          --brand-dark: #c9461f;
          --brand-soft: #fdeee8;
          --teal: #0b3a45;
          --teal-mid: #0f5560;
          --teal-soft: #e3f1f4;
          --line: #e3e7ec;
          --line-soft: #eef1f4;
          --field-line: #cfd6de;
          --page: #f4f6f8;
          max-width: 100% !important;
          position: relative;
          min-height: 100vh;
          margin-top: 0 !important;
          padding: 16px 24px 32px;
          font-size: 12.5px;
          color: #000;
          font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
          background: var(--page) !important;
          border: none;
          border-radius: 0;
        }

        /* ---------- Header ---------- */
        .production-dashboard-page .pd-header {
          display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;
          padding: 10px 22px; margin-bottom: 14px; border-radius: 8px;
          background: #ffffff; border: 1px solid var(--line);
          box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05);
        }
        .production-dashboard-page .pd-brand { display: flex; align-items: center; gap: 14px; }
        .production-dashboard-page .pd-emblem {
          width: 40px; height: 40px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
          color: var(--brand); font-size: 20px; background: var(--brand-soft); border: 1px solid #f7d3c6;
        }
        .production-dashboard-page .production-title {
          margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.2px; color: #000; line-height: 1.2;
        }
        .production-dashboard-page .pd-subtitle { margin: 0; font-size: 12px; font-weight: 500; color: #000; }

        /* ---------- Cards ---------- */
        .production-dashboard-page .card {
          border: 1px solid var(--line) !important;
          border-radius: 8px !important;
          background: #ffffff !important;
          box-shadow: 0 1px 3px rgba(16, 24, 40, 0.06) !important;
        }
        .production-dashboard-page .pd-section { margin-bottom: 14px; padding: 0 0 14px; overflow: hidden; }
        .production-dashboard-page .pd-section-head {
          display: flex; align-items: center; justify-content: space-between; gap: 12px;
          margin: 0 0 12px; padding: 12px 20px; background: #ffffff; border-bottom: 1px solid var(--line);
        }
        .production-dashboard-page .pd-section-head h5,
        .production-dashboard-page .pd-section-head h6 {
          margin: 0; padding: 0 0 0 8px; border-left: 3px solid #e4572e; color: #000 !important;
          font-size: 14px; font-weight: 700; display: flex; align-items: center;
        }
        .production-dashboard-page .pd-section-body { padding: 0 20px; }
        .production-dashboard-page .card-header,
        .production-dashboard-page .card-header.bg-primary {
          border: 0; border-bottom: 1px solid var(--line) !important; border-radius: 8px 8px 0 0 !important;
          background: #ffffff !important; color: #000 !important; padding: 12px 20px; font-size: 14px; font-weight: 700;
        }
        .production-dashboard-page .card-header strong {
          display: inline-flex; align-items: center; color: #000; padding-left: 8px; border-left: 3px solid #e4572e;
        }
        .production-dashboard-page .pd-count {
          font-size: 11px; font-weight: 600; padding: 3px 12px; border-radius: 999px;
          background: var(--page); color: #000; border: 1px solid var(--line);
        }

        /* ---------- Labels / inputs ---------- */
        .production-dashboard-page .form-label { color: #000 !important; font-weight: 600; font-size: 10.5px; }
        .production-dashboard-page .form-control,
        .production-dashboard-page .form-select {
          min-height: 36px; padding: 4px 10px; font-size: .8rem; font-weight: 500; color: #000 !important;
          border: 1px solid #cfd6de !important; border-radius: 6px; background-color: #fff !important;
          box-shadow: none; transition: border-color .15s ease, box-shadow .15s ease;
        }
        .production-dashboard-page .form-select { padding-right: 26px; }
        .production-dashboard-page .form-control:hover,
        .production-dashboard-page .form-select:hover { border-color: #a9b4c0 !important; }
        .production-dashboard-page .form-control:focus,
        .production-dashboard-page .form-select:focus {
          border-color: #0f5560 !important; box-shadow: 0 0 0 3px rgba(15, 85, 96, .15) !important;
        }
        .production-dashboard-page .pd-ico {
          width: 14px; height: 14px; margin-right: 6px; flex-shrink: 0; vertical-align: -2px; color: #000;
        }
        .production-dashboard-page .btn .pd-ico { color: inherit; }
        .production-dashboard-page .pd-section-head .pd-ico,
        .production-dashboard-page .card-header .pd-ico { width: 17px; height: 17px; margin-right: 8px; color: var(--brand); }

        /* ---------- Buttons ---------- */
        .production-dashboard-page .btn {
          display: inline-flex; align-items: center; justify-content: center; gap: 6px;
          border: 1px solid transparent; border-radius: 6px; font-weight: 600; font-size: 12px; min-height: 36px;
          transition: all .15s ease;
        }
        .production-dashboard-page .btn:active { transform: translateY(1px); }
        .production-dashboard-page .btn-sm { min-height: 28px; padding: 3px 12px; font-size: 11px; }
        .production-dashboard-page .btn-primary {
          background: #fde3d8 !important; border-color: #f5b9a1 !important; color: #000 !important; box-shadow: none;
        }
        .production-dashboard-page .btn-primary:hover { background: #fbd0bf !important; border-color: #f0a48a !important; }
        .production-dashboard-page .btn-success {
          background: #d9f2e6 !important; border-color: #a9dcc3 !important; color: #000 !important; box-shadow: none;
        }
        .production-dashboard-page .btn-secondary {
          background: #ffffff !important; color: #000 !important; border-color: var(--field-line) !important; box-shadow: none;
        }
        .production-dashboard-page .btn-secondary:hover {
          background: var(--page) !important; border-color: var(--teal-mid) !important; color: var(--teal-mid) !important;
        }
        .production-dashboard-page .btn-warning {
          background: #fff3d6 !important; border-color: #f2d291 !important; color: #000 !important; box-shadow: none;
        }
        .production-dashboard-page .btn-warning:hover { background: #ffecc2 !important; }

        /* ---------- Filters (floating labels, same as Production) ---------- */
        .production-dashboard-page .pd-filter .form-control,
        .production-dashboard-page .pd-filter .form-select { min-height: 34px; padding: 4px 10px; font-size: 0.82rem; }
        .production-dashboard-page .pd-filter-btns { display: flex; }
        .production-dashboard-page .pd-filter-btns .btn { min-height: 34px; padding: 3px 8px; font-size: 12px; }

        .production-dashboard-page [class^="col-"]:has(> .form-label) { position: relative; }
        .production-dashboard-page [class^="col-"] > .form-label {
          position: absolute !important;
          left: calc(var(--bs-gutter-x, 1.5rem) * .5 + 10px);
          top: 18px;
          transform: translateY(-50%);
          z-index: 2;
          display: block !important;
          margin: 0 !important;
          padding: 0 4px;
          background: #ffffff;
          font-size: .8rem !important;
          font-weight: 500;
          letter-spacing: 0;
          text-transform: none;
          white-space: nowrap !important;
          pointer-events: none;
          transition: all .15s ease;
        }
        .production-dashboard-page [class^="col-"]:has(> :focus) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> .form-select) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> input[type="date"]) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> input:not(:placeholder-shown)) > .form-label {
          top: 0;
          font-size: .62rem !important;
          font-weight: 700;
          letter-spacing: .4px;
          text-transform: uppercase;
        }

        /* ---------- Tables ---------- */
        .production-dashboard-page .table-responsive { background: #fff !important; border-radius: 0 0 8px 8px; }
        .production-dashboard-page .table-responsive::-webkit-scrollbar { height: 8px; width: 8px; }
        .production-dashboard-page .table-responsive::-webkit-scrollbar-thumb { background: #c5ccd5; border-radius: 8px; }
        .production-dashboard-page .table-responsive::-webkit-scrollbar-track { background: #f1f3f6; }
        .production-dashboard-page table { color: #000; background: #fff; margin-bottom: 0; }
        .production-dashboard-page thead th {
          background: #a9d0d9 !important; color: #000 !important; border: 1px solid #8fbcc7 !important;
          font-size: 10.5px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase;
          padding: 11px 12px; vertical-align: middle; white-space: nowrap;
        }
        .production-dashboard-page .table > :not(caption) > * > * { box-shadow: none !important; }
        .production-dashboard-page tbody td {
          border: 1px solid var(--line-soft) !important; padding: 8px 12px; vertical-align: middle;
          font-size: 12px; font-weight: 500; background-color: #fff !important; color: #000;
        }
        .production-dashboard-page tbody tr:nth-child(even) td { background-color: #fafbfc !important; }
        .production-dashboard-page tbody tr:hover td { background-color: var(--brand-soft) !important; }
        .production-dashboard-page .pd-status {
          display: inline-block; padding: 3px 12px; border-radius: 4px; font-weight: 700; font-size: 12px;
          background: #ffffff; border: 1px solid currentColor;
        }
        .production-dashboard-page .pd-empty { padding: 28px 12px; text-align: center; color: #000; font-weight: 600; }

        /* red rows = entries of the activity that crossed the allowance */
        .production-dashboard-page tbody tr.al-crossed td { background-color: #fde2e2 !important; }
        .production-dashboard-page tbody tr.al-crossed:hover td { background-color: #fbcdcd !important; }

        /* ---------- Entries popup ---------- */
        .production-dashboard-page .al-overlay {
          position: fixed; inset: 0; z-index: 2000; display: flex; align-items: center; justify-content: center;
          padding: 16px; background: rgba(16, 24, 40, 0.55);
        }
        .production-dashboard-page .al-modal {
          width: 100%; max-width: 1250px; max-height: 88vh; display: flex; flex-direction: column; overflow: hidden;
          box-shadow: 0 24px 60px rgba(16, 24, 40, 0.28) !important;
        }
        .production-dashboard-page .al-modal-head {
          display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;
          padding: 14px 20px; color: #ffffff;
          background: linear-gradient(170deg, #0b3a45 0%, #0f5560 100%);
        }
        .production-dashboard-page .al-modal-head h6 { margin: 0 0 4px; font-size: 16px; font-weight: 700; color: #ffffff; }
        .production-dashboard-page .al-modal-head .al-sub { font-size: 12.5px; color: #c9dde1; }
        .production-dashboard-page .al-modal-head .al-sub b { color: #ffffff; }
        .production-dashboard-page .al-modal-head .al-red { color: #ffb59c !important; }
        .production-dashboard-page .al-modal-foot { padding: 10px 20px; border-top: 1px solid var(--line); font-size: 12px; background: #fafbfc; }

        /* ---------- Loader ---------- */
        @keyframes pdSpin { to { transform: rotate(360deg); } }
        @keyframes pdLoaderIn { from { opacity: 0; } to { opacity: 1; } }
        .production-dashboard-page .pd-loader-overlay {
          position: absolute; inset: 0; z-index: 50; display: flex; justify-content: center; align-items: flex-start;
          background: rgba(244, 246, 248, 0.8); backdrop-filter: blur(2px);
          animation: pdLoaderIn 0.25s ease-out 0.4s backwards;
        }
        .production-dashboard-page .pd-loader-box {
          position: sticky; top: 35vh; height: fit-content; display: flex; flex-direction: column; align-items: center;
          gap: 12px; padding: 26px 38px; border-radius: 8px; background: #ffffff; border: 1px solid #e3e7ec;
          box-shadow: 0 16px 36px rgba(16, 24, 40, 0.18);
        }
        .production-dashboard-page .pd-spinner {
          width: 46px; height: 46px; border-radius: 50%; border: 5px solid #fdeee8; border-top-color: #e4572e;
          animation: pdSpin 0.8s linear infinite;
        }
        .production-dashboard-page .pd-loader-text { font-size: 13px; font-weight: 700; color: #000; }

        /* ---------- Entrance animation ---------- */
        @keyframes pgfadeup { from { opacity: 0; transform: translatey(18px); } to { opacity: 1; transform: translatey(0); } }
        @keyframes pgfade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes pgrow { from { opacity: 0; transform: translatey(8px); } to { opacity: 1; transform: translatey(0); } }
        .production-dashboard-page.container { animation: pgfade 0.45s ease-out backwards; }
        .production-dashboard-page .pd-header { animation: pgfadeup 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.05s backwards; }
        .production-dashboard-page .card.pd-section { animation: pgfadeup 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.15s backwards; }
        .production-dashboard-page .card.al-list { animation: pgfadeup 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.3s backwards; }
        .production-dashboard-page .card.al-list tbody tr { animation: pgrow 0.35s ease-out backwards; }
        .production-dashboard-page .card.al-list tbody tr:nth-child(1) { animation-delay: 0.45s; }
        .production-dashboard-page .card.al-list tbody tr:nth-child(2) { animation-delay: 0.5s; }
        .production-dashboard-page .card.al-list tbody tr:nth-child(3) { animation-delay: 0.55s; }
        .production-dashboard-page .card.al-list tbody tr:nth-child(4) { animation-delay: 0.6s; }
        .production-dashboard-page .card.al-list tbody tr:nth-child(n+5) { animation-delay: 0.65s; }

        @media (prefers-reduced-motion: reduce) {
          .production-dashboard-page.container,
          .production-dashboard-page.container * { animation: none !important; }
        }
        @media (max-width: 768px) {
          .production-dashboard-page.container { padding: 10px; }
        }
      `}</style>

      {loading && (
        <div className="pd-loader-overlay">
          <div className="pd-loader-box">
            <div className="pd-spinner" />
            <span className="pd-loader-text">Loading allowance records…</span>
          </div>
        </div>
      )}

      {/* HEADER */}
     

      {/* ENTRIES POPUP (double click a row) */}
      {detail && (
        <div className="al-overlay" onClick={() => setDetail(null)}>
          <div className="card al-modal" onClick={(e) => e.stopPropagation()}>
            <div className="al-modal-head">
              <div>
                <h6>WO {detail.row.workOrder} - {detail.row.customerName || "-"}</h6>
                <div className="al-sub">
                  Crossed activity: <b className="al-red">{detail.row.activityName}</b>{" "}
                  ({detail.row.checkType === "IMPRESSION" ? "Impression" : "Total Qty"}) · Limit{" "}
                  <b>{fmt(detail.row.allowedLimit)}</b> · Entered <b>{fmt(detail.row.totalValue)}</b> · Crossed by{" "}
                  <b className="al-red">{fmt(detail.row.excess)}</b>
                </div>
              </div>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setDetail(null)}>
                <FiX className="pd-ico" /> Close
              </button>
            </div>

            <div className="table-responsive" style={{ overflow: "auto" }}>
              <table className="table table-bordered table-hover mb-0">
                <thead className="sticky-top">
                  <tr>
                    <th>SL NO</th>
                    <th>Date</th>
                    <th>Shift</th>
                    <th>From</th>
                    <th>To</th>
                    <th>Activity</th>
                    <th>Machine</th>
                    <th>Machine Status</th>
                    <th>Production UPS</th>
                    <th>Prod. Impression</th>
                    <th>Waste Impression</th>
                    <th>Production Qty</th>
                    <th>Wastage Qty</th>
                    <th>Entered By</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {detailLoading && (
                    <tr><td colSpan="15" className="pd-empty">Loading...</td></tr>
                  )}
                  {!detailLoading && detail.entries.length === 0 && (
                    <tr><td colSpan="15" className="pd-empty">No entries found</td></tr>
                  )}
                  {!detailLoading &&
                    detail.entries.map((e, i) => {
                      const crossed = hasActivity(e, detail.row.activityId);
                      return (
                        <tr key={e._id} className={crossed ? "al-crossed" : ""}>
                          <td>{i + 1}</td>
                          <td>{e.productionDate ? new Date(e.productionDate).toLocaleDateString("en-IN") : "-"}</td>
                          <td>{e.shift || "-"}</td>
                          <td>{e.productionFromTime || "-"}</td>
                          <td>{e.productionToTime || "-"}</td>
                          <td style={crossed ? { fontWeight: 700, color: "#c00" } : undefined}>
                            {(e.machiness || []).map((p) => p.activityId?.activityName).filter(Boolean).join(", ") || "-"}
                          </td>
                          <td>{(e.machiness || []).map((p) => p.machineId?.machineName).filter(Boolean).join(", ") || "-"}</td>
                          <td>{e.machineStatus || "-"}</td>
                          <td className="text-end">{e.productionUps || "-"}</td>
                          <td className="text-end">{fmt(e.productionImpression)}</td>
                          <td className="text-end">{fmt(e.wasteImpression)}</td>
                          <td className="text-end">{fmt(e.productionQty)}</td>
                          <td className="text-end">{fmt(e.wastageQty)}</td>
                          <td>{e.enteredBy || "-"}</td>
                          <td style={{ minWidth: 160 }}>{e.remarks || "-"}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            <div className="al-modal-foot">
              <span style={{ display: "inline-block", width: 12, height: 12, background: "#fde2e2", border: "1px solid #f1aeb5", marginRight: 6, verticalAlign: "middle" }} />
              Showing only the entries of the activity that crossed the allowance ({detail.row.activityName}). Total{" "}
              {detail.row.checkType === "IMPRESSION" ? "Production Impression" : "Production Qty"} of these rows:{" "}
              <b>
                {fmt(
                  detail.entries
                    .filter((e) => hasActivity(e, detail.row.activityId))
                    .reduce(
                      (s, e) =>
                        s + (Number(detail.row.checkType === "IMPRESSION" ? e.productionImpression : e.productionQty) || 0),
                      0
                    )
                )}
              </b>
            </div>
          </div>
        </div>
      )}

      {/* FILTERS */}
      <div className="card pd-section pd-filter">
        <div className="pd-section-head">
          <h5><FiFilter className="pd-ico" /> Filters</h5>
          <span className="pd-count">{rows.length.toLocaleString("en-IN")} records</span>
        </div>

        <div className="pd-section-body">
          <div className="row g-2 align-items-end">
            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label">Status</label>
              <select name="status" value={filters.status} onChange={handleFilter} className="form-select">
                <option value="">All</option>
                <option value="PENDING">Pending</option>
                <option value="JUSTIFIED">Justified</option>
              </select>
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label">WO Number</label>
              <input
                name="workOrder"
                placeholder=" "
                value={filters.workOrder}
                onChange={handleFilter}
                className="form-control"
              />
            </div>

            {isAdmin && (
              <div className="col-6 col-md-4 col-xl-2">
                <label className="form-label">User Location</label>
                <select name="userLocation" value={filters.userLocation} onChange={handleFilter} className="form-select">
                  <option value="">All locations</option>
                  {locations.map((location) => (
                    <option key={location} value={location}>
                      {location}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label">Check</label>
              <select name="checkType" value={filters.checkType} onChange={handleFilter} className="form-select">
                <option value="">All</option>
                <option value="IMPRESSION">Impression</option>
                <option value="QTY">Total Qty</option>
              </select>
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label">From date</label>
              <input type="date" name="dateFrom" value={filters.dateFrom} onChange={handleFilter} className="form-control" placeholder=" " />
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label">To date</label>
              <input type="date" name="dateTo" value={filters.dateTo} onChange={handleFilter} className="form-control" placeholder=" " />
            </div>

            <div className="col-12 col-md-4 col-xl-2">
              <div className="pd-filter-btns">
                <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                  <FiX className="pd-ico" /> Clear
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ALLOWANCE TABLE */}
      <div className="card al-list shadow-lg">
        <div className="card-header bg-primary text-white text-center">
          <strong><FiList className="pd-ico" /> Allowance Crossed Records</strong>
          <span className="pd-count ms-2">{pendingRows.length.toLocaleString("en-IN")} records</span>
        </div>

        <div className="table-responsive" style={{ maxHeight: "62vh", overflow: "auto" }}>
          <table className="table table-striped table-bordered table-hover mb-0">
            <thead className="sticky-top">
              <tr>
                <th>SL NO</th>
                <th>WO No</th>
                <th>Customer</th>
                <th>Product Type</th>
                <th>Job Description</th>
                <th>Activity</th>
                <th>Machine</th>
                <th>Check</th>
                <th>Planned</th>
                <th>Allowance %</th>
                <th>Production UPS</th>
                <th>Allowed Limit</th>
                <th>Total Entered</th>
                <th>Crossed By</th>
                <th>Last Production Date</th>
                <th>Entered By</th>
                <th>Status</th>
                <th>Justification</th>
                <th>Justified By</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {!loading && pendingRows.length === 0 && (
                <tr><td colSpan="20" className="pd-empty">No pending allowance crossings</td></tr>
              )}
              {pendingRows.map((r, i) => (
                <tr
                  key={r._id}
                  onDoubleClick={() => openEntries(r)}
                  style={{ cursor: "pointer" }}
                  title="Double click to view the entries of this work order"
                >
                  <td>{i + 1}</td>
                  <td>{r.workOrder}</td>
                  <td
                    style={{ maxWidth: "250px", whiteSpace: expandedCell === `cust-${r._id}` ? "normal" : "nowrap" }}
                    onClick={() => setExpandedCell(expandedCell === `cust-${r._id}` ? null : `cust-${r._id}`)}
                  >
                    {expandedCell === `cust-${r._id}` ? r.customerName || "-" : truncateText(r.customerName)}
                  </td>
                  <td>{r.productType || "-"}</td>
                  <td
                    style={{ maxWidth: "250px", whiteSpace: expandedCell === `jd-${r._id}` ? "normal" : "nowrap" }}
                    onClick={() => setExpandedCell(expandedCell === `jd-${r._id}` ? null : `jd-${r._id}`)}
                  >
                    {expandedCell === `jd-${r._id}` ? r.jobDescription || "-" : truncateText(r.jobDescription)}
                  </td>
                  <td>{r.activityName || "-"}</td>
                  <td>{r.machineName || "-"}</td>
                  <td>{r.checkType === "IMPRESSION" ? "Impression" : "Total Qty"}</td>
                  <td className="text-end">{fmt(r.plannedValue)}</td>
                  <td className="text-end">{r.allowancePercent}%</td>
                  <td className="text-end">{r.productionUps || "-"}</td>
                  <td className="text-end">{fmt(r.allowedLimit)}</td>
                  <td className="text-end">{fmt(r.totalValue)}</td>
                  <td className="text-end" style={{ color: "#c00", fontWeight: 700 }}>{fmt(r.excess)}</td>
                  <td>{r.productionDate ? new Date(r.productionDate).toLocaleDateString("en-IN") : "-"}</td>
                  <td>{r.enteredBy || "-"}</td>
                  <td>
                    <span
                      className="pd-status"
                      style={{ fontWeight: "bold", color: r.status === "JUSTIFIED" ? "green" : "orange" }}
                    >
                      {r.status === "JUSTIFIED" ? "Justified" : "Pending"}
                    </span>
                  </td>
                  <td style={{ minWidth: 200, whiteSpace: "pre-wrap" }}>{r.justification || "-"}</td>
                  <td>
                    {r.justifiedBy || "-"}
                    {r.justifiedAt && (
                      <>
                        <br />
                        <small>{new Date(r.justifiedAt).toLocaleString("en-IN")}</small>
                      </>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`btn btn-sm ${r.status === "JUSTIFIED" ? "btn-warning" : "btn-primary"}`}
                      onClick={() => justify(r)}
                    >
                      {r.status === "JUSTIFIED" ? (
                        <><FiEdit3 className="pd-ico" /> Edit</>
                      ) : (
                        <><FiCheck className="pd-ico" /> Justify</>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {/* JUSTIFIED RECORDS */}
      <div className="card al-list shadow-lg mt-3">
        <div className="card-header bg-primary text-white text-center">
          <strong><FiCheck className="pd-ico" /> Justified Records</strong>
          <span className="pd-count ms-2">{justifiedRows.length.toLocaleString("en-IN")} records</span>
        </div>

        <div className="table-responsive" style={{ maxHeight: "62vh", overflow: "auto" }}>
          <table className="table table-striped table-bordered table-hover mb-0">
            <thead className="sticky-top">
              <tr>
                <th>SL NO</th>
                <th>WO No</th>
                <th>Customer</th>
                <th>Product Type</th>
                <th>Job Description</th>
                <th>Activity</th>
                <th>Machine</th>
                <th>Check</th>
                <th>Planned</th>
                <th>Allowance %</th>
                <th>Production UPS</th>
                <th>Allowed Limit</th>
                <th>Total Entered</th>
                <th>Crossed By</th>
                <th>Entered By</th>
                <th>Justification</th>
                <th>Justified By</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {!loading && justifiedRows.length === 0 && (
                <tr><td colSpan="18" className="pd-empty">No justified records</td></tr>
              )}
              {justifiedRows.map((r, i) => (
                <tr
                  key={r._id}
                  onDoubleClick={() => openEntries(r)}
                  style={{ cursor: "pointer" }}
                  title="Double click to view the entries of this work order"
                >
                  <td>{i + 1}</td>
                  <td>{r.workOrder}</td>
                  <td
                    style={{ maxWidth: "250px", whiteSpace: expandedCell === `jcust-${r._id}` ? "normal" : "nowrap" }}
                    onClick={() => setExpandedCell(expandedCell === `jcust-${r._id}` ? null : `jcust-${r._id}`)}
                  >
                    {expandedCell === `jcust-${r._id}` ? r.customerName || "-" : truncateText(r.customerName)}
                  </td>
                  <td>{r.productType || "-"}</td>
                  <td
                    style={{ maxWidth: "250px", whiteSpace: expandedCell === `jjd-${r._id}` ? "normal" : "nowrap" }}
                    onClick={() => setExpandedCell(expandedCell === `jjd-${r._id}` ? null : `jjd-${r._id}`)}
                  >
                    {expandedCell === `jjd-${r._id}` ? r.jobDescription || "-" : truncateText(r.jobDescription)}
                  </td>
                  <td>{r.activityName || "-"}</td>
                  <td>{r.machineName || "-"}</td>
                  <td>{r.checkType === "IMPRESSION" ? "Impression" : "Total Qty"}</td>
                  <td className="text-end">{fmt(r.plannedValue)}</td>
                  <td className="text-end">{r.allowancePercent}%</td>
                  <td className="text-end">{r.productionUps || "-"}</td>
                  <td className="text-end">{fmt(r.allowedLimit)}</td>
                  <td className="text-end">{fmt(r.totalValue)}</td>
                  <td className="text-end" style={{ color: "#c00", fontWeight: 700 }}>{fmt(r.excess)}</td>
                  <td>{r.enteredBy || "-"}</td>
                  <td style={{ minWidth: 200, whiteSpace: "pre-wrap" }}>{r.justification || "-"}</td>
                  <td>
                    {r.justifiedBy || "-"}
                    {r.justifiedAt && (
                      <>
                        <br />
                        <small>{new Date(r.justifiedAt).toLocaleString("en-IN")}</small>
                      </>
                    )}
                  </td>
                  <td>
                    <button type="button" className="btn btn-sm btn-warning" onClick={() => justify(r)}>
                      <FiEdit3 className="pd-ico" /> Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default AllowanceJustification;

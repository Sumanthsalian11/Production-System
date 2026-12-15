import { useState, useEffect, useRef } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import BASE_URL from "../config/api";

const SKIP = new Set(["_id", "__v", "artworkVersions", "artwork", "customerCopy"]);
const pretty = (k) => k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
const fmt = (v) => {
  if (v === null || v === undefined || v === "") return "";
  if (/^\d{4}-\d\d-\d\dT/.test(String(v))) return new Date(v).toLocaleDateString("en-IN");
  return String(v);
};

export default function SapTeam() {
  const token = localStorage.getItem("token");
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ PENDING: 0, ASSIGNED: 0 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("PENDING");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [codes, setCodes] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const reqId = useRef(0);

  // one page at a time from the server (ignores answers of older requests)
  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true);
    axios
      .get(`${BASE_URL}/api/sap-code-requests`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { page, limit, search, ...(tab !== "ALL" ? { status: tab } : {}) }
      })
      .then((r) => {
        if (id !== reqId.current) return;
        const d = r.data || {};
        setRows(Array.isArray(d.data) ? d.data : []);
        setTotal(d.total || 0);
        setCounts(d.counts || { PENDING: 0, ASSIGNED: 0 });
        // page became empty (last row of the last page was saved): go one page back
        if ((d.data || []).length === 0 && page > 1) setPage(page - 1);
      })
      .catch(() => {
        if (id !== reqId.current) return;
        setRows([]);
        setTotal(0);
      })
      .finally(() => {
        if (id === reqId.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, limit, search, reloadKey]);

  // wait until typing stops before asking the server
  useEffect(() => {
    const h = setTimeout(() => {
      const s = searchInput.trim();
      if (s !== search) {
        setSearch(s);
        setPage(1);
      }
    }, 400);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const reload = () => setReloadKey((k) => k + 1);
  const changeTab = (k) => {
    setTab(k);
    setPage(1);
  };

  const pendingCount = counts.PENDING;
  const doneCount = counts.ASSIGNED;
  const pages = Math.max(1, Math.ceil(total / limit));
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);

  const openDetail = async (r) => {
    setDetail(r);
    setDetailLoading(true);
    try {
      const x = await axios.get(`${BASE_URL}/api/sap-code-requests/${r._id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDetail(x.data);
    } catch {
      /* keep the row data already shown */
    }
    setDetailLoading(false);
  };

  const save = async (r) => {
    const code = String(codes[r._id] || "").trim();
    const series = r.orderType === "Inhouse" ? "28" : "30";
    if (!new RegExp("^" + series + "\\d+$").test(code)) {
      Swal.fire({
        icon: "warning",
        title: "Check product code",
        text: `Enter numbers only, starting with ${series}.`,
        width: "350px",
        confirmButtonColor: "#3085d6"
      });
      return;
    }
    if (busyId) return;
    setBusyId(r._id);
    try {
      await axios.put(
        `${BASE_URL}/api/sap-code-requests/${r._id}/assign`,
        { productCode: code },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      Swal.fire({ icon: "success", title: "Product code saved", width: "350px", confirmButtonColor: "#3085d6" });
      setCodes((p) => ({ ...p, [r._id]: "" }));
      reload();
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: err.response?.data?.message || "Could not save product code",
        confirmButtonColor: "#d33"
      });
    } finally {
      setBusyId(null);
    }
  };

  const tabBtn = (key, label, n) => (
    <button
      key={key}
      type="button"
      onClick={() => changeTab(key)}
      style={{
        border: "1px solid " + (tab === key ? "#8fbcc7" : "transparent"),
        background: tab === key ? "#d5e9ee" : "transparent",
        color: "#000",
        borderRadius: 6,
        padding: "5px 14px",
        fontSize: 12,
        fontWeight: 600
      }}
    >
      {label}
      {n !== undefined && (
        <span className="badge ms-2" style={{ background: key === "PENDING" && n > 0 ? "#dc3545" : "#6c757d", color: "#fff" }}>
          {n}
        </span>
      )}
    </button>
  );

  const th = {
    background: "#a9d0d9",
    color: "#000",
    border: "1px solid #8fbcc7",
    fontSize: 10.5,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    padding: "9px 10px",
    whiteSpace: "nowrap",
    textAlign: "center",
    position: "sticky",
    top: 0
  };
  const td = { fontSize: 12, padding: "7px 10px", textAlign: "center", verticalAlign: "middle", color: "#000" };

  const detailRows = detail
    ? Object.entries(detail.item || {})
        .filter(([k, v]) => !SKIP.has(k) && fmt(v) !== "" && typeof v !== "object")
        .map(([k, v]) => [pretty(k), fmt(v)])
    : [];

  return (
    <div style={{ padding: "22px 28px 40px", background: "#f4f6f8", minHeight: "100vh", fontSize: 12.5 }}>
      <div
        style={{
          background: "#fff",
          border: "1px solid #e3e7ec",
          borderRadius: 8,
          boxShadow: "0 1px 3px rgba(16,24,40,.06)"
        }}
      >
        <div
          className="d-flex flex-wrap align-items-center gap-2"
          style={{ padding: "12px 18px", borderBottom: "1px solid #e3e7ec" }}
        >
          <strong style={{ fontSize: 14 }}>SAP Team: Out Source Product Code Requests</strong>
          <div className="d-flex gap-1 ms-3">
            {tabBtn("PENDING", "Pending", pendingCount)}
            {tabBtn("ASSIGNED", "Code Added", doneCount)}
            {tabBtn("ALL", "All", pendingCount + doneCount)}
          </div>
          <input
            type="text"
            className="form-control form-control-sm ms-auto"
            style={{ maxWidth: 280 }}
            placeholder="Search indent / customer / description / code"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <button type="button" className="btn btn-sm btn-secondary" onClick={reload}>
            <i className="bi bi-arrow-clockwise"></i> Refresh
          </button>
        </div>

        <style>{`
          .sapt-scroll { scrollbar-width: thin; scrollbar-color: #8fbcc7 #eef1f4; }
          .sapt-scroll::-webkit-scrollbar { height: 11px; width: 11px; }
          .sapt-scroll::-webkit-scrollbar-thumb { background: #8fbcc7; border-radius: 8px; }
          .sapt-scroll::-webkit-scrollbar-track { background: #eef1f4; }
        `}</style>
        <div
          className="sapt-scroll"
          style={{ height: "calc(100vh - 290px)", minHeight: 300, overflow: "scroll", opacity: loading ? 0.6 : 1 }}
        >
          <table className="table table-bordered table-hover align-middle mb-0" style={{ minWidth: 1500 }}>
            <thead>
              <tr>
                <th style={th}>Requested On</th>
                <th style={th}>Indent No</th>
                <th style={th}>Customer</th>
                <th style={th}>Description</th>
                <th style={th}>Product Type</th>
                <th style={th}>Job Size</th>
                <th style={th}>Quantity</th>
                <th style={th}>Requested By</th>
                <th style={th}>Product Code (28 / 30 series)</th>
                <th style={th}>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan="10" className="p-4 text-center">Loading...</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="10" className="p-4 text-center text-muted">No requests</td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r._id}>
                    <td style={td}>{r.createdAt ? new Date(r.createdAt).toLocaleString("en-IN") : "-"}</td>
                    <td style={{ ...td, fontWeight: 700 }}>{(r.indentNos || []).join(", ") || "-"}</td>
                    <td style={td}>{r.customerName || "-"}</td>
                    <td style={{ ...td, maxWidth: 280 }}>{r.description || "-"}</td>
                    <td style={td}>{r.materialType || "-"}</td>
                    <td style={td}>{r.jobSize || "-"}</td>
                    <td style={{ ...td, fontWeight: 700 }}>{r.quantity}</td>
                    <td style={td}>{r.requestedBy || "-"}</td>
                    <td style={{ ...td, minWidth: 240 }}>
                      {r.status === "PENDING" ? (
                        <div className="d-flex gap-2 justify-content-center">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            style={{ maxWidth: 140 }}
                            placeholder={`${r.orderType === "Inhouse" ? "28" : "30"}xxxxxxx`}
                            value={codes[r._id] || ""}
                            onChange={(e) =>
                              setCodes((p) => ({ ...p, [r._id]: e.target.value.replace(/\D/g, "") }))
                            }
                            onKeyDown={(e) => e.key === "Enter" && save(r)}
                          />
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={busyId === r._id}
                            onClick={() => save(r)}
                          >
                            {busyId === r._id ? "Saving..." : "Save"}
                          </button>
                        </div>
                      ) : (
                        <div>
                          <span className="badge" style={{ background: "#d9f2e6", color: "#000" }}>{r.productCode}</span>
                          <div style={{ fontSize: 10.5 }}>
                            {r.assignedBy}
                            {r.assignedAt ? " · " + new Date(r.assignedAt).toLocaleDateString("en-IN") : ""}
                          </div>
                        </div>
                      )}
                    </td>
                    <td style={td}>
                      <button type="button" className="btn btn-sm btn-info" onClick={() => openDetail(r)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ padding: "10px 18px", borderTop: "1px solid #e3e7ec" }}
        >
          <span>
            {loading ? "Loading..." : `Showing ${from.toLocaleString("en-IN")}-${to.toLocaleString("en-IN")} of ${total.toLocaleString("en-IN")}`}
          </span>
          <div className="d-flex align-items-center gap-2">
            <select
              className="form-select form-select-sm"
              style={{ width: 90 }}
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
            >
              {[25, 50, 100].map((n) => (
                <option key={n} value={n}>{n} / page</option>
              ))}
            </select>
            <button type="button" className="btn btn-sm btn-secondary" disabled={page <= 1 || loading} onClick={() => setPage(1)}>
              First
            </button>
            <button type="button" className="btn btn-sm btn-secondary" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              Prev
            </button>
            <span>
              Page{" "}
              <input
                type="text" inputMode="decimal"
                min="1"
                max={pages}
                className="form-control form-control-sm d-inline-block"
                style={{ width: 70 }}
                value={page}
                onChange={(e) => {
                  const n = Math.floor(Number(e.target.value));
                  if (n >= 1 && n <= pages) setPage(n);
                }}
              />{" "}
              of {pages.toLocaleString("en-IN")}
            </span>
            <button type="button" className="btn btn-sm btn-secondary" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
            <button type="button" className="btn btn-sm btn-secondary" disabled={page >= pages || loading} onClick={() => setPage(pages)}>
              Last
            </button>
          </div>
        </div>
      </div>

      {detail && (
        <div
          onClick={() => setDetail(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.45)",
            zIndex: 2000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: 8,
              width: "94vw",
              maxWidth: 1000,
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 10px 40px rgba(0,0,0,.3)"
            }}
          >
            <div className="d-flex align-items-center gap-3 px-3 py-2" style={{ borderBottom: "1px solid #e3e7ec" }}>
              <b style={{ fontSize: 15 }}>{(detail.indentNos || []).join(", ")}</b>
              <span>{detail.customerName}</span>
              <button type="button" className="btn btn-sm btn-danger ms-auto" onClick={() => setDetail(null)}>
                Close
              </button>
            </div>
            <div className="p-3 sapt-scroll" style={{ overflow: "auto" }}>
              {detailLoading && <div className="mb-2">Loading full form...</div>}
              <div className="row g-2">
                {[
                  ["Customer", detail.customerName],
                  ["Description", detail.description],
                  ["Product Type", detail.materialType],
                  ["Total Quantity", detail.quantity],
                  ["Requested By", detail.requestedBy]
                ]
                  .concat(detailRows.filter(([k]) => !["Customer Name", "Description", "Material Type", "Product Code", "Quantity"].includes(k)))
                  .map(([k, v], i) => (
                    <div key={i} className={String(v).length > 60 ? "col-12" : "col-6 col-md-4"}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", color: "#000" }}>{k}</div>
                      <div style={{ border: "1px solid #cfd6de", borderRadius: 6, padding: "6px 10px", background: "#f7f9fb", minHeight: 33 }}>
                        {String(v) || "-"}
                      </div>
                    </div>
                  ))}
              </div>

              {(detail.locations || []).length > 0 && (
                <>
                  <div style={{ fontWeight: 700, margin: "14px 0 6px", borderLeft: "3px solid #e4572e", paddingLeft: 8 }}>
                    Locations
                  </div>
                  <table className="table table-bordered table-sm mb-0">
                    <thead>
                      <tr>
                        <th style={th}>Location</th>
                        <th style={th}>Quantity</th>
                        <th style={th}>Delivery Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.locations.map((l, i) => (
                        <tr key={i}>
                          <td style={td}>{l.name || "-"}</td>
                          <td style={td}>{l.quantity}</td>
                          <td style={td}>{l.deliveryDate ? new Date(l.deliveryDate).toLocaleDateString("en-IN") : "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

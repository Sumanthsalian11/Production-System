import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import Swal from "sweetalert2";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import axios from "axios";
import BASE_URL from "../config/api";
import RecordChat, { useChatCounts, useRecordChatNotifications, chatKeyOf } from "./RecordChat";
import WoStageChartModal, { fetchWoStageTree } from "./Wostagechart";

// Outlined floating-label field with a leading icon (entry form styling)
function PoField({
  icon,
  label,
  required,
  error,
  filled,
  alwaysFloat,
  caret,
  area,
  className = "",
  children
}) {
  return (
    <div className={className}>
      <div
        className={`po-field ${filled || alwaysFloat ? "is-floated" : ""} ${
          area ? "po-area" : ""
        }`}
      >
        {icon && <i className={`bi ${icon} po-field-icon`}></i>}
        {children}
        <label className="po-field-label">
          {label}
          {required && <span className="po-req"> *</span>}
        </label>
        {caret && <i className="bi bi-chevron-down po-caret"></i>}
      </div>
      {error ? <div className="po-err">{error}</div> : null}
    </div>
  );
}

const splitSuppliers = (v) => String(v || "").split("|").map((x) => x.trim()).filter(Boolean);

function SupplierChecklist({ suppliers, value, onChange, error, disabled, single }) {
  const selected = splitSuppliers(value);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    const close = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const names = [...new Set([...suppliers.map((x) => String(x.name || "").trim()).filter(Boolean), ...selected])];
  const toggle = (name) => {
    if (selected.includes(name)) return onChange(selected.filter((n) => n !== name).join(" | "));
    onChange(single ? name : [...selected, name].join(" | "));
  };
  return (
    <div className="col-12" ref={boxRef}>
      <div className="po-field is-floated">
        <i className="bi bi-truck po-field-icon"></i>
        <button
          type="button"
          className="po-input text-start"
          style={{ paddingRight: 28 }}
          onClick={() => setOpen((o) => !o)}
        >
          {selected.length ? selected.join(", ") : "Select Supplier"}
        </button>
        <label className="po-field-label">Supplier Name<span className="po-req"> *</span></label>
        <i className={`bi bi-chevron-${open ? "up" : "down"} po-caret`}></i>
      </div>
      {open && (
        <div style={{ border: "1px solid #cfd6de", borderRadius: 6, marginTop: 4, padding: "6px 10px", maxHeight: 200, overflowY: "auto", background: "#fff" }}>
          {names.map((name) => (
            <label key={name} className="d-flex align-items-center gap-2 py-1" style={{ cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={selected.includes(name)}
                disabled={disabled}
                onChange={() => toggle(name)}
                style={{ width: 16, height: 16, flexShrink: 0, appearance: "auto", WebkitAppearance: "checkbox", accentColor: "#e4572e" }}
              />
              <span>{name}</span>
            </label>
          ))}
        </div>
      )}
      {error ? <div className="po-err">{error}</div> : null}
    </div>
  );
}

const flatDoc = (v, p, out) => {
  if (v === null || v === undefined) { out[p] = ""; return out; }
  if (Array.isArray(v)) {
    if (!v.length) out[p] = "";
    v.forEach((x, i) => flatDoc(x, p + "[" + (i + 1) + "]", out));
    return out;
  }
  if (typeof v === "object") {
    Object.keys(v).forEach((k) => flatDoc(v[k], p ? p + "." + k : k, out));
    return out;
  }
  out[p] = /^\d{4}-\d\d-\d\dT/.test(String(v))
    ? (/T00:00:00(\.000)?Z$/.test(String(v)) || /T18:30:00(\.000)?Z$/.test(String(v))
        ? new Date(v).toLocaleDateString("en-IN")
        : new Date(v).toLocaleString("en-IN"))
    : String(v);
  return out;
};
const HIDE_RX = /(^|\.)(_id|__v|slNo|rowIndex|isBooklet|isPerfecting|schedulerHidden|sentToPrepress|printingId|activityId|machineId|customerOrderId|updatedAt|userLocations\[\d+\])$|artworkVersions\[\d+\]\.filePath$|(^|\.)artwork\.filePath$/;
const prettyKey = (k) =>
  k
    .replace(/\[(\d+)\]/g, " $1")
    .split(".")
    .map((s) => s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()))
    .join(" › ");

const FlowKV = ({ doc }) => {
  if (!doc) return <div className="py-2">No record yet for this stage.</div>;
  const rows = Object.entries(flatDoc(doc, "", {}))
    .filter(([k, v]) => !HIDE_RX.test(k) && v !== "");
  const groups = [];
  const map = {};
  rows.forEach(([k, v]) => {
    const m = k.match(/^(.*?\[\d+\])\.?(.*)$/);
    const g = m ? prettyKey(m[1]) : "Details";
    const label = m ? prettyKey(m[2] || m[1]) : prettyKey(k);
    if (!map[g]) { map[g] = []; groups.push(g); }
    map[g].push([k, label, String(v)]);
  });
  return (
    <>
      {groups.map((g) => (
        <div key={g} className="mb-3">
          <div className="gl-group">
            <i className="bi bi-info-circle"></i>
            <span>{g}</span>
          </div>
          <div className="row g-2">
            {map[g].map(([k, label, v]) => (
              <PoField key={k} className={v.length > 45 ? "col-12" : "col-6 col-md-3"} icon="bi-dot" label={label} alwaysFloat>
                <input className="po-input" value={v} title={v} readOnly />
              </PoField>
            ))}
          </div>
        </div>
      ))}
    </>
  );
};
const FlowMulti = ({ docs }) => {
  if (!docs || !docs.length) return <div className="py-2">No record yet for this stage.</div>;
  return (
    <>
      {docs.map((d, i) => (
        <div key={i} className="mb-3">
          {docs.length > 1 && <b className="d-block mb-1">Record {i + 1} of {docs.length}</b>}
          <FlowKV doc={d} />
        </div>
      ))}
    </>
  );
};
const FlowList = ({ docs }) => {
  if (!docs || !docs.length) return <div className="py-2">No entries yet for this stage.</div>;
  return (
    <>
      {docs.map((d, i) => (
        <div key={i} className="mb-3 p-2" style={{ border: "1px solid #e3e7ec", borderRadius: 8 }}>
          <b className="d-block mb-2">Entry {i + 1} of {docs.length}</b>
          <FlowKV doc={d} />
        </div>
      ))}
    </>
  );
};

// Stage stepper (dots + line) for the Track table
function StageSteps({ tr }) {
  const st = ((tr && tr.stages) || []).filter((s) => s.key !== "qc");
  if (!st.length)
    return tr?.current ? <span className="badge bg-primary">{tr.current}</span> : "-";
  return (
    <div className="stp-wrap">
      <div className="stp-row">
        {st.map((s, i) => (
          <span key={s.key} className="stp-item">
            <span className={`stp-dot stp-${s.state || "idle"}`} title={cardLabel(s.label)}></span>
            {i < st.length - 1 && (
              <span className={`stp-line ${s.state === "done" ? "stp-line-done" : ""}`}></span>
            )}
          </span>
        ))}
      </div>
      <div className="stp-label">{cardLabel(tr.current)}</div>
    </div>
  );
}

// stage card / button titles (server sends "Purchase Order")
const cardLabel = (s) => (/^purchase order$/i.test(String(s || "").trim()) ? "Order Management" : s);

const TRACK_STAGES = ["New Indent", "Planner (Work Order)", "Production Entry", "Dispatch", "Completed"];
const TRACK_STAGE_KEY = {
  "Purchase Order": "po",
  "Planner (Work Order)": "planner",
  "Production Entry": "production",
  "Dispatch": "dispatch"
};

const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const showCheckTrail = (ind) => {
  const rows = [...(ind.checkTrail || [])]
    .reverse()
    .map((t) => `<tr><td>${escHtml(new Date(t.at).toLocaleString("en-IN"))}</td><td>${escHtml(t.by)}</td><td>${escHtml(t.from || "No pending")} &rarr; ${escHtml(t.to || "Cleared")}</td><td>${escHtml(t.remark || "-")}</td></tr>`)
    .join("");
  Swal.fire({
    titleText: "Status history - " + ind.indentNo,
    width: 800,
    html: `<table class="table table-bordered table-sm" style="font-size:12px"><thead><tr><th>Date</th><th>By</th><th>Change</th><th>Remark</th></tr></thead><tbody>${rows}</tbody></table>`
  });
};

function StatusCheck({ indent, token, onSaved }) {
  const [status, setStatus] = useState(indent.checkStatus || "");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await axios.put(
        `${BASE_URL}/api/newindent/${indent._id}/check-status`,
        { status, remark },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setRemark("");
      await onSaved();
      Swal.fire({ icon: "success", title: "Status updated", width: "350px" });
    } catch (err) {
      Swal.fire({ icon: "error", title: "Error", text: err.response?.data?.message || "Could not update status" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="po-section">Status Check</div>
      <div className="row g-2 mb-2">
        <div className="col-md-4">
          <select id="checkStatusSelect" className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">No pending</option>
            <option value="Pending from Costing">Pending from Costing</option>
            <option value="Pending from Finance">Pending from Finance</option>
          </select>
        </div>
        <div className="col-md-4">
          <input className="form-control" placeholder="Remark" value={remark} onChange={(e) => setRemark(e.target.value)} />
        </div>
        <div className="col-6 col-md-2">
          <button type="button" className="btn btn-primary w-100" disabled={busy} onClick={save}>Update</button>
        </div>
        <div className="col-6 col-md-2">
          <button type="button" className="btn btn-secondary w-100" disabled={!indent.checkTrail?.length} onClick={() => showCheckTrail(indent)}>History</button>
        </div>
      </div>
    </>
  );
}

function CustomerDashboard() {
  const navigate = useNavigate();

  // ===== VIEW MODE =====
  const [viewMode, setViewMode] = useState("purchaseOrder");

  // ===== ENTRY FORM VISIBILITY (hidden on page open) =====
  const [showEntryForm, setShowEntryForm] = useState(false);

  // ===== NEW INDENT REQUESTS =====
  const [indentRequests, setIndentRequests] = useState([]);
  const [pendingArtworkIndents, setPendingArtworkIndents] = useState([]);
  const [artworkComment, setArtworkComment] = useState("");
  const [rowComments, setRowComments] = useState({});
  const [reviewBusy, setReviewBusy] = useState(false);
  const [infoMsg, setInfoMsg] = useState("");
  const [infoChatOpen, setInfoChatOpen] = useState(false);
  const [selectedIndent, setSelectedIndent] = useState(null);
  const [orFilter, setOrFilter] = useState({
    artwork: "Pending",
    indentNo: "",
    productCode: "",
    productType: "",
    location: "",
    customer: ""
  });
  const [indentForm, setIndentForm] = useState({
    grade: "",
    planningLocation: "",
    orderType: "",
    remarks: "",
    purchaseOrderNo: "",
    poDate: "",
    expectedDeliveryDate: "",
    wastePct: "",
    estimatedCost: "",
    orderNature: ""
  });

  // ===== NORMAL PO STATES =====
  const [orderCategory, setOrderCategory] = useState("Stationary");
  const [errors, setErrors] = useState({});
  const [showToast, setShowToast] = useState(false);
  const [locations, setLocations] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [masterItems, setMasterItems] = useState([]);
  const [grades, setGrades] = useState([]);
  const [sapReq, setSapReq] = useState(null);
  const [sapBusy, setSapBusy] = useState(false);
  const [orders, setOrders] = useState([]);
  const [artworkReturnNotifications, setArtworkReturnNotifications] = useState([]);
  const [showArtworkReturnNotifications, setShowArtworkReturnNotifications] = useState(false);
  const [artworkReturnBusy, setArtworkReturnBusy] = useState({});
  const [artworkResubmitFiles, setArtworkResubmitFiles] = useState({});
  const [customers, setCustomers] = useState([]);
  const [poSearch, setPoSearch] = useState("");
  const [ticketNoSearch, setTicketNoSearch] = useState("");
  const [indentNoSearch, setIndentNoSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [orderTypeFilter, setOrderTypeFilter] = useState("");
  const [expandedCell, setExpandedCell] = useState(null);
  const [customerFilter, setCustomerFilter] = useState("");
  const [filteredOrders, setFilteredOrders] = useState([]);
const [page, setPage] = useState(1);
const [total, setTotal] = useState(0);
const PAGE_SIZE = 30;
  const [loginLocation, setLoginLocation] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [productCodeSearch, setProductCodeSearch] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [convertedOrderIds, setConvertedOrderIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [trackOrder, setTrackOrder] = useState(null);
  const [trackInfo, setTrackInfo] = useState(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [woTrees, setWoTrees] = useState({});
  const [chartWo, setChartWo] = useState(null);
  const [flowSel, setFlowSel] = useState("");
  const [flowData, setFlowData] = useState({});
  const [artPreview, setArtPreview] = useState(null);
  const [trackList, setTrackList] = useState([]);
  const [trackMap, setTrackMap] = useState({});
  const [trackListLoading, setTrackListLoading] = useState(false);
  const [trackSearch, setTrackSearch] = useState("");
  const [trackWo, setTrackWo] = useState("");
  const [trackIndent, setTrackIndent] = useState("");
  const [trackOrderType, setTrackOrderType] = useState("");
  const [trackStage, setTrackStage] = useState("");
  const [trackPage, setTrackPage] = useState(1);
  const [trackTotal, setTrackTotal] = useState(0);
  const [trackSplit, setTrackSplit] = useState(null); // { ind, own } for "All stages"
  const TRACK_PAGE_SIZE = 30;
  const trackReq = useRef(0);
  const orderReq = useRef(0);
  const submitLockRef = useRef(false);

  // ===== ARTWORK (saved against the product code, same as New Indent) =====
  const REQUIRE_ARTWORK_UPLOAD = true; // set false to switch the rule off
  const [masterArt, setMasterArt] = useState([]);
  const [awFile, setAwFile] = useState(null);
  const [awNote, setAwNote] = useState("");
  const awFileInputRef = useRef(null);
  const [artConfirm, setArtConfirm] = useState(null); // { file, kind, url, isPdf, isImg }
  const [artRead, setArtRead] = useState(false);
  const artReviewedRef = useRef(false);
  const artSubmitOkRef = useRef(false);


  const poDateRef = useRef();
  const productCodeRef = useRef();
  
  const quantityRef = useRef();
  const locationRef = useRef();
  const fileRef = useRef();
  const [loggedInUser, setLoggedInUser] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [recChat, setRecChat] = useState(null); // { key, title } of the record chat that is open
  const [chatCounts, reloadChatCounts, chatCountsLoaded] = useChatCounts([
    ...indentRequests.map((x) => chatKeyOf(x)),
    ...filteredOrders.slice(0, 30).map((x) => chatKeyOf(x))
  ], "customer-dashboard", loggedInUser);
  useRecordChatNotifications(
    chatCounts,
    chatCountsLoaded,
    "customer-dashboard",
    (key) => key.startsWith("ORD_") ? "Customer Order" : "New Indent",
    loggedInUser,
    (key) => {
      const record = [...indentRequests, ...filteredOrders].find((x) => chatKeyOf(x) === key);
      const title = record
        ? `${record.ticketNo || record.indentNo || "Order"} · ${record.customerName || record.items?.[0]?.customerName || ""}`
        : key;
      setRecChat({ key, title });
      reloadChatCounts();
    },
    (key) => {
      const record = [...indentRequests, ...filteredOrders].find((x) => chatKeyOf(x) === key);
      return record
        ? `${record.ticketNo || record.indentNo || "Order"} · ${record.customerName || record.items?.[0]?.customerName || ""}`
        : key;
    }
  );
  const token = localStorage.getItem("token");

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      try {
        const decoded = jwtDecode(token);
        setLoginLocation(
          (Array.isArray(decoded.locations) && decoded.locations[0]) ||
            decoded.location ||
            ""
        );
        setLoggedInUser(decoded.name || decoded.username || "");
        setIsAdmin(String(decoded.role || "").toUpperCase() === "ADMIN");
      } catch (e) {
        console.error("Token decoding error:", e);
      }
    }
  }, []);

  const [form, setForm] = useState({
    purchaseOrderNo: "",
    poDate: "",
    expectedDeliveryDate: "",
    productCode: "",
    materialType: "",
    description: "",
    customerName: "",
    colorFront: "",
    colorBack: "",
    wasteQty: "",
    jobSize: "",
    inkDetails: "",
    quantity: "",
    location: "",
    orderType: "",
    remarks: "",
    remarks2: "",
    itemPdfPath: ""
  });

  // artwork saved against the typed product code
  useEffect(() => {
    let live = true;
    artReviewedRef.current = false;
    const code = form.productCode;
    if (!code) { setMasterArt([]); return; }
    axios
      .get(`${BASE_URL}/api/master/items/${code}`)
      .then((r) => { if (live) setMasterArt(r.data?.artworkVersions || []); })
      .catch(() => { if (live) setMasterArt([]); });
    return () => { live = false; };
  }, [form.productCode]);

  const latestMaster = masterArt[masterArt.length - 1] || null;
  const nextMasterVer = masterArt.length
    ? Math.max(...masterArt.map((v) => v.version || 0)) + 1
    : 1;

  const changeMasterArtwork = async (file, noteText) => {
    if (!file || !form.productCode) return;
    const fd = new FormData();
    fd.append("artwork", file);
    fd.append("note", noteText || "");
    try {
      const res = await axios.post(
        `${BASE_URL}/api/master/items/${form.productCode}/artwork`,
        fd,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMasterArt(res.data?.artworkVersions || []);
      setErrors((p) => ({ ...p, artwork: "" }));
      setAwFile(null);
      setAwNote("");
      if (awFileInputRef.current) awFileInputRef.current.value = "";
      Swal.fire({ icon: "success", title: "Artwork saved as V" + nextMasterVer, timer: 1500, showConfirmButton: false });
    } catch (err) {
      Swal.fire({ icon: "error", title: "Upload failed", text: err.response?.data?.message || "Could not save artwork" });
    }
  };

  // opens the preview window; nothing is saved until the user confirms
  const openArtConfirm = (file, kind) => {
    if (!file) return;
    setArtRead(false);
    setArtConfirm({
      file,
      kind,
      url: URL.createObjectURL(file),
      isPdf: /\.pdf$/i.test(file.name),
      isImg: /\.(png|jpe?g)$/i.test(file.name)
    });
  };

  // shows the latest saved artwork before the order is saved
  const openLatestConfirm = () => {
    const last = masterArt[masterArt.length - 1];
    if (!last) return;
    setArtRead(false);
    setArtConfirm({
      file: { name: "V" + last.version + " - " + last.fileName },
      kind: "savelatest",
      url: BASE_URL + last.filePath,
      isPdf: /\.pdf$/i.test(last.fileName || ""),
      isImg: /\.(png|jpe?g)$/i.test(last.fileName || "")
    });
  };

  const closeArtConfirm = () => {
    if (artConfirm?.url && artConfirm.url.startsWith("blob:")) URL.revokeObjectURL(artConfirm.url);
    setArtConfirm(null);
    setArtRead(false);
  };

  const saveArtConfirm = () => {
    if (!artConfirm || !artRead) return;
    artReviewedRef.current = true;
    const { file, kind, url } = artConfirm;
    if (url && url.startsWith("blob:")) URL.revokeObjectURL(url);
    setArtConfirm(null);
    setArtRead(false);
    if (kind === "savelatest") {
      artSubmitOkRef.current = true;
      handleSubmit({ preventDefault() {} });
      return;
    }
    changeMasterArtwork(file, awNote);
  };

  const getMinExpectedDate = () => {
    if (!form.poDate) return "";
    const date = new Date(form.poDate);
    date.setDate(date.getDate() + 14);
    return date.toISOString().split("T")[0];
  };

  useEffect(() => {
    fetchLocations();
    fetchIndentRequests();
    fetchPendingArtworks();
    fetchSuppliers();
    fetchMasterItems();
    fetchGrades();
  }, []);

  const fetchGrades = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/grades`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setGrades(Array.isArray(res.data) ? res.data : []);
    } catch {
      setGrades([]);
    }
  };

  const fetchMasterItems = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/items`);
      setMasterItems(Array.isArray(res.data) ? res.data : []);
    } catch {
      setMasterItems([]);
    }
  };

  const fetchSuppliers = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/suppliers`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSuppliers(res.data || []);
    } catch {
      setSuppliers([]);
    }
  };

  const fetchLocations = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/locations`);
      setLocations(res.data || []);
    } catch {
      setLocations([]);
    }
  };

  const fetchOrders = async (p = page, skipCount = false) => {
    const reqId = ++orderReq.current;
    try {
      const res = await axios.get(`${BASE_URL}/api/customer-orders`, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          page: p,
          limit: PAGE_SIZE,
          ...(skipCount ? { noCount: "1" } : {}),
          po: poSearch,
          ticketNo: ticketNoSearch,
          indentNo: indentNoSearch,
          productCode: productCodeSearch,
          from: fromDate,
          to: toDate,
          orderType: orderTypeFilter,
          customer: customerFilter
        }
      });
      if (reqId !== orderReq.current) return;
      const rows = res.data?.data || [];
      setOrders(rows);
      setFilteredOrders(rows);
      if (res.data?.total != null) setTotal(res.data.total);
      setConvertedOrderIds((res.data?.converted || []).map(String));
    } catch {
      setOrders([]);
      setFilteredOrders([]);
      setTotal(0);
    }
  };

  const fetchConvertedOrders = async (ids = []) => {
    if (!ids.length) return setConvertedOrderIds([]);
    try {
      const res = await axios.get(`${BASE_URL}/api/customer-orders/converted`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { ids: ids.join(",") }
      });
      setConvertedOrderIds((res.data || []).map(String));
    } catch {
      setConvertedOrderIds([]);
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/customer-orders/customers`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCustomers(res.data || []);
    } catch {
      setCustomers([]);
    }
  };

  const fetchArtworkReturnNotifications = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/customer-orders/artwork-review-pending`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setArtworkReturnNotifications(res.data || []);
    } catch {
      setArtworkReturnNotifications([]);
    }
  };

  const fetchPendingArtworks = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/newindent/artwork-pending`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPendingArtworkIndents(res.data || []);
    } catch {
      setPendingArtworkIndents([]);
    }
  };

  const fetchIndentRequests = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/newindent/requests`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const d = res.data || [];
      setIndentRequests(d);
      return d;
    } catch {
      setIndentRequests([]);
      return [];
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  useEffect(() => {
    fetchArtworkReturnNotifications();
    const timer = setInterval(fetchArtworkReturnNotifications, 30000);
    return () => clearInterval(timer);
  }, []);

  // Refresh the Item Master options and SAP request status for either order type.
  useEffect(() => {
    setSapReq(null);
    if (!selectedIndent || editingId || !["Inhouse", "Out Source"].includes(indentForm.orderType)) return;
    fetchMasterItems();
    loadSapReq(selectedIndent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndent?._id, indentForm.orderType]);

  const filterKey = `${poSearch}|${ticketNoSearch}|${indentNoSearch}|${productCodeSearch}|${fromDate}|${toDate}|${orderTypeFilter}|${customerFilter}`;
  const prevKey = useRef(filterKey);
  useEffect(() => {
    let p = page;
    if (prevKey.current !== filterKey) {
      prevKey.current = filterKey;
      if (page !== 1) {
        setPage(1);
        return;
      }
      p = 1;
    }
    const t = setTimeout(() => fetchOrders(p, p > 1), 400);
    return () => clearTimeout(t);
  }, [page, filterKey]);

  const onlyAlphaNumeric = (value) => value.replace(/[^a-zA-Z0-9]/g, "");

  const fetchProductDetails = async (code) => {
    if (!code) return;
    try {
      const res = await axios.get(`${BASE_URL}/api/master/items/${code}`);
      setForm((prev) => ({
        ...prev,
        materialType: res.data.materialType,
        description: res.data.description,
        customerName: res.data.customerName,
        colorFront: res.data.colorFront,
        colorBack: res.data.colorBack,
        wasteQty: res.data.wasteQty,
        jobSize: res.data.jobSize,
        inkDetails: res.data.inkDetails,
        itemPdfPath: res.data.pdfPath || ""
      }));
    } catch {
      setForm((prev) => ({
        ...prev,
        materialType: "",
        description: "",
        customerName: "",
        itemPdfPath: ""
      }));
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    let newValue = value;

    if (name === "productCode") {
      newValue = onlyAlphaNumeric(value);
      fetchProductDetails(newValue);
    }
    if (name === "quantity" && value < 0) return;



    setErrors((prev) => ({ ...prev, [name]: "" }));
    setForm((prev) => ({ ...prev, [name]: newValue }));
  };

  const validateForm = () => {
    let newErrors = {};
    if (orderCategory === "Stationary") {
      if (!form.purchaseOrderNo) newErrors.purchaseOrderNo = "Required";
      if (!form.poDate) newErrors.poDate = "Required";
      if (!form.expectedDeliveryDate)
        newErrors.expectedDeliveryDate = "Required";
    }
    if (!form.productCode) newErrors.productCode = "Required";
    if (!form.quantity) newErrors.quantity = "Required";
    if (!form.location) newErrors.location = "Required";
    if (!form.orderType) newErrors.orderType = "Required";
    if (!editingId && form.orderType === "Out Source" && !form.remarks) newErrors.remarks = "Select at least one supplier";
    if (!editingId && REQUIRE_ARTWORK_UPLOAD && form.productCode && !masterArt.length) {
      newErrors.artwork = "Upload an artwork version for this product code.";
    }
    if (form.expectedDeliveryDate < form.poDate) {
      newErrors.expectedDeliveryDate = "Expected date must be after PO date";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    const okToSave = artSubmitOkRef.current;
    artSubmitOkRef.current = false;
    if (!validateForm()) return;

    // show the item's latest artwork first; save only after the confirm checkbox + Save
    if (!editingId && !okToSave && !artReviewedRef.current && masterArt.length > 0) {
      openLatestConfirm();
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      let res;
      const formData = new FormData();

      formData.append("productCode", form.productCode);
      formData.append("materialType", form.materialType);
      formData.append("description", form.description);
      formData.append("customerName", form.customerName);
      formData.append("colorFront", form.colorFront);
      formData.append("colorBack", form.colorBack);
      formData.append("wasteQty", form.wasteQty);
      formData.append("jobSize", form.jobSize);
      formData.append("inkDetails", form.inkDetails);
      formData.append("quantity", form.quantity);
      formData.append("location", form.location);
      formData.append("orderType", form.orderType);
      formData.append("remarks", form.remarks);
      formData.append("remarks2", form.remarks2);
      formData.append("itemPdfPath", form.itemPdfPath || "");
      if (!editingId && latestMaster) {
        formData.append("artworkFileName", latestMaster.fileName || "");
        formData.append("artworkFilePath", latestMaster.filePath || "");
        formData.append("artworkVersion", String(latestMaster.version || ""));
      }

      formData.append("user", loggedInUser);

      if (attachment) formData.append("attachment", attachment);

      if (orderCategory === "Stationary") {
        formData.append("purchaseOrderNo", form.purchaseOrderNo);
        formData.append("poDate", form.poDate);
        formData.append("expectedDeliveryDate", form.expectedDeliveryDate);
      }

      if (editingId) {
        res = await axios.put(
          `${BASE_URL}/api/customer-orders/${editingId}`,
          formData,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "multipart/form-data"
            }
          }
        );
      } else {
        formData.set("remarks", form.orderType === "Out Source" ? form.remarks : "");
        res = await axios.post(`${BASE_URL}/api/customer-orders`, formData, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data"
          }
        });
      }

      if (res.status === 200 || res.status === 201) {
        Swal.fire({
          icon: "success",
          title: "Success",
          text: editingId
            ? "Order Updated Successfully"
            : "Order Saved Successfully",
          width: "350px",
          confirmButtonColor: "#3085d6",
          allowEnterKey: false,
          returnFocus: false
        });

        fetchOrders();
        artReviewedRef.current = false;
        setAwFile(null);
        setAwNote("");
        if (awFileInputRef.current) awFileInputRef.current.value = "";
        resetForm();
      }
    } catch (err) {
      console.error("Save Error:", err);
      Swal.fire({
        icon: "error",
        title: "Error",
        text: err.response?.data?.message || "Server error while saving order",
        confirmButtonColor: "#d33"
      });
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setForm({
      purchaseOrderNo: "",
      poDate: "",
      expectedDeliveryDate: "",
      productCode: "",
      materialType: "",
      description: "",
      customerName: "",
      colorFront: "",
      colorBack: "",
      wasteQty: "",
      jobSize: "",
      inkDetails: "",
      quantity: "",
      location: "",
      orderType: orderCategory === "Security" ? "Inhouse" : "",
      remarks: "",
      remarks2: ""
    });
    setAttachment(null);
    if (fileRef.current) fileRef.current.value = "";
    setEditingId(null);
    setErrors({});
  };

  // CHANGE THIS LINE to match the field your indent process route sets on the order
  const isIndentOrder = (order) =>
    Boolean(order.indentNo) || order.source === "newIndent";

  const [editIndent, setEditIndent] = useState(null);

  const loadEditIndent = async (indentNo) => {
    try {
      const res = await axios.get(`${BASE_URL}/api/newindent`, {
        params: { page: 1, indentNos: indentNo },
        headers: { Authorization: `Bearer ${token}` }
      });
      setEditIndent(res.data?.data?.[0] || null);
    } catch {
      setEditIndent(null);
    }
  };

  useEffect(() => {
    setEditIndent(null);
    if (editingId && selectedIndent?.indentNo) loadEditIndent(selectedIndent.indentNo);
  }, [editingId, selectedIndent?.indentNo]);

  const handleEditIndentOrder = (order) => {
    setViewMode("orderRequests");
    setShowEntryForm(false);
    setEditingId(order._id);
    setSelectedIndent({
      indentNo: order.indentNo || order.ticketNo || "-",
      location: order.location,
      items: [
        {
          productCode: order.productCode,
          materialType: order.materialType,
          colorFront: order.colorFront,
          colorBack: order.colorBack,
          description: order.description,
          customerName: order.customerName,
          quantity: order.quantity,
          deliveryDate: order.expectedDeliveryDate,
          itemPdfPath: order.itemPdfPath,
          jobSize: order.jobSize,
          lamination: order.lamination,
          jobNo: order.jobNo,
          finish: order.finish,
          sampleType: order.sampleType,
          specification: order.specification,
          paperGroup: order.paperGroup,
          paperSize: order.paperSize,
          millName: order.millName,
          gsm: order.gsm,

          customerPoNo: order.customerPoNo,
          customerPoDate: order.customerPoDate
        }
      ]
    });
    setIndentForm({
      grade: order.grade || "",
      colorFront: order.colorFront ?? "",
      colorBack: order.colorBack ?? "",
      orderType: order.orderType || "",
      remarks: order.remarks || "",
      remarks2: order.remarks2 || "",
      purchaseOrderNo: order.purchaseOrderNo || "",
      poDate: order.poDate?.slice(0, 10) || "",
      planningLocation:
        locations.find(
          (l) =>
            l.locationName?.toLowerCase() ===
            (order.planningLocation || order.userLocations?.[0] || loginLocation || "").toLowerCase()
        )?.locationName || "",
      expectedDeliveryDate: order.expectedDeliveryDate?.slice(0, 10) || "",
      qtyWithWaste: order.quantity ?? "",
      wastePct: order.orderWastePct ?? "",
      estimatedCost: order.estimatedCost ?? "",
      orderNature: order.orderNature || "",
      supplierSplits: order.supplierSplits || []
    });
    setErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleEdit = (order) => {
    if (isIndentOrder(order)) {
      handleEditIndentOrder(order);
      return;
    }
    setViewMode("purchaseOrder");
    setSelectedIndent(null);
    setEditingId(order._id);
    setShowEntryForm(true);

    if (!order.purchaseOrderNo) {
      setOrderCategory("Security");
    } else {
      setOrderCategory("Stationary");
    }

    setForm({
      purchaseOrderNo: order.purchaseOrderNo || "",
      poDate: order.poDate?.slice(0, 10) || "",
      expectedDeliveryDate: order.expectedDeliveryDate?.slice(0, 10) || "",
      productCode: order.productCode,
      materialType: order.materialType,
      description: order.description,
      customerName: order.customerName,
      colorFront: order.colorFront,
      colorBack: order.colorBack,
      wasteQty: order.wasteQty,
      jobSize: order.jobSize,
      inkDetails: order.inkDetails,
      quantity: order.quantity,
      location: order.location?._id,
      orderType: order.orderType || "",
      remarks: order.remarks || "",
      remarks2: order.remarks2 || "",
      itemPdfPath: order.itemPdfPath || ""
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: "Archive this order?",
      text: "An admin can restore it from Archived Records.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      width: "350px",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Archive"
    });

    if (!result.isConfirmed) return;

    try {
      await axios.delete(`${BASE_URL}/api/customer-orders/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      Swal.fire({
        icon: "success",
        title: "Archived",
        text: "Order moved to Archived Records.",
        width: "350px",
        confirmButtonColor: "#3085d6"
      });
      fetchOrders();
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Error deleting order"
      });
    }
  };

  const resubmitPlannerRejectedArtwork = async (order) => {
    const file = artworkResubmitFiles[order._id];
    if (!file) {
      await Swal.fire({ icon: "warning", title: "Choose replacement artwork", text: "Upload the updated artwork before sending it to Planner." });
      return;
    }
    const result = await Swal.fire({
      title: "Send replacement artwork to Planner?",
      text: "The indent will stay unchanged. Planner will receive this artwork for review.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Send to Planner",
      confirmButtonColor: "#0d6efd"
    });
    if (!result.isConfirmed) return;
    setArtworkReturnBusy((prev) => ({ ...prev, [order._id]: true }));
    try {
      const formData = new FormData();
      formData.append("artwork", file);
      await axios.post(`${BASE_URL}/api/customer-orders/${order._id}/resubmit-artwork`, formData, {
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "multipart/form-data" }
      });
      await fetchOrders();
      await fetchArtworkReturnNotifications();
      setArtworkResubmitFiles((prev) => ({ ...prev, [order._id]: null }));
      await Swal.fire({ icon: "success", title: "Sent to Planner", text: "The replacement artwork is waiting for planner review." });
    } catch (err) {
      Swal.fire({ icon: "error", title: "Could not send artwork", text: err.response?.data?.message || "Please try again." });
    } finally {
      setArtworkReturnBusy((prev) => ({ ...prev, [order._id]: false }));
    }
  };

  // ============================
  // NEW INDENT REQUEST HANDLERS
  // ============================
  const handleSelectIndent = (indent) => {
    setShowEntryForm(false);
    setEditingId(null);
    setSelectedIndent(indent);
    setIndentForm({
      grade: indent.items?.[0]?.grade || "",
      colorFront: indent.items?.[0]?.colorFront ?? "",
      colorBack: indent.items?.[0]?.colorBack ?? "",
      orderType: "",
      remarks: "",
      remarks2: "",
      purchaseOrderNo: "",
      poDate: "",
      planningLocation: "",
      expectedDeliveryDate: indent.items[0]?.deliveryDate?.slice(0, 10) || "",
      qtyWithWaste: Number(indent.items[0]?.quantity) || 0,
      wastePct: 0,
      estimatedCost: "",
      orderNature: ""
    });
    setErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const withSupplierRows = (prev, rows) => {
    const base = baseIndentQty();
    const total = rows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
    return {
      ...prev,
      supplierSplits: rows,
      qtyWithWaste: rows.length ? total : base,
      wastePct: rows.length && base > 0 && total > base ? Math.round(((total - base) / base) * 1e8) / 1e6 : 0
    };
  };

  // suppliers ticked / unticked: split the indent quantity equally
  const pickSuppliers = (value) => {
    // sample requests: only supplier names, one common order qty
    if (/^SMP/i.test(String(selectedIndent?.indentNo || ""))) {
      setIndentForm((prev) => ({ ...prev, remarks: value, supplierSplits: [] }));
      setErrors((prev) => ({ ...prev, remarks: "", supplierSplits: "" }));
      return;
    }
    const names = splitSuppliers(value);
    const base = baseIndentQty();
    const each = Math.floor(base / (names.length || 1));
    const rows = names.map((name, i) => {
      const q = i === names.length - 1 ? base - each * (names.length - 1) : each;
      return { name, baseQty: q, quantity: q };
    });
    setIndentForm((prev) => withSupplierRows({ ...prev, remarks: value }, rows));
    setErrors((prev) => ({ ...prev, remarks: "", supplierSplits: "", qtyWithWaste: "", wastePct: "" }));
  };

  const changeSupplierRow = (index, key, value) => {
    const rows = (indentForm.supplierSplits || []).map((r, i) => {
      if (i !== index) return r;
      const next = { ...r, [key]: value };
      if (key === "baseQty" && String(r.quantity) === String(r.baseQty)) next.quantity = value;
      return next;
    });
    setIndentForm((prev) => withSupplierRows(prev, rows));
    setErrors((prev) => ({ ...prev, supplierSplits: "", qtyWithWaste: "" }));
  };

  const handleIndentFormChange = (e) => {
    const { name, value } = e.target;
    setIndentForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "orderType" && value !== "Out Source") {
        next.remarks = "";
        if ((prev.supplierSplits || []).length) {
          next.supplierSplits = [];
          next.qtyWithWaste = baseIndentQty();
          next.wastePct = 0;
        }
      }
      if (name === "orderType" && editingId && value !== prev.orderType) {
        next.remarks = "";          // supplier (Out Source)
        next.planningLocation = ""; // planning location (Inhouse)
      }
      if (name === "orderType" && !editingId) {
        const opts = codeOptionsFor(value).map((o) => o.code);
        const cur = String(selectedIndent?.items?.[0]?.productCode || "");
        next.productCode = opts.includes(cur) ? cur : opts.length === 1 ? opts[0] : "";
      }
      return next;
    });
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const validateIndentForm = () => {
    let newErrors = {};
    if (!indentForm.orderType) newErrors.orderType = "Required";
    if (!indentForm.orderNature) newErrors.orderNature = "Required";
    if (indentForm.orderType === "Out Source" && !indentForm.remarks) newErrors.remarks = "Select at least one supplier";
    const supRows = indentForm.orderType === "Out Source" ? indentForm.supplierSplits || [] : [];
    if (supRows.length) {
      const bad = supRows.some(
        (r) =>
          !Number.isInteger(Number(r.baseQty)) || Number(r.baseQty) <= 0 ||
          !Number.isInteger(Number(r.quantity)) || Number(r.quantity) < Number(r.baseQty)
      );
      if (bad) newErrors.supplierSplits = "Qty must be above 0, and Qty with waste cannot be less than Qty";
      else if (supRows.reduce((s, r) => s + Number(r.baseQty), 0) < baseIndentQty())
        newErrors.supplierSplits = `Supplier Qty cannot be less than ${baseIndentQty()}`;
    }
    const baseQty = baseIndentQty();
    const typedQty = Number(indentForm.qtyWithWaste);
    if (indentForm.qtyWithWaste === "" || indentForm.qtyWithWaste == null) {
      newErrors.qtyWithWaste = "Required";
    } else if (!Number.isInteger(typedQty) || typedQty < baseQty) {
      newErrors.qtyWithWaste = `Enter a whole number, at least ${baseQty}`;
    }
    if (indentForm.wastePct === "" || indentForm.wastePct === null || indentForm.wastePct === undefined) {
      newErrors.wastePct = "Required";
    } else if (!Number.isFinite(Number(indentForm.wastePct)) || Number(indentForm.wastePct) < 0) {
      newErrors.wastePct = "Enter a valid non-negative percentage";
    }
    if (indentForm.estimatedCost !== "" && indentForm.estimatedCost != null) {
      if (!Number.isFinite(Number(indentForm.estimatedCost)) || Number(indentForm.estimatedCost) < 0) {
        newErrors.estimatedCost = "Enter a valid non-negative amount";
      }
    }

    if (indentForm.orderType) {
      if (!indentForm.expectedDeliveryDate)
        newErrors.expectedDeliveryDate = "Required";
      if (!indentForm.poDate) newErrors.poDate = "Required";
    }

    if (
      indentForm.orderType === "Inhouse" &&
      !indentForm.planningLocation
    ) {
      newErrors.planningLocation = "Required";
    }

    if (!editingId && indentForm.orderType) {
      const opts = codeOptionsFor(indentForm.orderType);
      const cur = String(selectedIndent?.items?.[0]?.productCode || "");
      if (opts.length) {
        if (!indentForm.productCode) newErrors.productCode = "Required";
      } else if (/^(9|28|30)/.test(cur)) {
        newErrors.productCode = `No ${seriesOf(indentForm.orderType)} series code yet. Send a request to the SAP Team, then select the code once they add it.`;
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // user types Order Qty (with waste) -> Waste % is worked out from it
  const baseIndentQty = () => {
    const currentOrder = editingId ? orders.find((x) => x._id === editingId) : null;
    if (currentOrder) {
      const wasteFactor = 1 + (Number(currentOrder.orderWastePct) || 0) / 100;
      return Math.round((Number(currentOrder.quantity) || 0) / wasteFactor);
    }
    return Number(selectedIndent?.items?.[0]?.quantity) || 0;
  };

  const handleQtyWithWasteChange = (e) => {
    const v = e.target.value;
    const b = baseIndentQty();
    const q = Number(v);
    let p = "";
    if (v !== "" && b > 0 && Number.isFinite(q)) {
      if (q > b) {
        p = ((q - b) / b) * 100;
        p = Math.floor(p * 1e6) / 1e6;
        // keep the server's own rounding (ceil) landing exactly on the typed qty
        if (Math.ceil(b + (b * p) / 100) > q) p = Math.max(0, p - 1e-6);
      } else {
        p = 0;
      }
    }
    setIndentForm((prev) => ({ ...prev, qtyWithWaste: v, wastePct: p }));
    setErrors((prev) => ({ ...prev, qtyWithWaste: "", wastePct: "" }));
  };

  const handleProcessIndent = async (e) => {
    e.preventDefault();
    if (!selectedIndent) return;
    const pendingStatus = document.getElementById("checkStatusSelect")?.value || (editingId ? editIndent?.checkStatus : selectedIndent.checkStatus);
    if (pendingStatus) {
      Swal.fire({
        icon: "warning",
        title: "Order not saved",
        text: `Status is "${pendingStatus}". Select "No pending" and click Update, then save the order.`
      });
      return;
    }
    if (submitLockRef.current) return;
    if (!validateIndentForm()) return;

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      if (editingId) {
        const o = orders.find((x) => x._id === editingId) || {};
        const fd = new FormData();
        fd.append("productCode", o.productCode || "");
        fd.append("materialType", o.materialType || "");
        fd.append("grade", indentForm.grade || "");
        fd.append("description", o.description || "");
        fd.append("customerName", o.customerName || "");
        fd.append("colorFront", indentForm.colorFront ?? o.colorFront ?? "");
        fd.append("colorBack", indentForm.colorBack ?? o.colorBack ?? "");
        fd.append("wasteQty", o.wasteQty || "");
        fd.append("jobSize", o.jobSize || "");
        fd.append("inkDetails", o.inkDetails || "");
        fd.append("quantity", indentForm.qtyWithWaste || "");
        fd.append("location", o.location?._id || o.location || "");
        fd.append("orderType", indentForm.orderType);
        fd.append("orderNature", indentForm.orderNature || "");
        fd.append("remarks", indentForm.remarks || "");
        fd.append("remarks2", indentForm.remarks2 || "");
        fd.append("itemPdfPath", o.itemPdfPath || "");
        fd.append("user", loggedInUser);

        if (indentForm.purchaseOrderNo)
          fd.append("purchaseOrderNo", indentForm.purchaseOrderNo);
        if (indentForm.poDate) fd.append("poDate", indentForm.poDate);
        fd.append(
          "planningLocation",
          indentForm.orderType === "Inhouse" ? indentForm.planningLocation || "" : ""
        );
        fd.append("orderWastePct", indentForm.wastePct);
        fd.append("supplierSplits", JSON.stringify(indentForm.orderType === "Out Source" ? indentForm.supplierSplits || [] : []));
        if (indentForm.estimatedCost !== "")
          fd.append("estimatedCost", indentForm.estimatedCost);
        if (indentForm.expectedDeliveryDate)
          fd.append("expectedDeliveryDate", indentForm.expectedDeliveryDate);

        await axios.put(`${BASE_URL}/api/customer-orders/${editingId}`, fd, {
          headers: { Authorization: `Bearer ${token}` }
        });

        Swal.fire({
          icon: "success",
          title: "Success",
          text: "Order Updated Successfully",
          width: "350px",
          confirmButtonColor: "#3085d6"
        });
        setSelectedIndent(null);
        setEditingId(null);
        setViewMode("purchaseOrder");
        fetchOrders();
        return;
      }

      const res = await axios.put(
        `${BASE_URL}/api/newindent/process/${selectedIndent._id}`,
        indentForm,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.status === 200) {
        Swal.fire({
          icon: "success",
          title: "Success",
          text: res.data?.orderUpdated
            ? `Existing ticket ${res.data?.orders?.[0]?.ticketNo || ""} updated and sent to Planner for artwork review.`
            : `Order(s) created from Indent ${selectedIndent.indentNo}`,
          width: "350px",
          confirmButtonColor: "#3085d6",
          allowEnterKey: false,
          returnFocus: false
        });

        setSelectedIndent(null);
        setIndentForm({
          grade: "",
          orderType: "",
          remarks: "",
          purchaseOrderNo: "",
          poDate: "",
          expectedDeliveryDate: "",
          wastePct: "",
          estimatedCost: "",
          orderNature: ""
        });
        fetchIndentRequests();
        fetchPendingArtworks();
        fetchOrders();
      }
    } catch (err) {
      console.error("Process Indent Error:", err);
      Swal.fire({
        icon: "error",
        title: "Error",
        text: err.response?.data?.message || "Error processing indent",
        confirmButtonColor: "#d33"
      });
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const exportToExcel = async () => {
    let allRows = [];
    try {
      const res = await axios.get(`${BASE_URL}/api/customer-orders`, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          all: "1",
          po: poSearch,
          ticketNo: ticketNoSearch,
          indentNo: indentNoSearch,
          productCode: productCodeSearch,
          from: fromDate,
          to: toDate,
          orderType: orderTypeFilter,
          customer: customerFilter
        }
      });
      allRows = Array.isArray(res.data) ? res.data : [];
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Could not export orders"
      });
      return;
    }

    let trackingByRef = {};
    try {
      Swal.fire({
        title: "Preparing Excel...",
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
      });

      // keep every URL short: the live server rejects long query strings
      const MAX_QS = 1400;
      const batches = [];
      let cur = { ind: [], dir: [], len: 0 };
      const push = (kind, val) => {
        const add = String(val).length + 1;
        if (cur.len + add > MAX_QS && cur.len > 0) {
          batches.push(cur);
          cur = { ind: [], dir: [], len: 0 };
        }
        cur[kind].push(val);
        cur.len += add;
      };
      [...new Set(allRows.map((order) => order.indentNo).filter(Boolean))]
        .forEach((v) => push("ind", v));
      allRows.filter((order) => !order.indentNo).forEach((order) => push("dir", order._id));
      if (cur.len > 0) batches.push(cur);

      // 4 requests at a time, so the server is not flooded
      for (let i = 0; i < batches.length; i += 4) {
        const responses = await Promise.all(
          batches.slice(i, i + 4).map((b) =>
            axios.get(`${BASE_URL}/api/tracking`, {
              headers: { Authorization: `Bearer ${token}` },
              params: { indentNos: b.ind.join(","), directIds: b.dir.join(",") }
            })
          )
        );
        responses.forEach((response) => {
          (response.data || []).forEach((row) => { trackingByRef[String(row.ref)] = row; });
        });
      }
      Swal.close();
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Could not fetch planner, production, and dispatch details"
      });
      return;
    }

    const data = allRows.map((order) => ({
      "PO Number": order.purchaseOrderNo,
      "Ticket Number": order.ticketNo,
      "Indent No": order.indentNo || "",
      "WO Order Number": trackingByRef[String(order.indentNo || order.ticketNo || order.purchaseOrderNo || order._id)]?.woNo || "",
      "Production Qty": trackingByRef[String(order.indentNo || order.ticketNo || order.purchaseOrderNo || order._id)]?.productionQty || 0,
      "Dispatched Qty": trackingByRef[String(order.indentNo || order.ticketNo || order.purchaseOrderNo || order._id)]?.dispatchedQty || 0,
      "PO Date": order.poDate
        ? new Date(order.poDate).toLocaleDateString("en-IN")
        : "-",
      "Expected Date": order.expectedDeliveryDate
        ? new Date(order.expectedDeliveryDate).toLocaleDateString("en-IN")
        : "-",
      "Product Code": order.productCode,
      "Material": order.materialType,
      "Grade": order.grade || "",
      "Description": order.description,
      "Customer": order.customerName,
      "Job Size": order.jobSize || "",
      "Lamination": order.lamination || "",
"Finish": order.finish || "",
"Job No": order.jobNo || "",
"Sample Type": order.sampleType || "",
"Artwork": order.artwork?.fileName || "",
"Specification": order.specification || "",
      "Paper": [order.paperGroup, order.paperSize, order.millName].filter(Boolean).join(" / "),
      "GSM": order.gsm || "",
      "Quantity": order.quantity,
      "Supplier Qty": (order.supplierSplits || []).map((s) => s.quantity).join(", "),
      "Waste %": order.supplierSplits?.length
        ? order.supplierSplits.map((s) => Number(s.wastePct || 0).toFixed(2)).join(", ")
        : order.orderWastePct || 0,
      "Total Waste %": Number(Number(order.orderWastePct || 0).toFixed(2)),
      "Estimated Cost": order.estimatedCost || 0,
      "Location": order.locationSplits?.length > 1
        ? order.locationSplits.map((l) => `${l.locationName}: ${l.quantity}`).join(" | ")
        : order.location?.locationName || "",
      "Order Type": order.orderType || "",
      "Order Nature": order.orderNature || "",
      "Supplier Name": splitSuppliers(order.remarks).join(", "),
      "Remarks": order.remarks2 || "",
      "User": order.user || "System",
      "Created Date": order.createdAt
        ? new Date(order.createdAt).toLocaleDateString("en-IN")
        : "",
      "Created Time": order.createdAt
        ? new Date(order.createdAt).toLocaleTimeString("en-IN")
        : ""
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Orders");
    const excelBuffer = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array"
    });
    const fileData = new Blob([excelBuffer], {
      type: "application/octet-stream"
    });
    saveAs(fileData, "Customer_Orders.xlsx");
  };

  // every pending artwork version across all indents
  const pendingArtworks = pendingArtworkIndents.flatMap((ind) =>
    ((ind.items && ind.items[0] && ind.items[0].artworkVersions) || [])
      .filter((v) => v.status === "Pending")
      .map((v) => ({ ind, v }))
  );

  // true when the indent may be processed.
  // Production AND sample indents now both need an approved artwork version.
  // Old indents with only a legacy file are allowed.
  // A sample with no artwork uploaded at all is allowed, because there is nothing to approve.
  const artworkApproved = (ind) => {
    if (!ind) return false;
    const it = ind.items?.[0] || {};
    const vers = it.artworkVersions || [];
    if (!vers.length) {
      if (ind.indentType === "sample") return true;
      return Boolean(it.artwork?.filePath);
    }
    return vers.some((v) => v.status === "Approved");
  };

  const reviewArtwork = async (ind, version, action, comment) => {
    const c = String(comment || "").trim();
    if (action === "reject" && !c) {
      Swal.fire({
        icon: "warning",
        title: "Comment required",
        text: "Please write why this artwork is rejected.",
        width: "350px",
        confirmButtonColor: "#3085d6"
      });
      return;
    }
    if (reviewBusy) return;
    setReviewBusy(true);
    try {
      const res = await axios.put(
        `${BASE_URL}/api/newindent/${ind._id}/artwork-review`,
        { version, action, comment: c },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const fresh = await fetchIndentRequests();
      if (selectedIndent && selectedIndent._id === ind._id) {
        const g = groupIndents(fresh).find((x) => x.groupKey === selectedIndent.groupKey);
        if (g) setSelectedIndent(g);
        setArtworkComment("");
      }
      setRowComments((p) => {
        const n = { ...p };
        delete n[`${ind._id}-${version}`];
        return n;
      });
      await fetchPendingArtworks();
      Swal.fire({
        icon: "success",
        title: action === "approve" ? "Approved" : "Rejected",
        width: "350px",
        confirmButtonColor: "#3085d6"
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: err.response?.data?.message || "Error reviewing artwork",
        confirmButtonColor: "#d33"
      });
    } finally {
      setReviewBusy(false);
    }
  };

  const has = (v) => v !== "" && v !== null && v !== undefined;

  const sendNeedInfo = async () => {
    const t = infoMsg.trim();
    if (!t) {
      Swal.fire({
        icon: "warning",
        title: "Message required",
        text: "Please type what information you need.",
        width: "350px",
        confirmButtonColor: "#3085d6"
      });
      return;
    }
    if (reviewBusy || !selectedIndent) return;
    const chatIndent = selectedIndent._group?.[0] || selectedIndent;
    setReviewBusy(true);
    try {
      await axios.post(
        `${BASE_URL}/api/record-chat`,
        { key: chatKeyOf(chatIndent), text: t, requestInfo: true, sourceModule: "customer-dashboard" },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      reloadChatCounts();
      const fresh = await fetchIndentRequests();
      const g = groupIndents(fresh).find((x) => x.groupKey === selectedIndent.groupKey);
      if (g) setSelectedIndent(g);
      setInfoMsg("");
      Swal.fire({ icon: "success", title: "Sent to indenter", width: "350px", confirmButtonColor: "#3085d6" });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: err.response?.data?.message || "Error sending request",
        confirmButtonColor: "#d33"
      });
    } finally {
      setReviewBusy(false);
    }
  };

  // Waste % is entered on the indent form and prefilled from saved orders when editing.
  const shownWaste = () => indentForm.wastePct ?? "";

  // indent quantity + waste %, rounded up (same maths the server uses)
  const orderQtyWithWaste = () => indentForm.qtyWithWaste ?? "";

  const seriesOf = (t) => (t === "Inhouse" ? "28" : t === "Out Source" ? "30" : "");
  const normTxt = (s) => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
  const codeOptionsFor = (type) => {
    const it = selectedIndent?.items?.[0];
    const pre = seriesOf(type);
    if (!it || !pre) return [];
    const options = masterItems
      .filter(
        (m) =>
          normTxt(m.customerName) === normTxt(it.customerName) &&
          normTxt(m.description) === normTxt(it.description) &&
          (String(m.itemCode || "").startsWith(pre) || (String(it.productCode || "").startsWith("9") && String(m.itemCode || "") === String(it.productCode || "")))
      )
      .map((m) => ({ code: String(m.itemCode), jobSize: m.jobSize || "" }));
    if (/^9/.test(String(it.productCode || "")) && !options.some((o) => o.code === String(it.productCode))) {
      options.unshift({ code: String(it.productCode), jobSize: it.jobSize || "" });
    }
    return options;
  };

  // An order type with no matching series code can request one from the SAP Team.
  const needsSap = (type) =>
    ["Inhouse", "Out Source"].includes(type) &&
    !codeOptionsFor(type).some((o) => o.code.startsWith(seriesOf(type))) &&
    /^(9|28|30)/.test(String(selectedIndent?.items?.[0]?.productCode || ""));

  const loadSapReq = async (ind) => {
    if (!ind?._id) return setSapReq(null);
    try {
      const r = await axios.get(`${BASE_URL}/api/sap-code-requests/by-indent/${ind._id}`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { orderType: indentForm.orderType }
      });
      setSapReq(r.data && r.data._id ? r.data : null);
    } catch {
      setSapReq(null);
    }
  };

  const sendSapRequest = async () => {
    if (!selectedIndent || sapBusy) return;
    setSapBusy(true);
    try {
      const r = await axios.post(
        `${BASE_URL}/api/sap-code-requests`,
        { indentId: selectedIndent._id, orderType: indentForm.orderType },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setSapReq(r.data);
      Swal.fire({
        icon: r.data?.mailSent ? "success" : "warning",
        title: r.data?.mailSent ? "Request sent to SAP Team" : "Request saved; email not sent",
        text: r.data?.mailSent ? "An email notification was sent to the configured SAP Team." : "Configure the SAP Code Request TO address in Admin > Mail Settings.",
        width: "350px",
        confirmButtonColor: "#3085d6"
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: err.response?.data?.message || "Could not send request",
        confirmButtonColor: "#d33"
      });
    } finally {
      setSapBusy(false);
    }
  };

  const refreshSap = async () => {
    await fetchMasterItems();
    await loadSapReq(selectedIndent);
  };

  const detailKeyOf = (o) => o.indentNo || o._id;

  const fetchFlowDetail = async (o) => {
    const key = detailKeyOf(o);
    if (flowData[key] && !flowData[key].error) return;
    try {
      const r = await axios.get(`${BASE_URL}/api/tracking/detail`, {
        headers: { Authorization: `Bearer ${token}` },
        params: o.indentNo ? { indentNo: o.indentNo } : { orderId: o._id }
      });
      setFlowData((p) => ({ ...p, [key]: r.data }));
    } catch {
      setFlowData((p) => ({ ...p, [key]: { error: true } }));
    }
  };

  const openTrack = async (order) => {
    const ref = order.indentNo || order.ticketNo || order.purchaseOrderNo || String(order._id);
    setTrackOrder(order);
    setTrackInfo(null);
    setFlowSel("");
    setTrackLoading(true);
    try {
      const r = await axios.get(`${BASE_URL}/api/tracking`, {
        headers: { Authorization: `Bearer ${token}` },
        params: order.indentNo ? { indentNos: order.indentNo } : { directIds: order._id }
      });
      const row = (r.data || []).find((x) => String(x.ref) === String(ref));
      if (row) {
        setTrackInfo({
          ...row,
          stages: (row.stages || []).filter((s) => s.key !== "qc")
        });
      } else {
        setTrackInfo({ notFound: true });
      }
    } catch {
      setTrackInfo({ error: true });
    }
    setTrackLoading(false);
  };

  // Top "Track" button: ask for a number, then open the same track popup
  const refOf = (o) => o.indentNo || o.ticketNo || o.purchaseOrderNo || String(o._id);

  // Top "Track" button: load all orders + their stage into the track table
  const loadTrack = async (p = 1, s = "") => {
    const id = ++trackReq.current;
    setTrackListLoading(true);
    try {
      const allMode = !!(trackStage || trackWo.trim() || trackIndent.trim() || trackOrderType);
      const o = await axios.get(`${BASE_URL}/api/customer-orders`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { page: allMode ? 1 : p, limit: allMode ? 200 : TRACK_PAGE_SIZE, search: s.trim() }
      });
      let rows = o.data?.data || [];
      if (allMode) {
        // Stage / WO filter on: load ALL orders (200 at a time), then filter all of them
        for (let pg = 2; pg <= 50 && rows.length < (o.data?.total || 0); pg++) {
          const more = await axios.get(`${BASE_URL}/api/customer-orders`, {
            headers: { Authorization: `Bearer ${token}` },
            params: { page: pg, limit: 200, search: s.trim() }
          });
          const d = more.data?.data || [];
          if (!d.length) break;
          rows = rows.concat(d);
        }
      }
      const indentNos = [...new Set(rows.map((r) => r.indentNo).filter(Boolean))];
      const directIds = rows.filter((r) => !r.indentNo).map((r) => r._id);
      const MAX_QS = 1400;
      const batches = [];
      let cur = { ind: [], dir: [], len: 0 };
      const push = (kind, val) => {
        const add = String(val).length + 1;
        if (cur.len + add > MAX_QS && (cur.ind.length || cur.dir.length)) {
          batches.push(cur);
          cur = { ind: [], dir: [], len: 0 };
        }
        cur[kind].push(val);
        cur.len += add;
      };
      indentNos.forEach((v) => push("ind", v));
      directIds.forEach((v) => push("dir", v));
      if (cur.ind.length || cur.dir.length) batches.push(cur);
      const t = { data: [] };
      for (let i = 0; i < batches.length; i += 4) {
        const part = await Promise.all(
          batches.slice(i, i + 4).map((b) =>
            axios
              .get(`${BASE_URL}/api/tracking`, {
                headers: { Authorization: `Bearer ${token}` },
                params: { indentNos: b.ind.join(","), directIds: b.dir.join(",") }
              })
              .catch(() => ({ data: [] }))
          )
        );
        part.forEach((r) => {
          if (Array.isArray(r.data)) t.data.push(...r.data);
        });
      }
      if (id !== trackReq.current) return;
      setTrackList(rows);
      setTrackTotal(o.data?.total ?? 0);
      if (!allMode && p === 1) {
        (async () => {
          let ind = 0, tot = 0;
          for (let pg = 1; pg <= 50; pg++) {
            const r = await axios.get(`${BASE_URL}/api/customer-orders`, {
              headers: { Authorization: `Bearer ${token}` },
              params: { page: pg, limit: 200, search: s.trim() }
            });
            const d = r.data?.data || [];
            d.forEach((x) => { tot++; if (x.indentNo) ind++; });
            if (!d.length || tot >= (r.data?.total || 0)) break;
          }
          setTrackSplit({ ind, own: tot - ind });
        })().catch(() => {});
      }
      const m = {};
      (Array.isArray(t.data) ? t.data : []).forEach((r) => {
        m[String(r.ref)] = r;
      });
      setTrackMap(m);
    } catch {
      if (id !== trackReq.current) return;
      setTrackList([]);
      setTrackMap({});
      setTrackTotal(0);
    }
    if (id === trackReq.current) setTrackListLoading(false);
  };

  const handleTopTrack = () => {
    setViewMode("track");
    setShowEntryForm(false);
    setEditingId(null);
    setSelectedIndent(null);
    setTrackPage(1);
    if (viewMode === "track" && trackPage === 1) loadTrack(1, trackSearch);
  };

  const lastTrackKey = useRef("");
  useEffect(() => {
    if (viewMode !== "track") { lastTrackKey.current = ""; return; }
    const all = !!(trackStage || trackWo.trim() || trackIndent.trim() || trackOrderType);
    const key = JSON.stringify([all ? 0 : trackPage, trackSearch, all]);
    const t = setTimeout(() => {
      if (key === lastTrackKey.current) return; // only the page number changed; everything is already loaded
      lastTrackKey.current = key;
      loadTrack(trackPage, trackSearch);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, trackPage, trackSearch, !!(trackStage || trackWo.trim() || trackIndent.trim() || trackOrderType)]);

  useEffect(() => {
    const wo = trackInfo?.woNo;
    if (!wo) return;
    let live = true;
    fetchWoStageTree(wo, token)
      .then((t) => { if (live) setWoTrees((p) => ({ ...p, [wo]: t })); })
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackInfo?.woNo]);

  const groupIndents = (list) => {
    const map = new Map();
    list.forEach((i) => {
      const k = i.groupId || i._id;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(i);
    });
    return [...map.entries()].map(([k, arr]) => ({
      ...arr[0],
      groupKey: k,
      _group: arr,
      indentNo: arr.map((x) => x.indentNo).join(", "),
      items: [{ ...arr[0].items[0],
        quantity: arr.reduce((s, x) => s + (Number(x.items?.[0]?.quantity) || 0), 0) }],
      locationList: arr.map((x) => ({ name: x.location?.locationName || "-", qty: x.items?.[0]?.quantity, date: x.items?.[0]?.deliveryDate }))
    }));
  };

  const LocCell = ({ list }) =>
    list.length === 1 ? list[0].name : (
      <select className="form-select form-select-sm" value="" onChange={() => {}} style={{ minWidth: 150 }}>
        <option value="">{list.length} locations</option>
        {list.map((l, i) => <option key={i} value="" disabled>{l.name}: {l.qty}{l.date ? " (" + new Date(l.date).toLocaleDateString("en-IN") + ")" : ""}</option>)}
      </select>
    );

  const DateCell = ({ list }) => {
    const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "-");
    return list.length <= 1 ? fmt(list[0]?.date) : (
      <select className="form-select form-select-sm" value="" onChange={() => {}} style={{ minWidth: 150 }}>
        <option value="">{list.length} dates</option>
        {list.map((l, i) => <option key={i} value="" disabled>{l.name}: {fmt(l.date)}</option>)}
      </select>
    );
  };

  const orOptions = (fn) =>
    [...new Set(indentRequests.map(fn).filter(Boolean))].sort();
  const orTypeOpts = orOptions((i) => i.items?.[0]?.materialType);
  const orLocOpts = orOptions((i) => i.location?.locationName);
  const orCustOpts = orOptions((i) => i.items?.[0]?.customerName);

  // sample indents live in the Sample tab only
  const isSampleIndent = (i) => String(i.indentType || "").toLowerCase() === "sample";
  const isSampleView = viewMode === "sample";
  const prodGroups = groupIndents(indentRequests.filter((i) => !isSampleIndent(i)));
  const sampleGroups = groupIndents(indentRequests.filter(isSampleIndent));
  const viewGroups = isSampleView ? sampleGroups : prodGroups;

  // artwork status as shown in the table: Pending / Approved / Rejected / None
  const artStatusOf = (ind) => {
    const it = ind.items?.[0] || {};
    const vs = it.artworkVersions || [];
    if (!vs.length) return "None";
    const last =
      [...vs].reverse().find((x) => x.status !== "Superseded") || vs[vs.length - 1];
    return last.status;
  };

  const filteredIndents = viewGroups.filter((i) => {
    if (orFilter.artwork && artStatusOf(i) !== orFilter.artwork) return false;
    if (
      orFilter.indentNo &&
      !String(i.indentNo ?? "")
        .toLowerCase()
        .includes(orFilter.indentNo.trim().toLowerCase())
    )
      return false;
    const it = i.items?.[0] || {};
    if (
      orFilter.productCode &&
      !String(it.productCode ?? "")
        .toLowerCase()
        .includes(orFilter.productCode.trim().toLowerCase())
    )
      return false;
    if (orFilter.productType && it.materialType !== orFilter.productType) return false;
    if (orFilter.location && !i.locationList.some((l) => l.name === orFilter.location)) return false;
    if (orFilter.customer && it.customerName !== orFilter.customer) return false;
    return true;
  });

  const trackAll = !!(trackStage || trackWo.trim() || trackIndent.trim() || trackOrderType);
  const trackFiltered = trackList.filter((o) => {
    const tr = trackMap[String(refOf(o))];
    if (trackOrderType && o.orderType !== trackOrderType) return false;
    if (trackIndent.trim() && !String(o.indentNo || "").toLowerCase().includes(trackIndent.trim().toLowerCase())) {
      return false;
    }
    if (trackWo.trim()) {
      const hay = [tr?.woNo, o.ticketNo].filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(trackWo.trim().toLowerCase())) return false;
    }
    if (trackStage) {
      if (trackStage === "New Indent") return Boolean(o.indentNo);
      
      if (!tr) return false;
      if (trackStage === "Completed") return tr.current === "Completed";
      if (tr.current === "Completed") return false;
      if (tr.current === trackStage) return true;
      const word = trackStage.split(" ")[0].toLowerCase();
      const st = (tr.stages || []).find(
        (s) => s.key === TRACK_STAGE_KEY[trackStage] || String(s.label || "").toLowerCase().includes(word)
      );
      return !!st && ["current", "partial"].includes(st.state);
    }
    return true;
  });
  const trackShown = trackAll ? trackFiltered.slice((trackPage - 1) * TRACK_PAGE_SIZE, trackPage * TRACK_PAGE_SIZE) : trackFiltered;
  const trackCount = trackAll ? trackFiltered.length : trackTotal;
  const trackSplitView = trackAll
    ? { ind: trackFiltered.filter((o) => o.indentNo).length, own: trackFiltered.filter((o) => !o.indentNo).length }
    : trackSplit;

  const truncateText = (text, length = 25) => {
    if (!text) return "-";
    return text.length > length ? text.substring(0, length) + "..." : text;
  };

  const openArtwork = (e, path, name) => {
    e.preventDefault();
    setArtPreview({ url: `${BASE_URL}${path}`, name: name || "Artwork" });
  };
  const isImageFile = (u) => /\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?$/i.test(u || "");
  const savedOrdersForTable = filteredOrders
    .filter((order) => order.status !== "ARTWORK_REJECTED_BY_PLANNER")
    .slice(0, 30);

  return (
    <div
      className="container customer-dashboard-universe"
      style={{
        maxWidth: "100%",
        fontSize: "12.5px"
      }}
    >
      {/* ======================================================================
          PROFESSIONAL TEAL / ORANGE ENTERPRISE THEME
          ====================================================================== */}
      <style>{`
        /* font loaded locally */

        /* ---------- Theme tokens ---------- */
        .customer-dashboard-universe {
          --brand: #e4572e;
          --brand-dark: #c9461f;
          --brand-soft: #fdeee8;
          --teal: #0b3a45;
          --teal-mid: #0f5560;
          --ink: #1f2937;
          --ink-soft: #5b6676;
          --ink-mute: #8a94a3;
          --line: #e3e7ec;
          --line-soft: #eef1f4;
          --surface: #ffffff;
          --page: #f4f6f8;
          --ok: #1f9d6b;
          --warn: #d98a00;
          --danger: #d64545;
        }

        /* ---------- Page backdrop ---------- */
        .customer-dashboard-universe {
          min-height: 100vh;
          padding: 24px 28px 40px;
          color: var(--ink);
          font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, Arial, sans-serif;
          font-size: 14px;
          background: var(--page) !important;
          border: none !important;
          border-radius: 0 !important;
        }

        /* ---------- Hero strip ---------- */
        .po-hero {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: flex-start;
          gap: 14px;
          margin: 0 0 18px;
          padding: 14px 22px;
          border-radius: 8px;
          background: var(--surface);
          border: 1px solid var(--line);
          box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05);
        }
        .po-hero-emblem {
          width: 40px; height: 40px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          color: var(--brand); font-size: 20px;
          background: var(--brand-soft);
          border: 1px solid #f7d3c6;
        }
        .customer-dashboard-universe .dash-hero-title {
          margin: 0;
          color: var(--ink);
          letter-spacing: -0.2px;
          font-size: 20px;
          font-weight: 700;
        }
        .po-user-pill {
          position: absolute; right: 20px; top: 50%; transform: translateY(-50%);
          display: flex; align-items: center; gap: 8px;
          padding: 5px 12px; border-radius: 30px;
          font-size: 13px; font-weight: 600; color: var(--ink);
          background: var(--surface);
          border: 1px solid var(--line);
        }
        .po-user-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ok); }

        /* ---------- Mode toggle (segmented tabs) ---------- */
        .mode-toggle-bar {
          display: flex;
          justify-content: center;
          gap: 4px;
          width: fit-content;
          margin: 0 auto 22px;
          padding: 4px;
          border-radius: 8px;
          background: var(--surface);
          border: 1px solid var(--line);
          box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05);
        }
        .mode-pill-btn {
          border: 1px solid transparent;
          background: transparent;
          color: var(--ink-soft);
          border-radius: 6px;
          padding: 8px 22px;
          font-weight: 600;
          font-size: 14px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .mode-pill-btn:hover { background: var(--page); color: var(--ink); }
        .mode-pill-btn.active {
          color: #ffffff;
          background: var(--brand);
          border-color: var(--brand);
          box-shadow: 0 1px 2px rgba(228, 87, 46, 0.35);
        }
        .mode-pill-btn.warning-active {
          color: #ffffff;
          background: var(--teal);
          border-color: var(--teal);
          box-shadow: 0 1px 2px rgba(11, 58, 69, 0.35);
        }

        /* ---------- Cards ---------- */
        .customer-dashboard-universe .card {
          border: 1px solid var(--line) !important;
          border-radius: 8px !important;
          background: var(--surface) !important;
          box-shadow: 0 1px 3px rgba(16, 24, 40, 0.06) !important;
          overflow: hidden;
        }
        .customer-dashboard-universe .card .card {
          box-shadow: none !important;
        }
        .customer-dashboard-universe .card-header {
          border: 0;
          border-bottom: 1px solid var(--line);
          border-radius: 0 !important;
          background: var(--surface) !important;
          color: var(--ink) !important;
          padding: 14px 20px;
          font-size: 16px;
          font-weight: 700;
          text-align: left !important;
        }
        .customer-dashboard-universe .card-header strong { font-weight: 700; }
        .customer-dashboard-universe .card-header .badge {
          color: var(--brand-dark) !important;
          background: var(--brand-soft) !important;
          border: 1px solid #f7d3c6;
          font-weight: 700;
        }

        .customer-dashboard-universe h4,
        .customer-dashboard-universe h5,
        .customer-dashboard-universe h6 {
          color: var(--ink) !important;
          font-weight: 700;
          padding: 4px 0;
        }

        /* ---------- Inputs / labels ---------- */
        .customer-dashboard-universe .form-label,
        .customer-dashboard-universe small {
          color: var(--ink-soft) !important;
          font-weight: 600;
          font-size: 11.5px;
          letter-spacing: 0.3px;
          text-transform: uppercase;
          margin-bottom: 4px;
        }
        .customer-dashboard-universe small.text-danger { text-transform: none; font-size: 12px; }
        .customer-dashboard-universe .form-control,
        .customer-dashboard-universe .form-select,
        .customer-dashboard-universe textarea {
          min-height: 38px;
          border: 1px solid #cfd6de !important;
          border-radius: 6px;
          background-color: #ffffff !important;
          color: var(--ink);
          font-size: 14px;
          font-weight: 500;
          box-shadow: none;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .customer-dashboard-universe .form-control:focus,
        .customer-dashboard-universe .form-select:focus,
        .customer-dashboard-universe textarea:focus {
          border-color: var(--teal-mid) !important;
          box-shadow: 0 0 0 3px rgba(15, 85, 96, 0.15) !important;
        }
        .customer-dashboard-universe .bg-light {
          border-color: var(--line) !important;
          background: #fafbfc !important;
          border-radius: 8px !important;
        }
        .customer-dashboard-universe .bg-light .border {
          border-color: var(--line) !important;
        }
        .customer-dashboard-universe .text-primary { color: var(--teal-mid) !important; }
        .customer-dashboard-universe .text-muted { color: var(--ink-mute) !important; }

        /* ---------- Buttons ---------- */
        .customer-dashboard-universe .btn {
          border-radius: 6px;
          font-weight: 600;
          font-size: 13.5px;
          min-height: 36px;
          transition: all 0.15s ease;
        }
        .customer-dashboard-universe .btn:hover { transform: none; }
        .customer-dashboard-universe .btn-primary {
          background: var(--brand) !important;
          color: #ffffff !important;
          border: 1px solid var(--brand) !important;
          box-shadow: none;
        }
        .customer-dashboard-universe .btn-primary:hover {
          background: var(--brand-dark) !important;
          border-color: var(--brand-dark) !important;
        }
        .customer-dashboard-universe .btn-info {
          background: #ffffff !important;
          color: var(--teal-mid) !important;
          border: 1px solid var(--teal-mid) !important;
          box-shadow: none;
        }
        .customer-dashboard-universe .btn-info:hover {
          background: var(--teal-mid) !important;
          color: #ffffff !important;
        }
        .customer-dashboard-universe .btn-success {
          background: var(--brand) !important;
          color: #ffffff !important;
          border: 1px solid var(--brand) !important;
          box-shadow: none;
        }
        .customer-dashboard-universe .btn-success:hover {
          background: var(--brand-dark) !important;
          border-color: var(--brand-dark) !important;
        }
        .customer-dashboard-universe .btn-secondary {
          background: #ffffff !important;
          color: var(--ink) !important;
          border: 1px solid #cfd6de !important;
          box-shadow: none;
        }
        .customer-dashboard-universe .btn-secondary:hover { background: var(--page) !important; }
        .customer-dashboard-universe .btn-warning {
          background: #fff7e6 !important;
          color: #9a6200 !important;
          border: 1px solid #f2d291 !important;
          box-shadow: none;
        }
        .customer-dashboard-universe .btn-warning:hover { background: #ffecc2 !important; }
        .customer-dashboard-universe .btn-warning:disabled { opacity: 0.5; }
        .customer-dashboard-universe .btn-danger {
          background: #fdecec !important;
          color: #b42323 !important;
          border: 1px solid #f3c1c1 !important;
          box-shadow: none;
        }
        .customer-dashboard-universe .btn-danger:hover { background: #f9d4d4 !important; }
        .customer-dashboard-universe .btn-sm { min-height: 28px; font-size: 12.5px; border-radius: 6px; }

        /* ---------- Tables ---------- */
        .customer-dashboard-universe .table-responsive {
          background: #ffffff !important;
          border-radius: 0;
        }
        .customer-dashboard-universe table { color: var(--ink); background: #ffffff; margin-bottom: 0; }
        .customer-dashboard-universe thead th {
          background: #f7f9fb !important;
          color: var(--ink-soft) !important;
          border-color: var(--line) !important;
          border-bottom: 1px solid var(--line) !important;
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.4px;
          text-transform: uppercase;
          vertical-align: middle;
          white-space: nowrap;
          text-align: center;
          padding: 12px 10px;
        }
        .customer-dashboard-universe tbody td {
          border-color: var(--line-soft) !important;
          vertical-align: middle;
          text-align: center;
          font-size: 13px;
          font-weight: 500;
          color: var(--ink);
          background: #ffffff;
          padding: 10px;
        }
        .customer-dashboard-universe .table-striped > tbody > tr:nth-of-type(odd) > * {
          --bs-table-accent-bg: transparent;
          background: #ffffff;
        }
        .customer-dashboard-universe tbody tr:nth-child(even) td { background: #fafbfc; }
        .customer-dashboard-universe tbody tr:hover td { background: var(--brand-soft) !important; }

        .customer-dashboard-universe .badge.bg-primary { background: var(--teal-mid) !important; color: #fff !important; }
        .customer-dashboard-universe .badge.bg-warning { background: #fff3d6 !important; color: #8a5a00 !important; }
        .customer-dashboard-universe .badge.bg-info { background: #e3f1f4 !important; color: var(--teal-mid) !important; }
        .customer-dashboard-universe .badge { font-weight: 600; border-radius: 4px; padding: 5px 9px; }

        .cell-expandable {
          cursor: pointer;
          color: var(--teal-mid);
          font-weight: 600;
          text-decoration: underline dotted;
        }
        .cell-expandable:hover { color: var(--brand); }

        /* ===== Purchase Order Entry: split form ===== */
        .po-split {
          display: flex;
          background: #ffffff;
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid var(--line);
          box-shadow: 0 2px 8px rgba(16, 24, 40, 0.07);
          margin: 0 auto 22px;
          max-width: 1000px;
        }

        .po-side {
          flex: 0 0 31%;
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 24px 24px;
          color: #ffffff;
          background: linear-gradient(170deg, #0b3a45 0%, #0f5560 100%);
        }
        .po-side::before {
          content: ''; position: absolute; width: 260px; height: 260px; border-radius: 50%;
          right: -110px; top: -90px; background: rgba(255, 255, 255, 0.06);
        }
        .po-side::after {
          content: ''; position: absolute; width: 200px; height: 200px; border-radius: 50%;
          left: -90px; bottom: -80px; background: rgba(228, 87, 46, 0.18);
        }
        .po-side > * { position: relative; z-index: 1; }

        .po-side-brand {
          font-weight: 700;
          font-size: 0.72rem;
          letter-spacing: 1px;
          text-transform: uppercase;
          color: #ffb59c;
        }

        .po-side-hero h2 {
          margin: 0;
          color: #ffffff !important;
          font-size: 1.35rem;
          font-weight: 600;
          line-height: 1.15;
          padding: 0;
        }

        .po-side-hero h1 {
          margin: 0 0 12px;
          color: #ffffff;
          font-size: 2.5rem;
          font-weight: 700;
          line-height: 1;
          letter-spacing: -0.5px;
        }

        .po-side-hero p {
          margin: 0;
          max-width: 210px;
          font-size: 0.72rem;
          line-height: 1.55;
          color: #c9dde1;
        }

        .po-side-foot {
          color: #ffb59c;
          font-size: 0.7rem;
          font-weight: 700;
          letter-spacing: 0.8px;
          text-transform: uppercase;
        }

        .po-main {
          flex: 1;
          min-width: 0;
          padding: 22px 28px 20px;
          background: #ffffff;
        }

        .po-heading {
          text-align: left;
          color: var(--ink);
          font-size: 1.1rem;
          font-weight: 700;
          letter-spacing: 0;
          text-transform: none;
          padding-bottom: 10px;
          margin-bottom: 14px;
          border-bottom: 1px solid var(--line);
        }

        .po-section {
          color: var(--ink);
          font-size: 0.8rem;
          font-weight: 700;
          margin: 14px 0 8px;
          padding-left: 8px;
          border-left: 3px solid var(--brand);
        }

        .po-radio-row {
          display: flex;
          gap: 20px;
          align-items: center;
          margin-bottom: 6px;
        }

        .po-radio-row label {
          color: var(--ink);
          font-size: 0.8rem;
          font-weight: 600;
        }
        .po-radio-row .po-section { margin: 0; }
        .customer-dashboard-universe .form-check-input:checked {
          background-color: var(--brand);
          border-color: var(--brand);
        }
        .customer-dashboard-universe .form-check-input:focus {
          border-color: var(--brand);
          box-shadow: 0 0 0 3px rgba(228, 87, 46, 0.18);
        }

        .po-field {
          position: relative;
          display: flex;
          align-items: center;
          min-height: 38px;
          background: #ffffff;
          border: 1px solid #cfd6de;
          border-radius: 6px;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }

        .po-field:focus-within {
          border-color: var(--teal-mid);
          box-shadow: 0 0 0 3px rgba(15, 85, 96, 0.15);
        }

        .po-field-icon {
          position: absolute;
          left: 10px;
          color: var(--ink-mute);
          font-size: 0.88rem;
          pointer-events: none;
        }

        .po-field .po-input {
          width: 100%;
          min-height: 36px;
          padding: 6px 8px 6px 32px;
          border: none !important;
          outline: none;
          background: transparent !important;
          box-shadow: none !important;
          color: var(--ink);
          font-family: inherit;
          font-size: 0.82rem;
          font-weight: 500;
          border-radius: 6px;
        }
        .po-field .po-input[readonly] { color: var(--ink-soft); background: #f7f9fb !important; }

        .po-field select.po-input {
          appearance: none;
          -webkit-appearance: none;
          cursor: pointer;
          padding-right: 28px;
        }

        .po-field select.po-input:disabled {
          cursor: not-allowed;
          opacity: 0.7;
        }

        .po-field textarea.po-input {
          resize: vertical;
          padding-top: 10px;
        }

        .po-field input[type="file"].po-input {
          padding-top: 8px;
          font-weight: 500;
        }

        .po-caret {
          position: absolute;
          right: 10px;
          font-size: 0.7rem;
          color: var(--ink-mute);
          pointer-events: none;
        }

        .po-field-label {
          position: absolute;
          left: 32px;
          top: 50%;
          transform: translateY(-50%);
          padding: 0 4px;
          background: #ffffff;
          color: var(--ink-mute);
          font-size: 0.78rem;
          font-weight: 500;
          pointer-events: none;
          transition: all 0.15s ease;
          white-space: nowrap;
        }

        .po-field.po-area .po-field-label { top: 17px; }
        .po-field.po-area .po-field-icon { top: 11px; }

        .po-field:focus-within .po-field-label,
        .po-field.is-floated .po-field-label {
          top: 0;
          left: 24px;
          font-size: 0.64rem;
          font-weight: 700;
          letter-spacing: 0.4px;
          text-transform: uppercase;
          color: var(--teal-mid);
        }

        .po-req { color: var(--danger); }

        .po-err {
          color: var(--danger) !important;
          font-size: 0.72rem;
          font-weight: 600;
          margin-top: 3px;
        }

        .po-submit {
          display: block;
          width: 42%;
          min-width: 190px;
          margin: 18px auto 4px;
          padding: 10px;
          font-size: 0.84rem;
          border: 1px solid var(--brand);
          border-radius: 6px;
          color: #ffffff;
          font-family: inherit;
          font-weight: 700;
          letter-spacing: 0.6px;
          text-transform: uppercase;
          background: var(--brand);
          box-shadow: 0 1px 2px rgba(228, 87, 46, 0.35);
          transition: all 0.15s ease;
        }

        .po-submit:hover { background: var(--brand-dark); border-color: var(--brand-dark); }
        .po-submit:active { transform: translateY(1px); }
        .po-submit:disabled { opacity: 0.6; cursor: not-allowed; }

        @media (max-width: 992px) {
          .po-split { flex-direction: column; }
          .po-side { flex: none; min-height: 160px; padding: 20px; gap: 14px; }
          .po-side-hero h2 { font-size: 1.3rem; }
          .po-side-hero h1 { font-size: 2.2rem; margin-bottom: 6px; }
          .po-main { padding: 22px 16px; }
          .po-submit { width: 100%; }
        }

        /* ===== Filters bar ===== */
        .po-filter {
          background: var(--surface);
          border: 1px solid var(--line);
          border-radius: 8px;
          box-shadow: 0 1px 3px rgba(16, 24, 40, 0.06);
          padding: 12px 18px 16px;
          margin-bottom: 18px;
        }

        .po-filter-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding-bottom: 10px;
          margin-bottom: 14px;
          border-bottom: 1px solid var(--line);
        }

        .po-filter-title {
          display: flex;
          align-items: center;
          gap: 8px;
          color: var(--ink);
          font-size: 0.95rem;
          font-weight: 700;
        }

        .po-filter-title i {
          width: 26px; height: 26px; border-radius: 6px;
          display: inline-flex; align-items: center; justify-content: center;
          color: var(--brand); font-size: 0.78rem;
          background: var(--brand-soft);
          border: 1px solid #f7d3c6;
        }

        .po-filter-count {
          background: var(--page);
          color: var(--ink-soft);
          border: 1px solid var(--line);
          border-radius: 999px;
          padding: 3px 12px;
          font-size: 0.72rem;
          font-weight: 600;
        }

        .po-fbtn {
          flex: 1 1 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          min-height: 38px;
          padding: 0 12px;
          border-radius: 6px;
          font-family: inherit;
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.3px;
          white-space: nowrap;
          transition: all 0.15s ease;
        }

        .po-fbtn:active { transform: translateY(1px); }

        .po-fbtn.export {
          color: #ffffff;
          background: var(--brand);
          border: 1px solid var(--brand);
          box-shadow: 0 1px 2px rgba(228, 87, 46, 0.35);
        }
        .po-fbtn.export:hover { background: var(--brand-dark); border-color: var(--brand-dark); }

        .po-fbtn.clear {
          background: #ffffff;
          color: var(--ink);
          border: 1px solid #cfd6de;
        }

        .po-fbtn.clear:hover { background: var(--page); border-color: var(--teal-mid); color: var(--teal-mid); }

        /* ---------- Hide number spinners ---------- */
        .customer-dashboard-universe input[type="text" inputMode="decimal"]::-webkit-outer-spin-button,
        .customer-dashboard-universe input[type="text" inputMode="decimal"]::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        .customer-dashboard-universe input[type="text" inputMode="decimal"] {
          -moz-appearance: textfield;
          appearance: textfield;
        }

        /* ---------- Track popup ---------- */
        .trk-overlay{position:fixed;inset:0;z-index:1996;display:flex;align-items:center;justify-content:center;background:rgba(11,58,69,.55);backdrop-filter:blur(3px)}
        .trk-modal{width:94vw;max-width:1400px;max-height:90vh;overflow:auto;background:#fff;border-radius:12px;border-top:4px solid #e4572e;box-shadow:0 20px 60px rgba(0,0,0,.35);padding:18px 24px 24px}
        .trk-flow-title{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:14px}
        .trk-flow-h{font-size:13px;text-transform:uppercase;letter-spacing:.6px;padding-left:8px;border-left:3px solid #e4572e;margin-right:6px}
        .trk-chip{padding:3px 12px;border-radius:999px;background:#f4f6f8;border:1px solid #e3e7ec;font-size:12px}
        .trk-chip.trk-now{background:#fde3d8;border-color:#f5b9a1}
        .trk-cards{display:flex;gap:10px;overflow-x:auto;padding:2px 2px 10px}
        .trk-card{cursor:pointer;flex:1 1 0;min-width:170px;background:var(--c-bg,#f4f6f8);border:1px solid var(--c-bd,#b8c0cb);border-top:4px solid var(--c-bd,#b8c0cb);border-radius:8px;padding:10px 12px}
        .trk-card>b{display:block;font-size:13px;margin-bottom:6px;padding-bottom:5px;border-bottom:1px dashed rgba(0,0,0,.18)}
        .trk-ln{font-size:12px;line-height:1.55;color:#000}
        .customer-dashboard-universe .gl-group{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:13px;font-weight:700;padding-left:8px;border-left:3px solid #e4572e}
        .customer-dashboard-universe .gl-group i{color:#e4572e}
        @media(max-width:768px){.trk-cards{flex-direction:column}.trk-card{min-width:0}}

        /* ---------- Stage stepper ---------- */
        .stp-wrap { display: inline-block; text-align: left; padding: 2px 4px; }
        .stp-row { display: flex; align-items: center; }
        .stp-item { display: flex; align-items: center; }
        .stp-dot {
          width: 14px; height: 14px; border-radius: 50%;
          box-sizing: border-box; background: #ffffff; border: 2px solid #c5ccd5;
        }
        .stp-dot.stp-done { background: #1f9d6b; border-color: #1f9d6b; }
        .stp-dot.stp-current {
          background: #ffffff; border-color: #e4572e;
          box-shadow: 0 0 0 3px rgba(228, 87, 46, 0.22);
        }
        .stp-dot.stp-partial { background: #fff3d6; border-color: #d98a00; }
        .stp-dot.stp-stopped { background: #fbdcdc; border-color: #d64545; }
        .stp-line { width: 24px; height: 3px; background: #dfe3e8; }
        .stp-line.stp-line-done { background: #1f9d6b; }
        .stp-label { margin-top: 5px; font-size: 12px; font-weight: 500; color: #000000; white-space: nowrap; }

        /* ---------- Scrollbars ---------- */
        .customer-dashboard-universe .table-responsive::-webkit-scrollbar { height: 8px; width: 8px; }
        .customer-dashboard-universe .table-responsive::-webkit-scrollbar-thumb { background: #c5ccd5; border-radius: 8px; }
        .customer-dashboard-universe .table-responsive::-webkit-scrollbar-track { background: #f1f3f6; }

        @media (max-width: 768px) {
          .customer-dashboard-universe { padding: 14px; }
          .customer-dashboard-universe .dash-hero-title { font-size: 18px; }
          .po-user-pill { position: static; transform: none; }
          .po-hero { flex-wrap: wrap; }
        }

        /* ---------- Small field icons (Order Requests form, CSS-only) ---------- */
.customer-dashboard-universe select.form-select {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a94a3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 14px;
  padding-right: 30px !important;
  appearance: none; -webkit-appearance: none;
}

.customer-dashboard-universe select.form-select[name="orderType"] {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a94a3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='9' y='2' width='6' height='6' rx='1'/%3E%3Crect x='2' y='16' width='6' height='6' rx='1'/%3E%3Crect x='16' y='16' width='6' height='6' rx='1'/%3E%3Cpath d='M12 8v4M5 16v-4h14v4'/%3E%3C/svg%3E"), url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a94a3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat, no-repeat;
  background-position: 10px center, right 10px center;
  background-size: 15px, 14px;
  padding-left: 33px !important;
  padding-right: 30px !important;
  appearance: none; -webkit-appearance: none;
}

.customer-dashboard-universe input.form-control[name="purchaseOrderNo"] {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a94a3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/%3E%3Cpath d='M14 2v6h6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: 10px center;
  background-size: 15px;
  padding-left: 33px !important;
}

.customer-dashboard-universe input.form-control[type="date"] {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a94a3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='4' width='18' height='18' rx='2'/%3E%3Cpath d='M16 2v4M8 2v4M3 10h18'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: 10px center;
  background-size: 15px;
  padding-left: 33px !important;
}

.customer-dashboard-universe textarea.form-control[name="remarks"] {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a94a3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 3h15v13H1zM16 8h4l3 3v5h-7z'/%3E%3Ccircle cx='5.5' cy='18.5' r='2'/%3E%3Ccircle cx='18.5' cy='18.5' r='2'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: 10px 11px;
  background-size: 15px;
  padding-left: 33px !important;
}

.customer-dashboard-universe textarea.form-control[name="remarks2"] {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a94a3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: 10px 11px;
  background-size: 15px;
  padding-left: 33px !important;
}

        .customer-dashboard-universe .po-field-icon { font-size: 0.78rem !important; }

        /* =====================================================================
           PLANNER PAGE LOOK: font, sizes, black text, light buttons,
           column header colour (appended override, no logic change)
           ===================================================================== */
        .customer-dashboard-universe {
          --ink: #000000;
          --ink-soft: #000000;
          --ink-mute: #000000;
          --field-line: #cfd6de;
          --teal-soft: #e3f1f4;
          font-size: 12.5px !important;
        }

        /* headings / helper text */
        .customer-dashboard-universe h4 { font-size: 16px; }
        .customer-dashboard-universe h5 { font-size: 14px; }
        .customer-dashboard-universe h6 { font-size: 13px; }
        .customer-dashboard-universe small,
        .customer-dashboard-universe .small { font-size: 11.5px; color: #000000 !important; }
        .customer-dashboard-universe .form-label { font-size: 11.5px; }
        .customer-dashboard-universe .text-primary,
        .customer-dashboard-universe .text-muted,
        .customer-dashboard-universe .text-dark { color: #000000 !important; }
        .customer-dashboard-universe .card-header { font-size: 14px; }
        .customer-dashboard-universe .dash-hero-title { font-size: 18px; }

        /* top mode tabs: smaller, black text, light selected fill */
        .customer-dashboard-universe .mode-pill-btn { font-size: 12px; padding: 5px 14px; color: #000000; }
        .customer-dashboard-universe .mode-pill-btn:hover { color: #000000; }
        .customer-dashboard-universe .mode-pill-btn.active {
          background: #fde3d8; border-color: #f5b9a1; color: #000000; box-shadow: none;
        }
        .customer-dashboard-universe .mode-pill-btn.warning-active {
          background: #d5e9ee; border-color: #a9cdd6; color: #000000; box-shadow: none;
        }

        /* buttons: size + light colours, black text */
        .customer-dashboard-universe .btn { font-size: 12px; min-height: 32px; color: #000000; }
        .customer-dashboard-universe .btn-sm { font-size: 11px; min-height: 26px; }
        .customer-dashboard-universe .btn-primary,
        .customer-dashboard-universe .btn-success {
          background: #fde3d8 !important; border: 1px solid #f5b9a1 !important; color: #000000 !important;
        }
        .customer-dashboard-universe .btn-primary:hover,
        .customer-dashboard-universe .btn-success:hover {
          background: #fbd0bf !important; border-color: #f0a48a !important; color: #000000 !important;
        }
        .customer-dashboard-universe .btn-info {
          background: #e8f3f6 !important; border: 1px solid #b9d6dd !important; color: #000000 !important;
        }
        .customer-dashboard-universe .btn-info:hover {
          background: #d5e9ee !important; color: #000000 !important;
        }
        .customer-dashboard-universe .btn-secondary { color: #000000 !important; }
        .customer-dashboard-universe .btn-warning { background: #fff3d6 !important; color: #000000 !important; }
        .customer-dashboard-universe .btn-danger { background: #fdecec !important; color: #000000 !important; }
        .customer-dashboard-universe .po-fbtn { font-size: 12px; min-height: 34px; }
        .customer-dashboard-universe .po-fbtn.export {
          background: #fde3d8; border-color: #f5b9a1; color: #000000; box-shadow: none;
        }
        .customer-dashboard-universe .po-fbtn.export:hover {
          background: #fbd0bf; border-color: #f0a48a;
        }
        .customer-dashboard-universe .po-fbtn.clear { color: #000000; }
        .customer-dashboard-universe .po-submit { font-size: 12.5px; }

        /* badges */
        .customer-dashboard-universe .badge.bg-primary { background: #d5e9ee !important; color: #000000 !important; }
        .customer-dashboard-universe .badge.bg-warning { color: #000000 !important; }
        .customer-dashboard-universe .badge.bg-info { color: #000000 !important; }
        .customer-dashboard-universe .badge { font-size: 11px; }
        .customer-dashboard-universe .cell-expandable { color: #000000; }

        /* tables: column heading colour (slightly darker teal), black text */
        .customer-dashboard-universe table { font-size: 12px; }
        .customer-dashboard-universe thead th {
          background: #a9d0d9 !important;
          color: #000000 !important;
          border: 1px solid #8fbcc7 !important;
          font-size: 10.5px;
          font-weight: 700;
          padding: 9px 10px;
        }
        .customer-dashboard-universe tbody td { font-size: 12px; color: #000000; padding: 7px 10px; }

        /* split entry form (same as Planner Create Work Order) */
        .customer-dashboard-universe .po-heading { font-size: 17px; }
        .customer-dashboard-universe .po-section { font-size: 13px; color: #000000; }
        .customer-dashboard-universe .po-side-brand { font-size: 11.5px; }
        .customer-dashboard-universe .po-side-hero h2 { font-size: 21px; }
        .customer-dashboard-universe .po-side-hero h1 { font-size: 38px; }
        .customer-dashboard-universe .po-side-hero p { font-size: 12px; }
        .customer-dashboard-universe .po-side-foot { font-size: 11px; }
        .customer-dashboard-universe .po-radio-row label { font-size: 12.5px; color: #000000; }

        /* floating-label fields */
        .customer-dashboard-universe .po-field { min-height: 36px; }
        .customer-dashboard-universe .po-field .po-input { font-size: 0.8rem; min-height: 34px; color: #000000; }
        .customer-dashboard-universe .po-field-icon { font-size: 0.8rem !important; }
        .customer-dashboard-universe .po-field-label { font-size: 0.8rem; color: #000000; }
        .customer-dashboard-universe .po-field:focus-within .po-field-label,
        .customer-dashboard-universe .po-field.is-floated .po-field-label { font-size: 0.62rem; color: #000000; }
        .customer-dashboard-universe .po-err { font-size: 0.7rem; }
        .customer-dashboard-universe .form-control,
        .customer-dashboard-universe .form-select,
        .customer-dashboard-universe textarea { font-size: 12.5px; color: #000000; }

        /* filter bar heading */
        .customer-dashboard-universe .po-filter-title { font-size: 13.5px; }
        .customer-dashboard-universe .po-filter-count { font-size: 11px; color: #000000; }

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
        @keyframes pgpop {
          from { opacity: 0; transform: translatey(16px) scale(0.98); }
          to   { opacity: 1; transform: translatey(0) scale(1); }
        }
        @keyframes pgslideright {
          from { opacity: 0; transform: translatex(-18px); }
          to   { opacity: 1; transform: translatex(0); }
        }
        @keyframes pgrow {
          from { opacity: 0; transform: translatey(8px); }
          to   { opacity: 1; transform: translatey(0); }
        }

        /* page container */
        .customer-dashboard-universe {
          animation: pgfadeup 0.45s ease-out backwards;
        }

        /* top tabs */
        .customer-dashboard-universe .mode-toggle-bar {
          animation: pgfadedown 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.1s backwards;
        }

        /* entry form (also plays each time it opens) */
        .customer-dashboard-universe .po-split {
          animation: pgpop 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.2s backwards;
        }
        .customer-dashboard-universe .po-side {
          animation: pgslideright 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.35s backwards;
        }
        .customer-dashboard-universe .po-main .po-heading,
        .customer-dashboard-universe .po-main .po-radio-row,
        .customer-dashboard-universe .po-main .po-section,
        .customer-dashboard-universe .po-main .row {
          animation: pgfadeup 0.45s ease-out backwards;
        }
        .customer-dashboard-universe .po-main .po-heading   { animation-delay: 0.40s; }
        .customer-dashboard-universe .po-main .po-radio-row { animation-delay: 0.46s; }
        .customer-dashboard-universe .po-main .row          { animation-delay: 0.52s; }
        .customer-dashboard-universe .po-main .po-section   { animation-delay: 0.58s; }
        .customer-dashboard-universe .po-submit {
          animation: pgfadeup 0.45s ease-out 0.7s backwards;
        }

        /* filters + tables */
        .customer-dashboard-universe .po-filter {
          animation: pgfadeup 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.3s backwards;
        }
        .customer-dashboard-universe .card {
          animation: pgfadeup 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.4s backwards;
        }
        .customer-dashboard-universe .card .card { animation: none; }

        /* table rows: quick stagger on the first rows */
        .customer-dashboard-universe tbody tr { animation: pgrow 0.35s ease-out backwards; }
        .customer-dashboard-universe tbody tr:nth-child(1)  { animation-delay: 0.55s; }
        .customer-dashboard-universe tbody tr:nth-child(2)  { animation-delay: 0.60s; }
        .customer-dashboard-universe tbody tr:nth-child(3)  { animation-delay: 0.65s; }
        .customer-dashboard-universe tbody tr:nth-child(4)  { animation-delay: 0.70s; }
        .customer-dashboard-universe tbody tr:nth-child(5)  { animation-delay: 0.75s; }
        .customer-dashboard-universe tbody tr:nth-child(6)  { animation-delay: 0.80s; }
        .customer-dashboard-universe tbody tr:nth-child(7)  { animation-delay: 0.85s; }
        .customer-dashboard-universe tbody tr:nth-child(8)  { animation-delay: 0.90s; }
        .customer-dashboard-universe tbody tr:nth-child(n+9) { animation-delay: 0.95s; }

        .customer-dashboard-universe tbody tr,
        .customer-dashboard-universe .card,
        .customer-dashboard-universe .po-filter {
          animation: none !important;
        }
        .art-review-scroll thead th { position: sticky; top: 0; z-index: 2; }

        @media (prefers-reduced-motion: reduce) {
          .customer-dashboard-universe,
          .customer-dashboard-universe * {
            animation: none !important;
          }
        }
      `}</style>

      {recChat && (
        <RecordChat
          chatKey={recChat.key}
          title={recChat.title}
          me={loggedInUser}
          moduleKey="customer-dashboard"
          onClose={() => setRecChat(null)}
          onSent={reloadChatCounts}
        />
      )}

      {/* Artwork popup */}
      {artPreview && (
        <div
          className="trk-overlay"
          style={{ zIndex: 2100 }}
          onClick={() => setArtPreview(null)}
        >
          <div
            className="trk-modal"
            style={{ display: "flex", flexDirection: "column", height: "90vh", maxWidth: 1100 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex align-items-center gap-2 mb-2">
              <b className="text-truncate">{artPreview.name}</b>
              <a
                href={artPreview.url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm btn-info ms-auto"
              >
                Open in new tab
              </a>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => setArtPreview(null)}
              >
                Close
              </button>
            </div>
            <div style={{ flex: 1, minHeight: 0, background: "#f4f6f8", borderRadius: 8, overflow: "auto", textAlign: "center" }}>
              {isImageFile(artPreview.url) ? (
                <img
                  src={artPreview.url}
                  alt={artPreview.name}
                  style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                />
              ) : (
                <iframe
                  title={artPreview.name}
                  src={artPreview.url}
                  style={{ width: "100%", height: "100%", border: 0 }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Track popup */}
      {trackOrder && (
        <div className="trk-overlay" onClick={() => setTrackOrder(null)}>
          <div className="trk-modal" onClick={(e) => e.stopPropagation()}>
            <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
              <b>
                {trackOrder.indentNo ||
                  trackOrder.ticketNo ||
                  trackOrder.purchaseOrderNo ||
                  "-"}
              </b>
              <span>
                {trackOrder.customerName} -{" "}
                {trackOrder.description || trackOrder.productCode}
              </span>
              {trackInfo?.woNo ? (
                <button
                  type="button"
                  className="btn btn-sm btn-success ms-auto"
                  onClick={() => setChartWo(trackInfo.woNo)}
                >
                  Chart
                </button>
              ) : null}
              <button
                type="button"
                className={`btn btn-sm btn-danger ${trackInfo?.woNo ? "" : "ms-auto"}`}
                onClick={() => setTrackOrder(null)}
              >
                Close
              </button>
            </div>

            {trackLoading ? (
              <div className="py-3">Loading...</div>
            ) : trackInfo?.error ? (
              <div className="py-3">Could not load tracking.</div>
            ) : !trackInfo || trackInfo.notFound ? (
              <div className="py-3">No tracking found for this order.</div>
            ) : (
              (() => {
                const fl = trackInfo;
                const CL = {
                  done: ["#d9f2e6", "#1f9d6b"],
                  partial: ["#fff3d6", "#d98a00"],
                  current: ["#fde3d8", "#e4572e"],
                  stopped: ["#fbdcdc", "#d64545"]
                };
                return (
                  <div>
                    {chartWo && chartWo === fl.woNo && (
                      <WoStageChartModal
                        woNo={chartWo}
                        tree={woTrees[chartWo]}
                        onClose={() => setChartWo(null)}
                      />
                    )}
                    <div className="trk-flow-title">
                      <b className="trk-flow-h">Order flow</b>
                      {fl.woNo ? <span className="trk-chip">WO <b>{fl.woNo}</b></span> : null}
                      {fl.poNo ? <span className="trk-chip">PO <b>{fl.poNo}</b></span> : null}
                      <span className="trk-chip trk-now">Now: <b>{cardLabel(fl.current)}</b></span>
                    </div>
                    {(() => {
                      const dk = detailKeyOf(trackOrder);
                      if (!flowSel.startsWith(dk + "|")) return null;
                      const tab = flowSel.split("|")[1];
                      const d = flowData[dk];
                      let body = <div className="py-2">Loading...</div>;
                      if (d && d.error) body = <div className="py-2">Could not load details.</div>;
                      else if (d) {
                        if (tab === "indent") body = <FlowKV doc={d.indent} />;
                        else if (tab === "po") body = <FlowMulti docs={d.orders || (d.order ? [d.order] : [])} />;
                        else if (tab === "planner") body = <FlowMulti docs={d.workOrders || (d.workOrder ? [d.workOrder] : [])} />;
                        else if (tab === "production") body = <FlowList docs={d.production} />;
                        else if (tab === "dispatch")
                          body = (
                            <FlowList
                              docs={(d.dispatch || []).map((x) => ({
                                ...x,
                                location:
                                  locations.find((l) => String(l._id) === String(x.location))?.locationName ||
                                  x.location
                              }))}
                            />
                          );
                      }
                      return (
                        <div
                          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center" }}
                          onClick={() => setFlowSel("")}
                        >
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{ background: "#fff", borderRadius: 8, width: "94vw", maxWidth: 1400, maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 10px 40px rgba(0,0,0,.3)" }}
                          >
                            <div className="d-flex align-items-center gap-3 px-3 py-2" style={{ borderBottom: "1px solid #e3e7ec" }}>
                              <b style={{ fontSize: 15 }}>{trackOrder.indentNo || trackOrder.ticketNo || trackOrder.purchaseOrderNo || "-"}</b>
                              {fl.woNo ? <span>WO <b>{fl.woNo}</b></span> : null}
                              {fl.poNo ? <span>PO <b>{fl.poNo}</b></span> : null}
                              <span>{fl.customer}</span>
                              <button type="button" className="btn btn-sm btn-danger ms-auto" onClick={() => setFlowSel("")}>
                                Close
                              </button>
                            </div>
                            <div className="d-flex flex-wrap gap-1 px-3 pt-2 pb-2">
                              {fl.woNo ? (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success"
                                  style={{ fontWeight: 700 }}
                                  onClick={() => setChartWo(fl.woNo)}
                                >
                                  Chart
                                </button>
                              ) : null}
                              {fl.stages.map((x) => (
                                <button
                                  key={x.key}
                                  type="button"
                                  className="btn btn-sm"
                                  style={{
                                    fontWeight: 600,
                                    background: x.key === tab ? "#0f5560" : "#b9d6dd",
                                    color: x.key === tab ? "#fff" : "#000",
                                    border: "1px solid " + (x.key === tab ? "#0b3a45" : "#8fbcc7")
                                  }}
                                  onClick={() => {
                                    setFlowSel(dk + "|" + x.key);
                                    fetchFlowDetail(trackOrder);
                                  }}
                                >
                                  {cardLabel(x.label)}
                                </button>
                              ))}
                            </div>
                            <div className="px-3 pb-3" style={{ overflow: "auto", flex: 1 }}>{body}</div>
                          </div>
                        </div>
                      );
                    })()}
                    <div className="trk-cards">
                      {fl.stages.map((st) => {
                        const stS =
                          st.key === "production" && woTrees[fl.woNo]?.complete
                            ? "done"
                            : st.state;
                        const c = CL[stS] || ["#f4f6f8", "#b8c0cb"];
                        return (
                          <div
                            key={st.key}
                            className="trk-card"
                            title="Double-click for details"
                            onDoubleClick={() => {
                              setFlowSel(detailKeyOf(trackOrder) + "|" + st.key);
                              fetchFlowDetail(trackOrder);
                            }}
                            style={{ "--c-bg": c[0], "--c-bd": c[1] }}
                          >
                            <b style={{ color: c[1] }}>{cardLabel(st.label)}</b>
                            {st.lines.map((ln, q) => (
                              <div key={q} className="trk-ln">{ln}</div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* Artwork confirm popup (preview before upload / save) */}
      {artConfirm && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 2200, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={closeArtConfirm}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 8, width: "94vw", maxWidth: 1100, height: "92vh", display: "flex", flexDirection: "column", boxShadow: "0 10px 40px rgba(0,0,0,.3)" }}
          >
            <div className="d-flex align-items-center gap-2 px-3 py-2" style={{ borderBottom: "1px solid #e3e7ec" }}>
              <i className="bi bi-file-earmark-pdf" style={{ color: "#e4572e" }}></i>
              <b style={{ fontSize: 14 }}>Review artwork before saving</b>
              <span>{artConfirm.file.name}</span>
              <button type="button" className="btn btn-sm btn-danger ms-auto" onClick={closeArtConfirm}>Cancel</button>
            </div>

            <div style={{ flex: 1, overflow: "hidden", background: "#f4f6f8" }}>
              {artConfirm.isPdf ? (
                <iframe title="Artwork preview" src={artConfirm.url} style={{ width: "100%", height: "100%", border: "none" }} />
              ) : artConfirm.isImg ? (
                <div style={{ width: "100%", height: "100%", overflow: "auto", textAlign: "center", padding: 12 }}>
                  <img src={artConfirm.url} alt="Artwork preview" style={{ maxWidth: "100%" }} />
                </div>
              ) : (
                <div className="d-flex align-items-center justify-content-center h-100 text-center p-4">
                  Preview is not available for this file type ({artConfirm.file.name}).
                  <br />
                  You can still confirm and save it.
                </div>
              )}
            </div>

            <div className="px-3 py-3 d-flex flex-wrap align-items-center gap-3" style={{ borderTop: "1px solid #e3e7ec" }}>
              {artConfirm.kind === "master" && (
                <input
                  type="text"
                  placeholder="Version note (optional)"
                  value={awNote}
                  onChange={(e) => setAwNote(e.target.value)}
                  style={{ flex: "1 1 260px", minWidth: 220, height: 40, padding: "6px 12px", border: "1px solid #cfd6de", borderRadius: 6, fontSize: 14, color: "#000", background: "#fff" }}
                />
              )}
              <div className="form-check m-0">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="art-read-check"
                  style={{ width: 22, height: 22, minWidth: 22, float: "none", margin: "0 10px 0 0", cursor: "pointer", appearance: "auto", WebkitAppearance: "checkbox", accentColor: "#e4572e", border: "2px solid #000", opacity: 1, display: "inline-block", verticalAlign: "middle" }}
                  checked={artRead}
                  onChange={(e) => setArtRead(e.target.checked)}
                />
                <label className="form-check-label fw-bold" htmlFor="art-read-check">
                  I have read and checked this artwork file.
                </label>
              </div>
              <button
                type="button"
                className="btn btn-primary ms-auto px-4"
                style={{ opacity: artRead ? 1 : 0.5, cursor: artRead ? "pointer" : "not-allowed" }}
                disabled={!artRead}
                onClick={saveArtConfirm}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Info chat popup */}
      {infoChatOpen && selectedIndent && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 2300, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={() => setInfoChatOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 8, width: "94vw", maxWidth: 640, maxHeight: "85vh", display: "flex", flexDirection: "column", boxShadow: "0 10px 40px rgba(0,0,0,.3)" }}
          >
            <div className="d-flex align-items-center gap-2 px-3 py-2" style={{ borderBottom: "1px solid #e3e7ec" }}>
              <i className="bi bi-chat-dots" style={{ color: "#e4572e" }}></i>
              <b>Info conversation</b>
              <span>{selectedIndent.indentNo}</span>
              <button type="button" className="btn btn-sm btn-danger ms-auto" onClick={() => setInfoChatOpen(false)}>
                Close
              </button>
            </div>
            <div style={{ overflowY: "auto", padding: 16, background: "#f4f6f8", flex: 1 }}>
              {(selectedIndent.infoThread || []).map((m, i) => (
                <div key={i} className="d-flex mb-3" style={{ justifyContent: m.from === "reviewer" ? "flex-end" : "flex-start" }}>
                  <div
                    style={{
                      maxWidth: "82%",
                      padding: "8px 12px",
                      borderRadius: 10,
                      background: m.from === "reviewer" ? "#d5e9ee" : "#ffffff",
                      border: "1px solid " + (m.from === "reviewer" ? "#a9cdd6" : "#e3e7ec")
                    }}
                  >
                    <div className="d-flex align-items-center gap-2 mb-1">
                      <b>{m.by || (m.from === "reviewer" ? "PO reviewer" : "Indenter")}</b>
                      <small>{m.from === "reviewer" ? "asked" : "replied"}</small>
                    </div>
                    <div style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>
                    <div style={{ textAlign: "right", marginTop: 4 }}>
                      <small>{m.at ? new Date(m.at).toLocaleString("en-IN") : ""}</small>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      <div
        className={`position-fixed top-0 start-50 translate-middle-x mt-3 ${
          showToast ? "show" : "d-none"
        }`}
        style={{ zIndex: 9999 }}
      >
        <div className="toast show">
          <div className="toast-body bg-success text-white rounded shadow text-center px-4">
            Saved Successfully
          </div>
        </div>
      </div>

      {/* ======================================================================
          GLOSSY HERO HEADER
          ====================================================================== */}


      {/* ======================================================================
          VIEW MODE TOGGLE BUTTONS
          ====================================================================== */}
      <div className="mode-toggle-bar">
        <button
          className={`mode-pill-btn position-relative ${
            viewMode === "sample" ? "warning-active" : ""
          }`}
          style={{ order: 3 }}
          onClick={() => {
            if (viewMode !== "sample") {
              setViewMode("sample");
              setShowEntryForm(false);
              setEditingId(null);
              setSelectedIndent(null);
            }
            fetchIndentRequests();
            fetchPendingArtworks();
          }}
        >
          Sample
          {viewMode !== "sample" && sampleGroups.length > 0 && (
            <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger shadow">
              {sampleGroups.length}
            </span>
          )}
        </button>
        <button
          className={`mode-pill-btn ${
            viewMode === "purchaseOrder" && showEntryForm ? "active" : ""
          }`}
          onClick={() => {
            if (viewMode === "purchaseOrder") {
              // already on this view: toggle the entry form
              setShowEntryForm((prev) => !prev);
            } else {
              setViewMode("purchaseOrder");
              setShowEntryForm(true);
              setEditingId(null);
            }
            setSelectedIndent(null);
          }}
        >
          Purchase Order Entry
        </button>

        <button
          className={`mode-pill-btn position-relative ${
            viewMode === "orderRequests" ? "warning-active" : ""
          }`}
          onClick={() => {
            if (viewMode !== "orderRequests") {
              setViewMode("orderRequests");
              setShowEntryForm(false);
              setEditingId(null);
              setSelectedIndent(null);
            }
            fetchIndentRequests();
            fetchPendingArtworks();
          }}
        >
          Order Requests
          {viewMode !== "orderRequests" && prodGroups.length > 0 && (
            <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger shadow">
              {prodGroups.length}
            </span>
          )}
        </button>

        <button
          className={`mode-pill-btn ${viewMode === "track" ? "warning-active" : ""}`}
          onClick={handleTopTrack}
        >
          Track
        </button>
        {viewMode === "purchaseOrder" && (
          <button
            type="button"
            className={`mode-pill-btn position-relative ${showArtworkReturnNotifications ? "warning-active" : ""}`}
            onClick={() => {
              setShowArtworkReturnNotifications((open) => !open);
              fetchArtworkReturnNotifications();
            }}
            title="Planner-rejected artwork waiting for Order Management"
          >
            <i className="bi bi-bell-fill me-2"></i>Artwork Reviews
            {artworkReturnNotifications.length > 0 && (
              <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger shadow">
                {artworkReturnNotifications.length}
              </span>
            )}
          </button>
        )}
      </div>

      {viewMode === "purchaseOrder" && showArtworkReturnNotifications && (
        <div className="card shadow-sm mb-4" style={{ border: "1px solid #f2c5ba", borderRadius: 10 }}>
          <div className="card-header d-flex align-items-center justify-content-between">
            <strong><i className="bi bi-bell-fill text-danger me-2"></i>Planner rejected artwork</strong>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowArtworkReturnNotifications(false)}>Close</button>
          </div>
          <div className="card-body">
            {artworkReturnNotifications.length === 0 ? (
              <div className="text-muted">No artwork reviews are waiting for Order Management.</div>
            ) : artworkReturnNotifications.map((order) => {
              const filePath = order.artwork?.filePath || order.itemPdfPath || "";
              const reviewedAt = order.plannerArtworkReviewedAt
                ? new Date(order.plannerArtworkReviewedAt).toLocaleString("en-IN")
                : "-";
              const details = [
                ["Indent", order.indentNo],
                ["Ticket", order.ticketNo],
                ["PO number", order.purchaseOrderNo],
                ["Product code", order.productCode],
                ["Product type", order.materialType],
                ["Description", order.description],
                ["Quantity", order.quantity],
                ["Location", order.location?.locationName || order.location || "-"],
                ["Artwork file", order.artwork?.fileName || "-"]
              ].filter(([, value]) => value !== undefined && value !== null && value !== "");
              return (
                <div key={order._id} className="p-3 mb-3" style={{ border: "1px solid #e3e7ec", borderLeft: "4px solid #dc3545", borderRadius: 8, background: "#fff" }}>
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                    <strong style={{ fontSize: 15 }}>{order.customerName || "Customer order"}</strong>
                    <span className="badge bg-danger">Artwork rejected by planner</span>
                    <span className="small text-muted">{reviewedAt}</span>
                    <button
                      type="button"
                      className="btn btn-primary ms-auto"
                      style={{ fontWeight: 800, padding: "8px 16px", border: "2px solid #084298", boxShadow: "0 3px 10px rgba(13,110,253,.35)", whiteSpace: "nowrap" }}
                      disabled={!filePath}
                      onClick={(e) => openArtwork(e, filePath, order.artwork?.fileName || "Artwork")}
                    >
                      <i className="bi bi-file-earmark-pdf me-2"></i>View Artwork PDF
                    </button>
                  </div>
                  <div className="row g-2 mb-3">
                    {details.map(([label, value]) => (
                      <div key={label} className="col-6 col-md-3">
                        <div className="small text-muted">{label}</div>
                        <div className="fw-semibold text-break">{String(value)}</div>
                      </div>
                    ))}
                    <div className="col-12 col-md-3">
                      <div className="small text-muted">Planner</div>
                      <div className="fw-semibold">{order.plannerArtworkReviewedBy || "Planner"}</div>
                    </div>
                  </div>
                  <div className="p-2 mb-3 rounded" style={{ background: "#fff5f3", border: "1px solid #f5d3cc" }}>
                    <div className="small fw-bold text-danger mb-1">Planner rejection reason</div>
                    <div>{order.plannerArtworkComment || "No comment provided"}</div>
                  </div>
                  <div className="row g-2 align-items-end">
                    <div className="col-12 col-lg-9">
                      <label className="form-label mb-1" htmlFor={`artwork-resubmit-${order._id}`}>Replacement artwork</label>
                      <input
                        id={`artwork-resubmit-${order._id}`}
                        type="file"
                        className="form-control"
                        accept=".pdf,.ai,.psd,.png,.jpg,.jpeg,.cdr,.zip"
                        onChange={(e) => setArtworkResubmitFiles((prev) => ({ ...prev, [order._id]: e.target.files?.[0] || null }))}
                      />
                    </div>
                    <div className="col-12 col-lg-3">
                      <button
                        type="button"
                        className="btn btn-primary w-100"
                        disabled={!artworkResubmitFiles[order._id] || artworkReturnBusy[order._id]}
                        onClick={() => resubmitPlannerRejectedArtwork(order)}
                      >
                        {artworkReturnBusy[order._id] ? "Sending..." : "Upload & send to Planner"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================================
          ORDER REQUESTS VIEW
          ====================================================================== */}
      {(viewMode === "orderRequests" || viewMode === "sample") && (
        <>
          {!selectedIndent && (
            <div className="po-filter">
              <div className="po-filter-head">
                <div className="po-filter-title">
                  <i className="bi bi-funnel-fill"></i>
                  <span>Filters</span>
                </div>
                <span className="po-filter-count">
                  {filteredIndents.length} of {viewGroups.length} requests
                </span>
              </div>

              <div className="row g-2 align-items-end">
                <PoField
                  className="col-6 col-lg-2"
                  icon="bi-hash"
                  label="Indent No"
                  filled={has(orFilter.indentNo)}
                >
                  <input
                    type="text"
                    className="po-input"
                    value={orFilter.indentNo}
                    onChange={(e) =>
                      setOrFilter((p) => ({ ...p, indentNo: e.target.value }))
                    }
                  />
                </PoField>

                <PoField
                  className="col-6 col-lg-2"
                  icon="bi-upc-scan"
                  label="Product Code"
                  filled={has(orFilter.productCode)}
                >
                  <input
                    type="text"
                    className="po-input"
                    value={orFilter.productCode}
                    onChange={(e) =>
                      setOrFilter((p) => ({ ...p, productCode: e.target.value }))
                    }
                  />
                </PoField>

                <PoField
                  className="col-6 col-lg-3"
                  icon="bi-tag"
                  label="Product Type"
                  alwaysFloat
                  caret
                >
                  <select
                    className="po-input"
                    value={orFilter.productType}
                    onChange={(e) =>
                      setOrFilter((p) => ({ ...p, productType: e.target.value }))
                    }
                  >
                    <option value="">All Types</option>
                    {orTypeOpts.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </PoField>

                <PoField
                  className="col-6 col-lg-2"
                  icon="bi-geo-alt"
                  label="Location"
                  alwaysFloat
                  caret
                >
                  <select
                    className="po-input"
                    value={orFilter.location}
                    onChange={(e) =>
                      setOrFilter((p) => ({ ...p, location: e.target.value }))
                    }
                  >
                    <option value="">All Locations</option>
                    {orLocOpts.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </PoField>

                <PoField
                  className="col-6 col-lg-3"
                  icon="bi-person"
                  label="Customer"
                  alwaysFloat
                  caret
                >
                  <select
                    className="po-input"
                    value={orFilter.customer}
                    onChange={(e) =>
                      setOrFilter((p) => ({ ...p, customer: e.target.value }))
                    }
                  >
                    <option value="">All Customers</option>
                    {orCustOpts.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </PoField>

                <PoField
                  className="col-6 col-lg-2"
                  icon="bi-image"
                  label="Artwork Status"
                  alwaysFloat
                  caret
                >
                  <select
                    className="po-input"
                    value={orFilter.artwork}
                    onChange={(e) =>
                      setOrFilter((p) => ({ ...p, artwork: e.target.value }))
                    }
                  >
                    <option value="">All Status</option>
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                    <option value="None">No Artwork / Old file</option>
                  </select>
                </PoField>

                <div className="col-12 col-lg-2 d-flex">
                  <button
                    type="button"
                    className="po-fbtn clear"
                    onClick={() =>
                      setOrFilter({ artwork: "", indentNo: "", productCode: "", productType: "", location: "", customer: "" })
                    }
                  >
                    <i className="bi bi-x-circle"></i> Clear
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Indent Request List */}
          {!selectedIndent && (
            <div className="card shadow-lg mb-4">
              <div className="card-header text-center">
                <strong>{isSampleView ? "Sample Requests" : "New Indent Requests"}</strong>
              </div>

              <div
                className="table-responsive"
                style={{ maxHeight: "400px", overflowY: "auto" }}
              >
                <table className="table table-striped table-bordered table-hover align-middle text-center mb-0">
                  <thead className="table-dark sticky-top">
                    <tr>
                      <th>Indent No</th>
                      <th>Product Code</th>
                      <th>Product Type</th>
                      <th>Job No</th>
                      <th>Description</th>
                      <th>Customer</th>
                    
                      <th>Quantity</th>
                      <th>Location</th>
                      <th>Expected Date</th>
<th>Artwork</th>
                      <th>Chat</th>
                      <th>Created By</th>
                      <th>Created Date</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIndents.length === 0 ? (
                      <tr>
                        <td colSpan="14" className="p-4 text-center text-muted">
                          {indentRequests.length === 0
                            ? "No New Indent Requests"
                            : "No requests match the filters"}
                        </td>
                      </tr>
                    ) : (
                      filteredIndents.map((indent) => (
                        <tr key={indent._id}>
                          <td className="fw-bold text-primary">
                            #{indent.indentNo}
                            {indent.infoState === "REPLIED" && (
                              <span className="badge bg-success ms-1">Replied</span>
                            )}
                            {indent.infoState === "WAITING_INDENTER" && (
                              <span className="badge bg-warning text-dark ms-1">Waiting</span>
                            )}
                            {indent.indentType === "sample" && (
                              <span className="badge bg-info ms-1">Sample</span>
                            )}
                            {indent.checkStatus && (
                              <div><span className="badge bg-warning text-dark">{indent.checkStatus}</span></div>
                            )}
                            {indent.checkTrail?.length > 0 && (
                              <button type="button" className="btn btn-sm btn-secondary mt-1" onClick={() => showCheckTrail(indent)}>History</button>
                            )}
                          </td>
                          <td className="fw-semibold">
                            {indent.items[0]?.productCode}
                          </td>
                          <td>{indent.items[0]?.materialType || "-"}</td>
                          <td>{indent.items[0]?.jobNo || "-"}</td>
                          <td
                            className="cell-expandable"
                            style={{
                              maxWidth: "280px",
                              whiteSpace:
                                expandedCell === `ind-desc-${indent._id}`
                                  ? "normal"
                                  : "nowrap"
                            }}
                            onClick={() =>
                              setExpandedCell(
                                expandedCell === `ind-desc-${indent._id}`
                                  ? null
                                  : `ind-desc-${indent._id}`
                              )
                            }
                          >
                            {expandedCell === `ind-desc-${indent._id}`
                              ? indent.items[0]?.description
                              : truncateText(indent.items[0]?.description)}
                          </td>
                          <td className="fw-semibold">
                            {indent.items[0]?.customerName || "-"}
                          </td>
              
                          <td className="fw-bold">{indent.items[0]?.quantity}</td>
                          <td><LocCell list={indent.locationList} /></td>
<td><DateCell list={indent.locationList} /></td>

                          <td>
                            {(() => {
                              const it = indent.items[0] || {};
                              const vs = it.artworkVersions || [];
                              if (!vs.length) return it.artwork?.filePath ? "Old file" : "-";
                              const last =
                                [...vs].reverse().find((x) => x.status !== "Superseded") ||
                                vs[vs.length - 1];
                              return (
                                <span
                                  className={`badge ${
                                    last.status === "Approved"
                                      ? "bg-primary"
                                      : last.status === "Rejected"
                                      ? "bg-danger"
                                      : "bg-warning text-dark"
                                  }`}
                                >
                                  v{last.version} {last.status}
                                </span>
                              );
                            })()}
                          </td>
                          <td>
                            <button
                              type="button"
                              aria-label="Open WhatsApp-style record chat"
                              title="Open chat"
                              style={{ position: "relative", width: 38, height: 34, border: 0, borderRadius: 18, background: "#128c7e", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 5px rgba(18,140,126,.22)" }}
                              onClick={() => setRecChat({ key: chatKeyOf(indent), title: `${indent.indentNo} · ${indent.items?.[0]?.customerName || ""}` })}
                            >
                              <i className="bi bi-whatsapp" style={{ fontSize: 18 }}></i>
                              {chatCounts[chatKeyOf(indent)]?.unread > 0 && <span style={{ position: "absolute", top: -7, right: -7, minWidth: 18, height: 18, padding: "0 4px", border: "2px solid #fff", borderRadius: 10, background: "#f28c28", color: "#fff", fontSize: 10, fontWeight: 800, lineHeight: "14px", textAlign: "center" }}>{chatCounts[chatKeyOf(indent)].unread}</span>}
                            </button>
                          </td>
                          <td>{indent.user || "-"}</td>
                          <td>
                            {indent.createdAt
                              ? new Date(indent.createdAt).toLocaleDateString(
                                  "en-IN"
                                )
                              : "-"}
                          </td>
                          <td>
                            <button
                              className="btn btn-sm btn-primary px-3"
                              onClick={() => handleSelectIndent(indent)}
                            >
                              Select & Process
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Process Selected Indent */}
          {selectedIndent && (
            <div className="po-split">
              {/* Left info panel */}
              <div className="po-side">
                <div className="po-side-brand">Order Request</div>

                <div className="po-side-hero">
                  <h2>Let's Process</h2>
                  <h1>Indent</h1>
                  <p>
                    Review the indent details and choose the order type to
                    create the purchase order.
                  </p>
                </div>

                <div className="po-side-foot">
                  Indent #{selectedIndent.indentNo}
                </div>
              </div>

              {/* Right form panel */}
              <div className="po-main">
                <div className="po-heading">Process Indent Form</div>

                <div className="po-section" style={{ marginTop: 0 }}>
                  Indent Information
                </div>

                <div className="row g-2">
                  {[
                    ["Indent No", selectedIndent.indentNo, "bi-hash", "col-md-8"],
                    [
                      "Product Type",
                      selectedIndent.items[0]?.materialType || "-",
                      "bi-tag",
                      "col-md-4"
                    ],
                    [
                      "Description",
                      selectedIndent.items[0]?.description || "-",
                      "bi-card-text",
                      "col-12"
                    ],
                    [
                      "Customer",
                      selectedIndent.items[0]?.customerName || "-",
                      "bi-person",
                      "col-12"
                    ],
                    [
                      "Customer PO No",
                      selectedIndent.items[0]?.customerPoNo || "-",
                      "bi-receipt",
                      "col-md-4"
                    ],
                    [
                      "Customer PO Date",
                      selectedIndent.items[0]?.customerPoDate
                        ? new Date(
                            selectedIndent.items[0].customerPoDate
                          ).toLocaleDateString("en-IN")
                        : "-",
                      "bi-calendar-event",
                      "col-md-4"
                    ],
                    [
                      "Job Size",
                      selectedIndent.items[0]?.jobSize || "-",
                      "bi-rulers",
                      "col-md-4"
                    ],
                 

                    [
                      "Lamination",
                      selectedIndent.items[0]?.lamination || "-",
                      "bi-layers",
                      "col-md-4"
                    ],
                    [
                      "Paper",
                      [
                        selectedIndent.items[0]?.paperGroup,
                        selectedIndent.items[0]?.paperSize,
                        selectedIndent.items[0]?.millName
                      ].filter(Boolean).join(" / ") || "-",
                      "bi-file-earmark-text",
                      "col-md-4"
                    ],
                    [
                      "GSM",
                      selectedIndent.items[0]?.gsm || "-",
                      "bi-speedometer2",
                      "col-md-4"
                    ],
                    [
                      "Location",
                      selectedIndent.locationList?.map((l) => `${l.name}: ${l.qty}`).join(" | ") || selectedIndent.location?.locationName || "-",
                      "bi-geo-alt",
                      "col-md-4"
                    ],
                    [
                      "Quantity",
                      selectedIndent.items[0]?.quantity,
                      "bi-123",
                      "col-md-4"
                    ],
                    [
                      "Expected Date",
                      selectedIndent.locationList?.length > 1
                        ? selectedIndent.locationList
                            .map((l) => `${l.name}: ${l.date ? new Date(l.date).toLocaleDateString("en-IN") : "-"}`)
                            .join(" | ")
                        : selectedIndent.items[0]?.deliveryDate
                        ? new Date(selectedIndent.items[0].deliveryDate).toLocaleDateString("en-IN")
                        : "-",
                      "bi-calendar-check",
                      "col-md-4"
                    ]
                  ,["Job No", selectedIndent.items[0]?.jobNo || "-", "bi-hash", "col-md-4"],["Sample Type", selectedIndent.items[0]?.sampleType || "-", "bi-tag", "col-md-4"],
                  ["Finish", selectedIndent.items[0]?.finish || "-", "bi-stars", "col-12"],
                  ["Specification", selectedIndent.items[0]?.specification || "-", "bi-card-checklist", "col-12"],
                  ["Remarks", selectedIndent.items[0]?.remark || "-", "bi-chat-left-text", "col-12"]
                  ].map(([label, value, icon, colClass], i) => (
                    <PoField
                      key={i}
                      className={colClass}
                      icon={icon}
                      label={label}
                      alwaysFloat
                      area={["Finish", "Specification", "Remarks"].includes(label)}
                      caret={label === "Expected Date" && selectedIndent.locationList?.length > 1}
                    >
                      {label === "Expected Date" && selectedIndent.locationList?.length > 1 ? (
                        <select className="po-input" value="" onChange={() => {}}>
                          <option value="">{selectedIndent.locationList.length} dates</option>
                          {selectedIndent.locationList.map((l, i) => (
                            <option key={i} value="" disabled>
                              {l.name}: {l.date ? new Date(l.date).toLocaleDateString("en-IN") : "-"}
                            </option>
                          ))}
                        </select>
                      ) : ["Finish", "Specification", "Remarks"].includes(label) ? (
                        <textarea
                          className="po-input"
                          rows={Math.max(1, Math.ceil(String(value ?? "").length / 90))}
                          value={value ?? ""}
                          readOnly
                          style={{ resize: "none" }}
                        />
                      ) : (
                        <input
                          className="po-input"
                          value={value ?? ""}
                          readOnly
                        />
                      )}
                    </PoField>
                  ))}
                </div>

                {!editingId && (() => {
                  const vers = selectedIndent.items?.[0]?.artworkVersions || [];
                  const pendingV = vers.find((v) => v.status === "Pending");
                  return (
                    <>
                      <div className="po-section">Artwork Review</div>
                      <div
                        className="table-responsive art-review-scroll"
                        style={{ fontSize: "12px", maxHeight: "260px", overflowY: "auto" }}
                        ref={(el) => {
                          if (el && !el.dataset.sc) {
                            el.dataset.sc = "1";
                            el.scrollTop = el.scrollHeight;
                          }
                        }}
                      >
                        <table className="table table-bordered table-sm align-middle mb-2">
                          <thead>
                            <tr>
                              <th>Ver</th>
                              <th>File</th>
                              <th>Uploaded</th>
                              <th>Note</th>
                              <th>Status</th>
                              <th>Comment</th>
                            </tr>
                          </thead>
                          <tbody>
                            {vers.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="text-center">
                                  {selectedIndent.items?.[0]?.artwork?.filePath ? (
                                    <>
                                      Older indent:{" "}
                                      <a
                                        href={`${BASE_URL}${selectedIndent.items[0].artwork.filePath}`}
                                        onClick={(e) =>
                                          openArtwork(e, selectedIndent.items[0].artwork.filePath, "Artwork")
                                        }
                                      >
                                        View artwork
                                      </a>{" "}
                                      (no review needed)
                                    </>
                                  ) : (
                                    "No artwork uploaded."
                                  )}
                                </td>
                              </tr>
                            ) : (
                              vers.map((v) => (
                                <tr key={v.version}>
                                  <td>v{v.version}</td>
                                  <td>
                                    {v.filePath ? (
                                      <a href={`${BASE_URL}${v.filePath}`} onClick={(e) => openArtwork(e, v.filePath, v.fileName)}>
                                        {v.fileName}
                                      </a>
                                    ) : (
                                      v.fileName
                                    )}
                                  </td>
                                  <td>
                                    {v.uploadedAt ? new Date(v.uploadedAt).toLocaleString("en-IN") : "-"}
                                    <br />
                                    <small>{v.uploadedBy}</small>
                                  </td>
                                  <td>{v.note || "-"}</td>
                                  <td>{v.status}</td>
                                  <td>
                                    {v.comment || "-"}
                                    {v.reviewedBy && (
                                      <>
                                        <br />
                                        <small>{v.reviewedBy}</small>
                                      </>
                                    )}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      {pendingV && (
                        <div className="row g-2 mb-2">
                          <PoField
                            className="col-12 col-md-6"
                            icon="bi-chat-left-text"
                            label="Review comment (required to reject)"
                            filled={has(artworkComment)}
                          >
                            <input
                              type="text"
                              className="po-input"
                              value={artworkComment}
                              onChange={(e) => setArtworkComment(e.target.value)}
                            />
                          </PoField>
                          <div className="col-6 col-md-3">
                            <button
                              type="button"
                              className="btn btn-primary w-100"
                              disabled={reviewBusy}
                              onClick={() => reviewArtwork(selectedIndent, pendingV.version, "approve", artworkComment)}
                            >
                              Approve v{pendingV.version}
                            </button>
                          </div>
                          <div className="col-6 col-md-3">
                            <button
                              type="button"
                              className="btn btn-danger w-100"
                              disabled={reviewBusy}
                              onClick={() => reviewArtwork(selectedIndent, pendingV.version, "reject", artworkComment)}
                            >
                              Reject v{pendingV.version}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="row g-2 mb-2">
                        <PoField
                          className="col-12 col-md-6"
                          icon="bi-info-circle"
                          label="Message to indenter (need more info)"
                          filled={has(infoMsg)}
                        >
                          <input
                            type="text"
                            className="po-input"
                            value={infoMsg}
                            onChange={(e) => setInfoMsg(e.target.value)}
                          />
                        </PoField>
                        <div className="col-6 col-md-3">
                          <button
                            type="button"
                            className="btn btn-info w-100"
                            disabled={reviewBusy || selectedIndent.infoState === "WAITING_INDENTER"}
                            onClick={sendNeedInfo}
                          >
                            Need More Info
                          </button>
                        </div>
                        <div className="col-6 col-md-3">
                          <button
                            type="button"
                            className="btn btn-secondary w-100"
                            onClick={() => {
                              const chatIndent = selectedIndent._group?.[0] || selectedIndent;
                              setRecChat({
                                key: chatKeyOf(chatIndent),
                                title: `${chatIndent.indentNo} · ${chatIndent.items?.[0]?.customerName || ""}`
                              });
                            }}
                          >
                            <i className="bi bi-chat-dots"></i> Chat
                          </button>
                        </div>
                      </div>
                      {selectedIndent.infoState === "WAITING_INDENTER" && (
                        <small className="text-danger d-block mb-1">
                          Waiting for the indenter's reply. Processing is disabled until they respond.
                        </small>
                      )}

                      {!artworkApproved(selectedIndent) && (
                        <small className="text-danger d-block mb-1">
                          Approve an artwork version to enable processing.
                        </small>
                      )}
                    </>
                  );
                })()}

                {(() => {
                  const ci = editingId
                    ? (editIndent?.indentNo === selectedIndent.indentNo ? editIndent : null)
                    : selectedIndent;
                  return ci && (
                    <StatusCheck
                      key={ci._id}
                      indent={ci}
                      token={token}
                      onSaved={async () => {
                        if (editingId) return loadEditIndent(selectedIndent.indentNo);
                        const fresh = await fetchIndentRequests();
                        const g = groupIndents(fresh).find((x) => x.groupKey === selectedIndent.groupKey);
                        if (g) setSelectedIndent(g);
                      }}
                    />
                  );
                })()}

                <form onSubmit={handleProcessIndent}>
                  <div className="po-section">Order Information</div>

                  <div className="row g-2">
                    <PoField
                      className="col-md-4"
                      icon="bi-diagram-3"
                      label="Order Type"
                      required
                      alwaysFloat
                      caret
                      error={errors.orderType}
                    >
                      <select
                        name="orderType"
                        className="po-input"
                        value={indentForm.orderType}
                        onChange={handleIndentFormChange}
                      >
                        <option value="">Select Order Type</option>
                        <option value="Inhouse">Inhouse</option>
                        <option value="Out Source">Out Source</option>
                        
                      </select>
                    </PoField>

                    <PoField
                      className="col-md-4"
                      icon="bi-arrow-repeat"
                      label="Order Nature"
                      required
                      alwaysFloat
                      caret
                      error={errors.orderNature}
                    >
                      <select
                        name="orderNature"
                        className="po-input"
                        value={indentForm.orderNature}
                        onChange={handleIndentFormChange}
                      >
                        <option value="">Select</option>
                        <option value="Fresh">Fresh</option>
                        <option value="Repeated">Repeated</option>
                      </select>
                    </PoField>

                    <PoField
                      className="col-md-4"
                      icon="bi-layers"
                      label="Grade"
                      alwaysFloat
                      caret
                    >
                      <select name="grade" className="po-input" value={indentForm.grade || ""} onChange={handleIndentFormChange}>
                        <option value="">Select Grade</option>
                        {indentForm.grade && !grades.some((grade) => grade.name === indentForm.grade) && (
                          <option value={indentForm.grade}>{indentForm.grade}</option>
                        )}
                        {grades.map((grade) => (
                          <option key={grade._id} value={grade.name}>{grade.name}</option>
                        ))}
                      </select>
                    </PoField>

                    <PoField className="col-md-4" icon="bi-palette" label="Color Front" filled={has(indentForm.colorFront)}>
                      <input
                        type="text"
                        name="colorFront"
                        className="po-input"
                        value={indentForm.colorFront ?? ""}
                        onChange={handleIndentFormChange}
                      />
                    </PoField>

                    <PoField className="col-md-4" icon="bi-palette2" label="Color Back" filled={has(indentForm.colorBack)}>
                      <input
                        type="text"
                        name="colorBack"
                        className="po-input"
                        value={indentForm.colorBack ?? ""}
                        onChange={handleIndentFormChange}
                      />
                    </PoField>

                    {!editingId &&
                      indentForm.orderType &&
                      (codeOptionsFor(indentForm.orderType).length > 0 || (errors.productCode && !needsSap(indentForm.orderType))) && (
                        <PoField
                          className="col-md-4"
                          icon="bi-upc-scan"
                          label="Product Code"
                          required
                          alwaysFloat
                          caret
                          error={errors.productCode}
                        >
                          <select
                            name="productCode"
                            className="po-input"
                            value={indentForm.productCode || ""}
                            onChange={handleIndentFormChange}
                          >
                            <option value="">Select {seriesOf(indentForm.orderType)} series code</option>
                            {codeOptionsFor(indentForm.orderType).map((o) => (
                              <option key={o.code} value={o.code}>
                                {o.code}
                              </option>
                            ))}
                          </select>
                        </PoField>
                      )}

                    {!editingId && needsSap(indentForm.orderType) && (
                      <div className="col-12">
                        <div style={{ border: "1px solid #f2d291", background: "#fff7e6", borderRadius: 8, padding: "10px 14px" }}>
                          <div className="d-flex flex-wrap align-items-center gap-2">
                            <i className="bi bi-info-circle"></i>
                            <span>
                              {sapReq && sapReq.status === "ASSIGNED"
                                ? `SAP Team has added product code ${sapReq.productCode}. Click Refresh to select it.`
                                : sapReq && sapReq.status === "PENDING"
                                ? `Request sent to the SAP Team. Waiting for the ${seriesOf(indentForm.orderType)} series product code.`
                                : `No ${seriesOf(indentForm.orderType)} series product code exists for this customer / description. Send a request to the SAP Team.`}
                            </span>
                            {sapReq && (sapReq.status === "PENDING" || sapReq.status === "ASSIGNED") ? (
                              <button type="button" className="btn btn-sm btn-info ms-auto" onClick={refreshSap}>
                                Refresh
                              </button>
                            ) : (
                              <button type="button" className="btn btn-sm btn-primary ms-auto" disabled={sapBusy} onClick={sendSapRequest}>
                                Send request to SAP Team
                              </button>
                            )}
                          </div>
                          {errors.productCode && <div className="po-err mt-1">{errors.productCode}</div>}
                        </div>
                      </div>
                    )}

                    {indentForm.orderType === "Inhouse" && (
                      <PoField
                        className="col-md-4"
                        icon="bi-geo-alt"
                        label="Planning Location"
                        required
                        alwaysFloat
                        caret
                        error={errors.planningLocation}
                      >
                        <select
                          name="planningLocation"
                          className="po-input"
                          value={indentForm.planningLocation}
                          onChange={handleIndentFormChange}
                        >
                          <option value="">Select Planning Location</option>
                          {locations.map((loc) => (
                            <option key={loc._id} value={loc.locationName}>
                              {loc.locationName}
                            </option>
                          ))}
                        </select>
                      </PoField>
                    )}

                    {indentForm.orderType && (
                      <PoField
                        className="col-md-4"
                        icon="bi-receipt"
                        label="PO Number"
                        filled={has(indentForm.purchaseOrderNo)}
                        error={errors.purchaseOrderNo}
                      >
                        <input
                          type="text"
                          name="purchaseOrderNo"
                          className="po-input"
                          value={indentForm.purchaseOrderNo}
                          onChange={handleIndentFormChange}
                        />
                      </PoField>
                    )}

                    {indentForm.orderType && (
                      <PoField
                        className="col-md-4"
                        icon="bi-calendar-event"
                        label="PO Date"
                        required
                        alwaysFloat
                        error={errors.poDate}
                      >
                        <input
                          type="date"
                          name="poDate"
                          className="po-input"
                          value={indentForm.poDate}
                          onChange={handleIndentFormChange}
                        />
                      </PoField>
                    )}

                    {indentForm.orderType && (
                      <PoField
                        className="col-md-4"
                        icon="bi-percent"
                        label="Waste %"
                        required
                        filled={has(shownWaste())}
                        error={errors.wastePct}
                      >
                        <input
                          type="text" inputMode="decimal"
                          step="any"
                          min="0"
                          name="wastePct"
                          className="po-input"
                          value={
                            editingId
                              ? shownWaste()
                              : indentForm.wastePct === "" || indentForm.wastePct == null
                              ? ""
                              : Number(indentForm.wastePct).toFixed(2)
                          }
                          readOnly={!editingId || (indentForm.supplierSplits || []).length > 0}
                          onChange={handleIndentFormChange}
                          onWheel={(e) => e.currentTarget.blur()}
                          aria-required="true"
                        />
                      </PoField>
                    )}

                    {indentForm.orderType && (
                      <PoField
                        className="col-md-4"
                        icon="bi-123"
                        label="Order Quantity (with waste)"
                        required
                        error={errors.qtyWithWaste}
                        alwaysFloat
                      >
                        <input
                          type="text" inputMode="decimal"
                          min="0"
                          step="1"
                          className="po-input"
                          value={orderQtyWithWaste()}
                          onChange={handleQtyWithWasteChange}
                          readOnly={indentForm.orderType === "Out Source" && (indentForm.supplierSplits || []).length > 0}
                          onWheel={(e) => e.currentTarget.blur()}
                        />
                      </PoField>
                    )}

                    {indentForm.orderType && (
                      <PoField
                        className="col-md-4"
                        icon="bi-currency-rupee"
                        label="Estimated Cost"
                        filled={has(indentForm.estimatedCost)}
                        error={errors.estimatedCost}
                      >
                        <input
                          type="text" inputMode="decimal"
                          step="any"
                          min="0"
                          name="estimatedCost"
                          className="po-input"
                          value={indentForm.estimatedCost}
                          onChange={handleIndentFormChange}
                          onWheel={(e) => e.currentTarget.blur()}
                        />
                      </PoField>
                    )}

                    {indentForm.orderType === "Out Source" && (
                      <SupplierChecklist
                        suppliers={suppliers}
                        value={indentForm.remarks}
                        error={errors.remarks}

                        onChange={pickSuppliers}
                      />
                    )}

                    {indentForm.orderType === "Out Source" && (indentForm.supplierSplits || []).length > 0 && (
                      <div className="col-12">
                        <table className="table table-bordered table-sm align-middle mb-1">
                          <thead>
                            <tr><th>Supplier</th><th>Qty</th><th>Qty with waste</th><th>Waste %</th></tr>
                          </thead>
                          <tbody>
                            {indentForm.supplierSplits.map((r, i) => (
                              <tr key={r.name}>
                                <td>{r.name}</td>
                                {["baseQty", "quantity"].map((key) => (
                                  <td key={key}>
                                    <input
                                      type="text" inputMode="decimal"
                                      min="0"
                                      className="form-control form-control-sm"
                                      value={r[key]}
                                      onChange={(e) => changeSupplierRow(i, key, e.target.value)}
                                      onWheel={(e) => e.currentTarget.blur()}
                                    />
                                  </td>
                                ))}
                                <td>
                                  {Number(r.baseQty) > 0 && Number(r.quantity) > Number(r.baseQty)
                                    ? (((r.quantity - r.baseQty) / r.baseQty) * 100).toFixed(2)
                                    : "0.00"}%
                                </td>
                              </tr>
                            ))}
                            <tr className="fw-bold">
                              <td>Total</td>
                              <td>{indentForm.supplierSplits.reduce((s, r) => s + (Number(r.baseQty) || 0), 0)} / {baseIndentQty()}</td>
                              <td>{indentForm.qtyWithWaste}</td>
                              <td>{Number(indentForm.wastePct || 0).toFixed(2)}%</td>
                            </tr>
                          </tbody>
                        </table>
                        {errors.supplierSplits && <div className="po-err">{errors.supplierSplits}</div>}
                      </div>
                    )}

                    <PoField
                      className="col-12"
                      icon="bi-chat-left-text"
                      label="Additional Remarks"
                      area
                      filled={has(indentForm.remarks2)}
                    >
                      <textarea
                        name="remarks2"
                        className="po-input"
                        rows="2"
                        value={indentForm.remarks2 || ""}
                        onChange={handleIndentFormChange}
                      />
                    </PoField>
                  </div>


                  <div className="d-flex justify-content-center align-items-center gap-3 mt-3">
                    <button
                      type="submit"
                      className="po-submit"
                      style={{ width: "auto", minWidth: "190px", margin: 0, padding: "10px 28px" }}
                      disabled={isSubmitting || (!editingId && (!artworkApproved(selectedIndent) || selectedIndent.infoState === "WAITING_INDENTER"))}
                    >
                      {isSubmitting
                        ? "Processing..."
                        : editingId
                        ? "Update Order"
                        : indentForm.orderType === "Inhouse"
                        ? "Process & Send to Planner"
                        : "Save Order"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary px-4"
                      onClick={() => {
                        setSelectedIndent(null);
                        if (editingId) {
                          setEditingId(null);
                          setViewMode("purchaseOrder");
                        }
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* ======================================================================
          PURCHASE ORDER ENTRY VIEW
          ====================================================================== */}
      {viewMode === "track" && (
        <>
          <div className="card shadow-lg mb-4">
            <div className="card-header text-center">
              <strong>Order Tracking</strong>
              {trackSplitView && (
                <>
                  <span className="badge ms-2" style={{ background: "#0d6efd", color: "#fff" }}>From Indent: {trackSplitView.ind}</span>
                  <span className="badge ms-2" style={{ background: "#6c757d", color: "#fff" }}>Direct Orders: {trackSplitView.own}</span>
                </>
              )}
              <span className="badge ms-2">
                {trackCount}{" "}
                orders
              </span>
            </div>
            <div className="px-3 pt-3 pb-2" style={{ borderBottom: "1px solid #e3e7ec" }}>
              <div className="row g-2">
                <PoField
                  className="col-12 col-lg-2"
                  icon="bi-search"
                  label="Search Ticket / Customer / Product Code"
                  filled={has(trackSearch)}
                >
                  <input
                    type="text"
                    className="po-input"
                    value={trackSearch}
                    onChange={(e) => {
                      setTrackSearch(e.target.value);
                      setTrackPage(1);
                    }}
                  />
                </PoField>
                <PoField
                  className="col-6 col-lg-2"
                  icon="bi-hash"
                  label="Indent No"
                  filled={has(trackIndent)}
                >
                  <input
                    type="text"
                    className="po-input"
                    value={trackIndent}
                    onChange={(e) => {
                      setTrackIndent(e.target.value);
                      setTrackPage(1);
                    }}
                  />
                </PoField>
                <PoField
                  className="col-6 col-lg-2"
                  icon="bi-box-seam"
                  label="Order Type"
                  alwaysFloat
                  caret
                >
                  <select
                    className="po-input"
                    value={trackOrderType}
                    onChange={(e) => {
                      setTrackOrderType(e.target.value);
                      setTrackPage(1);
                    }}
                  >
                    <option value="">All types</option>
                    <option value="Inhouse">Inhouse</option>
                    <option value="Out Source">Out Source</option>
                  </select>
                </PoField>
                <PoField
                  className="col-6 col-lg-2"
                  icon="bi-hash"
                  label="WO / Ticket"
                  filled={has(trackWo)}
                >
                  <input
                    type="text"
                    className="po-input"
                    value={trackWo}
                    onChange={(e) => {
                      setTrackWo(e.target.value);
                      setTrackPage(1);
                    }}
                  />
                </PoField>
                <PoField
                  className="col-6 col-lg-2"
                  icon="bi-diagram-3"
                  label="Stage"
                  alwaysFloat
                  caret
                >
                  <select
                    className="po-input"
                    value={trackStage}
                    onChange={(e) => {
                      setTrackStage(e.target.value);
                      setTrackPage(1);
                    }}
                  >
                    <option value="">All stages</option>
                    {TRACK_STAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </PoField>
                <div className="col-12 col-lg-2 d-flex align-items-center justify-content-end gap-3">
                  <button
                    className="btn btn-sm btn-secondary"
                    disabled={trackPage <= 1 || trackListLoading}
                    onClick={() => setTrackPage((p) => p - 1)}
                  >
                    Prev
                  </button>
                  <span>
                    Page {trackPage} of {Math.max(1, Math.ceil(trackCount / TRACK_PAGE_SIZE))}
                  </span>
                  <button
                    className="btn btn-sm btn-secondary"
                    disabled={trackPage >= Math.ceil(trackCount / TRACK_PAGE_SIZE) || trackListLoading}
                    onClick={() => setTrackPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
            <div
              className="table-responsive"
              style={{ maxHeight: "520px", overflowY: "auto" }}
            >
              <table className="table table-striped table-bordered table-hover align-middle text-center mb-0">
                <thead className="table-dark sticky-top">
                  <tr>
                    <th>Ticket No</th>
                    <th>Customer</th>
                    <th>Product Type</th>
                    <th>Product Code</th>
                    <th>Order Qty</th>
                    <th>Stage</th>
                    <th>WO / Ticket</th>
                  </tr>
                </thead>
                <tbody>
                  {trackListLoading ? (
                    <tr>
                      <td colSpan="7" className="p-4 text-center">Loading...</td>
                    </tr>
                  ) : (
                    (() => {
                      const rows = trackShown.filter((o) => {
                        const tr = trackMap[String(refOf(o))];
                        if (trackWo.trim()) {
                          const hay = [tr?.woNo, o.ticketNo].filter(Boolean).join(" ").toLowerCase();
                          if (!hay.includes(trackWo.trim().toLowerCase())) return false;
                        }
                        if (trackStage) {
      if (trackStage === "New Indent") return Boolean(o.indentNo);
                          
                          if (!tr) return false;
                          if (trackStage === "Completed") return tr.current === "Completed";
                          if (tr.current === "Completed") return false;
                          if (tr.current === trackStage) return true;
                          const word = trackStage.split(" ")[0].toLowerCase();
                          const st = (tr.stages || []).find(
                            (s) =>
                              s.key === TRACK_STAGE_KEY[trackStage] ||
                              String(s.label || "").toLowerCase().includes(word)
                          );
                          return !!st && ["current", "partial"].includes(st.state);
                        }
                        return true;
                      });
                      if (!rows.length)
                        return (
                          <tr>
                            <td colSpan="7" className="p-4 text-center text-muted">
                              No Orders Found
                            </td>
                          </tr>
                        );
                      return rows.map((o) => {
                        const tr = trackMap[String(refOf(o))];
                        return (
                          <tr
                            key={o._id}
                            style={{ cursor: "pointer" }}
                            title="Click to open tracking"
                            onClick={() => openTrack(o)}
                          >
                            <td className="fw-bold">{o.ticketNo || "-"}</td>
                            <td>{o.customerName || "-"}</td>
                            <td>{o.materialType || "-"}</td>
                            <td className="fw-semibold">{o.productCode || "-"}</td>
                            <td className="fw-bold">{o.quantity}</td>
                            <td style={{ minWidth: 190 }}>
                              <StageSteps tr={tr} />
                            </td>
                            <td>{tr?.woNo || o.ticketNo || "-"}</td>
                          </tr>
                        );
                      });
                    })()
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {viewMode === "purchaseOrder" && (
        <>
          {/* Entry form: appears only after clicking "Purchase Order Entry" */}
          {showEntryForm && (
            <div className="po-split">
              {/* Left info panel */}
              <div className="po-side">
                <div className="po-side-brand">Purchase Order</div>

                <div className="po-side-hero">
                  <h2>Let's Get</h2>
                  <h1>Started</h1>
                  <p>
                    Fill in the order details to create a new purchase order.
                    Product details are filled automatically from the product
                    code.
                  </p>
                </div>

                <div className="po-side-foot">
                  {editingId ? "Updating Order" : "Order Entry"}
                </div>
              </div>

              {/* Right form panel */}
              <div className="po-main">
                <div className="po-heading">Purchase Order Entry Form</div>

                <form onSubmit={handleSubmit}>
                  {/* Order Category */}
                  <div className="po-radio-row mb-3">
                    <span className="po-section m-0">Order Category</span>
                    <div className="form-check m-0">
                      <input
                        className="form-check-input"
                        type="radio"
                        name="orderCategory"
                        value="Stationary"
                        checked={orderCategory === "Stationary"}
                        onChange={(e) => {
                          setOrderCategory(e.target.value);
                          setForm((prev) => ({ ...prev, orderType: "" }));
                        }}
                      />
                      <label className="form-check-label">Stationary</label>
                    </div>
                    <div className="form-check m-0">
                      <input
                        className="form-check-input"
                        type="radio"
                        name="orderCategory"
                        value="Security"
                        checked={orderCategory === "Security"}
                        onChange={(e) => {
                          setOrderCategory(e.target.value);
                          setForm((prev) => ({
                            ...prev,
                            orderType: "Inhouse"
                          }));
                        }}
                      />
                      <label className="form-check-label">Security</label>
                    </div>
                  </div>

                  <div className="row g-2">
                    {orderCategory === "Stationary" && (
                      <PoField
                        className="col-md-4"
                        icon="bi-receipt"
                        label="PO Number"
                        required
                        filled={has(form.purchaseOrderNo)}
                        error={errors.purchaseOrderNo}
                      >
                        <input
                          type="text"
                          name="purchaseOrderNo"
                          className="po-input"
                          value={form.purchaseOrderNo}
                          onChange={handleChange}
                        />
                      </PoField>
                    )}

                    {orderCategory === "Stationary" && (
                      <PoField
                        className="col-md-4"
                        icon="bi-calendar-event"
                        label="PO Date"
                        required
                        alwaysFloat
                        error={errors.poDate}
                      >
                        <input
                          type="date"
                          name="poDate"
                          className="po-input"
                          value={form.poDate}
                          onChange={handleChange}
                        />
                      </PoField>
                    )}

                    {orderCategory === "Stationary" && (
                      <PoField
                        className="col-md-4"
                        icon="bi-calendar-check"
                        label="Expected Date"
                        required
                        alwaysFloat
                        error={errors.expectedDeliveryDate}
                      >
                        <input
                          type="date"
                          name="expectedDeliveryDate"
                          className="po-input"
                          value={form.expectedDeliveryDate}
                          onChange={handleChange}
                          min={getMinExpectedDate()}
                        />
                      </PoField>
                    )}

                    <PoField
                      className="col-md-4"
                      icon="bi-upc-scan"
                      label="Product Code"
                      required
                      filled={has(form.productCode)}
                      error={errors.productCode}
                    >
                      <input
                        ref={productCodeRef}
                        type="text"
                        name="productCode"
                        className="po-input"
                        value={form.productCode}
                        onChange={handleChange}
                        onKeyDown={(e) =>
                          e.key === "Enter" && quantityRef.current?.focus()
                        }
                      />
                    </PoField>

                    <PoField
                      className="col-md-4"
                      icon="bi-123"
                      label="Order Quantity"
                      required
                      filled={has(form.quantity)}
                      error={errors.quantity}
                    >
                      <input
                        ref={quantityRef}
                        type="text" inputMode="decimal"
                        name="quantity"
                        className="po-input"
                        value={form.quantity}
                        onChange={handleChange}
                        onWheel={(e) => e.currentTarget.blur()}
                        onKeyDown={(e) =>
                          e.key === "Enter" && locationRef.current?.focus()
                        }
                      />
                    </PoField>



                    <PoField
                      className="col-md-4"
                      icon="bi-geo-alt"
                      label="Location"
                      required
                      alwaysFloat
                      caret
                      error={errors.location}
                    >
                      <select
                        ref={locationRef}
                        name="location"
                        className="po-input"
                        value={form.location}
                        onChange={handleChange}
                      >
                        <option value="">Select Location</option>
                        {locations.map((loc) => (
                          <option key={loc._id} value={loc._id}>
                            {loc.locationName}
                          </option>
                        ))}
                      </select>
                    </PoField>
                  </div>

                  <div className="po-section">Product Information</div>

                  <div className="row g-2">
                    <PoField
                      className="col-md-4"
                      icon="bi-tag"
                      label="Product Type"
                      filled={has(form.materialType)}
                    >
                      <input
                        className="po-input"
                        value={form.materialType}
                        readOnly
                      />
                    </PoField>

                    <PoField
                      className="col-md-8"
                      icon="bi-person"
                      label="Customer"
                      filled={has(form.customerName)}
                    >
                      <input
                        className="po-input"
                        value={form.customerName}
                        readOnly
                      />
                    </PoField>

                    <PoField
                      className="col-12"
                      icon="bi-card-text"
                      label="Description"
                      filled={has(form.description)}
                    >
                      <input
                        className="po-input"
                        value={form.description}
                        readOnly
                      />
                    </PoField>
                  </div>

                  <div className="po-section">Other Information</div>

                  <div className="row g-2">
                    <PoField
                      className="col-md-4"
                      icon="bi-diagram-3"
                      label="Order Type"
                      required
                      alwaysFloat
                      caret
                      error={errors.orderType}
                    >
                      <select
                        name="orderType"
                        className="po-input"
                        value={form.orderType}
                        onChange={handleChange}
                        disabled={
                          editingId !== null || orderCategory === "Security"
                        }
                      >
                        <option value="">Select</option>
                        <option value="Inhouse">Inhouse</option>
                        <option value="Out Source">Out Source</option>
                        
                      </select>
                    </PoField>

                    {form.orderType === "Out Source" && (
                      <SupplierChecklist
                        suppliers={suppliers}
                        value={form.remarks}
                        error={errors.remarks}
                        disabled={editingId !== null}
                        onChange={(v) => {
                          setForm((prev) => ({ ...prev, remarks: v }));
                          setErrors((prev) => ({ ...prev, remarks: "" }));
                        }}
                      />
                    )}

                    <PoField
                      className="col-12"
                      icon="bi-chat-left-text"
                      label="Remarks"
                      area
                      filled={has(form.remarks2)}
                    >
                      <textarea
                        name="remarks2"
                        className="po-input"
                        rows="2"
                        value={form.remarks2}
                        onChange={handleChange}
                      />
                    </PoField>

                    {orderCategory === "Stationary" && (
                      <PoField
                        className="col-12"
                        icon="bi-paperclip"
                        label="Upload File (PDF, XLS, XLSX)"
                        alwaysFloat
                      >
                        <input
                          type="file"
                          ref={fileRef}
                          className="po-input"
                          accept=".pdf,.xls,.xlsx"
                          onChange={(e) => {
                            const file = e.target.files[0];
                            if (file) {
                              const allowedTypes = [
                                "application/pdf",
                                "application/vnd.ms-excel",
                                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                              ];
                              if (!allowedTypes.includes(file.type)) {
                                Swal.fire({
                                  icon: "error",
                                  title: "Invalid File",
                                  text: "Only PDF and Excel files are allowed"
                                });
                                e.target.value = "";
                                setAttachment(null);
                                return;
                              }
                              setAttachment(file);
                            }
                          }}
                        />
                      </PoField>
                    )}
                  </div>

                  {!editingId && (
                    <>
                      <div className="po-section">Artwork Management</div>

                      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                        <span className="fw-semibold">Latest artwork:</span>
                        <span className={`badge ${latestMaster ? "bg-primary" : "bg-warning text-dark"}`}>
                          {latestMaster ? "V" + latestMaster.version : "No artwork"}
                        </span>
                        <small>Order needs an artwork version saved against the product code.</small>
                      </div>

                      <div className="row g-2 mb-2">
                        <PoField className="col-12 col-md-4" icon="bi-paperclip" label="Artwork File" alwaysFloat>
                          <input
                            ref={awFileInputRef}
                            type="file"
                            className="po-input"
                            accept=".pdf,.ai,.psd,.png,.jpg,.jpeg,.cdr,.zip"
                            onChange={(e) => setAwFile(e.target.files?.[0] || null)}
                          />
                        </PoField>

                        <PoField className="col-12 col-md-5" icon="bi-pencil" label="Version Note" filled={has(awNote)}>
                          <input
                            type="text"
                            className="po-input"
                            value={awNote}
                            onChange={(e) => setAwNote(e.target.value)}
                          />
                        </PoField>

                        <div className="col-12 col-md-3">
                          <button
                            type="button"
                            className="btn btn-info w-100"
                            disabled={!form.productCode || !awFile}
                            onClick={() => openArtConfirm(awFile, "master")}
                          >
                            {masterArt.length ? "Upload V" + nextMasterVer : "Upload V1"}
                          </button>
                        </div>
                      </div>

                      {errors.artwork && <div className="po-err mb-2">{errors.artwork}</div>}

                      {masterArt.length > 0 && (
                        <div className="table-responsive mb-2" style={{ fontSize: "12px" }}>
                          <table className="table table-bordered table-sm align-middle mb-0">
                            <thead>
                              <tr><th>Ver</th><th>File</th><th>Uploaded</th><th>Note</th></tr>
                            </thead>
                            <tbody>
                              {[latestMaster].filter(Boolean).map((v) => (
                                <tr key={v.version}>
                                  <td>V{v.version}</td>
                                  <td>
                                    <a href={`${BASE_URL}${v.filePath}`} onClick={(e) => openArtwork(e, v.filePath, v.fileName)}>
                                      {v.fileName}
                                    </a>
                                  </td>
                                  <td>
                                    {v.uploadedAt ? new Date(v.uploadedAt).toLocaleString("en-IN") : "-"}
                                    <br /><small>{v.uploadedBy}</small>
                                  </td>
                                  <td>{v.note || "-"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}

                  <button className="po-submit" type="submit" disabled={isSubmitting}>
                    {isSubmitting
                      ? "Processing..."
                      : editingId
                      ? "Update Order"
                      : "Save Order"}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ======================================================================
              FILTERS CARD
              ====================================================================== */}
          <div className="po-filter">
            <div className="po-filter-head">
              <div className="po-filter-title">
                <i className="bi bi-funnel-fill"></i>
                <span>Filters</span>
              </div>
              <span className="po-filter-count">
                {total} orders
              </span>
            </div>

            <div className="row g-2 align-items-end">
              <PoField
                className="col-6 col-lg-2"
                icon="bi-receipt"
                label="PO Number"
                filled={has(poSearch)}
              >
                <input
                  type="text"
                  className="po-input"
                  value={poSearch}
                  onChange={(e) => setPoSearch(e.target.value)}
                />
              </PoField>

              <PoField
                className="col-6 col-lg-2"
                icon="bi-ticket-perforated"
                label="Ticket No"
                filled={has(ticketNoSearch)}
              >
                <input
                  type="text"
                  className="po-input"
                  value={ticketNoSearch}
                  onChange={(e) => setTicketNoSearch(e.target.value)}
                />
              </PoField>

              <PoField
                className="col-6 col-lg-2"
                icon="bi-hash"
                label="Indent No"
                filled={has(indentNoSearch)}
              >
                <input
                  type="text"
                  className="po-input"
                  value={indentNoSearch}
                  onChange={(e) => setIndentNoSearch(e.target.value)}
                />
              </PoField>

              <PoField
                className="col-6 col-lg-2"
                icon="bi-calendar-event"
                label="From Date"
                alwaysFloat
              >
                <input
                  type="date"
                  className="po-input"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </PoField>

              <PoField
                className="col-6 col-lg-2"
                icon="bi-calendar-check"
                label="To Date"
                alwaysFloat
              >
                <input
                  type="date"
                  className="po-input"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </PoField>

              <PoField
                className="col-6 col-lg-2"
                icon="bi-diagram-3"
                label="Order Type"
                alwaysFloat
                caret
              >
                <select
                  className="po-input"
                  value={orderTypeFilter}
                  onChange={(e) => setOrderTypeFilter(e.target.value)}
                >
                  <option value="">All Types</option>
                  <option value="Inhouse">Inhouse</option>
                  <option value="Out Source">Out Source</option>
                  
                </select>
              </PoField>

              <PoField
                className="col-6 col-lg-2"
                icon="bi-upc-scan"
                label="Product Code"
                filled={has(productCodeSearch)}
              >
                <input
                  type="text"
                  className="po-input"
                  value={productCodeSearch}
                  onChange={(e) => setProductCodeSearch(e.target.value)}
                />
              </PoField>

              <PoField
                className="col-6 col-lg-3"
                icon="bi-person"
                label="Customer Name"
                alwaysFloat
                caret
              >
                <select
                  className="po-input"
                  value={customerFilter}
                  onChange={(e) => setCustomerFilter(e.target.value)}
                >
                  <option value="">All Customers</option>
                  {customers.map((cust, index) => (
                    <option key={index} value={cust}>
                      {cust}
                    </option>
                  ))}
                </select>
              </PoField>

              <div className="col-12 col-lg-3 d-flex gap-2">
                <button
                  type="button"
                  className="po-fbtn export"
                  onClick={exportToExcel}
                >
                  <i className="bi bi-file-earmark-excel"></i> Export Excel
                </button>
                <button
                  type="button"
                  className="po-fbtn clear"
                  onClick={() => {
                    setPoSearch("");
                    setTicketNoSearch("");
                    setIndentNoSearch("");
                    setProductCodeSearch("");
                    setFromDate("");
                    setToDate("");
                    setOrderTypeFilter("");
                    setCustomerFilter("");
                  }}
                >
                  <i className="bi bi-x-circle"></i> Clear
                </button>
              </div>
            </div>
          </div>

          {/* ======================================================================
              SAVED ORDERS TABLE
              ====================================================================== */}
          <div className="card shadow-lg mb-4">
            <div className="card-header text-center">
              <strong>Saved Customer Orders</strong>
            </div>

            <div
              className="table-responsive"
              style={{ maxHeight: "420px", overflowY: "auto" }}
            >
              <table
                className="table table-striped table-bordered table-hover align-middle text-center mb-0 small"
                style={{ minWidth: "2500px" }}
              >
                <thead className="table-dark sticky-top">
                  <tr>
                    <th>Chat</th>
                    <th>Ticket No</th>
                    <th>Indent No</th>
                    <th>PO No</th>
                    <th>Order Date</th>
                    <th>Expected Date</th>
                    <th>Product Code</th>
                    <th>Product Type</th>
                    <th>Grade</th>
                    <th>Description</th>
                    <th>Customer</th>
                    <th>Job Size</th>
                    <th>Lamination</th>
<th>Finish</th>
<th>Job No</th>
<th>Sample Type</th>
<th>Artwork</th>
<th>Specification</th>
                    <th>Paper</th>
                    <th>GSM</th>
                    <th>Order Qty</th>
                    <th>Waste %</th>
                    <th>Estimated Cost</th>
                    <th>Location</th>
                    <th>Order Type</th>
                    <th>Order Nature</th>
                    <th>Supplier Name</th>
                    <th>Remarks</th>
                    <th>Attachment</th>
                    <th>User</th>
                    <th>User Location</th>

                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {savedOrdersForTable.length === 0 ? (
                    <tr>
                      <td colSpan="32" className="p-4 text-center text-muted">
                        No customer orders to display. Planner-rejected artwork is listed under Artwork Reviews above.
                      </td>
                    </tr>
                  ) : (
                    savedOrdersForTable.map((order) => (
                      <tr key={order._id}>
                        <td>
                          <button
                            type="button"
                            aria-label="Open WhatsApp-style record chat"
                            title="Open chat"
                            style={{ position: "relative", width: 38, height: 34, border: 0, borderRadius: 18, background: "#128c7e", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 5px rgba(18,140,126,.22)" }}
                            onClick={() => setRecChat({ key: chatKeyOf(order), title: `${order.ticketNo || order.purchaseOrderNo || order.indentNo || "Order"} · ${order.customerName || ""}` })}
                          >
                            <i className="bi bi-whatsapp" style={{ fontSize: 18 }}></i>{chatCounts[chatKeyOf(order)]?.unread > 0 ? <span style={{ position: "absolute", top: -7, right: -7, minWidth: 18, height: 18, padding: "0 4px", border: "2px solid #fff", borderRadius: 10, background: "#f28c28", color: "#fff", fontSize: 10, fontWeight: 800, lineHeight: "14px", textAlign: "center" }}>{chatCounts[chatKeyOf(order)].unread}</span> : null}
                          </button>
                        </td>
                        <td className="fw-bold">{order.ticketNo || "-"}</td>
                        <td className="fw-bold">{order.indentNo || "-"}</td>
                        <td className="fw-bold text-primary">
                          {order.purchaseOrderNo || "-"}
                        </td>
                        <td>
                          {order.poDate
                            ? new Date(order.poDate).toLocaleDateString(
                                "en-IN"
                              )
                            : "-"}
                        </td>
                        <td>
                          {order.locationSplits?.length > 1 ? (
                            <select className="form-select form-select-sm" value="" onChange={() => {}} style={{ minWidth: 150 }}>
                              <option value="">{order.locationSplits.length} dates</option>
                              {order.locationSplits.map((l, i) => (
                                <option key={i} value="" disabled>{l.locationName || "-"}: {l.deliveryDate ? new Date(l.deliveryDate).toLocaleDateString("en-IN") : "-"}</option>
                              ))}
                            </select>
                          ) : order.expectedDeliveryDate
                            ? new Date(
                                order.expectedDeliveryDate
                              ).toLocaleDateString("en-IN")
                            : "-"}
                        </td>
                        <td className="fw-semibold">{order.productCode}</td>
                        <td
                          className="cell-expandable"
                          style={{
                            maxWidth: "200px",
                            whiteSpace:
                              expandedCell === `material-${order._id}`
                                ? "normal"
                                : "nowrap"
                          }}
                          onClick={() =>
                            setExpandedCell(
                              expandedCell === `material-${order._id}`
                                ? null
                                : `material-${order._id}`
                            )
                          }
                        >
                          {expandedCell === `material-${order._id}`
                            ? order.materialType
                            : truncateText(order.materialType)}
                        </td>
                        <td>{order.grade || "-"}</td>
                        <td
                          className="cell-expandable"
                          style={{
                            maxWidth: "320px",
                            whiteSpace:
                              expandedCell === `desc-${order._id}`
                                ? "normal"
                                : "nowrap"
                          }}
                          onClick={() =>
                            setExpandedCell(
                              expandedCell === `desc-${order._id}`
                                ? null
                                : `desc-${order._id}`
                            )
                          }
                        >
                          {expandedCell === `desc-${order._id}`
                            ? order.description
                            : truncateText(order.description)}
                        </td>
                        <td
                          className="cell-expandable"
                          style={{
                            maxWidth: "280px",
                            whiteSpace:
                              expandedCell === `cust-${order._id}`
                                ? "normal"
                                : "nowrap"
                          }}
                          onClick={() =>
                            setExpandedCell(
                              expandedCell === `cust-${order._id}`
                                ? null
                                : `cust-${order._id}`
                            )
                          }
                        >
                          {expandedCell === `cust-${order._id}`
                            ? order.customerName
                            : truncateText(order.customerName)}
                        </td>
                        <td
                          className="cell-expandable"
                          style={{
                            maxWidth: "160px",
                            whiteSpace:
                              expandedCell === `js-${order._id}`
                                ? "normal"
                                : "nowrap"
                          }}
                          onClick={() =>
                            setExpandedCell(
                              expandedCell === `js-${order._id}`
                                ? null
                                : `js-${order._id}`
                            )
                          }
                        >
                          {expandedCell === `js-${order._id}`
                            ? order.jobSize || "-"
                            : truncateText(order.jobSize, 15)}
                        </td>
                        <td>{order.lamination || "-"}</td>
<td
  className="cell-expandable"
  style={{
    maxWidth: "160px",
    whiteSpace: expandedCell === `finish-${order._id}` ? "normal" : "nowrap"
  }}
  onClick={() =>
    setExpandedCell(
      expandedCell === `finish-${order._id}` ? null : `finish-${order._id}`
    )
  }
>
  {expandedCell === `finish-${order._id}`
    ? order.finish || "-"
    : truncateText(order.finish, 15)}
</td>
<td>{order.jobNo || "-"}</td>
<td>{order.sampleType || "-"}</td>
<td>
  {order.artwork?.filePath ? (
    <button
      type="button"
      className="btn btn-sm btn-info"
      title={order.artwork.fileName}
      onClick={(e) => openArtwork(e, order.artwork.filePath, order.artwork.fileName)}
    >
      View
    </button>
  ) : "-"}
  {order.status === "ARTWORK_REJECTED_BY_PLANNER" && (
    <div className="small text-danger mt-1" title={order.plannerArtworkComment}>
      Planner rejected{order.plannerArtworkComment ? `: ${truncateText(order.plannerArtworkComment, 40)}` : ""}
    </div>
  )}
</td>
<td
  className="cell-expandable"
  style={{
    maxWidth: "220px",
    whiteSpace:
      expandedCell === `spec-${order._id}` ? "normal" : "nowrap"
  }}
  onClick={() =>
    setExpandedCell(
      expandedCell === `spec-${order._id}` ? null : `spec-${order._id}`
    )
  }
>
  {expandedCell === `spec-${order._id}`
    ? order.specification || "-"
    : truncateText(order.specification)}
</td>
                        <td>
                          {[order.paperGroup, order.paperSize, order.millName]
                            .filter(Boolean)
                            .join(" / ") || "-"}
                        </td>
                        <td>{order.gsm || "-"}</td>
                        <td className="fw-bold">
                          {order.quantity}
                          {order.supplierSplits?.length > 1 && (
                            <div className="fw-normal">{order.supplierSplits.map((s) => s.quantity).join(", ")}</div>
                          )}
                        </td>
                        <td>
                          {order.supplierSplits?.length > 1 ? (
                            <>
                              <div>{order.supplierSplits.map((s) => `${Number(s.wastePct || 0).toFixed(2)}%`).join(", ")}</div>
                              <div className="fw-bold">Total: {Number(order.orderWastePct || 0).toFixed(2)}%</div>
                            </>
                          ) : (
                            `${Number(order.orderWastePct || 0).toFixed(2)}%`
                          )}
                        </td>
                        <td>
                          {order.estimatedCost
                            ? Number(order.estimatedCost).toLocaleString("en-IN")
                            : "-"}
                        </td>
                        <td>
                          {order.locationSplits?.length > 1 ? (
                            <select className="form-select form-select-sm" value="" onChange={() => {}} style={{ minWidth: 150 }}>
                              <option value="">{order.locationSplits.length} locations</option>
                              {order.locationSplits.map((l, i) => (
                                <option key={i} value="" disabled>{l.locationName || "-"}: {l.quantity}{l.deliveryDate ? " (" + new Date(l.deliveryDate).toLocaleDateString("en-IN") + ")" : ""}</option>
                              ))}
                            </select>
                          ) : (
                            order.location?.locationName || "-"
                          )}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              order.orderType === "Inhouse"
                                ? "bg-primary"
                                : order.orderType === "Out Source"
                                ? "bg-warning text-dark"
                                : "bg-info text-dark"
                            }`}
                          >
                            {order.orderType || "-"}
                          </span>
                        </td>
                        <td>{order.orderNature || "-"}</td>
                        <td
                          className="cell-expandable"
                          style={{
                            maxWidth: "220px",
                            whiteSpace:
                              expandedCell === `remarks-${order._id}`
                                ? "normal"
                                : "nowrap"
                          }}
                          onClick={() =>
                            setExpandedCell(
                              expandedCell === `remarks-${order._id}`
                                ? null
                                : `remarks-${order._id}`
                            )
                          }
                        >
                          {expandedCell === `remarks-${order._id}`
                            ? splitSuppliers(order.remarks).join(", ")
                            : truncateText(splitSuppliers(order.remarks).join(", "))}
                        </td>
                        <td
                          className="cell-expandable"
                          style={{
                            maxWidth: "220px",
                            whiteSpace:
                              expandedCell === `remarks2-${order._id}`
                                ? "normal"
                                : "nowrap"
                          }}
                          onClick={() =>
                            setExpandedCell(
                              expandedCell === `remarks2-${order._id}`
                                ? null
                                : `remarks2-${order._id}`
                            )
                          }
                        >
                          {expandedCell === `remarks2-${order._id}`
                            ? order.remarks2
                            : truncateText(order.remarks2)}
                        </td>
                        <td>
                          {order.attachment ? (
                            <a
                              href={`${BASE_URL}/uploads/${order.attachment}`}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-info"
                            >
                              View
                            </a>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td
                          style={{ cursor: "pointer", maxWidth: "200px" }}
                          onClick={() =>
                            setExpandedCell(
                              expandedCell === `user-${order._id}`
                                ? null
                                : `user-${order._id}`
                            )
                          }
                        >
                          {expandedCell === `user-${order._id}` ? (
                            <div style={{ lineHeight: "1.2" }}>
                              <div className="fw-bold">
                                {order.user || "System"}
                              </div>
                              <small className="text-muted">
                                {order.createdAt
                                  ? new Date(order.createdAt).toLocaleString(
                                      "en-IN"
                                    )
                                  : ""}
                              </small>
                            </div>
                          ) : (
                            <div>
                              <div>{truncateText(order.user || "System")}</div>
                              <small className="text-muted">
                                {truncateText(
                                  order.createdAt
                                    ? new Date(order.createdAt).toLocaleString(
                                        "en-IN"
                                      )
                                    : "",
                                  16
                                )}
                              </small>
                            </div>
                          )}
                        </td>
                        <td>
                          {order.userLocations?.length > 0
                            ? order.userLocations.join(", ")
                            : "-"}
                        </td>

                        <td className="text-center align-middle">
                          {order.user === loggedInUser || isAdmin ? (
                            <div className="d-flex gap-2 justify-content-center">
                              <button
                                className="btn btn-sm btn-warning"
                                onClick={() => handleEdit(order)}
                                disabled={convertedOrderIds.includes(String(order._id)) && !isAdmin}
                                title={
                                  convertedOrderIds.includes(String(order._id)) && !isAdmin
                                    ? "Already converted to Work Order — cannot edit"
                                    : ""
                                }
                              >
                                Edit
                              </button>
                              <button
                                className="btn btn-sm btn-secondary"
                                onClick={() => handleDelete(order._id)}
                              >
                                Archive
                              </button>
                            </div>
                          ) : (
                            <span className="fw-bold text-muted">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="d-flex justify-content-center align-items-center gap-3 p-2">
              <button
                className="btn btn-sm btn-secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Prev
              </button>
              <span>
                Page {page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
              </span>
              <button
                className="btn btn-sm btn-secondary"
                disabled={page >= Math.ceil(total / PAGE_SIZE)}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default CustomerDashboard;

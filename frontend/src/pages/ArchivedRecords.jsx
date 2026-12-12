import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import BASE_URL from "../config/api";

const tabs = [
  { id: "indents", label: "Stationary Indents", type: "indent" },
  { id: "orders", label: "Order Management", type: "order" },
  { id: "workOrders", label: "Planning", type: "planning" }
];

const ARCHIVE_CSS = `
  .archive-page { --archive-teal: #0b3a45; --archive-teal-mid: #0f5560; --archive-coral: #e4572e; --archive-line: #e3e7ec; --archive-muted: #697586; color: #1f2937; font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif; }
  .archive-page .archive-heading { display: flex; align-items: center; gap: 12px; }
  .archive-page .archive-heading-icon { width: 42px; height: 42px; display: grid; place-items: center; border-radius: 10px; color: var(--archive-teal); background: #e3f1f4; border: 1px solid #b9d6dd; font-size: 19px; }
  .archive-page h3 { color: var(--archive-teal); font-weight: 750; letter-spacing: -.25px; }
  .archive-page .archive-subtitle { color: var(--archive-muted); font-size: 13px; }
  .archive-page .nav-tabs { justify-content: center; border-bottom: 0; gap: 10px; margin-bottom: 18px !important; }
  .archive-page .nav-tabs .nav-link { color: #566273; background: #fff; border: 1px solid #dce4e8; border-radius: 9px; font-size: 13px; font-weight: 700; padding: 10px 18px; box-shadow: 0 3px 9px rgba(11,58,69,.10); transition: transform .15s ease, box-shadow .15s ease, background .15s ease; }
  .archive-page .nav-tabs .nav-link:hover { color: var(--archive-teal); background: #f4f8f9; border-color: #b9d6dd; box-shadow: 0 5px 13px rgba(11,58,69,.16); transform: translateY(-1px); }
  .archive-page .nav-tabs .nav-link.active { color: #fff; background: linear-gradient(135deg, var(--archive-teal), var(--archive-teal-mid)); border-color: var(--archive-teal); box-shadow: 0 5px 14px rgba(11,58,69,.24), inset 0 -3px 0 var(--archive-coral); }
  .archive-page .archive-filter-panel { padding: 14px; margin-bottom: 14px; background: #fff; border: 1px solid var(--archive-line); border-radius: 10px; box-shadow: 0 2px 8px rgba(16,24,40,.045); }
  .archive-page .form-label { color: var(--archive-teal); font-size: 11.5px; font-weight: 700; }
  .archive-page .form-control, .archive-page .form-select { min-height: 36px; border-color: #cfd6de; border-radius: 6px; color: #1f2937; font-size: 12.5px; box-shadow: none; }
  .archive-page .form-control:focus, .archive-page .form-select:focus { border-color: var(--archive-teal-mid); box-shadow: 0 0 0 3px rgba(15,85,96,.12); }
  .archive-page .card { border: 1px solid var(--archive-line); border-radius: 10px; overflow: hidden; box-shadow: 0 2px 10px rgba(16,24,40,.06) !important; }
  .archive-page .card-header { padding: 11px 14px; color: #fff; background: linear-gradient(90deg, var(--archive-teal), var(--archive-teal-mid)); border-bottom: 2px solid var(--archive-coral); font-size: 13px; letter-spacing: .2px; }
  .archive-page .table { color: #263442; font-size: 11.5px; }
  .archive-page .table thead th, .archive-page .table thead.table-dark th { position: sticky; top: 0; z-index: 2; padding: 8px 9px; color: #fff; background: var(--archive-teal) !important; border-color: #28606a; font-size: 11px; font-weight: 700; white-space: nowrap; }
  .archive-page .table tbody td, .archive-page .table tbody th { padding: 7px 9px; border-color: #e7ebef; vertical-align: middle; }
  .archive-page .archive-long-text { overflow-wrap: anywhere; white-space: normal; }
  .archive-page .archive-expand-text { display: inline-block; margin-left: 4px; padding: 0; border: 0; color: var(--archive-teal-mid); background: transparent; font-size: 10px; font-weight: 700; text-decoration: underline; white-space: nowrap; }
  .archive-page .table tbody tr:hover > * { background: #fff3ed; }
  .archive-page .table .btn-primary { color: #fff; background: var(--archive-coral); border-color: var(--archive-coral); font-weight: 650; }
  .archive-page .table .btn-primary:hover { background: #c94a27; border-color: #c94a27; }
  .archive-page .table .btn-outline-secondary { color: var(--archive-teal); border-color: #b9d6dd; }
  .archive-page .table .btn-outline-secondary:hover { color: var(--archive-teal); background: #e3f1f4; border-color: var(--archive-teal-mid); }
  .archive-page .table .badge { font-weight: 650; }
  .archive-page .alert { border-radius: 8px; font-size: 13px; }
`;

const flattenRecord = (value, prefix = "", result = {}) => {
  Object.entries(value || {}).forEach(([key, item]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (item && typeof item === "object" && !Array.isArray(item) && !(item instanceof Date)) {
      if (Object.keys(item).length) flattenRecord(item, path, result);
      else result[path] = "{}";
    } else if (item !== undefined) {
      result[path] = Array.isArray(item) ? JSON.stringify(item) : item;
    }
  });
  return result;
};

const displayValue = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toLocaleString("en-IN");
  }
  return String(value);
};

function ExpandableText({ value, limit = 36 }) {
  const [expanded, setExpanded] = useState(false);
  const text = displayValue(value);
  if (text.length <= limit) return text;
  return (
    <span className="archive-long-text">
      {expanded ? text : `${text.slice(0, limit)}…`}
      <button type="button" className="archive-expand-text" aria-expanded={expanded} onClick={() => setExpanded((current) => !current)}>
        {expanded ? "Less" : "More"}
      </button>
    </span>
  );
}

const formatDate = (value, withTime = false) => value
  ? new Date(value).toLocaleString("en-IN", withTime ? undefined : { dateStyle: "medium" })
  : "—";

function ArchivedOrdersTable({ rows, busyId, onRestore, onDelete }) {
  return (
    <div className="card shadow-lg mb-4">
      <div className="card-header text-center"><strong>Archived Customer Orders</strong></div>
      <div className="table-responsive" style={{ maxHeight: "420px", overflowY: "auto" }}>
        <table className="table table-striped table-bordered table-hover align-middle text-center mb-0 small" style={{ minWidth: "3200px" }}>
          <thead className="table-dark sticky-top">
            <tr>
              <th>Action</th><th>Ticket No</th><th>PO No</th><th>Order Date</th><th>Expected Date</th><th>Product Code</th><th>Product Type</th>
              <th>Description</th><th>Customer</th><th>Job Size</th><th>Lamination</th><th>Finish</th><th>Job No</th><th>Sample Type</th>
              <th>Artwork</th><th>Specification</th><th>Paper</th><th>GSM</th><th>Order Qty</th><th>Waste %</th><th>Estimated Cost</th>
              <th>Location</th><th>Order Type</th><th>Order Nature</th><th>Supplier Name</th><th>Remarks</th><th>Attachment</th>
              <th>User</th><th>User Location</th><th>Indent No</th><th>Archived At</th><th>Archived By</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length ? <tr><td colSpan="32" className="p-4 text-center text-muted">No Orders Found</td></tr> : rows.map((order) => (
              <tr key={order._id}>
                <td><div className="d-inline-flex gap-1"><button className="btn btn-sm btn-primary" disabled={busyId === order._id} onClick={() => onRestore("order", order._id)}>{busyId === order._id ? "Working…" : "Restore"}</button><button className="btn btn-sm btn-danger" disabled={busyId === order._id} onClick={() => onDelete("order", order._id)}>{busyId === order._id ? "Working…" : "Delete"}</button></div></td>
                <td className="fw-bold">{order.ticketNo || "-"}</td>
                <td className="fw-bold text-primary">{order.purchaseOrderNo || "-"}</td>
                <td>{formatDate(order.poDate)}</td>
                <td>{order.locationSplits?.length > 1
                  ? order.locationSplits.map((split) => `${split.locationName || "-"}: ${formatDate(split.deliveryDate)}`).join(" | ")
                  : formatDate(order.expectedDeliveryDate)}</td>
                <td className="fw-semibold">{displayValue(order.productCode)}</td>
                <td><ExpandableText value={order.materialType} /></td><td><ExpandableText value={order.description} limit={42} /></td><td><ExpandableText value={order.customerName} /></td>
                <td>{displayValue(order.jobSize)}</td><td>{displayValue(order.lamination)}</td><td>{displayValue(order.finish)}</td>
                <td>{displayValue(order.jobNo)}</td><td>{displayValue(order.sampleType)}</td>
                <td>{order.artwork?.fileName || (order.artwork?.filePath ? "Available" : "—")}</td>
                <td><ExpandableText value={order.specification} limit={42} /></td>
                <td>{[order.paperGroup, order.paperSize, order.millName].filter(Boolean).join(" / ") || "—"}</td>
                <td>{displayValue(order.gsm)}</td><td className="fw-bold">{displayValue(order.quantity)}{order.supplierSplits?.length > 1 && <div className="fw-normal">{order.supplierSplits.map((split) => split.quantity).join(", ")}</div>}</td>
                <td>{order.supplierSplits?.length > 1 ? <><div>{order.supplierSplits.map((split) => `${Number(split.wastePct || 0).toFixed(2)}%`).join(", ")}</div><div className="fw-bold">Total: {Number(order.orderWastePct || 0).toFixed(2)}%</div></> : `${Number(order.orderWastePct || 0).toFixed(2)}%`}</td>
                <td>{order.estimatedCost ? Number(order.estimatedCost).toLocaleString("en-IN") : "—"}</td>
                <td>{order.location?.locationName || "—"}</td>
                <td><span className={`badge ${order.orderType === "Inhouse" ? "bg-primary" : order.orderType === "Out Source" ? "bg-warning text-dark" : "bg-info text-dark"}`}>{order.orderType || "—"}</span></td>
                <td><ExpandableText value={order.orderNature} /></td><td><ExpandableText value={order.remarks} limit={42} /></td><td><ExpandableText value={order.remarks2} limit={42} /></td>
                <td>{order.attachment ? <a href={`${BASE_URL}/uploads/${order.attachment}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-info">View</a> : "—"}</td>
                <td>{order.user || "System"}</td><td>{order.userLocations?.join(", ") || "—"}</td>
                <td>{displayValue(order.indentNo)}</td>
                <td>{formatDate(order.archivedAt, true)}</td><td>{displayValue(order.archivedBy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ArchivedIndentsTable({ rows, busyId, onRestore, onDelete }) {
  return (
    <div className="card shadow-lg mb-4">
      <div className="card-header text-center"><strong>Archived Stationary Indents</strong></div>
      <div className="table-responsive" style={{ maxHeight: "420px", overflowY: "auto" }}>
        <table className="table border-black table-bordered table-hover align-middle text-center bg-white mb-0 small" style={{ minWidth: 2600 }}>
          <thead className="table-dark sticky-top"><tr>
            <th>Action</th><th>Indent No</th><th>Product Code</th><th>Description</th><th>Customer</th><th>Delivery Date</th><th>Product Type</th><th>Qty</th>
            <th>Requested Location</th><th>Lamination</th><th>Finish</th><th>Group</th><th>GSM</th><th>Job No</th><th>SO No</th><th>SO Date</th>
            <th>Sample Type</th><th>Product Family</th><th>Physical Reference</th><th>Expected Order Value</th><th>Costing Confirmation</th>
            <th>Customer PO No</th><th>Customer PO Date</th><th>Type of Billing</th><th>Customer Copy</th><th>Artwork</th><th>Status</th>
            <th>Remarks</th><th>Specification</th><th>Requested By</th><th>Requested At</th><th>User Location</th><th>Archived At</th><th>Archived By</th>
          </tr></thead>
          <tbody>
            {!rows.length ? <tr><td colSpan="34" className="text-center text-muted py-4">No Indents Found</td></tr> : rows.map((indent) => {
              const item = indent.items?.[0] || {};
              return <tr key={indent._id}>
                <td><div className="d-inline-flex gap-1"><button className="btn btn-sm btn-primary" disabled={busyId === indent._id} onClick={() => onRestore("indent", indent._id)}>{busyId === indent._id ? "Working…" : "Restore"}</button><button className="btn btn-sm btn-danger" disabled={busyId === indent._id} onClick={() => onDelete("indent", indent._id)}>{busyId === indent._id ? "Working…" : "Delete"}</button></div></td>
                <td className="fw-bold text-primary">{displayValue(indent.indentNo)}</td><td className="fw-semibold">{displayValue(item.productCode)}</td>
                <td><ExpandableText value={item.description} limit={42} /></td><td><ExpandableText value={item.customerName} /></td><td>{formatDate(item.deliveryDate)}</td>
                <td>{displayValue(item.materialType)}</td><td className="fw-semibold">{displayValue(item.quantity)}</td>
                <td>{indent.location?.locationName || "—"}</td><td>{displayValue(item.lamination)}</td><td>{displayValue(item.finish)}</td>
                <td>{displayValue(item.paperGroup)}</td><td>{displayValue(item.gsm)}</td><td>{displayValue(item.jobNo)}</td>
                <td>{displayValue(item.soNo)}</td><td>{formatDate(item.soDate)}</td><td>{displayValue(item.sampleType)}</td>
                <td><ExpandableText value={item.productFamily} /></td><td><ExpandableText value={item.physicalReference} limit={42} /></td>
                <td>{item.expectedOrderValue ? Number(item.expectedOrderValue).toLocaleString("en-IN") : "—"}</td>
                <td>{displayValue(item.costingConfirmation)}</td><td>{displayValue(item.customerPoNo)}</td><td>{formatDate(item.customerPoDate)}</td>
                <td><ExpandableText value={item.typeOfBilling} /></td>
                <td>{item.customerCopy?.filePath ? <a href={`${BASE_URL}${item.customerCopy.filePath}`} target="_blank" rel="noreferrer">View</a> : "—"}</td>
                <td>{item.artwork?.filePath ? <a href={`${BASE_URL}${item.artwork.filePath}`} target="_blank" rel="noreferrer">View</a> : (item.artworkVersions || []).map((v) => `v${v.version} ${v.status}`).join(", ") || "—"}</td>
                <td>{displayValue(indent.status)}</td><td><ExpandableText value={item.remark} limit={42} /></td><td><ExpandableText value={item.specification} limit={42} /></td>
                <td>{indent.user || "System"}</td><td>{formatDate(indent.createdAt, true)}</td><td>{indent.userLocations?.join(", ") || "—"}</td>
                <td>{formatDate(indent.archivedAt, true)}</td><td>{displayValue(indent.archivedBy)}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const joinMachineValues = (workOrder, field) => (workOrder.machines || []).map((machine) => {
  const value = machine[field];
  if (field === "machineId" || field === "activityId") return value?.machineName || value?.activityName || value?._id || value || "";
  return value === true ? "Yes" : value === false ? "No" : value || "";
}).filter(Boolean).join(", ") || "—";

function ArchivedPlanningTable({ rows, busyId, onRestore, onDelete }) {
  return (
    <div className="card shadow-lg mb-4">
      <div className="card-header text-center"><strong>Archived Planning Work Orders</strong></div>
      <div className="table-responsive" style={{ maxHeight: "420px", overflowY: "auto" }}>
        <table className="table table-striped table-bordered table-hover align-middle text-center mb-0 small" style={{ minWidth: 3000 }}>
          <thead className="table-dark sticky-top"><tr>
            <th>Action</th><th>SL No</th><th>WO No</th><th>Product Code</th><th>PO No</th><th>Priority</th><th>Customer Name</th><th>Product Type</th>
            <th>Job Description</th><th>WO Date</th><th>Location</th><th>Expected Date</th><th>Activity</th><th>Machines</th><th>Color Front</th><th>Color Back</th>
            <th>Inches</th><th>Slit Number</th><th>Booklet</th><th>Paper Code</th><th>Description</th><th>Group Description</th><th>Mill Name</th>
            <th>GSM</th><th>Paper Size</th><th>Paper Qty</th><th>Order Qty</th><th>Waste %</th><th>Total Qty</th><th>Job Size</th><th>UPS</th>
            <th>Impression Front</th><th>Impression Back</th><th>Total Impression</th><th>Ink Details</th><th>Remarks</th><th>Dispatch Location</th>
            <th>Quantity in Box</th><th>View PDF</th><th>Planning</th><th>User Locations</th><th>Archived At</th><th>Archived By</th>
          </tr></thead>
          <tbody>
            {!rows.length ? <tr><td colSpan="43" className="text-center text-muted py-4">No Work Orders Found</td></tr> : rows.map((workOrder) => (
              <tr key={workOrder._id}>
                <td><div className="d-inline-flex gap-1"><button className="btn btn-sm btn-primary" disabled={busyId === workOrder._id} onClick={() => onRestore("planning", workOrder._id)}>{busyId === workOrder._id ? "Working…" : "Restore"}</button><button className="btn btn-sm btn-danger" disabled={busyId === workOrder._id} onClick={() => onDelete("planning", workOrder._id)}>{busyId === workOrder._id ? "Working…" : "Delete"}</button></div></td>
                <td>{displayValue(workOrder.slNo)}</td><td className="fw-bold">{displayValue(workOrder.efiWoNumber)}</td>
                <td className="font-monospace fw-bold text-primary">{displayValue(workOrder.productCode)}</td><td>{displayValue(workOrder.purchaseOrderNo)}</td>
                <td>{displayValue(workOrder.priority)}</td><td>{displayValue(workOrder.customer?.name || workOrder.customer)}</td><td>{displayValue(workOrder.productType)}</td>
                <td><ExpandableText value={workOrder.productName} limit={42} /></td><td>{formatDate(workOrder.createdAt)}</td>
                <td>{workOrder.locationSplits?.length > 1 ? workOrder.locationSplits.map((split) => split.locationName).filter(Boolean).join(", ") : displayValue(workOrder.location)}</td>
                <td>{workOrder.locationSplits?.length > 1 ? workOrder.locationSplits.map((split) => `${split.locationName || "-"}: ${formatDate(split.deliveryDate)}`).join(" | ") : formatDate(workOrder.expectedDeliveryDate)}</td>
                <td><ExpandableText value={joinMachineValues(workOrder, "activityId")} /></td><td><ExpandableText value={joinMachineValues(workOrder, "machineId")} /></td>
                <td>{displayValue(workOrder.colorFront)}</td><td>{displayValue(workOrder.colorBack)}</td>
                <td>{joinMachineValues(workOrder, "inches")}</td><td>{joinMachineValues(workOrder, "slitNumber")}</td>
                <td>{joinMachineValues(workOrder, "isBooklet")}</td>
                <td><ExpandableText value={(workOrder.materials || []).map((material) => material.materialCode).filter(Boolean).join(", ")} /></td>
                <td><ExpandableText value={(workOrder.materials || []).map((material) => material.materialDescription).filter(Boolean).join(", ")} limit={42} /></td>
                <td><ExpandableText value={(workOrder.materials || []).map((material) => material.materialGroupDescription).filter(Boolean).join(", ")} limit={42} /></td>
                <td><ExpandableText value={(workOrder.materials || []).map((material) => material.mill).filter(Boolean).join(", ")} /></td>
                <td>{(workOrder.materials || []).map((material) => material.gsm).filter(Boolean).join(", ") || "—"}</td>
                <td>{(workOrder.materials || []).map((material) => material.paperSize).filter(Boolean).join(", ") || "—"}</td>
                <td>{(workOrder.materials || []).map((material) => material.paperQty).filter((value) => value != null).join(", ") || "—"}</td>
                <td>{displayValue(workOrder.orderQty)}</td><td>{displayValue(workOrder.wasteQty)}</td><td>{displayValue(workOrder.totalQty)}</td>
                <td>{displayValue(workOrder.jobSize)}</td><td>{`${displayValue(workOrder.UPS)} ${joinMachineValues(workOrder, "UPS")}`.trim()}</td>
                <td>{`${displayValue(workOrder.impFront)} ${joinMachineValues(workOrder, "impFront")}`.trim()}</td>
                <td>{`${displayValue(workOrder.impBack)} ${joinMachineValues(workOrder, "impBack")}`.trim()}</td>
                <td>{`${displayValue(workOrder.totalImp)} ${joinMachineValues(workOrder, "totalImp")}`.trim()}</td>
                <td><ExpandableText value={workOrder.inkDetails} limit={42} /></td><td><ExpandableText value={workOrder.remarks} limit={42} /></td><td><ExpandableText value={workOrder.dispatchLocation} /></td>
                <td>{displayValue(workOrder.boxQty)}</td>
                <td>{workOrder.itemPdfPath ? <a href={`${BASE_URL}${workOrder.itemPdfPath}`} target="_blank" rel="noreferrer">View</a> : "—"}</td>
                <td>{workOrder.planningUser ? `${workOrder.planningUser} - ${formatDate(workOrder.createdAt)}` : "—"}</td>
                <td>{workOrder.userLocations?.join(", ") || "—"}</td><td>{formatDate(workOrder.archivedAt, true)}</td><td>{displayValue(workOrder.archivedBy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ArchivedRecords() {
  const [records, setRecords] = useState({ indents: [], orders: [], workOrders: [] });
  const [activeTab, setActiveTab] = useState("indents");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [archivedFrom, setArchivedFrom] = useState("");
  const [archivedTo, setArchivedTo] = useState("");
  const [ticketSearch, setTicketSearch] = useState("");
  const [poSearch, setPoSearch] = useState("");
  const [indentSearch, setIndentSearch] = useState("");
  const [productCodeSearch, setProductCodeSearch] = useState("");
  const [orderFrom, setOrderFrom] = useState("");
  const [orderTo, setOrderTo] = useState("");
  const [orderTypeFilter, setOrderTypeFilter] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [supplierSearch, setSupplierSearch] = useState("");
  const [indentNoSearch, setIndentNoSearch] = useState("");
  const [indentProductSearch, setIndentProductSearch] = useState("");
  const [indentCustomerSearch, setIndentCustomerSearch] = useState("");
  const [indenterSearch, setIndenterSearch] = useState("");
  const [indentLocationSearch, setIndentLocationSearch] = useState("");
  const [indentFrom, setIndentFrom] = useState("");
  const [indentTo, setIndentTo] = useState("");
  const [woNoSearch, setWoNoSearch] = useState("");
  const [woProductSearch, setWoProductSearch] = useState("");
  const [woMachineSearch, setWoMachineSearch] = useState("");
  const [woCustomerSearch, setWoCustomerSearch] = useState("");
  const [woLocationSearch, setWoLocationSearch] = useState("");
  const [plannerSearch, setPlannerSearch] = useState("");
  const [woFrom, setWoFrom] = useState("");
  const [woTo, setWoTo] = useState("");
  const [expandedId, setExpandedId] = useState("");
  const token = localStorage.getItem("token");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${BASE_URL}/api/archives`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setRecords(res.data || { indents: [], orders: [], workOrders: [] });
    } catch (err) {
      setError(err.response?.data?.message || "Could not load archived records.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const restore = async (type, id) => {
    const confirmation = await Swal.fire({
      title: "Restore archived record?",
      text: "This will return the record to its original screen.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Restore",
      confirmButtonColor: "#2563eb",
      cancelButtonColor: "#64748b"
    });
    if (!confirmation.isConfirmed) return;

    setBusyId(id);
    try {
      await axios.patch(`${BASE_URL}/api/archives/${type}/${id}/restore`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not restore record.");
    } finally {
      setBusyId("");
    }
  };

  const deleteArchived = async (type, id) => {
    const confirmation = await Swal.fire({
      title: "Delete archived record?",
      text: "This permanently deletes the record and cannot be undone.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete permanently",
      confirmButtonColor: "#d33",
      cancelButtonColor: "#64748b"
    });
    if (!confirmation.isConfirmed) return;
    setBusyId(id);
    try {
      await axios.delete(`${BASE_URL}/api/archives/${type}/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete archived record.");
    } finally {
      setBusyId("");
    }
  };

  const rows = records[activeTab] || [];
  const tab = tabs.find((item) => item.id === activeTab);
  const flattenedRows = useMemo(() => rows.map((row) => ({ row, values: flattenRecord(row) })), [rows]);
  const statuses = useMemo(() => [...new Set(rows.map((row) => row.status).filter(Boolean))].sort(), [rows]);
  const filteredRows = useMemo(() => flattenedRows.filter(({ row, values }) => {
    const needle = search.trim().toLowerCase();
    if (needle && !JSON.stringify(values).toLowerCase().includes(needle)) return false;
    if (statusFilter && row.status !== statusFilter) return false;
    const archivedDate = String(row.archivedAt || "").slice(0, 10);
    if (archivedFrom && (!archivedDate || archivedDate < archivedFrom)) return false;
    if (archivedTo && (!archivedDate || archivedDate > archivedTo)) return false;
    return true;
  }), [flattenedRows, search, statusFilter, archivedFrom, archivedTo]);
  const filteredOrders = useMemo(() => (records.orders || []).filter((row) => {
    const matches = (value, query) => !query || String(value || "").toLowerCase().includes(query.trim().toLowerCase());
    const orderDate = String(row.poDate || "").slice(0, 10);
    const archivedDate = String(row.archivedAt || "").slice(0, 10);
    return matches(row.ticketNo, ticketSearch)
      && matches(row.purchaseOrderNo, poSearch)
      && matches(row.indentNo, indentSearch)
      && matches(row.productCode, productCodeSearch)
      && matches(row.customerName, customerSearch)
      && matches(row.remarks, supplierSearch)
      && (!orderTypeFilter || row.orderType === orderTypeFilter)
      && (!statusFilter || row.status === statusFilter)
      && (!orderFrom || (orderDate && orderDate >= orderFrom))
      && (!orderTo || (orderDate && orderDate <= orderTo))
      && (!archivedFrom || (archivedDate && archivedDate >= archivedFrom))
      && (!archivedTo || (archivedDate && archivedDate <= archivedTo));
  }), [records.orders, ticketSearch, poSearch, indentSearch, productCodeSearch, customerSearch, supplierSearch, orderTypeFilter, statusFilter, orderFrom, orderTo, archivedFrom, archivedTo]);
  const filteredIndents = useMemo(() => (records.indents || []).filter((row) => {
    const item = row.items?.[0] || {};
    const matches = (value, query) => !query || String(value || "").toLowerCase().includes(query.trim().toLowerCase());
    const requestedDate = String(row.createdAt || "").slice(0, 10);
    const archivedDate = String(row.archivedAt || "").slice(0, 10);
    return matches(row.indentNo, indentNoSearch)
      && matches(item.productCode, indentProductSearch)
      && matches(item.customerName, indentCustomerSearch)
      && matches(row.user, indenterSearch)
      && matches(row.location?.locationName, indentLocationSearch)
      && (!search.trim() || JSON.stringify(flattenRecord(row)).toLowerCase().includes(search.trim().toLowerCase()))
      && (!statusFilter || row.status === statusFilter)
      && (!indentFrom || (requestedDate && requestedDate >= indentFrom))
      && (!indentTo || (requestedDate && requestedDate <= indentTo))
      && (!archivedFrom || (archivedDate && archivedDate >= archivedFrom))
      && (!archivedTo || (archivedDate && archivedDate <= archivedTo));
  }), [records.indents, indentNoSearch, indentProductSearch, indentCustomerSearch, indenterSearch, indentLocationSearch, search, statusFilter, indentFrom, indentTo, archivedFrom, archivedTo]);
  const filteredPlanning = useMemo(() => (records.workOrders || []).filter((row) => {
    const matches = (value, query) => !query || String(value || "").toLowerCase().includes(query.trim().toLowerCase());
    const createdDate = String(row.createdAt || "").slice(0, 10);
    const archivedDate = String(row.archivedAt || "").slice(0, 10);
    const machines = JSON.stringify(row.machines || []);
    return matches(row.efiWoNumber, woNoSearch)
      && matches(row.productCode, woProductSearch)
      && matches(machines, woMachineSearch)
      && matches(row.customer?.name || row.customer, woCustomerSearch)
      && matches(`${row.location || ""} ${(row.userLocations || []).join(" ")}`, woLocationSearch)
      && matches(row.planningUser, plannerSearch)
      && (!search.trim() || JSON.stringify(flattenRecord(row)).toLowerCase().includes(search.trim().toLowerCase()))
      && (!statusFilter || row.status === statusFilter)
      && (!woFrom || (createdDate && createdDate >= woFrom))
      && (!woTo || (createdDate && createdDate <= woTo))
      && (!archivedFrom || (archivedDate && archivedDate >= archivedFrom))
      && (!archivedTo || (archivedDate && archivedDate <= archivedTo));
  }), [records.workOrders, woNoSearch, woProductSearch, woMachineSearch, woCustomerSearch, woLocationSearch, plannerSearch, search, statusFilter, woFrom, woTo, archivedFrom, archivedTo]);

  return (
    <div className="archive-page container-fluid py-4">
      <style>{ARCHIVE_CSS}</style>
      <ul className="nav nav-tabs mb-3">
        {tabs.map((item) => (
          <li className="nav-item" key={item.id}>
            <button className={`nav-link ${activeTab === item.id ? "active" : ""}`} onClick={() => setActiveTab(item.id)}>
              {item.label} ({records[item.id]?.length || 0})
            </button>
          </li>
        ))}
      </ul>
      {activeTab === "orders" ? (
        <div className="row g-2 align-items-end archive-filter-panel">
          {[
            ["PO Number", poSearch, setPoSearch, "text"],
            ["Ticket No", ticketSearch, setTicketSearch, "text"],
            ["Indent No", indentSearch, setIndentSearch, "text"],
            ["Product Code", productCodeSearch, setProductCodeSearch, "text"],
            ["Customer Name", customerSearch, setCustomerSearch, "text"],
            ["Supplier Name", supplierSearch, setSupplierSearch, "text"],
            ["Order From", orderFrom, setOrderFrom, "date"],
            ["Order To", orderTo, setOrderTo, "date"],
            ["Archived From", archivedFrom, setArchivedFrom, "date"],
            ["Archived To", archivedTo, setArchivedTo, "date"]
          ].map(([label, value, setter, type]) => (
            <div className="col-6 col-lg-2" key={label}>
              <label className="form-label mb-1">{label}</label>
              <input type={type} className="form-control" value={value} onChange={(e) => setter(e.target.value)} />
            </div>
          ))}
          <div className="col-6 col-lg-2">
            <label className="form-label mb-1">Order Type</label>
            <select className="form-select" value={orderTypeFilter} onChange={(e) => setOrderTypeFilter(e.target.value)}>
              <option value="">All Types</option><option value="Inhouse">Inhouse</option><option value="Out Source">Out Source</option>
            </select>
          </div>
          {statuses.length > 0 && (
            <div className="col-6 col-lg-2">
              <label className="form-label mb-1">Status</label>
              <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </div>
          )}
          <div className="col-12 col-lg-2">
            <button className="btn btn-outline-secondary w-100" onClick={() => {
              setPoSearch(""); setTicketSearch(""); setIndentSearch(""); setProductCodeSearch("");
              setCustomerSearch(""); setSupplierSearch(""); setOrderFrom(""); setOrderTo("");
              setOrderTypeFilter(""); setStatusFilter(""); setArchivedFrom(""); setArchivedTo("");
            }}>Clear</button>
          </div>
        </div>
      ) : activeTab === "indents" ? (
        <div className="row g-2 align-items-end archive-filter-panel">
          {[
            ["Search All Fields", search, setSearch],
            ["Indent No", indentNoSearch, setIndentNoSearch],
            ["Product Code", indentProductSearch, setIndentProductSearch],
            ["Customer Name", indentCustomerSearch, setIndentCustomerSearch],
            ["Indenter", indenterSearch, setIndenterSearch],
            ["Location", indentLocationSearch, setIndentLocationSearch]
          ].map(([label, value, setter]) => <div className="col-6 col-lg-2" key={label}>
            <label className="form-label mb-1">{label}</label><input className="form-control" value={value} onChange={(e) => setter(e.target.value)} />
          </div>)}
          <div className="col-6 col-lg-2"><label className="form-label mb-1">Requested From</label><input type="date" className="form-control" value={indentFrom} onChange={(e) => setIndentFrom(e.target.value)} /></div>
          <div className="col-6 col-lg-2"><label className="form-label mb-1">Requested To</label><input type="date" className="form-control" value={indentTo} onChange={(e) => setIndentTo(e.target.value)} /></div>
          <div className="col-6 col-lg-2"><label className="form-label mb-1">Archived From</label><input type="date" className="form-control" value={archivedFrom} onChange={(e) => setArchivedFrom(e.target.value)} /></div>
          <div className="col-6 col-lg-2"><label className="form-label mb-1">Archived To</label><input type="date" className="form-control" value={archivedTo} onChange={(e) => setArchivedTo(e.target.value)} /></div>
          {statuses.length > 0 && <div className="col-6 col-lg-2"><label className="form-label mb-1">Status</label><select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></div>}
          <div className="col-6 col-lg-2"><button className="btn btn-outline-secondary w-100" onClick={() => { setSearch(""); setIndentNoSearch(""); setIndentProductSearch(""); setIndentCustomerSearch(""); setIndenterSearch(""); setIndentLocationSearch(""); setIndentFrom(""); setIndentTo(""); setArchivedFrom(""); setArchivedTo(""); setStatusFilter(""); }}>Clear</button></div>
        </div>
      ) : activeTab === "workOrders" ? (
        <div className="row g-2 align-items-end archive-filter-panel">
          {[
            ["Search All Fields", search, setSearch],
            ["WO Number", woNoSearch, setWoNoSearch],
            ["Product Code", woProductSearch, setWoProductSearch],
            ["Machine", woMachineSearch, setWoMachineSearch],
            ["Customer", woCustomerSearch, setWoCustomerSearch],
            ["User Location", woLocationSearch, setWoLocationSearch],
            ["Planning", plannerSearch, setPlannerSearch]
          ].map(([label, value, setter]) => <div className="col-6 col-lg-2" key={label}>
            <label className="form-label mb-1">{label}</label><input className="form-control" value={value} onChange={(e) => setter(e.target.value)} />
          </div>)}
          <div className="col-6 col-lg-2"><label className="form-label mb-1">From Date</label><input type="date" className="form-control" value={woFrom} onChange={(e) => setWoFrom(e.target.value)} /></div>
          <div className="col-6 col-lg-2"><label className="form-label mb-1">To Date</label><input type="date" className="form-control" value={woTo} onChange={(e) => setWoTo(e.target.value)} /></div>
          <div className="col-6 col-lg-2"><label className="form-label mb-1">Archived From</label><input type="date" className="form-control" value={archivedFrom} onChange={(e) => setArchivedFrom(e.target.value)} /></div>
          <div className="col-6 col-lg-2"><label className="form-label mb-1">Archived To</label><input type="date" className="form-control" value={archivedTo} onChange={(e) => setArchivedTo(e.target.value)} /></div>
          {statuses.length > 0 && <div className="col-6 col-lg-2"><label className="form-label mb-1">Status</label><select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></div>}
          <div className="col-6 col-lg-2"><button className="btn btn-outline-secondary w-100" onClick={() => { setSearch(""); setWoNoSearch(""); setWoProductSearch(""); setWoMachineSearch(""); setWoCustomerSearch(""); setWoLocationSearch(""); setPlannerSearch(""); setWoFrom(""); setWoTo(""); setArchivedFrom(""); setArchivedTo(""); setStatusFilter(""); }}>Clear</button></div>
        </div>
      ) : (
        <div className="row g-2 align-items-end archive-filter-panel">
          <div className="col-12 col-md-5">
            <label className="form-label mb-1">Search</label>
            <input className="form-control" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search archived records" />
          </div>
          {statuses.length > 0 && (
            <div className="col-12 col-md-2">
              <label className="form-label mb-1">Status</label>
              <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </div>
          )}
          <div className="col-6 col-md-2">
            <label className="form-label mb-1">Archived from</label>
            <input type="date" className="form-control" value={archivedFrom} onChange={(e) => setArchivedFrom(e.target.value)} />
          </div>
          <div className="col-6 col-md-2">
            <label className="form-label mb-1">Archived to</label>
            <input type="date" className="form-control" value={archivedTo} onChange={(e) => setArchivedTo(e.target.value)} />
          </div>
          <div className="col-12 col-md-1">
            <button className="btn btn-outline-secondary w-100" onClick={() => { setSearch(""); setStatusFilter(""); setArchivedFrom(""); setArchivedTo(""); }}>Clear</button>
          </div>
        </div>
      )}
      {error && <div className="alert alert-danger">{error}</div>}
      {loading ? <div className="p-4 text-center">Loading archive…</div> : activeTab === "orders" ? (
        <ArchivedOrdersTable rows={filteredOrders} busyId={busyId} onRestore={restore} onDelete={deleteArchived} />
      ) : activeTab === "indents" ? (
        <ArchivedIndentsTable rows={filteredIndents} busyId={busyId} onRestore={restore} onDelete={deleteArchived} />
      ) : activeTab === "workOrders" ? (
        <ArchivedPlanningTable rows={filteredPlanning} busyId={busyId} onRestore={restore} onDelete={deleteArchived} />
      ) : (
        <div className="table-responsive bg-white rounded shadow-sm">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>Action</th><th>Record</th><th>Customer / Supplier</th><th>Quantity</th><th>Archived</th><th>Archived By</th><th>Full Record</th></tr></thead>
            <tbody>
              {filteredRows.map(({ row, values }) => {
                const record = activeTab === "indents"
                  ? row.indentNo
                  : activeTab === "orders"
                    ? row.ticketNo || row.purchaseOrderNo || `Order ${row._id}`
                    : `WO ${row.efiWoNumber}`;
                const customer = activeTab === "indents"
                  ? row.items?.[0]?.customerName
                  : activeTab === "orders"
                    ? `${row.customerName || ""}${row.remarks ? ` / ${row.remarks}` : ""}`
                    : row.customer;
                const quantity = activeTab === "indents" ? row.items?.[0]?.quantity
                  : activeTab === "orders" ? row.quantity : row.orderQty;
                const isExpanded = expandedId === row._id;
                return (
                  <Fragment key={row._id}>
                    <tr key={row._id}>
                      <td>
                        <div className="d-inline-flex gap-1">
                          <button className="btn btn-sm btn-primary" disabled={busyId === row._id} onClick={() => restore(tab.type, row._id)}>
                            {busyId === row._id ? "Working…" : "Restore"}
                          </button>
                          <button className="btn btn-sm btn-danger" disabled={busyId === row._id} onClick={() => deleteArchived(tab.type, row._id)}>
                            {busyId === row._id ? "Working…" : "Delete"}
                          </button>
                        </div>
                      </td>
                      <td>{record}</td>
                      <td>{customer || "—"}</td>
                      <td>{quantity ?? "—"}</td>
                      <td>{row.archivedAt ? new Date(row.archivedAt).toLocaleString("en-IN") : "—"}</td>
                      <td>{row.archivedBy || "—"}</td>
                      <td>
                        <button className="btn btn-sm btn-outline-secondary" onClick={() => setExpandedId(isExpanded ? "" : row._id)}>
                          {isExpanded ? "Hide" : "View"}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr key={`${row._id}-details`}>
                        <td colSpan="7" className="bg-light">
                          <div className="table-responsive">
                            <table className="table table-sm table-bordered bg-white mb-0">
                              <tbody>
                                {Object.entries(values).map(([field, value]) => (
                                  <tr key={field}>
                                    <th style={{ width: 240, whiteSpace: "nowrap" }}>{field}</th>
                                    <td style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{displayValue(value)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!filteredRows.length && <tr><td colSpan="7" className="text-center text-muted py-4">No archived records match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState, useRef, useMemo, useDeferredValue, Fragment } from "react";
import axios from "axios";
import { jwtDecode } from "jwt-decode";
import * as XLSX from "xlsx";
import Swal from "sweetalert2";
import { saveAs } from "file-saver";
import BASE_URL from "../config/api";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  FiHash, FiCalendar, FiClock, FiLayers, FiCpu, FiSun, FiActivity, FiPackage,
  FiTrash2, FiEdit2, FiEdit3, FiSave, FiSearch, FiFilter, FiX, FiDownload,
  FiFileText, FiUser, FiMapPin, FiTag, FiMessageSquare, FiBox, FiPercent,
  FiAlertTriangle, FiBookOpen, FiMaximize, FiGrid, FiList, FiBarChart2,
  FiClipboard, FiTrendingUp, FiBriefcase, FiPower,
  FiChevronsLeft, FiChevronLeft, FiChevronRight, FiChevronsRight
} from "react-icons/fi";

// ---- field icons (presentation only) ----
const FIELD_ICONS = {
  "WO number": FiHash, "WO Number": FiHash,
  "Production Date": FiCalendar, "From date": FiCalendar, "To date": FiCalendar, "Month": FiCalendar,
  "Activity": FiLayers, "Machine": FiCpu, "Machines": FiCpu,
  "From Time": FiClock, "To Time": FiClock,
  "Shift": FiSun, "Shifts": FiSun,
  "Machine Status": FiActivity,
  "Production Impression": FiTrendingUp, "Waste Impression": FiAlertTriangle,
  "Production UPS": FiGrid, "Production Qty": FiPackage, "Booklet Quantity": FiBookOpen,
  "Wastage Qty": FiTrash2, "Waste %": FiPercent, "Remarks": FiMessageSquare,
  "Product Type": FiTag, "Customer": FiUser, "User Location": FiMapPin,
  "Wo Date:": FiCalendar, "Customer Name:": FiUser, "Job Description:": FiFileText,
  "Product Type:": FiTag, "Job Size:": FiMaximize, "Material Code:": FiHash,
  "Pages:": FiBookOpen, "Material Description:": FiList, "Material Group Desc.:": FiLayers,
  "Mill:": FiBriefcase, "GSM:": FiBox, "Paper Size:": FiMaximize,
  "Planner UPS:": FiGrid, "Planner Impression:": FiTrendingUp, "Order Qty:": FiPackage, "Planner Total Qty:": FiPackage, "Entered By": FiUser
};
const FieldIcon = ({ name }) => {
  const Icon = FIELD_ICONS[name];
  return Icon ? <Icon className="pd-ico" aria-hidden="true" /> : null;
};

// ---- table pagination bar (presentational; state lives in the page) ----
const PAGE_SIZES = [10, 25, 50, 100, 200, 500];
const Pagination = ({ page, totalPages, pageSize, total, onPage, onPageSize }) => {
  const [jump, setJump] = useState("");
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  const nums = new Set([1, totalPages]);
  for (let p = page - 2; p <= page + 2; p++) if (p >= 1 && p <= totalPages) nums.add(p);
  const items = [];
  let prev = 0;
  [...nums].sort((a, b) => a - b).forEach((p) => {
    if (p - prev > 1) items.push("gap-" + p);
    items.push(p);
    prev = p;
  });

  const goJump = () => {
    const n = Math.min(Math.max(parseInt(jump, 10) || 1, 1), totalPages);
    onPage(n);
    setJump("");
  };

  return (
    <div className="pd-pager">
      <div className="pd-pager-info">
        Showing {start.toLocaleString("en-IN")}–{end.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} records
      </div>

      <div className="pd-pager-nav">
        <button type="button" className="btn btn-sm btn-secondary" disabled={page <= 1} onClick={() => onPage(1)} title="First page" aria-label="First page"><FiChevronsLeft /></button>
        <button type="button" className="btn btn-sm btn-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)} title="Previous page" aria-label="Previous page"><FiChevronLeft /></button>

        {items.map((it) =>
          typeof it === "string" ? (
            <span key={it} className="pd-pager-gap">…</span>
          ) : (
            <button
              key={it}
              type="button"
              className={`btn btn-sm ${it === page ? "btn-primary" : "btn-secondary"}`}
              onClick={() => onPage(it)}
              aria-current={it === page ? "page" : undefined}
            >
              {it.toLocaleString("en-IN")}
            </button>
          )
        )}

        <button type="button" className="btn btn-sm btn-secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)} title="Next page" aria-label="Next page"><FiChevronRight /></button>
        <button type="button" className="btn btn-sm btn-secondary" disabled={page >= totalPages} onClick={() => onPage(totalPages)} title="Last page" aria-label="Last page"><FiChevronsRight /></button>
      </div>

      <div className="pd-pager-extra">
        <span className="pd-pager-jump">
          <input
            type="text" inputMode="decimal"
            min="1"
            max={totalPages}
            value={jump}
            placeholder={`Page / ${totalPages.toLocaleString("en-IN")}`}
            onChange={(e) => setJump(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); goJump(); } }}
            className="form-control form-control-sm"
            aria-label="Jump to page"
          />
          <button type="button" className="btn btn-sm btn-primary" onClick={goJump}>Go</button>
        </span>
        <select
          className="form-select form-select-sm"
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

// Small presentational helper for the read-only info tiles (no logic)
const InfoTile = ({ label, col = "col-md-2", children }) => (
  <div className={col}>
    <div className="pd-tile">
      <span className="pd-tile-label"><FieldIcon name={label} />{label}</span>
      <div className="pd-tile-value">{children}</div>
    </div>
  </div>
);

// ---- machine hours helpers (same logic as the Perso consolidated report) ----
const getDurationMins = (from, to) => {
  if (!from || !to) return 0;
  const [fh, fm] = from.split(":").map(Number);
  const [th, tm] = to.split(":").map(Number);
  let mins = (th * 60 + tm) - (fh * 60 + fm);
  if (mins < 0) mins += 24 * 60; // crosses midnight (equal times = 0 min)
  return mins;
};

const formatHMS = (m) => {
  const total = Math.round((m || 0) * 60);
  const h = Math.floor(total / 3600);
  const min = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return `${h}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};
// ---- dynamic machine-hours status helpers ----
const normStatus = (s) => String(s || "").trim().toLowerCase();
const isProductionStatus = (s) => ["production", "working"].includes(normStatus(s));
const statusColLabel = (label) =>
  /time$/i.test(label.trim()) ? label.trim() : `${label.trim()} Time`;
function ProductionRealDashboard() {

  const [workOrderDetails, setWorkOrderDetails] = useState(null);
  const showAlert = (message, icon = "warning") => {

    let bgColor = "#fffafb"; // pink default

    if (icon === "success") bgColor = "#f0f2f4";   // blue
    if (icon === "error") bgColor = "#e3dede";     // red
    if (icon === "info") bgColor = "#17a2b8";      // cyan

    Swal.fire({
      toast: true,
      position: "top",
      icon: icon,
      title: message,
      width: "550px",
      showConfirmButton: false,
      timer: 9000,
      timerProgressBar: true,
      showCloseButton: true,
      background: bgColor,
      color: "#0a0808",
      didOpen: (toast) => {
        toast.style.marginLeft = "120px"; // slight right shift
        toast.style.cursor = "pointer";
        toast.title = "Click to pause / resume";

        // click the popup: pause the timer; click again: resume
        toast.addEventListener("click", (ev) => {
          if (ev.target.closest(".swal2-close")) return; // let the X button close it
          if (Swal.isTimerRunning()) {
            Swal.stopTimer();
            const bar = toast.querySelector(".swal2-timer-progress-bar");
            if (bar) bar.style.opacity = "0.3";
          } else {
            Swal.resumeTimer();
            const bar = toast.querySelector(".swal2-timer-progress-bar");
            if (bar) bar.style.opacity = "1";
          }
        });
      }
    });
  };
  const [form, setForm] = useState({
    workOrderNo: "",
    productionDate: "",
    productionFromTime: "",
    productionToTime: "",
    machineStatus: "",
    shift: "",
    productionQty: "",
    wastageQty: "",
    productionImpression: "",
    wasteImpression: "",
    productionUps: "",
    pages: "",
    quantity2: "",
    remarks: ""
  });


  const [activities, setActivities] = useState([]);
  const [machineStatuses, setMachineStatuses] = useState([]);
  const [machines, setMachines] = useState([]);
  const [activityMachinePairs, setActivityMachinePairs] = useState([
    { activityId: "", machineId: "" }
  ]);
  const [productionList, setProductionList] = useState([]);
  const [expandedCell, setExpandedCell] = useState(null);
  const [wastePercent, setWastePercent] = useState(0);
  const [loggedInUser, setLoggedInUser] = useState("");
  const [loggedInUserId, setLoggedInUserId] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [isOffDay, setIsOffDay] = useState(false);
  const formRef = useRef(null);
  const findCardRef = useRef(null);
  const entryPanelRef = useRef(null);
  const skipQuantityRecalc = useRef(false);
  const token = localStorage.getItem("token");
  const [userLocations, setUserLocations] = useState([]);
    const [allowedMachineIds, setAllowedMachineIds] = useState(null); // null = no restriction
  const [locationFilter, setLocationFilter] = useState("");
  const [locationOptions, setLocationOptions] = useState([]);
  const [locationMachineNames, setLocationMachineNames] = useState(null); // null = no location selected
  const [serverOptions, setServerOptions] = useState({ productTypes: [], customerNames: [], machineNames: [] });
  const [selectedMaterialIndex, setSelectedMaterialIndex] = useState("");
  const [recordsView, setRecordsView] = useState("details");
  const [pageLoading, setPageLoading] = useState(Boolean(token)); // first load of the records only
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [serverTotal, setServerTotal] = useState(0);
  const [summaryRows, setSummaryRows] = useState([]);
  const [summaryStatuses, setSummaryStatuses] = useState([]);
  const [summarySpan, setSummarySpan] = useState({ min: null, max: null }); // first / last date of the report data
  const [capById, setCapById] = useState({});
  const [locationList, setLocationList] = useState([]);

  // Analysis Report: rated capacity per hour + machines of each location
  useEffect(() => {
    if (recordsView !== "analysis") return;
    const headers = { Authorization: `Bearer ${token}` };
    Promise.all([
      axios.get(`${BASE_URL}/api/capacity`, { headers }),
      axios.get(`${BASE_URL}/api/master/locations`, { headers }),
    ])
      .then(([capRes, locRes]) => {
        const map = {};
        (capRes.data || []).forEach((c) => { map[String(c.machineId)] = Number(c.capacityPerHour) || 0; });
        setCapById(map);
        setLocationList(locRes.data || []);
      })
      .catch((err) => console.error("Error loading analysis data:", err));
  }, [recordsView, token]);
  const tableWrapRef = useRef(null);
  const [allowedProductionUps, setAllowedProductionUps] = useState([]);
  const [impWastePct, setImpWastePct] = useState(0);
              const [qtyValidationActs, setQtyValidationActs] = useState([]); // activity ids validated by planner Total Qty
  const [qtyWastePct, setQtyWastePct] = useState(0); // allowed waste % over planner Total Qty
  const [itemStages, setItemStages] = useState([]);
  const [showEntryModal, setShowEntryModal] = useState(false); // entry popup (opens after Fetch / Edit / Off Day)
  const [fetchedWoNo, setFetchedWoNo] = useState(""); // WO number the entry details were actually loaded for
  const [woRecs, setWoRecs] = useState([]); // saved entries of the fetched WO (for the left-panel donut)
  const [hiddenSummaryPairs, setHiddenSummaryPairs] = useState([]); // "activityId__machineId" hidden in Summary Report

  const [skipSheetFedDivide, setSkipSheetFedDivide] = useState(false); // tick = no "/ 2" for Sheet Fed

  const selectedMaterial =
    selectedMaterialIndex !== ""
      ? workOrderDetails?.materials?.[selectedMaterialIndex] ?? null
      : null;

  const hasValue = (v) =>
    v !== undefined &&
    v !== null &&
    v !== "" &&
    v !== 0 &&
    !(Array.isArray(v) && v.length === 0);

  // selectedUps can be a scalar (raw machine.UPS from the WorkOrder is a single
  // number, not an array) or an array (e.g. in edit mode, where it's rehydrated
  // from a saved ProductionReal record's ups: [Number]). The payload always
  // needs an array — wrapping a scalar instead of discarding it is the fix.
  const toUpsArray = (v) => {
    if (Array.isArray(v)) {
      return v.filter((x) => x !== null && x !== undefined && x !== "" && x !== 0);
    }
    if (v === null || v === undefined || v === "" || v === "-" || v === 0) return [];
    return [v];
  };

  const hasMaterials = Boolean(workOrderDetails?.materials?.length);

  // activities configured for this item in Item Stages (in stage order); all activities if none set
  const allowedActivities = useMemo(() => {
    if (isOffDay) return activities;
    const pt = String(workOrderDetails?.productType || "").trim().toUpperCase();
    if (!pt) return activities;

    const rec = itemStages.find(
      (r) => String(r.itemName || "").trim().toUpperCase() === pt
    );
    if (!rec || !rec.stages?.length) return activities;

    const ids = [...rec.stages]
      .sort((a, b) => a.order - b.order)
      .map((s) => String(s.activityId?._id || s.activityId));

    return ids
      .map((id) => activities.find((a) => String(a._id) === id))
      .filter(Boolean);
  }, [activities, itemStages, workOrderDetails, isOffDay]);

  const selectedMachineData = useMemo(() => {
    if (!workOrderDetails) return null;
    if (selectedMaterialIndex !== "") {
      return (
        workOrderDetails.machines?.[selectedMaterialIndex] ??
        workOrderDetails.machines?.[0] ??
        null
      );
    }
    return !hasMaterials ? (workOrderDetails.machines?.[0] ?? null) : null;
  }, [workOrderDetails, selectedMaterialIndex, hasMaterials]);

  const selectedPages = useMemo(() => {
    if (!workOrderDetails) return "";
    if (hasMaterials && selectedMaterialIndex === "") return "";
    const fromMachine = selectedMachineData?.pages;
    if (hasValue(fromMachine)) return fromMachine;
    return hasValue(workOrderDetails.pages) ? workOrderDetails.pages : "";
  }, [workOrderDetails, selectedMaterialIndex, selectedMachineData, hasMaterials]);

  const selectedUps = useMemo(() => {
    if (!workOrderDetails) return "";
    if (hasMaterials && selectedMaterialIndex === "") return "";

    // new work orders: machines[i].UPS
    const fromMachine = selectedMachineData?.UPS ?? selectedMachineData?.ups;
    if (hasValue(fromMachine)) return fromMachine;

    // old work orders: top-level UPS
    const fromRoot = workOrderDetails.UPS ?? workOrderDetails.ups;
    if (hasValue(fromRoot)) return fromRoot;

    return "-";
  }, [workOrderDetails, selectedMaterialIndex, selectedMachineData, hasMaterials]);

  const isSheetFedSelected = () => {
    return activityMachinePairs.some((pair) => {
      const activity = activities.find(
        (a) => String(a._id) === String(pair.activityId?._id || pair.activityId)
      );
      const activityName = String(
        activity?.activityName || pair.activityId?.activityName || ""
      )
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

      return activityName === "sheetfed" || activityName.includes("sheetfed");
    });
  };

  const isFourByZero = () => {
    const isEmpty = (v) => v === undefined || v === null || v === "";

    // look in the material, the machine entry and the work order itself
    const sources = [selectedMaterial, selectedMachineData, workOrderDetails];

    return sources.some((src) => {
      if (!src) return false;

      // single value like "4/0" or "4 / 0"
      const combined = [
        src.color, src.colour, src.colors, src.colours,
        src.colorFrontBack, src.colourFrontBack, src.frontBack,
      ].some((v) => !isEmpty(v) && String(v).replace(/\s+/g, "") === "4/0");
      if (combined) return true;

      // separate front / back values (?? keeps 0 as a real value)
      const front = src.colorFront ?? src.frontColor ?? src.colourFront ?? src.frontColour;
      const back = src.colorBack ?? src.backColor ?? src.colourBack ?? src.backColour;
      return !isEmpty(front) && Number(front) === 4 && Number(back ?? 0) === 0;
    });
  };

  const getSheetFedDivisor = () => {
    if (skipSheetFedDivide) return 1;
    return isFourByZero() ? 1 : 2;
  };

  const getProductionQty = (productionQty) => {
    const prodQty = Number(productionQty) || 0;

    if (prodQty <= 0) return "";

    if (isSheetFedSelected()) {
      return prodQty / getSheetFedDivisor();
    }

    return prodQty;
  };
  const getQuantity2 = (rawQty, pages) => {
    const pagesVal = Number(pages) || 0;

    // booklet quantity only when pages exist
    if (pagesVal <= 0) return "";

    // Booklet Quantity = Production Qty (same value shown in the Production Qty field) / Pages
    const prodQty = Number(getProductionQty(rawQty)) || 0;
    if (prodQty <= 0) return "";

    return prodQty / pagesVal;
  };

  useEffect(() => {
    if (skipQuantityRecalc.current) {
      skipQuantityRecalc.current = false;
      setForm((prev) => ({ ...prev, pages: selectedPages }));
      return;
    }

    setForm((prev) => {
      const pagesVal = Number(selectedPages) || 0;
      const prodImp = Number(prev.productionImpression) || 0;
      const ups = Number(prev.productionUps) || 0;
      const rawProdQty = prodImp > 0 && ups > 0 ? prodImp * ups : Number(prev.productionQty) || 0;
      const prodQty = getProductionQty(rawProdQty);

      return {
        ...prev,
        pages: selectedPages,
        productionQty: prodQty,
        quantity2: getQuantity2(rawProdQty, pagesVal)
      };
    });
  }, [selectedPages, selectedMaterial, activityMachinePairs, activities]);
  const firstSkipRun = useRef(true);
  useEffect(() => {
    if (firstSkipRun.current) { firstSkipRun.current = false; return; }
    const prodImp = Number(form.productionImpression) || 0;
    const ups = Number(form.productionUps) || 0;
    const rawProdQty = prodImp > 0 && ups > 0 ? prodImp * ups : 0;
    const prodQty = getProductionQty(rawProdQty);
    const waste = Number(form.wastageQty) || 0;
    setForm((prev) => ({
      ...prev,
      productionQty: prodQty,
      quantity2: getQuantity2(rawProdQty, Number(prev.pages) || 0)
    }));
    setWastePercent(Number(prodQty) > 0 ? ((waste / Number(prodQty)) * 100).toFixed(2) : 0);
  }, [skipSheetFedDivide]);

  const handleEdit = (item) => {
    const editingOffDay = Number(item.workOrder) === 0;
    setShowEntryModal(true);
    setEditingId(item._id);
    setFetchedWoNo(String(item.workOrder));
    setIsOffDay(editingOffDay);
    skipQuantityRecalc.current = true;

    const editMachineId = item.machiness?.[0]?.machineId?._id || item.machiness?.[0]?.machineId;
    const editMachine = machines.find((m) => String(m._id) === String(editMachineId));
    setAllowedProductionUps(
      editMachine?.fixed && Array.isArray(editMachine?.ups) ? editMachine.ups : []
    );

    setForm({
      workOrderNo: item.workOrder,
      productionDate: item.productionDate?.split("T")[0],
      productionFromTime: item.productionFromTime,
      productionToTime: item.productionToTime,
      shift: item.shift,
      machineStatus: item.machineStatus || "",
      productionImpression: item.productionImpression || "",
      wasteImpression: item.wasteImpression || "",
      productionUps: item.productionUps || "",
      pages: item.pages || "",
      productionQty: item.productionQty,
      wastageQty: item.wastageQty,
      quantity2: item.quantity2 || "",
      remarks: item.remarks
    });

    // ✅ ADD THIS
    if (item.productionQty > 0) {
      setWastePercent(
        ((item.wastageQty / item.productionQty) * 100).toFixed(2)
      );
    } else {
      setWastePercent(0);
    }

    setWorkOrderDetails({
      customerName: item.customerName,
      jobDescription: item.jobDescription,
      productType: item.productType || "",
      jobSize: item.jobSize,
      materials: item.materials,
      ups: item.ups,
      colorFront: item.colorFront,
      colorBack: item.colorBack,
      machines: [
        {
          pages: item.pages || "",
          UPS: item.ups,
          component: item.materials?.[0]?.component || ""
        }
      ],
      orderQty: item.liveOrderQty ?? item.orderQty
    });

    setSelectedMaterialIndex(item.materials?.length ? 0 : "");

    // load planner data (machines[].totalImp / activityId) so Planner Impression shows in edit too
    if (item.workOrder && String(item.workOrder) !== "0") {
      axios
        .get(`${BASE_URL}/api/production/workorder/${encodeURIComponent(item.workOrder)}`, {
          headers: { Authorization: `Bearer ${token}` }
        })
        .then((res) => {
          const woMaterials = res.data.materials || [];
          const woMachines = res.data.machines || [];
          const savedCode = item.materials?.[0]?.materialCode;
          const idx = woMaterials.findIndex((m) => m.materialCode === savedCode);

          setWorkOrderDetails((prev) =>
            prev
              ? {
                  ...prev,
                  date: res.data.date,
                  totalQty: res.data.totalQty,
                  materials: woMaterials,
                  machines: woMachines
                }
              : prev
          );
          setSelectedMaterialIndex(
            woMaterials.length ? (idx >= 0 ? idx : 0) : ""
          );
        })
        .catch((err) => console.error("Error loading planner data for edit:", err));
    }

    setActivityMachinePairs(
      item.machiness?.map(pair => ({
        activityId: pair.activityId?._id || pair.activityId,
        machineId: pair.machineId?._id || pair.machineId
      })) || [{ activityId: "", machineId: "" }]
    );

    setTimeout(() => {
      (findCardRef.current || entryPanelRef.current || formRef.current)?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }, 200);
  };
  const handleOffDayToggle = (e) => {
    const checked = e.target.checked;
    setIsOffDay(checked);
    if (checked) {
      setWorkOrderDetails(null);
      setSelectedMaterialIndex("");
      setForm((prev) => ({ ...prev, workOrderNo: "", machineStatus: "" }));
      setShowEntryModal(true);
    }
  };

  // closes the entry popup and clears the half-filled entry (WO number + date stay)
  const closeEntry = () => {
    setShowEntryModal(false);
    setFetchedWoNo("");
    setIsOffDay(false);
    setSkipSheetFedDivide(false);
    setWorkOrderDetails(null);
    setSelectedMaterialIndex("");
    setEditingId(null);
    setActivityMachinePairs([{ activityId: "", machineId: "" }]);
    setWastePercent(0);
    setAllowedProductionUps([]);
    setForm((prev) => ({
      workOrderNo: prev.workOrderNo,
      productionDate: prev.productionDate,
      productionFromTime: "",
      productionToTime: "",
      machineStatus: "",
      shift: "",
      productionQty: "",
      wastageQty: "",
      productionImpression: "",
      wasteImpression: "",
      productionUps: "",
      pages: "",
      quantity2: "",
      remarks: ""
    }));
  };

  const truncateText = (text, length = 25) => {
    if (!text) return "-";
    return text.length > length ? text.substring(0, length) + "..." : text;
  };
  const isOwner = (item) => {
    if (item.enteredById && loggedInUserId) {
      const entryUserId = item.enteredById._id || item.enteredById;
      return String(entryUserId) === String(loggedInUserId);
    }
    return item.enteredBy === loggedInUser; // older records, or token without id
  };


  const fetchMachineStatuses = async () => {
    try {
      const res = await axios.get(
        `${BASE_URL}/api/master/machine-status`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setMachineStatuses(res.data || []);
    } catch (err) {
      console.error("Error fetching machine statuses:", err);
    }
  };

  const handleDelete = async (id) => {
    const confirm = await Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Yes, delete it!"
    });

    if (confirm.isConfirmed) {
      try {
        await axios.delete(`${BASE_URL}/api/production-real/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        showAlert("Deleted successfully ✅", "success");
        fetchProductionReal(); // refresh table
      } catch (err) {
        console.error(err);
        showAlert("Delete failed", "error");
      }
    }
  };

  // ================= FILTER STATE =================
  const [filters, setFilters] = useState({
    workOrder: "",
    dateFrom: "",
    dateTo: "",
    month: "",
    shift: "",
    machine: "",
    machineStatus: "",
    productType: "",      // ⭐ ADD THIS
    customer: ""
  });

  // ================= FILTER HANDLER =================
  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  // ================= CLEAR FILTERS =================
  const clearFilters = () => {
    setFilters({
      workOrder: "",
      dateFrom: "",
      dateTo: "",
      month: "",
      shift: "",
      machine: "",
      productType: "",
      machineStatus: "",
      customer: ""
    });
    setLocationFilter("");
  };

  // Deferred copies: typing in a filter box stays instant while the heavy
  // re-filter over the big list runs in the background.
  const deferredFilters = useDeferredValue(filters);
  const deferredLocationFilter = useDeferredValue(locationFilter);

  // back to page 1 whenever the filters or page size change
  useEffect(() => {
    setPage(1);
  }, [deferredFilters, deferredLocationFilter, pageSize]);

  // ================= FILTER LOGIC (memoized) =================
  const filteredProductionList = useMemo(() => {
    const f = deferredFilters;

    // parse the filter bounds ONCE instead of once per record
    const needsDate = !!(f.dateFrom || f.dateTo || f.month);
    const fromTs = f.dateFrom ? new Date(f.dateFrom).getTime() : null;
    const toTs = f.dateTo ? new Date(f.dateTo).getTime() : null;
    let monthYear = null;
    let monthNum = null;
    if (f.month) {
      const [year, month] = f.month.split("-");
      monthYear = Number(year);
      monthNum = Number(month);
    }

    return productionList.filter(item => {

      if (f.productType && item.productType !== f.productType) return false;

      if (f.customer && item.customerName !== f.customer) return false;

      // Work Order filter
      if (f.workOrder && !String(item.workOrder).includes(f.workOrder)) return false;

      // Machine Status filter
      if (f.machineStatus && item.machineStatus !== f.machineStatus) return false;

      // Shift filter
      if (f.shift && item.shift !== f.shift) return false;

      if (deferredLocationFilter) {
        const matchLocation = item.userLocations?.some(
          loc => loc === deferredLocationFilter
        );
        if (!matchLocation) return false;
      }

      // Machine filter
      if (f.machine) {
        const machineMatch = item.machiness?.some(pair =>
          pair.machineId?.machineName === f.machine
        );
        if (!machineMatch) return false;
      }

      // Date based filters (Date only built when one of them is active)
      if (needsDate) {
        const itemDate = new Date(item.productionDate);
        const itemTs = itemDate.getTime();

        if (fromTs !== null && itemTs < fromTs) return false;
        if (toTs !== null && itemTs > toTs) return false;

        if (f.month) {
          if (
            itemDate.getFullYear() !== monthYear ||
            itemDate.getMonth() + 1 !== monthNum
          ) return false;
        }
      }

      return true;
    });
  }, [productionList, deferredFilters, deferredLocationFilter]);

  // ================= DROPDOWN OPTIONS (from server, not from the loaded rows) =================
  // keep only unique values (ignores extra spaces / upper-lower case differences)
  const uniqueList = (arr) => {
    const seen = new Set();
    return (arr || []).filter((v) => {
      const key = String(v ?? "").trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const dropdownOptions = {
    ...serverOptions,
    productTypes: uniqueList(serverOptions.productTypes),
    customerNames: uniqueList(serverOptions.customerNames),
  };

  /* Machine filter options follow the selected User Location */
  const machineOptions =
    locationFilter && locationMachineNames
      ? uniqueList(serverOptions.machineNames).filter((m) => locationMachineNames.has(m))
      : uniqueList(serverOptions.machineNames);

    // ================= LAST USED PER ACTIVITY =================
  const lastUsedByActivity = useMemo(() => {
    const map = new Map();

    for (const item of productionList) {
      const dateTs = new Date(item.productionDate).getTime() || 0;
      const savedTs = new Date(item.createdAt).getTime() || 0;

      for (const pair of item.machiness || []) {
        const id = String(pair.activityId?._id || pair.activityId || "");
        if (!id) continue;

        const prev = map.get(id);
        const isNewer =
          !prev ||
          dateTs > prev.dateTs ||
          (dateTs === prev.dateTs && savedTs > prev.savedTs);

        if (isNewer) {
          map.set(id, {
            dateTs,
            savedTs,
            workOrder: item.workOrder,
            machineName: pair.machineId?.machineName || "-",
            customerName: item.customerName || "-",
            shift: item.shift || "-",
            enteredBy: item.enteredBy || "-",
          });
        }
      }
    }
    return map;
  }, [productionList]);

  // Activity > Machine breakdown of the fetched work order's saved entries
  const woBreakdown = useMemo(() => {
    const acts = new Map();
    [...woRecs].sort((a, b) => a.at - b.at).forEach((r) => {
      r.pairs.forEach((p) => {
        let a = acts.get(p.actId);
        if (!a) {
          a = { name: p.actName, machines: new Map() };
          acts.set(p.actId, a);
        }
        let m = a.machines.get(p.macId);
        if (!m) {
          m = { name: p.macName, entries: 0, imp: 0, prod: 0, waste: 0 };
          a.machines.set(p.macId, m);
        }
        m.entries += 1;
        m.imp += r.imp;
        m.prod += r.prod;
        m.waste += r.waste;
      });
    });
    return [...acts.values()].map((a) => ({ ...a, machines: [...a.machines.values()] }));
  }, [woRecs]);

  const formatDate = (ts) => (ts ? new Date(ts).toLocaleDateString("en-IN") : "-");

  const formatWo = (wo) => (Number(wo) === 0 ? "Off Day" : `WO ${wo}`);

  // text shown after the activity name in the dropdown
  const getLastUsedLabel = (activityId) => {
    const info = lastUsedByActivity.get(String(activityId));
    if (!info) return "Never used";
    return `Last used ${formatDate(info.dateTs)} · ${formatWo(info.workOrder)}`;
  };

  // ================= LAST USED PER ACTIVITY + MACHINE =================
  const lastUsedByActivityMachine = useMemo(() => {
    const map = new Map();

    for (const item of productionList) {
      const dateTs = new Date(item.productionDate).getTime() || 0;
      const savedTs = new Date(item.createdAt).getTime() || 0;

      for (const pair of item.machiness || []) {
        const actId = String(pair.activityId?._id || pair.activityId || "");
        const macId = String(pair.machineId?._id || pair.machineId || "");
        if (!actId || !macId) continue;

        const key = `${actId}__${macId}`;
        const prev = map.get(key);
        const isNewer =
          !prev ||
          dateTs > prev.dateTs ||
          (dateTs === prev.dateTs && savedTs > prev.savedTs);

        if (isNewer) {
          map.set(key, {
            dateTs,
            savedTs,
            workOrder: item.workOrder,
            customerName: item.customerName || "-",
            shift: item.shift || "-",
            enteredBy: item.enteredBy || "-",
          });
        }
      }
    }
    return map;
  }, [productionList]);

  // ================= EXPORT PDF: ACTIVITY > MACHINE LAST USED =================
  const exportActivityLastUsedPdf = async () => {
    if (!activities.length) {
      showAlert("No activities to export", "warning");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

    doc.setFontSize(16);
    doc.text(
      `Activity & Machine - Last Used Report (${locationFilter || "All Locations"})`,
      40,
      36
    );
    doc.setFontSize(9);
    doc.text(
      `Generated: ${new Date().toLocaleString("en-IN")}   |   Location: ${locationFilter || "All Locations"}`,
      40,
      52
    );

    // use only the selected location's records (all records if none selected)
    const sourceList = await fetchRecords(locationFilter ? { location: locationFilter } : {});

    if (!sourceList.length) {
      showAlert(`No production records found for ${locationFilter}`, "warning");
      return;
    }

    // local copy built from sourceList; it replaces the global one inside this PDF function only
    const lastUsedByActivityMachine = new Map();

    for (const item of sourceList) {
      const dateTs = new Date(item.productionDate).getTime() || 0;
      const savedTs = new Date(item.createdAt).getTime() || 0;

      for (const pair of item.machiness || []) {
        const actId = String(pair.activityId?._id || pair.activityId || "");
        const macId = String(pair.machineId?._id || pair.machineId || "");
        if (!actId || !macId) continue;

        const key = `${actId}__${macId}`;
        const prev = lastUsedByActivityMachine.get(key);
        const isNewer =
          !prev ||
          dateTs > prev.dateTs ||
          (dateTs === prev.dateTs && savedTs > prev.savedTs);

        if (isNewer) {
          lastUsedByActivityMachine.set(key, {
            dateTs,
            savedTs,
            workOrder: item.workOrder,
            locations: item.userLocations || [],
            customerName: item.customerName || "-",
            shift: item.shift || "-",
            enteredBy: item.enteredBy || "-",
          });
        }
      }
    }

    const body = [];

    activities.forEach((activity) => {
      const machineIds = (activity.machines || []).map(String);
      const activityMachines = machines.filter((m) =>
        machineIds.includes(String(m._id))
      );

      // activity with no machines still gets one row
      if (activityMachines.length === 0) {
        body.push([
          { content: activity.activityName || "-", styles: { fontStyle: "bold", valign: "middle" } },
          "-", "Never used", "-", "-", "-", "-", "-", "-",
        ]);
        return;
      }

      activityMachines.forEach((m, idx) => {
        const info = lastUsedByActivityMachine.get(`${activity._id}__${m._id}`);

        const row = [
          m.machineName || "-",
          info ? formatDate(info.dateTs) : "Never used",
          info ? formatWo(info.workOrder) : "-",
          info?.customerName || "-",
          info?.shift || "-",
          info?.enteredBy || "-",
          info ? new Date(info.savedTs).toLocaleString("en-IN") : "-",
          info?.locations?.join(", ") || "-",
        ];

        // activity name once, merged across all its machine rows
        if (idx === 0) {
          row.unshift({
            content: activity.activityName || "-",
            rowSpan: activityMachines.length,
            styles: { fontStyle: "bold", valign: "middle", halign: "center" },
          });
        }

        body.push(row);
      });
    });

    autoTable(doc, {
      startY: 64,
      head: [[
        "Activity", "Machine", "Production Date", "Work Order",
        "Customer", "Shift", "Entered By", "Last Used On", "Location",
      ]],
      body,
      theme: "grid",
      styles: { fontSize: 8, cellPadding: 4, valign: "middle", textColor: [0, 0, 0] },
      headStyles: { fillColor: [6, 76, 115], textColor: 255 },
      columnStyles: {
        0: { cellWidth: 90 },
        4: { cellWidth: 150 },
      },
      // highlight machines never used under that activity
      didParseCell: (data) => {
        if (
          data.section === "body" &&
          data.column.index === 2 &&
          data.cell.text[0] === "Never used"
        ) {
          data.cell.styles.textColor = [200, 0, 0];
        }
      },

    });

    doc.save(
      locationFilter
        ? `Activity_Machine_Last_Used_${locationFilter.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`
        : "Activity_Machine_Last_Used.pdf"
    );
  };

  // ================= EXPORT EXCEL: ACTIVITY > MACHINE LAST USED =================
  const exportActivityLastUsedExcel = async () => {
    if (!activities.length) {
      showAlert("No activities to export", "warning");
      return;
    }

    // use only the selected location's records (all records if none selected)
    const sourceList = await fetchRecords(locationFilter ? { location: locationFilter } : {});

    if (!sourceList.length) {
      showAlert(`No production records found for ${locationFilter}`, "warning");
      return;
    }

    // local copy built from sourceList; it replaces the global one inside this Excel function only
    const lastUsedByActivityMachine = new Map();

    for (const item of sourceList) {
      const dateTs = new Date(item.productionDate).getTime() || 0;
      const savedTs = new Date(item.createdAt).getTime() || 0;

      for (const pair of item.machiness || []) {
        const actId = String(pair.activityId?._id || pair.activityId || "");
        const macId = String(pair.machineId?._id || pair.machineId || "");
        if (!actId || !macId) continue;

        const key = `${actId}__${macId}`;
        const prev = lastUsedByActivityMachine.get(key);
        const isNewer =
          !prev ||
          dateTs > prev.dateTs ||
          (dateTs === prev.dateTs && savedTs > prev.savedTs);

        if (isNewer) {
          lastUsedByActivityMachine.set(key, {
            dateTs,
            savedTs,
            workOrder: item.workOrder,
            locations: item.userLocations || [],
            customerName: item.customerName || "-",
            shift: item.shift || "-",
            enteredBy: item.enteredBy || "-",
          });
        }
      }
    }

    const aoa = [[
      "Activity", "Machine", "Production Date", "Work Order",
      "Customer", "Shift", "Entered By", "Last Used On", "Location",
    ]];
    const merges = [];

    activities.forEach((activity) => {
      const machineIds = (activity.machines || []).map(String);
      const activityMachines = machines.filter((m) =>
        machineIds.includes(String(m._id))
      );

      // activity with no machines still gets one row
      if (activityMachines.length === 0) {
        aoa.push([activity.activityName || "-", "-", "Never used", "-", "-", "-", "-", "-", "-"]);
        return;
      }

      const startRow = aoa.length;

      activityMachines.forEach((m, idx) => {
        const info = lastUsedByActivityMachine.get(`${activity._id}__${m._id}`);

        aoa.push([
          idx === 0 ? activity.activityName || "-" : "",
          m.machineName || "-",
          info ? formatDate(info.dateTs) : "Never used",
          info ? formatWo(info.workOrder) : "-",
          info?.customerName || "-",
          info?.shift || "-",
          info?.enteredBy || "-",
          info ? new Date(info.savedTs).toLocaleString("en-IN") : "-",
          info?.locations?.join(", ") || "-",
        ]);
      });

      // merge the activity name across all its machine rows
      if (activityMachines.length > 1) {
        merges.push({
          s: { r: startRow, c: 0 },
          e: { r: startRow + activityMachines.length - 1, c: 0 },
        });
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!merges"] = merges;
    ws["!cols"] = [
      { wch: 18 }, { wch: 24 }, { wch: 16 }, { wch: 14 },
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
        const neverUsed = !isHeader && c === 2 && ws[addr].v === "Never used";

        ws[addr].s = {
          border,
          alignment: {
            vertical: "center",
            horizontal: isHeader || c === 0 ? "center" : "left",
            wrapText: true,
          },
          font: {
            bold: isHeader || c <= 1,
            ...(neverUsed ? { color: { rgb: "C80000" } } : {}),
          },
          ...(isHeader ? { fill: { fgColor: { rgb: "9FC3E3" } } } : {}),
        };
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Activity Machine Last Used");

    const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], { type: "application/octet-stream" }),
      locationFilter
        ? `Activity_Machine_Last_Used_${locationFilter.replace(/[^a-zA-Z0-9]/g, "_")}.xlsx`
        : "Activity_Machine_Last_Used.xlsx"
    );
  };
  const formatReportNumber = (value, hasEntry = false) => {
    const numericValue = Number(value) || 0;
    if (numericValue === 0) return hasEntry ? "0" : "-";
    return numericValue.toLocaleString("en-IN");
  };

  const getReportDateLabel = () => {
    if (filters.dateFrom && filters.dateTo) {
      return `${new Date(filters.dateFrom).toLocaleDateString("en-IN")} to ${new Date(filters.dateTo).toLocaleDateString("en-IN")}`;
    }

    if (filters.dateFrom) {
      return `From ${new Date(filters.dateFrom).toLocaleDateString("en-IN")}`;
    }

    if (filters.dateTo) {
      return `To ${new Date(filters.dateTo).toLocaleDateString("en-IN")}`;
    }

    if (filters.month) {
      const [year, month] = filters.month.split("-");
      return new Date(Number(year), Number(month) - 1).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric"
      });
    }

    return "All Dates";
  };
// dynamic Machine Hours columns = every status in the master (except Production) + any extra found in records
const statusColumns = useMemo(() => {
  const seen = new Map();
  machineStatuses.forEach((s) => {
    const k = normStatus(s.statusName);
    if (k && !isProductionStatus(k) && !seen.has(k)) seen.set(k, s.statusName.trim());
  });
  productionList.forEach((item) => {
    const k = normStatus(item.machineStatus);
    if (k && !isProductionStatus(k) && !seen.has(k)) seen.set(k, String(item.machineStatus).trim());
  });
  summaryStatuses.forEach(({ key, label }) => {
    if (key && !isProductionStatus(key) && !seen.has(key)) seen.set(key, label);
  });
  return [...seen].map(([key, label]) => ({ key, label: statusColLabel(label) }));
}, [machineStatuses, productionList, summaryStatuses]);

  // hidden pairs from Admin -> the "activityName__machineName" keys the summary rows use
  const hiddenSummaryKeys = useMemo(() => {
    const set = new Set();
    hiddenSummaryPairs.forEach((p) => {
      const [aId, mId] = String(p).split("__");
      const a = activities.find((x) => String(x._id) === aId);
      const m = machines.find((x) => String(x._id) === mId);
      if (a && m) set.add(`${a.activityName || "-"}__${m.machineName || "-"}`);
    });
    return set;
  }, [hiddenSummaryPairs, activities, machines]);

  const buildProductionSummary = () => {


    const groupMap = new Map();

    // seed every activity with all of its machines (zero values by default)
    activities.forEach((activity) => {
      const activityName = activity.activityName || "-";
      const activityMachineIds = (activity.machines || []).map(String);

      machines
        .filter((m) => activityMachineIds.includes(String(m._id)))
        .forEach((m) => {
          const machineName = m.machineName || "-";

          if (!groupMap.has(activityName)) {
            groupMap.set(activityName, { activityName, rows: new Map() });
          }

          const group = groupMap.get(activityName);
          const rowKey = `${activityName}__${machineName}`;

          if (!group.rows.has(rowKey)) {
            group.rows.set(rowKey, {
              machineName,
              dayQty: 0,
              nightQty: 0,
              dayEntered: false,
              nightEntered: false,
              prodMins: 0,
              statusMins: {},
              dayRemarks: new Set(),
              nightRemarks: new Set()
            });
          }
        });
    });

    // server-side summary rows (already grouped by activity / machine / shift / status)
    summaryRows.forEach((s) => {
      const activityName = s.activityName || "-";
      const machineName = s.machineName || "-";
      if (!groupMap.has(activityName)) groupMap.set(activityName, { activityName, rows: new Map() });
      const group = groupMap.get(activityName);
      const rowKey = `${activityName}__${machineName}`;
      if (!group.rows.has(rowKey)) {
        group.rows.set(rowKey, {
          machineName,
          dayQty: 0,
          nightQty: 0,
          dayEntered: false,
          nightEntered: false,
          prodMins: 0,
          statusMins: {},
          dayRemarks: new Set(),
          nightRemarks: new Set()
        });
      }
      const r = group.rows.get(rowKey);
      r.wasteQty = (r.wasteQty || 0) + (s.waste || 0);

      if (isProductionStatus(s.status)) {
        r.prodMins += s.mins;
      } else if (s.status) {
        r.statusMins[s.status] = (r.statusMins[s.status] || 0) + s.mins;
      }

      if (s.shift === "day") {
        r.dayQty += s.imp;
        r.dayEntered = true;
        (s.remarks || []).forEach((x) => r.dayRemarks.add(x));
      } else if (s.shift === "night") {
        r.nightQty += s.imp;
        r.nightEntered = true;
        (s.remarks || []).forEach((x) => r.nightRemarks.add(x));
      }
    });

    // (old per-record loop below is no longer fed any rows)
    [].forEach((item) => {
      const pairs = item.machiness?.length
        ? item.machiness
        : [{ activityId: { activityName: "-" }, machineId: { machineName: "-" } }];

      pairs.forEach((pair) => {
        const activityName = pair.activityId?.activityName || "-";
        const machineName = pair.machineId?.machineName || "-";
        const groupKey = activityName;
        const rowKey = `${activityName}__${machineName}`;

        if (!groupMap.has(groupKey)) {
          groupMap.set(groupKey, {
            activityName,
            rows: new Map()
          });
        }

        const group = groupMap.get(groupKey);

        if (!group.rows.has(rowKey)) {
          group.rows.set(rowKey, {
            machineName,
            dayQty: 0,
            nightQty: 0,
            dayEntered: false,
            nightEntered: false,
            prodMins: 0,
            statusMins: {},
            dayRemarks: new Set(),
            nightRemarks: new Set()
          });
        }

        const reportRow = group.rows.get(rowKey);
        const productionImpression =
          Number(item.productionImpression) || 0;
        const remarks = item.remarks?.trim();
        const shift = String(item.shift || "").toLowerCase();

        // machine hours by status (production + any dynamic status)
        const durMins = getDurationMins(item.productionFromTime, item.productionToTime);
        if (isProductionStatus(item.machineStatus)) {
          reportRow.prodMins += durMins;
        } else {
          const k = normStatus(item.machineStatus);
          if (k) {
            reportRow.statusMins = reportRow.statusMins || {};
            reportRow.statusMins[k] = (reportRow.statusMins[k] || 0) + durMins;
          }
        }

        if (shift === "day") {
          reportRow.dayQty += productionImpression;
          reportRow.dayEntered = true;

          if (remarks) {
            reportRow.dayRemarks.add(remarks);
          }
        } else if (shift === "night") {
          reportRow.nightQty += productionImpression;
          reportRow.nightEntered = true;

          if (remarks) {
            reportRow.nightRemarks.add(remarks);
          }
        }
      });
    });

    const locNames = locationMachineNames;
    return Array.from(groupMap.values())
      .map((group) => ({
        ...group,
        rows: new Map(
          [...group.rows].filter(
            ([key, r]) =>
              (!locNames || locNames.has(r.machineName)) && !hiddenSummaryKeys.has(key)
          )
        ),
      }))
      .filter((group) => group.rows.size > 0)
      .filter((group) =>
        !String(group.activityName || "")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
          .includes("persoprinting")
      )
      .map((group) => ({
      ...group,
      rows: Array.from(group.rows.values()).map((row) => ({
        ...row,
        dayRemarks: Array.from(row.dayRemarks).join(", ") || "-",
        nightRemarks: Array.from(row.nightRemarks).join(", ") || "-",
        grandTotal: row.dayQty + row.nightQty,
        totalMins:
          row.prodMins +
          Object.values(row.statusMins || {}).reduce((a, b) => a + b, 0)
      }))
    }));
  };

  // still only computed while the Summary view is on screen
  const productionSummaryReport = useMemo(
    () => (recordsView !== "details" ? buildProductionSummary() : []),
    [recordsView, summaryRows, activities, machines, statusColumns, locationMachineNames, hiddenSummaryKeys]
  );

  // ================= JWT =================
  useEffect(() => {
    if (token) {
      const decoded = jwtDecode(token);
      setLoggedInUser(decoded.name);
      setLoggedInUserId(decoded.id || decoded._id || "");

      // If your decoded token contains locations
      if (decoded.locations) {
        setUserLocations(decoded.locations);
      }
      // OR fetch from backend
      else {
        axios
          .get(`${BASE_URL}/api/users/me`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          .then((res) => setUserLocations(res.data.locations || []))
          .catch((err) => console.error("Error fetching user locations:", err));
      }
    }
  }, [token]);

  // ================= MACHINES ALLOWED FOR THE USER'S LOCATION(S) =================
  useEffect(() => {
    if (!userLocations.length) {
      setAllowedMachineIds(null);
      return;
    }
    axios
      .get(`${BASE_URL}/api/master/locations`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        const ids = new Set();
        (res.data || [])
          .filter((l) => userLocations.includes(l.locationName))
          .forEach((l) => (l.machines || []).forEach((m) => ids.add(String(m._id || m))));
        setAllowedMachineIds(ids.size ? ids : null);
      })
      .catch((err) => console.error("Error fetching location machines:", err));
  }, [userLocations, token]);

  // ================= MASTER MACHINES OF THE SELECTED LOCATION (Summary Report) =================
  useEffect(() => {
    if (!locationFilter) {
      setLocationMachineNames(null);
      return;
    }
    axios
      .get(`${BASE_URL}/api/master/locations`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        const loc = (res.data || []).find((l) => l.locationName === locationFilter);
        const ids = new Set((loc?.machines || []).map((m) => String(m._id || m)));
        const names = new Set((loc?.machines || []).map((m) => m?.machineName).filter(Boolean));
        machines.filter((m) => ids.has(String(m._id))).forEach((m) => names.add(m.machineName));
        setLocationMachineNames(names);
      })
      .catch((err) => console.error("Error fetching location machines:", err));
  }, [locationFilter, machines, token]);

  // ================= FETCH ACTIVITIES =================
  const fetchActivities = async () => {
    try {
      const res = await axios.get(
        `${BASE_URL}/api/master/activities`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setActivities(res.data || []);
    } catch (err) {
      console.error("Error fetching activities:", err);
    }
  };
  // first load = latest 50 only; any active filter = fetched from the server
  const buildListParams = () => {
    const f = filters;
    const params = {};
    if (f.workOrder) params.workOrder = f.workOrder;
    if (f.dateFrom) params.dateFrom = f.dateFrom;
    if (f.dateTo) params.dateTo = f.dateTo;
    if (f.month) params.month = f.month;
    if (f.shift) params.shift = f.shift;
    if (f.machine) params.machine = f.machine;
    if (f.machineStatus) params.machineStatus = f.machineStatus;
    if (f.productType) params.productType = f.productType;
    if (f.customer) params.customer = f.customer;
    if (locationFilter) params.location = locationFilter;
    const hasFilter = Object.keys(params).length > 0;
    if (recordsView === "details") {
      // Detailed Records: the server sends only the current page
      params.limit = pageSize;
      params.page = page;
      params.withCount = 1;
    } else if (recordsView === "summary" && !hasFilter) {
      // Summary Report with no filter: latest 50 only
      params.limit = 50;
    }
    return params;
  };

  // small helper: fetch records with any params (used by validations / exports)
  const fetchRecords = async (params) => {
    const res = await axios.get(`${BASE_URL}/api/production-real`, {
      headers: { Authorization: `Bearer ${token}` },
      params,
    });
    return Array.isArray(res.data) ? res.data : [];
  };

  // saved entries of the fetched work order (re-loads after every save / edit / delete)
  useEffect(() => {
    if (!token || !showEntryModal || isOffDay || !fetchedWoNo) {
      setWoRecs([]);
      return;
    }
    let cancelled = false;
    fetchRecords({ workOrderExact: String(fetchedWoNo) })
      .then((rows) => {
        if (cancelled) return;
        setWoRecs(
          rows.map((r) => ({
            id: r._id,
            prod: Number(r.productionQty) || 0,
            waste: Number(r.wastageQty) || 0,
            acts: (r.machiness || []).map((m) => String(m.activityId?._id || m.activityId)),
            at: new Date(r.createdAt).getTime() || 0,
            // new (only used by the breakdown panel)
            imp: Number(r.productionImpression) || 0,
            pairs: (r.machiness || []).map((m) => ({
              actId: String(m.activityId?._id || m.activityId),
              actName: m.activityId?.activityName || "-",
              macId: String(m.machineId?._id || m.machineId),
              macName: m.machineId?.machineName || "-",
            })),
          }))
        );
      })
      .catch((err) => console.error("Error loading WO totals:", err));
    return () => { cancelled = true; };
  }, [fetchedWoNo, showEntryModal, isOffDay, productionList]);

  const listReqId = useRef(0);
  const fetchSummary = async () => {
    const myId = ++listReqId.current;
    setPageLoading(true);
    try {
      const res = await axios.get(`${BASE_URL}/api/production-real/summary`, {
        headers: { Authorization: `Bearer ${token}` },
        params: buildListParams(),
      });
      if (myId !== listReqId.current) return; // a newer request replaced this one
      setSummaryRows(res.data.rows || []);
      setSummaryStatuses(res.data.statuses || []);
      setSummarySpan({ min: res.data.minDate || null, max: res.data.maxDate || null });
    } catch (err) {
      console.error("Error fetching summary:", err);
    } finally {
      if (myId === listReqId.current) setPageLoading(false);
    }
  };

  const fetchProductionReal = async () => {
    if (recordsView !== "details") return fetchSummary();
    const myId = ++listReqId.current;
    setPageLoading(true);
    try {
      const res = await axios.get(
        `${BASE_URL}/api/production-real`,
        { headers: { Authorization: `Bearer ${token}` }, params: buildListParams() }
      );
      if (myId !== listReqId.current) return; // a newer request replaced this one
      const rows = Array.isArray(res.data) ? res.data : (res.data.data || []);
      setServerTotal(Array.isArray(res.data) ? rows.length : (res.data.total || 0));
      // 🔥 Sort latest first (createdAt is an ISO string, so a plain string
      // compare gives the same order without building 2 Dates per comparison)
      const sorted = rows.sort((a, b) =>
        a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0
      );

      setProductionList(sorted);
    } catch (err) {
      console.error("Error fetching Production:", err);
    } finally {
      if (myId === listReqId.current) setPageLoading(false);
    }
  };

  const fetchFilterOptions = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/production-real/filter-options`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setServerOptions({
        productTypes: res.data.productTypes || [],
        customerNames: res.data.customerNames || [],
        machineNames: res.data.machineNames || [],
      });
      setLocationOptions(res.data.locations || []);
    } catch (err) {
      console.error("Error fetching filter options:", err);
    }
  };
  // ================= FETCH MACHINES =================
  const fetchMachines = async () => {
    try {
      const res = await axios.get(
        `${BASE_URL}/api/master/machines`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMachines(res.data || []);
    } catch (err) {
      console.error("Error fetching machines:", err);
    }
  };

  const fetchItemStages = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/item-stages`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setItemStages(res.data || []);
    } catch (err) {
      console.error("Error fetching item stages:", err);
    }
  };

  const fetchImpWaste = async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/master/impression-waste`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setImpWastePct(Number(res.data.percent) || 0);
    } catch (err) {
      console.error("Error fetching impression waste %:", err);
    }
  };

  useEffect(() => {
    fetchImpWaste();
    fetchActivities();
    fetchMachines();
    fetchMachineStatuses();
    fetchItemStages();
    fetchProductionReal();
    fetchFilterOptions();
  }, [token]);

  useEffect(() => {
    if (!token) return;
    axios
      .get(`${BASE_URL}/api/summary-display`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => setHiddenSummaryPairs((res.data.hidden || []).map(String)))
      .catch((err) => console.error("Error fetching summary display:", err));
  }, [token]);

  useEffect(() => {
    if (!token) return;
    axios
      .get(`${BASE_URL}/api/master/activity-validation`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        setQtyValidationActs((res.data.qtyActivities || []).map(String));
        setQtyWastePct(Number(res.data.qtyWastePercent) || 0);
      })
      .catch((err) => console.error("Error fetching activity validation:", err));
  }, [token]);

  // when a filter changes -> fetch from the server (debounced); cleared filters -> back to latest 50
  const firstFilterRun = useRef(true);
  useEffect(() => {
    if (firstFilterRun.current) { firstFilterRun.current = false; return; }
    const t = setTimeout(() => fetchProductionReal(), 400);
    return () => clearTimeout(t);
  }, [filters, locationFilter, recordsView, page, pageSize]);

  // ================= ANALYSIS REPORT =================
  // report period: date filter, else month filter, else first to last date of the data
  const getAnalysisRange = () => {
    let from = filters.dateFrom;
    let to = filters.dateTo;
    if (!from && !to && filters.month) {
      const [y, m] = filters.month.split("-").map(Number);
      from = `${filters.month}-01`;
      to = `${filters.month}-${new Date(y, m, 0).getDate()}`;
    }
    from = from || String(summarySpan.min || "").slice(0, 10);
    to = to || String(summarySpan.max || "").slice(0, 10);
    // same as Live Production: capacity per hour x 24 h x number of days
    const days = from && to ? Math.max(1, Math.round((new Date(to) - new Date(from)) / 86400000) + 1) : 1;
    const show = (d) => new Date(d).toLocaleDateString("en-IN");
    return { days, label: from && to ? `${show(from)} to ${show(to)}` : "" };
  };

  const buildAnalysis = () => {
    const { days } = getAnalysisRange();

    // Machines filter: show only the selected machine
    const groups = buildProductionSummary()
      .map((g) => ({ ...g, rows: filters.machine ? g.rows.filter((r) => r.machineName === filters.machine) : g.rows }))
      .filter((g) => g.rows.length > 0);

    return groups.map((group) => ({
      activityName: group.activityName,
      rows: group.rows.map((row) => {
        const machine = machines.find((m) => m.machineName === row.machineName);
        const location = locationList
          .filter((l) => (l.machines || []).some((m) => String(m._id || m) === String(machine?._id)))
          .map((l) => l.locationName)
          .join(", ") || "-";
        const capacity = (capById[String(machine?._id)] || 0) * 24 * days;
        const total = row.dayQty + row.nightQty;
        const makeReadyMins = Object.entries(row.statusMins || {})
          .filter(([k]) => k.replace(/[^a-z]/g, "").startsWith("makeready"))
          .reduce((sum, [, v]) => sum + v, 0);
        const waste = row.wasteQty || 0;
        return {
          ...row,
          location,
          total,
          capacity,
          waste,
          capPct: capacity > 0 ? `${Math.round((total / capacity) * 100)}%` : "-",
          timePct: row.totalMins > 0 ? `${Math.round(((row.prodMins + makeReadyMins) / row.totalMins) * 100)}%` : "-",
          wastePct: total > 0 ? `${((waste / total) * 100).toFixed(2)}%` : "-",
        };
      }),
    }));
  };

  const analysisReport = recordsView === "analysis" ? buildAnalysis() : [];

  const buildAnalysisSheet = () => {
    const report = buildAnalysis();
    if (!report.length) return null;

    const hoursCols = statusColumns.length + 2; // Production + statuses + Total
    const hStart = 8;
    const endStart = hStart + hoursCols;

    const aoa = [
      ["DEI Machine", "Machine", "", `Date ${getAnalysisRange().label}`, "", "", "", "",
        "Machine Hours", ...Array(hoursCols - 1).fill(""), "", "", ""],
      ["", "", "Location", "Day Shift Production", "Night Shift Production", "Grand Total Production",
        "Rated Capacity", "Capacity Utilization %", "Production Time", ...statusColumns.map((s) => s.label),
        "Total Timings", "Time Utilization %", "Wastage", "Wastage %"]
    ];
    const merges = [
      { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
      { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
      { s: { r: 0, c: 3 }, e: { r: 0, c: 7 } },
      { s: { r: 0, c: hStart }, e: { r: 0, c: endStart - 1 } }
    ];

    report.forEach((group) => {
      const startRow = aoa.length;
      group.rows.forEach((row, i) => {
        aoa.push([
          i === 0 ? group.activityName : "",
          row.machineName,
          row.location,
          row.dayQty,
          row.nightQty,
          row.total,
          row.capacity,
          row.capPct,
          formatHMS(row.prodMins),
          ...statusColumns.map((s) => formatHMS(row.statusMins[s.key] || 0)),
          formatHMS(row.totalMins),
          row.timePct,
          row.waste,
          row.wastePct
        ]);
      });
      if (group.rows.length > 1) {
        merges.push({ s: { r: startRow, c: 0 }, e: { r: startRow + group.rows.length - 1, c: 0 } });
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!merges"] = merges;
    ws["!cols"] = aoa[1].map((_, c) => ({ wch: c === 1 ? 32 : 16 }));

    const side = { style: "thin", color: { rgb: "000000" } };
    const border = { top: side, bottom: side, left: side, right: side };
    const pinkCols = [2, 6, 7, endStart, endStart + 1, endStart + 2];
    const range = XLSX.utils.decode_range(ws["!ref"]);

    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: "s", v: "" };
        ws[addr].s = {
          border,
          alignment: { vertical: "center", horizontal: "center", wrapText: true },
          font: { bold: r < 2 || c === 0 },
          ...(r > 0 && pinkCols.includes(c) ? { fill: { fgColor: { rgb: "F2DCDB" } } } : {})
        };
        if (r > 1 && typeof ws[addr].v === "number") ws[addr].z = "#,##0";
      }
    }
    return ws;
  };

  const exportToExcel = async () => {

    if (recordsView === "analysis") {
      const sheet = buildAnalysisSheet();
      if (!sheet) {
        showAlert("No analysis data to export", "warning");
        return;
      }
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Analysis Report");
      const buffer = XLSX.write(book, { bookType: "xlsx", type: "array" });
      saveAs(new Blob([buffer], { type: "application/octet-stream" }), "Analysis_Report.xlsx");
      return;
    }

    // Summary view -> download ONLY the Summary Report
    if (recordsView === "summary") {
      const summarySheet = buildSummarySheet();
      if (!summarySheet) {
        showAlert("No summary data to export", "warning");
        return;
      }
      const summaryBook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(summaryBook, summarySheet, "Summary Report");
      const summaryBuffer = XLSX.write(summaryBook, { bookType: "xlsx", type: "array" });
      saveAs(
        new Blob([summaryBuffer], { type: "application/octet-stream" }),
        "Production_Summary.xlsx"
      );
      return;
    }

    // export ALL records matching the filters (not just the current page)
    const { limit, page: _pg, withCount, ...exportParams } = buildListParams();
    const exportRows = (await fetchRecords(exportParams)).sort((a, b) =>
      a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0
    );

    const excelData = exportRows.map((item, index) => ({

      "SL NO": index + 1,
      "WO No": item.workOrder,
      "Customer": item.customerName,
      "Job Description": item.jobDescription,
      "Job Size": item.jobSize,
      "PlannerUPS": Array.isArray(item.ups)
        ? item.ups
          .filter(v => v !== 0 && v !== null && v !== undefined && v !== "")
          .join(", ")
        : item.ups || "",
      "Product Type": item.productType || "-",
      "Date": new Date(item.productionDate).toLocaleDateString("en-IN"),
      "Shift": item.shift,
      "Machine status": item.machineStatus,
      "From Time (12H)": formatTime12Hour(item.productionFromTime),
      "To Time (12H)": formatTime12Hour(item.productionToTime),

      "Stage": item.machiness
        ?.map(pair => pair.activityId?.activityName)
        .join(", ") || "-",

      "Machine": item.machiness
        ?.map(pair => pair.machineId?.machineName)
        .join(", ") || "-",

      "Material Code": item.materials
        ?.map(m => m.materialCode)
        .join(", ") || "-",

      "Material Description": item.materials
        ?.map(m => m.materialDescription)
        .join(", ") || "-",

      "Material Group": item.materials
        ?.map(m => m.materialGroupDescription)
        .join(", ") || "-",

      "Mill": item.materials
        ?.map(m => m.mill)
        .join(", ") || "-",

      "GSM": item.materials?.map(m => m.gsm).join(", ") || "-",
      "PaperSize": item.materials?.map(m => m.paperSize).join(", ") || "-",
      "Order Qty": item.liveOrderQty ?? item.orderQty,
      "Production Impression": item.productionImpression || "-",
      "Waste Impression": item.wasteImpression || "-",
      "Production UPS": item.productionUps || "-",
      "Pages": item.pages || "-",

      "Production Qty": item.productionQty,
      "Wastage Qty": item.wastageQty,
      "Waste %": item.productionQty
        ? ((item.wastageQty / item.productionQty) * 100).toFixed(2) + "%"
        : "0%",

      "Entered By": item.enteredBy,
      "Created Date & Time": new Date(item.createdAt).toLocaleString(),

      "Remarks": item.remarks || "-"

    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "ProductionReal");



    const excelBuffer = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array"
    });

    const data = new Blob([excelBuffer], { type: "application/octet-stream" });
    saveAs(data, "Production.xlsx");
  };

  // ================= SUMMARY SHEET (used by exportToExcel) =================
  const buildSummarySheet = () => {
    const summary = buildProductionSummary();
    if (!summary.length) return null;

    const hoursCols = statusColumns.length + 2; // Production + dynamic + Total

    const aoa = [
      ["DEI Machine", "Machine", `Date ${getReportDateLabel()}`, "", "", "", "", "Machine Hours",
        ...Array(hoursCols - 1).fill("")],
      ["", "", "Day Shift", "Remarks", "Night Shift", "Remarks", "Grand Total",
        "Production Time", ...statusColumns.map((s) => s.label), "Total Timings"]
    ];

    const merges = [
      { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
      { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
      { s: { r: 0, c: 2 }, e: { r: 0, c: 6 } },
      { s: { r: 0, c: 7 }, e: { r: 0, c: 7 + hoursCols - 1 } }
    ];

    summary.forEach((group) => {
      const startRow = aoa.length;

      group.rows.forEach((row, rowIndex) => {
        aoa.push([
          rowIndex === 0 ? group.activityName : "",
          row.machineName,
          row.dayEntered ? row.dayQty : "-",
          row.dayRemarks,
          row.nightEntered ? row.nightQty : "-",
          row.nightRemarks,
          (row.dayEntered || row.nightEntered) ? row.grandTotal : "-",
          formatHMS(row.prodMins),
          ...statusColumns.map((s) => formatHMS(row.statusMins[s.key] || 0)),
          formatHMS(row.totalMins)
        ]);
      });

      if (group.rows.length > 1) {
        merges.push({
          s: { r: startRow, c: 0 },
          e: { r: startRow + group.rows.length - 1, c: 0 }
        });
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!merges"] = merges;
    ws["!cols"] = [
      { wch: 16 }, { wch: 24 }, { wch: 12 },
      { wch: 38 }, { wch: 12 }, { wch: 38 }, { wch: 14 },
      { wch: 16 }, ...statusColumns.map(() => ({ wch: 18 })), { wch: 14 }
    ];

    const side = { style: "thin", color: { rgb: "000000" } };
    const border = { top: side, bottom: side, left: side, right: side };
    const range = XLSX.utils.decode_range(ws["!ref"]);

    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: "s", v: "" };

        const isHeader = r < 2;
        const isNumberCol = c === 2 || c === 4 || c === 6;

        ws[addr].s = {
          border,
          alignment: {
            vertical: "center",
            horizontal: isHeader ? "center" : isNumberCol ? "right" : "center",
            wrapText: true
          },
          font: { bold: isHeader || c <= 1 },
          ...(isHeader ? { fill: { fgColor: { rgb: "9FC3E3" } } } : {})
        };

        if (!isHeader && isNumberCol && typeof ws[addr].v === "number") {
          ws[addr].z = "#,##0";
        }
      }
    }

    return ws;
  };

  const filteredMachinesForPair = (activityId) => {
    if (!activityId) return [];

    const activity = activities.find(a => a._id === activityId);
    if (!activity?.machines) return [];

    return machines.filter(m =>
      activity.machines.map(String).includes(String(m._id)) &&
      (!allowedMachineIds || allowedMachineIds.has(String(m._id)))
    );
  };

  // ================= HANDLE ACTIVITY CHANGE =================
  const handleActivityChange = (index, value) => {
    const pairs = [...activityMachinePairs];
    pairs[index].activityId = value;
    pairs[index].machineId = "";
    setActivityMachinePairs(pairs);
  };

  const handleMachineChangeForPair = (index, value) => {
    const pairs = [...activityMachinePairs];
    pairs[index].machineId = value;
    setActivityMachinePairs(pairs);

    if (index === 0) {
      const selectedMachine = machines.find((m) => m._id === value);
      const machineUpsList =
        selectedMachine?.fixed && Array.isArray(selectedMachine?.ups)
          ? selectedMachine.ups
          : [];
      setAllowedProductionUps(machineUpsList);

      setForm((prev) => ({
        ...prev,
        productionUps: "",
        productionQty: "",
        wastageQty: "",
        quantity2: "",
      }));
      setWastePercent(0);
    }
  };

  const addActivityMachinePair = () => {
    setActivityMachinePairs(prev => [
      ...prev,
      { activityId: "", machineId: "" }
    ]);
  };

  const removeActivityMachinePair = (index) => {
    setActivityMachinePairs(prev =>
      prev.filter((_, i) => i !== index)
    );
  };

  // ================= FETCH WORK ORDER =================
  const fetchWorkOrder = async () => {
    if (!form.workOrderNo) return showAlert("Enter Work Order No", "warning");

    try {
      const res = await axios.get(
        `${BASE_URL}/api/production/workorder/${encodeURIComponent(form.workOrderNo)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );


      setWorkOrderDetails({
        ...res.data,
        orderQty: res.data.orderQty
      });
      setFetchedWoNo(String(form.workOrderNo).trim());
      setShowEntryModal(true);

      // Auto-select when there's exactly one material; otherwise force a manual pick
      setSelectedMaterialIndex(
        res.data.materials?.length === 1 ? 0 : ""
      );

      // Reset activity rows
      setActivityMachinePairs([{ activityId: "", machineId: "" }]);

    } catch {
      showAlert("Work Order not found", "error");
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (
      name === "productionQty" ||
      name === "wastageQty" ||
      name === "productionImpression" ||
      name === "wasteImpression" ||
      name === "productionUps"
    ) {
      if (
        value.includes("-") ||
        value.includes("+") ||
        value.toLowerCase().includes("e")
      ) {
        showAlert("Invalid characters are not allowed", "warning");
        return;
      }

      if (
        name === "productionUps" &&
        value !== "" &&
        allowedProductionUps.length > 0 &&
        !allowedProductionUps.map(String).includes(String(Number(value)))
      ) {
        showAlert(`UPS must be one of: ${allowedProductionUps.join(", ")}`, "warning");
        return;
      }
      if (name === "machineStatus" && value.toLowerCase() !== "production") {
        setForm((prev) => ({
          ...prev,
          machineStatus: value,
          productionQty: "",
          wastageQty: "",
          productionImpression: "",
          wasteImpression: "",
          productionUps: ""
        }));
        setWastePercent(0);
        return;
      }
    }

    if (name === "remarks") {
      const remarksRegex = /^[a-zA-Z0-9 ]*$/;
      if (!remarksRegex.test(value)) {
        showAlert("Special characters are not allowed", "error");
        return;
      }
    }

    // Build updated form using current values + new value
    const updatedForm = { ...form, [name]: value };

    const prodImp = Number(updatedForm.productionImpression);
    const wasteImp = Number(updatedForm.wasteImpression);
    const ups = Number(updatedForm.productionUps);
    const pagesVal = Number(updatedForm.pages);
    const orderQtyForCalc = Number(workOrderDetails?.orderQty) || 0;

    let rawProductionQty = "";
    let calculatedProductionQty = "";
    let calculatedWastageQty = "";
    let calculatedQuantity2 = "";

    if (ups > 0) {
      if (prodImp > 0) rawProductionQty = prodImp * ups;
      if (wasteImp > 0) calculatedWastageQty = wasteImp * ups;
    }

    calculatedProductionQty = getProductionQty(rawProductionQty);
    calculatedQuantity2 = getQuantity2(rawProductionQty, pagesVal);

    // Single setForm call with everything
    setForm((prev) => ({
      ...prev,
      [name]: value,
      productionQty: calculatedProductionQty,
      wastageQty: calculatedWastageQty,
      quantity2: calculatedQuantity2
    }));

    // Calculate waste % from local variables only
    const finalProd = Number(calculatedProductionQty);
    const finalWaste = Number(calculatedWastageQty);

    if (finalProd > 0) {
      setWastePercent(((finalWaste / finalProd) * 100).toFixed(2));
    } else {
      setWastePercent(0);
    }
  };
  // ================= SUBMIT =================
  const submitLock = useRef(false);
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLock.current) return; // already saving: ignore the second click
    submitLock.current = true;
    try {
      await handleSubmitInner(e);
    } finally {
      submitLock.current = false;
    }
  };
  const handleSubmitInner = async (e) => {
    e.preventDefault();

    if (!isOffDay && !workOrderDetails) return showAlert("Fetch Work Order first", "warning");

    // WO number was changed after fetching: the loaded details belong to the old WO, so don't save
    if (!isOffDay && String(form.workOrderNo).trim() !== fetchedWoNo) {
      showAlert("Work Order number changed. Click Fetch Work Order again before saving", "warning");
      return;
    }

    if (!isOffDay && hasMaterials && !selectedMaterial) {
      showAlert("Select a Material Code", "warning");
      return;
    }

    // From and To time can't be the same (0 minutes)
    if (form.productionFromTime && form.productionToTime && form.productionFromTime === form.productionToTime) {
      showAlert("From Time and To Time cannot be the same", "warning");
      return;
    }

    // validate all activity-machine pairs
    for (let i = 0; i < activityMachinePairs.length; i++) {
      const pair = activityMachinePairs[i];
      if (!pair.activityId || !pair.machineId) {
        showAlert(`Select activity & machine`, "warning");
        return;
      }
    }

    // ✅ moved up so it's available for the quantity validations below
    const workOrderNumber = isOffDay
      ? 0
      : String(workOrderDetails.efiWoNumber || form.workOrderNo || "").trim();
    if (!isOffDay && !workOrderNumber) return showAlert("Invalid Work Order Number", "error");

    const sheetFedSelected = isSheetFedSelected();
    const allowanceCrossings = []; // allowance crossed: still saved, justified later on the Allowance Justification page

    // 🚫 Production Qty cannot be 0
    if (
      form.machineStatus?.toLowerCase() === "production" &&
      Number(form.productionQty) === 0
    ) {
      showAlert("Production Quantity cannot be 0", "warning");
      return;
    }

    // 🚫 Per-activity impression validation: total Production Impression entered for this
    // Work Order + Activity must not cross the Total Impression planned in Planner Dashboard.
    if (!isOffDay && form.machineStatus?.toLowerCase() === "production") {
      // all saved records of this work order (not only the 50 on screen)
      const woRecords = await fetchRecords({ workOrderExact: workOrderNumber });
      for (const pair of activityMachinePairs) {
        const pairActivityId = String(pair.activityId?._id || pair.activityId);
        const pairActivity = activities.find((a) => String(a._id) === pairActivityId);

        // this activity is validated by planner Total Qty (set in Admin), not by impression
        if (qtyValidationActs.includes(pairActivityId)) continue;

        // planned Total Impression for this activity (from the Work Order's machines rows)
        let plannedImp = (workOrderDetails?.machines || [])
          .filter((m) => String(m.activityId?._id || m.activityId) === pairActivityId)
          .reduce((sum, m) => sum + (Number(m.totalImp) || 0), 0);

        // fallback: machines row of the selected material (same row the Planner Impression tile uses)
        if (plannedImp <= 0) plannedImp = Number(selectedMachineData?.totalImp) || 0;

        console.log("IMP CHECK", { pairActivityId, plannedImp, machines: workOrderDetails?.machines });

        if (plannedImp <= 0) {
          showAlert("Planner Total Impression not found for this activity, cannot validate", "warning");
          return;
        }

        // already-saved Production Impression for this WO + SAME activity
        const existingImp = woRecords.reduce((sum, item) => {
          if (editingId && item._id === editingId) return sum;
          if (String(item.workOrder) !== String(workOrderNumber)) return sum;
          const sameActivity = item.machiness?.some(
            (m) => String(m.activityId?._id || m.activityId) === pairActivityId
          );
          if (!sameActivity) return sum;
          return sum + (Number(item.productionImpression) || 0);
        }, 0);

        const totalImp = existingImp + (Number(form.productionImpression) || 0);

        const allowedImp = Math.round(plannedImp * (1 + impWastePct / 100));

        if (totalImp > allowedImp) {
          allowanceCrossings.push({
            activityId: pairActivityId,
            activityName: pairActivity?.activityName || "Activity",
            machineName: machines.find((m) => String(m._id) === String(pair.machineId))?.machineName || "",
            checkType: "IMPRESSION",
            plannedValue: plannedImp,
            allowancePercent: impWastePct,
            allowedLimit: allowedImp,
            totalValue: totalImp,
            excess: totalImp - allowedImp,
          });
        }
      }
    }

    // 🚫 Activities set to "Total Qty" in Admin: total Production Qty for this WO + activity
    // must not cross the Total Qty of the Planner.
    if (!isOffDay && form.machineStatus?.toLowerCase() === "production") {
      const qtyPairs = activityMachinePairs.filter((p) =>
        qtyValidationActs.includes(String(p.activityId?._id || p.activityId))
      );

      if (qtyPairs.length > 0) {
        const plannerTotalQty = Number(workOrderDetails?.totalQty) || 0;
        if (plannerTotalQty <= 0) {
          showAlert("Planner Total Qty not found for this work order, cannot validate", "warning");
          return;
        }

        const woQtyRecs = await fetchRecords({ workOrderExact: workOrderNumber });

        for (const pair of qtyPairs) {
          const pairActId = String(pair.activityId?._id || pair.activityId);

          const existingQty = woQtyRecs.reduce((sum, item) => {
            if (editingId && item._id === editingId) return sum;
            if (String(item.workOrder) !== String(workOrderNumber)) return sum;
            const sameActivity = item.machiness?.some(
              (m) => String(m.activityId?._id || m.activityId) === pairActId
            );
            if (!sameActivity) return sum;
            return sum + (Number(item.productionQty) || 0);
          }, 0);

          const newTotalQty = existingQty + (Number(form.productionQty) || 0);

          const allowedQty = Math.round(plannerTotalQty * (1 + qtyWastePct / 100));

          if (newTotalQty > allowedQty) {
            const actName = activities.find((a) => String(a._id) === pairActId)?.activityName || "Activity";
            allowanceCrossings.push({
              activityId: pairActId,
              activityName: actName,
              machineName: machines.find((m) => String(m._id) === String(pair.machineId))?.machineName || "",
              checkType: "QTY",
              plannedValue: plannerTotalQty,
              allowancePercent: qtyWastePct,
              allowedLimit: allowedQty,
              totalValue: newTotalQty,
              excess: newTotalQty - allowedQty,
            });
          }
        }
      }
    }

    // 🚫 An activity's total Production Qty (for this WO) must not cross the production of the other activities
    if (!isOffDay && form.machineStatus?.toLowerCase() === "production") {
      const woRecs = await fetchRecords({ workOrderExact: workOrderNumber });

      // stage order of this item (from Item Stages in Admin); null = not configured
      const ptKey = String(workOrderDetails?.productType || "").trim().toUpperCase();
      const stageRec = itemStages.find((r) => String(r.itemName || "").trim().toUpperCase() === ptKey);
      // stage order = the order in which activities were first entered for this WO (not from Item Stages)
      const firstEntry = new Map();
      woRecs.forEach((item) => {
        if (String(item.workOrder) !== String(workOrderNumber)) return;
        if ((Number(item.productionQty) || 0) <= 0) return;
        const ts = new Date(item.createdAt).getTime() || 0;
        (item.machiness || []).forEach((m) => {
          const id = String(m.activityId?._id || m.activityId);
          const prevTs = firstEntry.get(id);
          if (prevTs === undefined || ts < prevTs) firstEntry.set(id, ts);
        });
      });
      const stageOrderIds = [...firstEntry.entries()]
        .sort((a, b) => a[1] - b[1])
        .map(([id]) => id);

      // an activity not entered yet goes at the end (it is the next stage)
      activityMachinePairs.forEach((p) => {
        const id = String(p.activityId?._id || p.activityId);
        if (!stageOrderIds.includes(id)) stageOrderIds.push(id);
      });

      // total saved production qty per activity for this work order
      const actTotals = new Map();
      woRecs.forEach((item) => {
        if (editingId && item._id === editingId) return;
        if (String(item.workOrder) !== String(workOrderNumber)) return;
        const qty = Number(item.productionQty) || 0;
        if (qty <= 0) return;
        const actIds = new Set(
          (item.machiness || []).map((m) => String(m.activityId?._id || m.activityId))
        );
        actIds.forEach((id) => actTotals.set(id, (actTotals.get(id) || 0) + qty));
      });

      for (const pair of activityMachinePairs) {
        const pairActId = String(pair.activityId?._id || pair.activityId);
        const ownTotal = actTotals.get(pairActId) || 0;

        // stage-wise: limited by the nearest earlier stage (Item Stages order) that has production
        if (stageOrderIds) {
          const stageIdx = stageOrderIds.indexOf(pairActId);
          if (stageIdx !== -1) {
            let prevId = "";
            let prevTotal = 0;
            for (let s = stageIdx - 1; s >= 0; s--) {
              const t = actTotals.get(stageOrderIds[s]) || 0;
              if (t > 0) { prevId = stageOrderIds[s]; prevTotal = t; break; }
            }

            if (prevTotal > 0) {
              const newStageTotal = ownTotal + (Number(form.productionQty) || 0);
              if (newStageTotal > prevTotal) {
                const thisName = activities.find((a) => String(a._id) === pairActId)?.activityName || "Activity";
                const prevName = activities.find((a) => String(a._id) === prevId)?.activityName || "previous stage";
                showAlert(
                  `${thisName}: total Production Qty for this WO (${newStageTotal.toLocaleString("en-IN")}) cannot exceed ${prevName} production (${prevTotal.toLocaleString("en-IN")}).`,
                  "warning"
                );
                return;
              }
            }
            continue; // stage-wise check done for this activity
          }
        }

        // highest production among the OTHER activities
        let maxOther = 0;
        let maxOtherId = "";
        actTotals.forEach((v, id) => {
          if (id !== pairActId && v > maxOther) { maxOther = v; maxOtherId = id; }
        });

        if (maxOther <= 0) continue;     // no other activity has production yet

        // when editing, the record being edited is left out of ownTotal, so add its saved qty
        // back to decide whether this activity was already the leading one
        const editedRec = editingId ? woRecs.find((r) => r._id === editingId) : null;
        const editedQty =
          editedRec &&
          (editedRec.machiness || []).some(
            (m) => String(m.activityId?._id || m.activityId) === pairActId
          )
            ? Number(editedRec.productionQty) || 0
            : 0;

        if (ownTotal + editedQty > maxOther) continue; // this activity is the leading one, no limit

        const newTotal = ownTotal + (Number(form.productionQty) || 0);
        if (newTotal > maxOther) {
          const thisName = activities.find((a) => String(a._id) === pairActId)?.activityName || "Activity";
          const otherName = activities.find((a) => String(a._id) === maxOtherId)?.activityName || "another activity";
          showAlert(
            `${thisName}: total Production Qty for this WO (${newTotal.toLocaleString("en-IN")}) cannot exceed ${otherName} production (${maxOther.toLocaleString("en-IN")}).`,
            "warning"
          );
          return;
        }
      }
    }

    // ✅ Remarks mandatory only when wastage > production
    if (
      form.machineStatus?.toLowerCase() === "production" &&
      Number(form.wastageQty) > Number(form.productionQty) &&
      (!form.remarks || form.remarks.trim() === "")
    ) {
      showAlert(
        "Remarks is mandatory when Wastage is greater than Production Quantity",
        "warning"
      );
      return;
    }

    for (const pair of activityMachinePairs) {

      const dayRecords = await fetchRecords({ machineId: pair.machineId, dateFrom: form.productionDate, dateTo: form.productionDate });

      // current entry start/end
      const currentStart = new Date(
        `${form.productionDate}T${form.productionFromTime}`
      );

      const currentEnd = new Date(
        `${form.productionDate}T${form.productionToTime}`
      );

      // handle midnight crossing
      if (currentEnd < currentStart) {
        currentEnd.setDate(currentEnd.getDate() + 1);
      }

      // current entry hours
      const currentHours =
        (currentEnd - currentStart) / (1000 * 60 * 60);

      let totalHours = currentHours;

      // same day same machine entries
      const sameMachineEntries = dayRecords.filter((item) => {

        // skip current editing row
        if (editingId && item._id === editingId) {
          return false;
        }

        const sameMachine = item.machiness?.some(
          (m) =>
            String(m.machineId?._id || m.machineId) ===
            String(pair.machineId)
        );

        if (!sameMachine) return false;

        const itemDate = new Date(item.productionDate)
          .toISOString()
          .split("T")[0];

        return itemDate === form.productionDate;
      });

      // add existing hours
      sameMachineEntries.forEach((item) => {

        const existingStart = new Date(
          `${new Date(item.productionDate)
            .toISOString()
            .split("T")[0]}T${item.productionFromTime}`
        );

        const existingEnd = new Date(
          `${new Date(item.productionDate)
            .toISOString()
            .split("T")[0]}T${item.productionToTime}`
        );

        if (existingEnd < existingStart) {
          existingEnd.setDate(existingEnd.getDate() + 1);
        }

        const existingHours =
          (existingEnd - existingStart) /
          (1000 * 60 * 60);

        totalHours += existingHours;
      });

      // BLOCK if > 24 hrs
      if (totalHours > 24) {

        const machineName =
          sameMachineEntries[0]?.machiness?.find(
            (m) =>
              String(m.machineId?._id || m.machineId) ===
              String(pair.machineId)
          )?.machineId?.machineName || "Machine";

        showAlert(
          `${machineName} exceeds 24 hours `,
          "warning"
        );

        return;
      }
    }

    try {
      const payload = {
        workOrder: workOrderNumber,
        currentStage: activities.find(
          (a) => a._id === activityMachinePairs[0].activityId
        )?.activityName,
        machine: activityMachinePairs[0].machineId,
        productionDate: form.productionDate,
        productionFromTime: form.productionFromTime,
        productionToTime: form.productionToTime,
        shift: form.shift,
        productType: workOrderDetails?.productType || "",
        colorFront: workOrderDetails?.colorFront || 0,
        colorBack: workOrderDetails?.colorBack || 0,
        machineStatus: form.machineStatus,
        productionQty: form.machineStatus?.toLowerCase() === "production" ? Number(form.productionQty) : 0,
        wastageQty: form.machineStatus?.toLowerCase() === "production" ? Number(form.wastageQty) : 0,
        wastePercent: form.machineStatus?.toLowerCase() === "production" ? Number(wastePercent) : 0,
        quantity2:
          form.machineStatus?.toLowerCase() === "production" && Number(selectedPages) > 0
            ? (Number(form.quantity2) || 0)
            : 0,
        remarks: form.remarks,
        customerName: isOffDay ? "" : workOrderDetails.customerName,
        jobDescription: isOffDay ? "" : workOrderDetails.jobDescription,
        jobSize: workOrderDetails?.jobSize || "",
        materials: isOffDay
          ? []
          : selectedMaterial
            ? [
                {
                  ...selectedMaterial,
                  materialCode: selectedMaterial.materialCode || "-",
                  materialDescription: selectedMaterial.materialDescription || "-",
                  materialGroupDescription: selectedMaterial.materialGroupDescription || "-",
                  mill: selectedMaterial.mill || "-",
                  gsm: selectedMaterial.gsm || "-",
                  paperSize: selectedMaterial.paperSize || "-",
                },
              ]
            : [
                {
                  materialCode: "-",
                  materialDescription: "-",
                  materialGroupDescription: "-",
                  mill: "-",
                  gsm: "-",
                  paperSize: "-",
                },
              ],
        ups: isOffDay ? [] : toUpsArray(selectedUps),
        productionImpression: Number(form.productionImpression),
        wasteImpression: Number(form.wasteImpression),
        productionUps: Number(form.productionUps),
        pages: Number(selectedPages) || 0,
        orderQty: workOrderDetails?.orderQty || 0,
        machiness: activityMachinePairs.map((pair) => ({
          activityId: pair.activityId,
          machineId: pair.machineId,
        })),
        enteredBy: loggedInUser,
        locations: userLocations,
        allowanceCrossings,
        allowanceChecked: !isOffDay && form.machineStatus?.toLowerCase() === "production",
      };

      // ✅ EDIT MODE
      if (editingId) {
        await axios.put(
          `${BASE_URL}/api/production-real/${editingId}`,
          payload,
          { headers: { Authorization: `Bearer ${token}` } }
        );

        showAlert("Production Updated Successfully ✅", "success");
      }
      // ✅ CREATE MODE
      else {
        await axios.post(
          `${BASE_URL}/api/production-real`,
          payload,
          { headers: { Authorization: `Bearer ${token}` } }
        );

        showAlert("Production Saved Successfully ✅", "success");
      }

      fetchProductionReal();

      const wasEditing = !!editingId;

      if (allowanceCrossings.length > 0) {
        showAlert(
          `Saved. Allowance crossed - ${allowanceCrossings.map((c) => `${c.activityName} (${c.checkType === "IMPRESSION" ? "Impression" : "Qty"}): limit ${Number(c.allowedLimit).toLocaleString("en-IN")}, entered ${Number(c.totalValue).toLocaleString("en-IN")}, crossed by ${Number(c.excess).toLocaleString("en-IN")}`).join(" | ")}. Justification is required on the Allowance Justification page.`,
          "warning"
        );
      }

      // reset form – keep WO number + production date (same as Reel Register)
      setForm((prev) => ({
        workOrderNo: prev.workOrderNo,
        productionDate: prev.productionDate,
        productionFromTime: "",
        productionToTime: "",
        shift: "",
        machineStatus: "",
        productionImpression: "",
        wasteImpression: "",
        productionUps: "",
        productionQty: "",
        wastageQty: "",
        pages: selectedPages,
        quantity2: "",
        remarks: "",
      }));

      setWastePercent(0);
      setActivityMachinePairs([{ activityId: "", machineId: "" }]);
      setEditingId(null);

      // after an EDIT the work order details are only a partial copy of the
      // saved record, so clear them (WO number and date stay; click Fetch again).
      // after a NEW entry keep the fetched work order on screen.
      if (wasEditing) {
        setWorkOrderDetails(null);
        setSelectedMaterialIndex("");
      }

    } catch (err) {
      console.error("Error saving Production :", err);
      showAlert(err.response?.data?.message || "Error saving Production", "error");
    }
  };
  const formatTime12Hour = (time) => {
    if (!time) return "";

    const [hour, minute] = time.split(":");
    let h = parseInt(hour);
    const ampm = h >= 12 ? "PM" : "AM";

    h = h % 12;
    h = h ? h : 12; // 0 becomes 12

    return `${h}:${minute} ${ampm}`;
  };

  // only the rows of the current page are drawn in the Detailed view
  const totalPages = Math.max(1, Math.ceil(serverTotal / pageSize));
  const safePage = Math.min(page, totalPages);
  const detailRows = filteredProductionList.slice(0, pageSize); // never draw more than one page

  const goToPage = (n) => {
    setPage(Math.min(Math.max(n, 1), totalPages));
    if (tableWrapRef.current) tableWrapRef.current.scrollTop = 0;
  };

  // Left-panel totals = already saved entries of this WO (same activity, if one is selected) + the entry being filled now
  const curActId = String(
    activityMachinePairs[0]?.activityId?._id || activityMachinePairs[0]?.activityId || ""
  );
  // before an activity is picked, use the current stage (activity of the latest saved production entry)
  const latestStageRec = [...woRecs]
    .filter((r) => r.prod > 0)
    .sort((a, b) => b.at - a.at)[0];
  const totalsActId = curActId || latestStageRec?.acts?.[0] || "";
  const savedRecs = woRecs.filter(
    (r) => r.id !== editingId && (!totalsActId || r.acts.includes(totalsActId))
  );
  const totalProd = savedRecs.reduce((s, r) => s + r.prod, 0) + (Number(form.productionQty) || 0);
  const totalWaste = savedRecs.reduce((s, r) => s + r.waste, 0) + (Number(form.wastageQty) || 0);
  const orderQtyNum = Number(workOrderDetails?.orderQty) || 0;
  const prodPctRaw = orderQtyNum > 0 ? (totalProd / orderQtyNum) * 100 : 0;
  const prodPctShown = Number(prodPctRaw.toFixed(1)); // number written in the circle (can go above 100)
  const wastePct = Math.min(100, Math.max(0, prodPctRaw)); // ring fill, capped at 100 (name kept so the donut style needs no change)

  // Current stage = activity of the latest saved production entry of this WO
  const latestProdRec = [...woRecs]
    .filter((r) => r.prod > 0)
    .sort((a, b) => b.at - a.at)[0];
  const currentStageId = latestProdRec?.acts?.[0] || "";
  const currentStageName = currentStageId
    ? activities.find((a) => String(a._id) === currentStageId)?.activityName || "-"
    : "Not started";
  const stageIdx = currentStageId
    ? allowedActivities.findIndex((a) => String(a._id) === currentStageId)
    : -1;
  const currentStageNo =
    stageIdx >= 0 && allowedActivities.length < activities.length
      ? `Stage ${stageIdx + 1} of ${allowedActivities.length}`
      : "";

  return (
    <div className="container mt-2 production-dashboard-page">
      <style>{`
    

        /* =====================================================================
           PROFESSIONAL TEAL / ORANGE ENTERPRISE THEME
           ===================================================================== */
        .production-dashboard-page.container {
          --brand: #e4572e;
          --brand-dark: #c9461f;
          --brand-soft: #fdeee8;
          --teal: #0b3a45;
          --teal-mid: #0f5560;
          --teal-soft: #e3f1f4;
          --ink: #1f2937;
          --muted: #5b6676;
          --hint: #8a94a3;
          --line: #e3e7ec;
          --line-soft: #eef1f4;
          --field-line: #cfd6de;
          --page: #f4f6f8;
          --ok: #1f9d6b;
          --danger: #d64545;
          max-width: 100% !important;
          position: relative;
          min-height: 100vh;
          margin-top: 0 !important;
          padding: 16px 24px 32px;
          font-size: 14px;
          color: var(--ink);
          font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
          background: var(--page) !important;
          border: none;
          border-radius: 0;
        }

        /* ---------- Header ---------- */
        .production-dashboard-page .pd-header {
          display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;
          padding: 10px 22px; margin-bottom: 14px; border-radius: 8px; border-bottom: none;
          background: #ffffff;
          border: 1px solid var(--line);
          box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05);
        }
        .production-dashboard-page .pd-brand { display: flex; align-items: center; gap: 14px; }
        .production-dashboard-page .pd-emblem {
          width: 40px; height: 40px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
          color: var(--brand); font-size: 20px;
          background: var(--brand-soft);
          border: 1px solid #f7d3c6; box-shadow: none;
        }
        .production-dashboard-page .production-title {
          margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.2px; color: var(--ink); line-height: 1.2;
        }
        .production-dashboard-page .pd-subtitle { margin: 0; font-size: 12px; font-weight: 500; color: var(--hint); }
        .production-dashboard-page .pd-offday {
          display: flex; align-items: center; gap: 10px; margin: 0; padding: 6px 16px 6px 14px;
          border: 1px solid var(--field-line); border-radius: 999px;
          background: #ffffff; box-shadow: none;
        }
        .production-dashboard-page .pd-offday .form-check-input {
          float: none; margin: 0; width: 2.4em; height: 1.2em; cursor: pointer; border-color: var(--field-line);
        }
        .production-dashboard-page .pd-offday .form-check-input:checked { background-color: var(--brand); border-color: var(--brand); }
        .production-dashboard-page .pd-offday .form-check-input:focus { box-shadow: 0 0 0 3px rgba(228, 87, 46, 0.18); border-color: var(--brand); }
        .production-dashboard-page .pd-offday .form-check-label {
          margin: 0; cursor: pointer; color: var(--ink); font-weight: 600; display: inline-flex; align-items: center;
        }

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
          margin: 0 0 12px; padding: 12px 20px;
          background: #ffffff;
          border-bottom: 1px solid var(--line); border-radius: 0;
        }
        .production-dashboard-page .pd-section-head h5,
        .production-dashboard-page .pd-section-head h6 {
          margin: 0; padding: 0; color: var(--ink) !important; font-size: 16px; font-weight: 700; letter-spacing: 0;
          display: flex; align-items: center;
        }
        .production-dashboard-page .pd-section-body { padding: 0 20px; }
        .production-dashboard-page .card-header,
        .production-dashboard-page .card-header.bg-primary {
          border: 0; border-bottom: 1px solid var(--line) !important; border-radius: 8px 8px 0 0 !important;
          background: #ffffff !important;
          color: var(--ink) !important; padding: 12px 20px; font-size: 16px; font-weight: 700;
        }
        .production-dashboard-page .card-header strong { display: inline-flex; align-items: center; color: var(--ink); font-weight: 700; }
        .production-dashboard-page .pd-count {
          font-size: 11.5px; font-weight: 600; padding: 3px 12px; border-radius: 999px;
          background: var(--page); color: var(--muted); border: 1px solid var(--line);
        }

        /* ---------- Labels / inputs ---------- */
        .production-dashboard-page .form-label,
        .production-dashboard-page small { color: var(--muted) !important; font-weight: 600; }
        .production-dashboard-page .form-label {
          display: flex; align-items: center; margin-bottom: 4px; font-size: 11.5px; letter-spacing: 0.3px; text-transform: uppercase;
        }
        .production-dashboard-page .form-control,
        .production-dashboard-page .form-select,
        .production-dashboard-page textarea {
          min-height: 38px; border: 1px solid var(--field-line) !important; border-radius: 6px;
          background-color: #fff !important; color: var(--ink); font-weight: 500;
          box-shadow: none; transition: border-color .15s ease, box-shadow .15s ease;
        }
        .production-dashboard-page textarea { min-height: 58px; resize: vertical; }
        .production-dashboard-page .form-control:hover,
        .production-dashboard-page .form-select:hover { border-color: #a9b4c0 !important; }
        .production-dashboard-page .form-control:focus,
        .production-dashboard-page .form-select:focus,
        .production-dashboard-page textarea:focus {
          border-color: var(--teal-mid) !important; box-shadow: 0 0 0 3px rgba(15, 85, 96, 0.15) !important;
        }
        .production-dashboard-page .form-control:read-only {
          background: #f7f9fb !important; color: var(--muted); font-weight: 600; cursor: not-allowed;
        }
        .production-dashboard-page .form-select:disabled { opacity: 0.6; }
        .production-dashboard-page .text-muted { color: var(--hint) !important; }

        /* ---------- Buttons (flat) ---------- */
        .production-dashboard-page .btn {
          display: inline-flex; align-items: center; justify-content: center; gap: 6px;
          border: 1px solid transparent; border-radius: 6px; font-weight: 600; font-size: 13.5px; min-height: 36px;
          transition: all .15s ease;
        }
        .production-dashboard-page .btn:hover { transform: none; }
        .production-dashboard-page .btn:active { transform: translateY(1px); }
        .production-dashboard-page .btn-sm { min-height: 28px; padding: 3px 12px; font-size: 12.5px; }
        .production-dashboard-page .btn .pd-ico { margin-right: 0; opacity: 1; }
        .production-dashboard-page .btn-primary {
          background: var(--brand) !important; color: #ffffff !important; border-color: var(--brand) !important;
          box-shadow: 0 1px 2px rgba(228, 87, 46, 0.35);
        }
        .production-dashboard-page .btn-primary:hover { background: var(--brand-dark) !important; border-color: var(--brand-dark) !important; }
        .production-dashboard-page .btn-success {
          background: var(--brand) !important; color: #ffffff !important; border-color: var(--brand) !important;
          box-shadow: 0 1px 2px rgba(228, 87, 46, 0.35);
        }
        .production-dashboard-page .btn-success:hover { background: var(--brand-dark) !important; border-color: var(--brand-dark) !important; }
        .production-dashboard-page .btn-secondary {
          background: #ffffff !important; color: var(--ink) !important; border-color: var(--field-line) !important; box-shadow: none;
        }
        .production-dashboard-page .btn-secondary:hover { background: var(--page) !important; border-color: var(--teal-mid) !important; color: var(--teal-mid) !important; }
        .production-dashboard-page .btn-warning {
          background: #fff7e6 !important; color: #9a6200 !important; border-color: #f2d291 !important; box-shadow: none;
        }
        .production-dashboard-page .btn-warning:hover { background: #ffecc2 !important; }
        .production-dashboard-page .btn-danger {
          background: #fdecec !important; color: #b42323 !important; border-color: #f3c1c1 !important; box-shadow: none;
        }
        .production-dashboard-page .btn-danger:hover { background: #f9d4d4 !important; }
        .production-dashboard-page .btn:disabled { opacity: 0.5; transform: none; }

        /* ---------- Icons ---------- */
        .production-dashboard-page .pd-section-head .pd-offday { padding: 3px 14px 3px 12px; }
        .production-dashboard-page .pd-ico {
          width: 14px; height: 14px; margin-right: 6px; flex-shrink: 0; vertical-align: -2px; opacity: 1; color: var(--hint);
        }
        .production-dashboard-page .btn .pd-ico { color: inherit; }
        .production-dashboard-page .pd-section-head .pd-ico,
        .production-dashboard-page .card-header .pd-ico { width: 17px; height: 17px; margin-right: 8px; color: var(--brand); opacity: 1; }

        /* ---------- Entry area ---------- */
        .production-dashboard-page .gl-head {
          display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;
          margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px solid var(--line);
        }
        .production-dashboard-page .gl-head-left { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
        .production-dashboard-page .gl-title { margin: 0; color: var(--ink); font-size: 1.2rem; font-weight: 700; line-height: 1.1; }
        .production-dashboard-page .gl-pill {
          display: inline-block; padding: 3px 14px; border-radius: 4px; font-size: 11px; font-weight: 700; letter-spacing: 0.3px;
          color: var(--teal-mid); background: var(--teal-soft); border: 1px solid #bdd9df; box-shadow: none;
        }
        .production-dashboard-page .gl-mini { display: flex; align-items: center; gap: 10px; }
        .production-dashboard-page .gl-donut { flex: 0 0 auto; width: 48px; height: 48px; display: flex; align-items: center; justify-content: center; border-radius: 50%; }
        .production-dashboard-page .gl-donut-inner {
          width: 35px; height: 35px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: #fff;
          box-shadow: none;
        }
        .production-dashboard-page .gl-donut-inner b { color: var(--ink); font-size: 0.62rem; line-height: 1; }
        .production-dashboard-page .gl-mini-stats { display: flex; gap: 14px; font-size: 11px; color: var(--muted); font-weight: 600; }
        .production-dashboard-page .gl-mini-stats b { display: block; color: var(--ink); font-size: 13px; }

        .production-dashboard-page .gl-inner {
          margin-top: 10px; padding: 10px 14px 12px; border-radius: 8px;
          border: 1px solid var(--line); background: #ffffff;
          box-shadow: none;
        }
        .production-dashboard-page .gl-inner.first { margin-top: 10px; }
        .production-dashboard-page .gl-group {
          display: flex; align-items: center; gap: 8px; margin-bottom: 8px; color: var(--ink);
          font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px;
          padding-left: 8px; border-left: 3px solid var(--brand);
        }
        .production-dashboard-page .gl-group .pd-ico { color: var(--brand); margin-right: 0; width: 15px; height: 15px; opacity: 1; }

        .production-dashboard-page .pd-modal .form-label {
          display: block; margin-bottom: 3px; overflow: hidden; color: var(--muted) !important;
          font-size: 11px; font-weight: 600; white-space: nowrap; text-overflow: ellipsis;
        }
        .production-dashboard-page .pd-modal .form-label .pd-ico { display: inline-block; }
        .production-dashboard-page .pd-modal .form-control,
        .production-dashboard-page .pd-modal .form-select,
        .production-dashboard-page .pd-modal textarea {
          min-height: 32px; padding: 4px 10px; font-size: 0.82rem; color: var(--ink) !important; color-scheme: light;
        }
        .production-dashboard-page .pd-modal .form-select { padding-right: 26px; }
        .production-dashboard-page .pd-modal textarea { min-height: 58px; height: 58px; resize: none; }
        .production-dashboard-page .pd-modal .form-control::placeholder,
        .production-dashboard-page .pd-modal textarea::placeholder { color: var(--hint); font-weight: 400; }
        .production-dashboard-page .pd-modal select option { background: #fff; color: var(--ink); }

        /* work order summary tiles = flat cards with soft teal icon chips */
        .production-dashboard-page .pd-modal .pd-tile {
          height: 100%; padding: 5px 9px; border: 1px solid var(--line-soft); border-radius: 6px;
          background: #fafbfc; box-shadow: none;
        }
        .production-dashboard-page .pd-modal .pd-tile-label {
          display: flex; align-items: center; margin-bottom: 2px; color: var(--hint);
          font-size: 0.6rem; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase;
        }
        .production-dashboard-page .pd-modal .pd-tile-label .pd-ico {
          box-sizing: content-box; width: 12px; height: 12px; padding: 4px; margin-right: 7px; border-radius: 6px; opacity: 1;
          box-shadow: none; background: var(--teal-soft); color: var(--teal-mid);
        }
        .production-dashboard-page .pd-modal .pd-tile-value { min-height: 16px; color: var(--ink); font-size: 0.82rem; font-weight: 600; line-height: 1.25; word-break: break-word; }
        .production-dashboard-page .pd-modal .pd-tile .form-select { margin-top: 2px !important; }

        .production-dashboard-page .pd-modal .gl-btn {
          width: 100%; padding: 7px 18px; font-size: 0.9rem; letter-spacing: 0.3px;
          background: var(--brand) !important; color: #ffffff !important; border: 1px solid var(--brand) !important;
          box-shadow: 0 1px 2px rgba(228, 87, 46, 0.35);
        }
        .production-dashboard-page .pd-modal .gl-btn:hover { background: var(--brand-dark) !important; border-color: var(--brand-dark) !important; }

        /* ---------- Messages / validation toasts must show above the entry popup ---------- */
        .swal2-container { z-index: 5000 !important; }

        /* ---------- Entry popup (split card) ---------- */
        .pd-overlay {
          position: static; display: block; margin: 14px 0; padding: 0;
          background: transparent; animation: none;
        }
        @keyframes pdFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes pdPop { from { opacity: 0; transform: translateY(14px) scale(0.98); } to { opacity: 1; transform: none; } }
        .pd-modal {
          position: relative; display: flex; width: 100%; max-width: 1280px; max-height: 94vh;
          background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid var(--line);
          box-shadow: 0 24px 60px rgba(16, 24, 40, 0.28); animation: pdPop .22s ease;
          font-family: 'Noto Sans', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
        }
        .pd-left {
          position: relative; flex: 0 0 23%; margin: 0; padding: 16px 18px 16px;
          display: flex; flex-direction: column; justify-content: space-between; overflow: hidden;
          border-radius: 0; border: none; color: #ffffff;
          background: linear-gradient(170deg, #0b3a45 0%, #0f5560 100%);
          box-shadow: none;
        }
        .pd-left::after { content: none; }
        .pd-left::before {
          content: ''; position: absolute; width: 260px; height: 260px; border-radius: 50%;
          right: -110px; top: -90px; background: rgba(255, 255, 255, 0.06);
        }
        .pd-left-top, .pd-left-center, .pd-left-bottom { position: relative; z-index: 2; }
        .pd-left-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
        .pd-left-label { font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: #ffb59c; }
        .pd-left-pill {
          font-size: 10.5px; font-weight: 600; padding: 3px 10px; border-radius: 4px;
          background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.28); color: #ffffff;
        }
        .pd-left-center { text-align: center; padding-right: 0; }
        .pd-left-emblem {
          width: 70px; height: 70px; margin: 0 auto 10px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 30px; color: #ffb59c;
          background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.2); box-shadow: none;
        }
        .pd-left-center h2 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.4px; color: #ffffff; line-height: 1.15; word-break: break-word; }
        .pd-left-center p { margin: 6px auto 0; font-size: 12px; font-weight: 500; color: #c9dde1; line-height: 1.45; }
        .pd-left-stats { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 12px; }
        .pd-left-stat-list { display: flex; flex-direction: column; gap: 2px; text-align: left; font-size: 10.5px; font-weight: 600; color: #c9dde1; }
        .pd-left-stat-list b { margin-left: 6px; color: #ffffff; font-size: 12.5px; }
        .production-dashboard-page .gl-donut { flex: 0 0 auto; width: 52px; height: 52px; display: flex; align-items: center; justify-content: center; border-radius: 50%; }
        .pd-left-bottom {
          align-self: flex-start; display: flex; align-items: center; gap: 10px; padding: 5px 14px 5px 5px; border-radius: 999px;
          background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.22); box-shadow: none;
        }
        .pd-left-avatar {
          width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; color: #ffffff;
          background: var(--brand);
        }
        .pd-left-bottom b { display: block; font-size: 12.5px; font-weight: 600; color: #ffffff; line-height: 1.1; }
        .pd-left-bottom small { font-size: 10px; font-weight: 500; color: #9fc0c7 !important; }
        .pd-planet { position: absolute; border-radius: 50%; z-index: 1; }
        .pd-planet-1 { width: 100px; height: 100px; right: 4px; top: 56px; background: rgba(255, 255, 255, 0.05); }
        .pd-planet-2 { width: 42px; height: 42px; left: 16px; bottom: 78px; background: rgba(255, 255, 255, 0.08); opacity: 1; box-shadow: none; }
        .pd-right { position: relative; flex: 1; min-width: 0; overflow-y: auto; padding: 16px 26px 20px 20px; background: #ffffff; }
        .pd-close {
          position: absolute; top: 12px; right: 14px; z-index: 5; width: 32px; height: 32px; border-radius: 6px;
          border: 1px solid var(--field-line); background: #ffffff; color: var(--ink-soft, #5b6676); font-size: 13px; font-weight: 700; cursor: pointer;
        }
        .pd-close:hover { background: var(--brand-soft); color: var(--brand); border-color: #f7d3c6; }
        @media (max-width: 900px) { .pd-left { display: none; } .pd-right { padding: 14px; } .pd-modal { max-height: 96vh; border-radius: 8px; } }

        /* ===== ENTRY FORM: INLINE CARD UNDER "FIND WORK ORDER" ===== */
        .production-dashboard-page .pd-overlay { padding: 0; background: transparent; }
        .production-dashboard-page .pd-modal {
          max-width: 100%; width: 100%; height: auto; max-height: none;
          border-radius: 8px; border: 1px solid #e3e7ec; box-shadow: 0 2px 8px rgba(16, 24, 40, 0.07);
        }
        .production-dashboard-page .pd-right { padding: 18px 32px 20px 24px; }
        .production-dashboard-page .pd-close { top: 14px; right: 20px; width: 40px; height: 40px; font-size: 15px; }

        .production-dashboard-page .pd-left { flex: 0 0 20%; margin: 0; padding: 22px 20px; }
        .production-dashboard-page .pd-left-label { font-size: 13px; }
        .production-dashboard-page .pd-left-pill { font-size: 12px; padding: 4px 12px; }
        .production-dashboard-page .pd-left-emblem { width: 84px; height: 84px; font-size: 36px; }
        .production-dashboard-page .pd-left-center h2 { font-size: 30px; }
        .production-dashboard-page .pd-left-center p { font-size: 14px; }
        .production-dashboard-page .pd-left-stat-list { font-size: 13px; }
        .production-dashboard-page .pd-left-stat-list b { font-size: 16px; }
        .production-dashboard-page .gl-donut { width: 68px; height: 68px; }
        .production-dashboard-page .gl-donut-inner { width: 50px; height: 50px; }
        .production-dashboard-page .gl-donut-inner b { font-size: 0.8rem; }
        .production-dashboard-page .pd-left-avatar { width: 42px; height: 42px; font-size: 20px; }
        .production-dashboard-page .pd-left-bottom b { font-size: 14px; }
        .production-dashboard-page .pd-left-bottom small { font-size: 12px; }

        .production-dashboard-page .gl-title { font-size: 1.6rem; }
        .production-dashboard-page .gl-pill { font-size: 13px; padding: 4px 16px; }
        .production-dashboard-page .gl-group { font-size: 13.5px; margin-bottom: 8px; }
        .production-dashboard-page .gl-group .pd-ico { width: 16px; height: 16px; }
        .production-dashboard-page .gl-inner { margin-top: 12px; padding: 12px 16px 14px; }

        .production-dashboard-page .pd-modal .form-label { font-size: 12.5px; margin-bottom: 4px; }
        .production-dashboard-page .pd-modal .form-label .pd-ico { width: 14px; height: 14px; }
        .production-dashboard-page .pd-modal .form-control,
        .production-dashboard-page .pd-modal .form-select,
        .production-dashboard-page .pd-modal textarea {
          min-height: 44px; padding: 6px 12px; font-size: 1rem; border-radius: 6px;
        }
        .production-dashboard-page .pd-modal .form-select { padding-right: 32px; }
        .production-dashboard-page .pd-modal textarea { min-height: 84px; height: 84px; }

        .production-dashboard-page .pd-modal .pd-tile { padding: 8px 12px; }
        .production-dashboard-page .pd-modal .pd-tile-label { font-size: 0.72rem; margin-bottom: 4px; }
        .production-dashboard-page .pd-modal .pd-tile-label .pd-ico { width: 13px; height: 13px; padding: 5px; }
        .production-dashboard-page .pd-modal .pd-tile-value { font-size: 1rem; min-height: 20px; }

        .production-dashboard-page .pd-modal .gl-btn { min-height: 52px; font-size: 1.1rem; padding: 10px 18px; }

        @media (max-height: 800px) {
          .production-dashboard-page .pd-modal .form-control,
          .production-dashboard-page .pd-modal .form-select { min-height: 38px; font-size: 0.92rem; }
          .production-dashboard-page .pd-modal textarea { min-height: 60px; height: 60px; }
          .production-dashboard-page .gl-inner { margin-top: 8px; padding: 9px 14px 11px; }
          .production-dashboard-page .pd-modal .form-label { font-size: 12px; }
          .production-dashboard-page .pd-modal .pd-tile-value { font-size: 0.92rem; }
        }
        @media (max-width: 900px) {
          .production-dashboard-page .pd-right { padding: 14px; }
        }

        /* ===== WORK ORDER SUMMARY: UNIFORM TILES ===== */
        .production-dashboard-page .pd-modal .pd-right .gl-inner .row > div .pd-tile {
          background: #fafbfc;
          border-color: var(--line-soft);
        }
        .production-dashboard-page .pd-modal .pd-right .gl-inner .row > div .pd-tile-label .pd-ico {
          background: var(--teal-soft);
          color: var(--teal-mid);
        }

        /* ===== WORK ORDER SUMMARY: COMPACT ===== */
        .production-dashboard-page .pd-modal .gl-inner.first { padding: 8px 12px 10px; }
        .production-dashboard-page .pd-modal .gl-inner.first .gl-group { font-size: 12.5px; margin-bottom: 5px; }
        .production-dashboard-page .pd-modal .gl-inner.first .gl-group .pd-ico { width: 14px; height: 14px; }
        .production-dashboard-page .pd-modal .gl-inner.first .row.g-2 { --bs-gutter-x: 0.45rem; --bs-gutter-y: 0.35rem; }

        .production-dashboard-page .pd-modal .gl-inner.first .pd-tile { padding: 4px 10px; border-radius: 6px; }
        .production-dashboard-page .pd-modal .gl-inner.first .pd-tile-label { font-size: 0.64rem; margin-bottom: 1px; }
        .production-dashboard-page .pd-modal .gl-inner.first .pd-tile-label .pd-ico { width: 11px; height: 11px; padding: 4px; margin-right: 6px; border-radius: 6px; }
        .production-dashboard-page .pd-modal .gl-inner.first .pd-tile-value { font-size: 0.9rem; min-height: 16px; line-height: 1.2; }

        .production-dashboard-page .pd-modal .gl-inner.first .pd-tile .form-select {
          min-height: 30px; padding: 2px 28px 2px 10px; font-size: 0.88rem; margin-top: 1px !important;
        }

        /* ---------- Filters ---------- */
        .production-dashboard-page .pd-filter .form-label { margin-bottom: 3px; overflow: hidden; font-size: 10.5px; white-space: nowrap; text-overflow: ellipsis; display: block; }
        .production-dashboard-page .pd-filter .form-label .pd-ico { display: inline-block; }
        .production-dashboard-page .pd-filter .form-control,
        .production-dashboard-page .pd-filter .form-select { min-height: 34px; padding: 4px 10px; font-size: 0.82rem; }
        .production-dashboard-page .pd-filter .form-select { padding-right: 26px; }
        .production-dashboard-page .pd-filter-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        .production-dashboard-page .pd-filter-btns .btn { min-height: 32px; padding: 3px 8px; font-size: 12px; line-height: 1.15; }

        /* ---------- View toggle (segmented) ---------- */
        .production-dashboard-page .report-toggle-wrap { display: flex; justify-content: center; margin-top: 16px; }
        .production-dashboard-page .report-toggle {
          display: inline-flex; gap: 4px; padding: 4px; border-radius: 8px;
          background: #ffffff; border: 1px solid var(--line); box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05);
        }
        .production-dashboard-page .report-toggle .btn { min-width: 160px; border-radius: 6px; }
        .production-dashboard-page .report-toggle .btn-secondary { border-color: transparent !important; color: var(--muted) !important; }
        .production-dashboard-page .report-toggle .btn-secondary:hover { background: var(--page) !important; color: var(--ink) !important; border-color: transparent !important; }

        /* ---------- Tables ---------- */
        .production-dashboard-page .table-responsive { background: #fff !important; border-radius: 0 0 8px 8px; }
        .production-dashboard-page .table-responsive::-webkit-scrollbar { height: 8px; width: 8px; }
        .production-dashboard-page .table-responsive::-webkit-scrollbar-thumb { background: #c5ccd5; border-radius: 8px; }
        .production-dashboard-page .table-responsive::-webkit-scrollbar-track { background: #f1f3f6; }
        .production-dashboard-page table { color: var(--ink); background: #fff; margin-bottom: 0; }
        .production-dashboard-page thead th {
          background: #f7f9fb !important; color: var(--muted) !important;
          border: 1px solid var(--line) !important; font-size: 11.5px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase;
          padding: 11px 12px; vertical-align: middle; white-space: nowrap;
        }
        .production-dashboard-page .table > :not(caption) > * > * { box-shadow: none !important; }
        .production-dashboard-page tbody td {
          border: 1px solid var(--line-soft) !important; padding: 8px 12px; vertical-align: middle; font-size: 13px; font-weight: 500;
          background-color: #fff !important; color: var(--ink);
        }
        .production-dashboard-page tbody tr:nth-child(even) td { background-color: #fafbfc !important; }
        .production-dashboard-page tbody tr:hover td { background-color: var(--brand-soft) !important; }
        .production-dashboard-page .pd-status {
          display: inline-block; padding: 3px 12px; border-radius: 4px; font-weight: 700; font-size: 12px;
          background: #ffffff; border: 1px solid currentColor;
        }
        .production-dashboard-page .pd-empty { padding: 28px 12px; text-align: center; color: var(--hint); font-weight: 600; }

        /* summary report table */
        .production-dashboard-page .production-summary-table { font-size: 12px; table-layout: auto; min-width: 1400px; width: max-content; }
        .production-dashboard-page .production-summary-table thead { position: sticky; top: 0; z-index: 2; }
        .production-dashboard-page .production-summary-table th { text-align: center; white-space: nowrap; font-size: 11.5px; padding: 9px 12px; }
        .production-dashboard-page .production-summary-table td { padding: 6px 10px; vertical-align: middle; white-space: nowrap; }
        .production-dashboard-page .production-summary-table .report-group-cell,
        .production-dashboard-page .production-summary-table .report-machine-cell { font-weight: 700; text-align: center; color: var(--teal-mid); }
        .production-dashboard-page .production-summary-table .report-number-cell { text-align: right; font-variant-numeric: tabular-nums; }
        .production-dashboard-page .production-summary-table .report-remarks-cell {
          font-size: 11px; text-align: center; word-break: break-word; overflow: hidden; text-overflow: ellipsis; min-width: 160px; max-width: 240px;
        }
        .production-dashboard-page .production-summary-table .report-empty-row td { height: 42px; text-align: center; font-weight: 700; }

        /* ---------- Pagination ---------- */
        .production-dashboard-page .pd-pager {
          display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
          padding: 10px 16px; border-top: 1px solid var(--line); background: #fafbfc; border-radius: 0 0 8px 8px;
        }
        .production-dashboard-page .pd-pager-info { color: var(--muted); font-size: 13px; font-weight: 600; }
        .production-dashboard-page .pd-pager-nav,
        .production-dashboard-page .pd-pager-extra,
        .production-dashboard-page .pd-pager-jump { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
        .production-dashboard-page .pd-pager .btn { min-width: 34px; min-height: 30px; padding: 3px 10px; }
        .production-dashboard-page .pd-pager .btn:disabled { opacity: 0.45; }
        .production-dashboard-page .pd-pager-gap { padding: 0 4px; color: var(--hint); font-weight: 700; }
        .production-dashboard-page .pd-pager input.form-control { width: 112px; min-height: 30px; }
        .production-dashboard-page .pd-pager select.form-select { width: auto; min-height: 30px; }

        @media (max-width: 768px) {
          .production-dashboard-page.container { padding: 10px; }
          .production-dashboard-page .pd-header { border-radius: 8px; }
          .production-dashboard-page .report-toggle { width: 100%; }
          .production-dashboard-page .report-toggle .btn { min-width: 0; flex: 1; }
        }

        /* ===== PLANNER LOOK OVERRIDE ===== */
        .production-dashboard-page.container { --ink:#000; --muted:#000; --hint:#000; font-size:12.5px; }
        .production-dashboard-page .text-muted,
        .production-dashboard-page .text-black,
        .production-dashboard-page small { color:#000 !important; }

        .production-dashboard-page .pd-section-head h5,
        .production-dashboard-page .pd-section-head h6 { font-size:14px; padding-left:8px; border-left:3px solid #e4572e; }
        .production-dashboard-page .card-header,
        .production-dashboard-page .card-header.bg-primary { font-size:14px; color:#000 !important; }
        .production-dashboard-page .card-header strong { font-size:14px; padding-left:8px; border-left:3px solid #e4572e; }
        .production-dashboard-page .pd-count { font-size:11px; color:#000; }
        .production-dashboard-page .gl-title { font-size:1.15rem; }
        .production-dashboard-page .gl-pill { font-size:10.5px; color:#000; background:#e3f1f4; border-color:#b9d6dd; }
        .production-dashboard-page .gl-group { font-size:12.5px; }

        .production-dashboard-page .form-label { font-size:10.5px; color:#000 !important; }
        .production-dashboard-page .form-control,
        .production-dashboard-page .form-select,
        .production-dashboard-page textarea,
        .production-dashboard-page .pd-modal .form-control,
        .production-dashboard-page .pd-modal .form-select,
        .production-dashboard-page .pd-modal textarea,
        .production-dashboard-page .pd-filter .form-control,
        .production-dashboard-page .pd-filter .form-select {
          min-height:36px; font-size:.8rem; font-weight:500; color:#000 !important;
          border:1px solid #cfd6de !important; border-radius:6px;
        }
        .production-dashboard-page textarea,
        .production-dashboard-page .pd-modal textarea { min-height:70px; height:70px; }
        .production-dashboard-page .form-control::placeholder,
        .production-dashboard-page textarea::placeholder { color:#6b7685; opacity:1; }
        .production-dashboard-page .form-control:read-only { background:#f7f9fb !important; color:#000; font-weight:500; }
        .production-dashboard-page .form-control:focus,
        .production-dashboard-page .form-select:focus,
        .production-dashboard-page textarea:focus {
          border-color:#0f5560 !important; box-shadow:0 0 0 3px rgba(15,85,96,.15) !important;
        }
        .production-dashboard-page .pd-ico { color:#000; }

        .production-dashboard-page .pd-modal .form-label { font-size:10.5px; }
        .production-dashboard-page .pd-modal .pd-tile-label,
        .production-dashboard-page .pd-modal .gl-inner.first .pd-tile-label { font-size:.62rem; color:#000; }
        .production-dashboard-page .pd-modal .pd-tile-value,
        .production-dashboard-page .pd-modal .gl-inner.first .pd-tile-value { font-size:.85rem; color:#000; }
        .production-dashboard-page .pd-modal .gl-btn { min-height:40px; font-size:.9rem; }

        .production-dashboard-page .btn { font-size:12px; }
        .production-dashboard-page .btn-sm { font-size:11px; }
        .production-dashboard-page .btn-primary {
          background:#fde3d8 !important; border-color:#f5b9a1 !important; color:#000 !important; box-shadow:none;
        }
        .production-dashboard-page .btn-primary:hover { background:#fbd0bf !important; border-color:#f0a48a !important; }
        .production-dashboard-page .btn-success {
          background:#d9f2e6 !important; border-color:#a9dcc3 !important; color:#000 !important; box-shadow:none;
        }
        .production-dashboard-page .btn-success:hover { background:#c5ebd6 !important; border-color:#8fceb0 !important; }
        .production-dashboard-page .btn-secondary { color:#000 !important; }
        .production-dashboard-page .btn-warning {
          background:#fff3d6 !important; border-color:#f2d291 !important; color:#000 !important;
        }
        .production-dashboard-page .btn-danger {
          background:#fbdcdc !important; border-color:#f0b4b4 !important; color:#000 !important;
        }
        .production-dashboard-page .btn-danger:hover { background:#f7c7c7 !important; }
        .production-dashboard-page .report-toggle .btn-secondary { color:#000 !important; }

        .production-dashboard-page thead th {
          background:#a9d0d9 !important; color:#000 !important; border:1px solid #8fbcc7 !important;
          font-size:10.5px; font-weight:700;
        }
        .production-dashboard-page tbody td { font-size:12px; color:#000; }
        .production-dashboard-page .production-summary-table th { font-size:10.5px; }
        .production-dashboard-page .production-summary-table .report-group-cell,
        .production-dashboard-page .production-summary-table .report-machine-cell { color:#000; }
        .production-dashboard-page .pd-empty { color:#000; }
        .production-dashboard-page .pd-pager-info { color:#000; font-size:12px; }
        .production-dashboard-page .pd-pager-gap { color:#000; }

        /* Work Order Summary tiles: light sky blue */
        .production-dashboard-page .pd-modal .pd-right .gl-inner .row > div .pd-tile,
        .production-dashboard-page .pd-modal .pd-tile {
          background: #e6f3fa !important;
          border: 1px solid #bcdcec !important;
        }
        .production-dashboard-page .pd-modal .pd-right .gl-inner .row > div .pd-tile-label .pd-ico,
        .production-dashboard-page .pd-modal .pd-tile-label .pd-ico {
          background: #ffffff !important;
          color: #0f5560 !important;
        }
        .production-dashboard-page .pd-modal .pd-tile .form-select {
          background-color: #ffffff !important;
        }

        /* ===== FLOATING LABELS (label sits inside the field, moves up on click / when filled) ===== */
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
          overflow: visible !important;
          text-overflow: clip !important;
          pointer-events: none;
          transition: all .15s ease;
        }

        .production-dashboard-page [class^="col-"]:has(> :focus) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> .form-select) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> input[type="date"]) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> input[type="time"]) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> input[type="month"]) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> input[list]) > .form-label,
        .production-dashboard-page [class^="col-"]:has(> input:not(:placeholder-shown)) > .form-label {
          top: 0;
          font-size: .62rem !important;
          font-weight: 700;
          letter-spacing: .4px;
          text-transform: uppercase;
        }

        .production-dashboard-page [class^="col-"] > .form-label .pd-ico { display: inline-block; }

        /* =====================================================================
           page entrance animation (appended, css only)
           ===================================================================== */
        @keyframes pgfadeup {
          from { opacity: 0; transform: translatey(18px); }
          to   { opacity: 1; transform: translatey(0); }
        }
        @keyframes pgslideright {
          from { opacity: 0; transform: translatex(-18px); }
          to   { opacity: 1; transform: translatex(0); }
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
        .production-dashboard-page.container { animation: pgfade 0.45s ease-out backwards; }

        /* find work order card + filters card */
        .production-dashboard-page .card.pd-section {
          animation: pgfadeup 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.1s backwards;
        }
        .production-dashboard-page .card.pd-filter {
          animation-delay: 0.25s;
        }

        /* entry form (plays every time it opens; the popup keeps its own pop animation) */
        .production-dashboard-page .pd-modal .pd-left {
          animation: pgslideright 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.15s backwards;
        }
        .production-dashboard-page .pd-modal .gl-head,
        .production-dashboard-page .pd-modal .gl-inner {
          animation: pgfadeup 0.45s ease-out backwards;
        }
        .production-dashboard-page .pd-modal .gl-head { animation-delay: 0.20s; }
        .production-dashboard-page .pd-modal form > .gl-inner:nth-of-type(1) { animation-delay: 0.30s; }
        .production-dashboard-page .pd-modal form > .gl-inner:nth-of-type(2) { animation-delay: 0.38s; }
        .production-dashboard-page .pd-modal form > .gl-inner:nth-of-type(3) { animation-delay: 0.46s; }

        /* view toggle + records / summary card */
        .production-dashboard-page .report-toggle-wrap {
          animation: pgfadeup 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.35s backwards;
        }
        .production-dashboard-page .card.mt-4 {
          animation: pgfadeup 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.45s backwards;
        }

        /* table rows: quick stagger on the first rows (also replays when you change page) */
        .production-dashboard-page .card.mt-4 tbody tr { animation: pgrow 0.35s ease-out backwards; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(1)  { animation-delay: 0.60s; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(2)  { animation-delay: 0.65s; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(3)  { animation-delay: 0.70s; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(4)  { animation-delay: 0.75s; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(5)  { animation-delay: 0.80s; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(6)  { animation-delay: 0.85s; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(7)  { animation-delay: 0.90s; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(8)  { animation-delay: 0.95s; }
        .production-dashboard-page .card.mt-4 tbody tr:nth-child(n+9) { animation-delay: 1s; }

        /* ===== WORK ORDER PROGRESS PANEL ===== */
        .production-dashboard-page .wo-progress-wrap { max-height: 170px; overflow-y: auto; border-radius: 6px; }
        .production-dashboard-page .wo-progress-table thead th { font-size: 10.5px; padding: 5px 10px; position: sticky; top: 0; z-index: 1; }
        .production-dashboard-page .wo-progress-table tbody td { font-size: 12px; padding: 4px 10px; }
        .production-dashboard-page .wo-progress-act { font-weight: 700; text-align: center; background: #e6f3fa !important; }
        .production-dashboard-page .wo-progress-empty { font-size: 12px; font-weight: 600; padding: 6px 4px; }

        /* ===== PAGE LOADER ===== */
        @keyframes pdSpin { to { transform: rotate(360deg); } }
        @keyframes pdLoaderIn { from { opacity: 0; } to { opacity: 1; } }
        .production-dashboard-page .pd-loader-overlay {
          position: absolute; inset: 0; z-index: 50;
          display: flex; justify-content: center; align-items: flex-start;
          background: rgba(244, 246, 248, 0.8);
          backdrop-filter: blur(2px);
          animation: pdLoaderIn 0.25s ease-out 0.4s backwards;
        }
        .production-dashboard-page .pd-loader-box {
          position: sticky; top: 35vh; height: fit-content;
          display: flex; flex-direction: column; align-items: center; gap: 12px;
          padding: 26px 38px; border-radius: 8px;
          background: #ffffff; border: 1px solid #e3e7ec;
          box-shadow: 0 16px 36px rgba(16, 24, 40, 0.18);
        }
        .production-dashboard-page .pd-spinner {
          width: 46px; height: 46px; border-radius: 50%;
          border: 5px solid #fdeee8;
          border-top-color: #e4572e;
          animation: pdSpin 0.8s linear infinite;
        }
        .production-dashboard-page .pd-loader-text { font-size: 13px; font-weight: 700; color: #000; }

        /* respect users who disable motion */
        @media (prefers-reduced-motion: reduce) {
          .production-dashboard-page.container,
          .production-dashboard-page.container * {
            animation: none !important;
          }
        }
      `}</style>




      {pageLoading && (
        <div className="pd-loader-overlay">
          <div className="pd-loader-box">
            <div className="pd-spinner" />
            <span className="pd-loader-text">Loading production records…</span>
          </div>
        </div>
      )}

         {/* WORK ORDER INPUT */}
      <div
        ref={findCardRef}
        className="card pd-section"
      >
        <div className="pd-section-head">
          <h6><FiSearch className="pd-ico" /> Find work order</h6>
          <div className="form-check form-switch pd-offday">
            <input
              type="checkbox"
              className="form-check-input"
              id="offDayCheck"
              checked={isOffDay}
              onChange={handleOffDayToggle}
            />
            <label className="form-check-label text-black fw-bold" htmlFor="offDayCheck">
              <FiPower className="pd-ico" aria-hidden="true" />Off Day
            </label>
          </div>
        </div>
        {!isOffDay && (
          <div className="pd-section-body">
            <div className="row g-3 align-items-end">
              <div className="col-md-9">
                <label className="form-label text-black"><FieldIcon name="WO number" />WO number</label>
                <input
                  type="text"
                  name="workOrderNo"
                  value={form.workOrderNo}
                  onChange={handleChange}
                  className="form-control" placeholder=" "
                />
              </div>
              <div className="col-md-3 d-flex align-items-end">
                <button className="btn btn-primary w-100" type="button" onClick={fetchWorkOrder}>
                  <FiSearch className="pd-ico" /> Fetch Work Order
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ENTRY POPUP: opens after Fetch / Edit / Off Day (same split-card design as Add New User) */}
      {showEntryModal && (workOrderDetails || isOffDay) && (
        <div className="pd-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeEntry(); }}>
          <div className="pd-modal" ref={entryPanelRef}>

            {/* LEFT: brand panel */}
            <div className="pd-left">
              <div className="pd-left-top">
                <span className="pd-left-label">Production Entry</span>
                <span className="pd-left-pill">
                  {isOffDay ? "Off Day" : editingId ? "Editing entry" : "New entry"}
                </span>
              </div>

              <div className="pd-left-center">
                <div className="pd-left-emblem"><FiClipboard aria-hidden="true" /></div>
                <h2>
                  {isOffDay
                    ? "Off Day"
                    : `WO ${workOrderDetails?.efiWoNumber || form.workOrderNo || ""}`}
                </h2>
                <p>Record machine production, wastage and status</p>

                {workOrderDetails && (
                  <div className="pd-left-stats" style={{ flexDirection: "column", alignItems: "stretch" }}>
                    <div
                      style={{
                        width: "100%",
                        textAlign: "center",
                        padding: "8px 12px",
                        borderRadius: 8,
                        background: "rgba(255, 255, 255, 0.12)",
                        border: "1px solid rgba(255, 255, 255, 0.28)"
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, textTransform: "uppercase", color: "#ffb59c" }}>
                        Current stage
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 700, color: "#ffffff", lineHeight: 1.2 }}>
                        {currentStageName}
                      </div>
                      {currentStageNo && (
                        <div style={{ fontSize: 12, fontWeight: 600, color: "#c9dde1" }}>{currentStageNo}</div>
                      )}
                    </div>
                    <div className="pd-left-stat-list">
                      <span>Order Qty<b>{workOrderDetails.orderQty ?? "-"}</b></span>
                      <span>Production<b>{totalProd.toLocaleString("en-IN")}</b></span>
                      <span>Wastage<b>{totalWaste.toLocaleString("en-IN")}</b></span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pd-left-bottom">
                <div className="pd-left-avatar"><FiUser aria-hidden="true" /></div>
                <div>
                  <b>{loggedInUser || "-"}</b>
                  <small>entering as</small>
                </div>
              </div>

              <span className="pd-planet pd-planet-1"></span>
              <span className="pd-planet pd-planet-2"></span>
            </div>

            {/* RIGHT: summary + entry form */}
            <div className="pd-right">
              <button type="button" className="pd-close" onClick={closeEntry} aria-label="Close">✕</button>

              <div className="gl-head">
                <div className="gl-head-left">
                  <h3 className="gl-title">Production Entry</h3>
                  {(workOrderDetails?.efiWoNumber || form.workOrderNo) && !isOffDay && (
                    <span className="gl-pill">
                      WO {workOrderDetails?.efiWoNumber || form.workOrderNo}
                    </span>
                  )}
                  {isOffDay && <span className="gl-pill">Off Day</span>}
                  {editingId && <span className="gl-pill">Editing entry</span>}
                </div>
              </div>

              {/* WORK ORDER PROGRESS (activities > machines > entries) */}
              {!isOffDay && fetchedWoNo && (
                <div className="gl-inner first wo-progress">
                  <div className="gl-group">
                    <FiLayers className="pd-ico" />
                    <span>
                      Work Order Progress
                      {woBreakdown.length > 0 &&
                        ` · ${woBreakdown.length} activities · ${woBreakdown.reduce((s, a) => s + a.machines.length, 0)} machines · ${woRecs.length} entries`}
                    </span>
                  </div>

                  {woBreakdown.length === 0 ? (
                    <div className="wo-progress-empty">No entries saved for this work order yet.</div>
                  ) : (
                    <div className="table-responsive wo-progress-wrap">
                      <table className="table table-bordered mb-0 wo-progress-table">
                        <thead>
                          <tr>
                            <th>Activity</th>
                            <th>Machine</th>
                            <th>Entries</th>
                            <th>Prod. Impression</th>
                            <th>Production Qty</th>
                            <th>Wastage Qty</th>
                          </tr>
                        </thead>
                        <tbody>
                          {woBreakdown.map((a) =>
                            a.machines.map((m, i) => (
                              <tr key={`${a.name}-${m.name}`}>
                                {i === 0 && (
                                  <td rowSpan={a.machines.length} className="wo-progress-act">{a.name}</td>
                                )}
                                <td>{m.name}</td>
                                <td className="text-end">{m.entries}</td>
                                <td className="text-end">{m.imp.toLocaleString("en-IN")}</td>
                                <td className="text-end">{m.prod.toLocaleString("en-IN")}</td>
                                <td className="text-end">{m.waste.toLocaleString("en-IN")}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* WORK ORDER DETAILS */}
              {workOrderDetails && (
                <div className="gl-inner first">
                  <div className="gl-group">
                    <FiClipboard className="pd-ico" />
                    <span>Work Order Summary</span>
                  </div>

                  <div className="row g-2">

                      <InfoTile label="Wo Date:" col="col-6 col-md-2">
                        {workOrderDetails.date
                          ? new Date(workOrderDetails.date).toLocaleDateString("en-IN")
                          : "-"}
                      </InfoTile>

                      <InfoTile label="Customer Name:" col="col-6 col-md-4">
                        {workOrderDetails.customerName}
                      </InfoTile>

                      <InfoTile label="Job Description:" col="col-12 col-md-6">
                        {workOrderDetails.jobDescription}
                      </InfoTile>

                      <InfoTile label="Product Type:" col="col-6 col-md-3">
                        {workOrderDetails.productType || "-"}
                      </InfoTile>

                      <InfoTile label="Job Size:" col="col-6 col-md-3">
                        {workOrderDetails.jobSize}
                      </InfoTile>

                      <InfoTile label="Material Code:" col="col-12 col-md-4">
                        {hasMaterials ? (
                          <select
                            className="form-select"
                            value={selectedMaterialIndex}
                            onChange={(e) => setSelectedMaterialIndex(e.target.value)}
                          >
                            <option value="">Select Material Code</option>
                            {workOrderDetails.materials?.map((m, i) => (
                              <option key={i} value={i}>
                                {m.materialCode || "-"}
                                {workOrderDetails.machines?.[i]?.component
                                  ? ` (${workOrderDetails.machines[i].component})`
                                  : ""}
                              </option>
                            ))}
                          </select>
                        ) : (
                          "-"
                        )}
                      </InfoTile>

                      <InfoTile label="Pages:" col="col-6 col-md-2">
                        {selectedPages || "-"}
                      </InfoTile>

                      <InfoTile label="Material Description:" col="col-12 col-md-6">
                        {hasMaterials ? (
                          <select
                            className="form-select"
                            value={selectedMaterialIndex}
                            onChange={(e) => setSelectedMaterialIndex(e.target.value)}
                          >
                            <option value="">Select Material Description</option>
                            {workOrderDetails.materials?.map((m, i) => (
                              <option key={i} value={i}>
                                {m.materialDescription || "-"}
                              </option>
                            ))}
                          </select>
                        ) : (
                          "-"
                        )}
                      </InfoTile>

                      <InfoTile label="Material Group Desc.:" col="col-12 col-md-4">
                        {selectedMaterial?.materialGroupDescription || "-"}
                      </InfoTile>

                      <InfoTile label="Mill:" col="col-6 col-md-2">
                        {selectedMaterial?.mill || "-"}
                      </InfoTile>

                      <InfoTile label="GSM:" col="col-6 col-md-2">
                        {selectedMaterial?.gsm || "-"}
                      </InfoTile>

                      <InfoTile label="Paper Size:" col="col-6 col-md-2">
                        {selectedMaterial?.paperSize || "-"}
                      </InfoTile>

                      <InfoTile label="Planner UPS:" col="col-6 col-md-2">
                        {Array.isArray(selectedUps)
                          ? selectedUps
                            .filter(v => v !== 0 && v !== null && v !== undefined && v !== "")
                            .join(", ")
                          : selectedUps || ""}
                      </InfoTile>

                      <InfoTile label="Planner Impression:" col="col-6 col-md-2">
                        {(selectedMaterialIndex !== "" || !hasMaterials) &&
                        Number(selectedMachineData?.totalImp) > 0
                          ? Number(selectedMachineData.totalImp).toLocaleString("en-IN")
                          : "-"}
                      </InfoTile>

                      <InfoTile label="Order Qty:" col="col-6 col-md-2">
                        {workOrderDetails.orderQty}
                      </InfoTile>

                      <InfoTile label="Planner Total Qty:" col="col-6 col-md-2">
                        {Number(workOrderDetails.totalQty) > 0
                          ? Number(workOrderDetails.totalQty).toLocaleString("en-IN")
                          : "-"}
                      </InfoTile>

                    </div>
                </div>
              )}

              {/* PRODUCTION FORM */}
              <form ref={formRef} onSubmit={handleSubmit}>

                  <div className="gl-inner mt-4">
                    <div className="row g-3 align-items-end">

                      <div className="col-6 col-md-4 col-xl-2">
                        <label className="form-label"><FieldIcon name="Production Date" />Production Date</label>
                        <input
                          type="date"
                          name="productionDate"
                          value={form.productionDate}
                          onChange={handleChange}
                          required
                          className="form-control" placeholder=" "
                        />
                      </div>

                      {activityMachinePairs.map((pair, index) => (
                        <Fragment key={index}>

                          <div className="col-6 col-md-4 col-xl-3" key={`activity-${index}`}>
                            <label className="form-label"><FieldIcon name="Activity" />Activity</label>
                            <select
                              value={pair.activityId}
                              onChange={(e) => handleActivityChange(index, e.target.value)}
                              className="form-select"
                              required
                            >
                              <option value="">Select Activity</option>
                              {[
                                ...allowedActivities,
                                // keep an already-saved activity visible when editing an old entry
                                ...activities.filter(
                                  (a) =>
                                    String(a._id) === String(pair.activityId) &&
                                    !allowedActivities.some((x) => x._id === a._id)
                                ),
                              ].map(a => (
                                <option key={a._id} value={a._id}>
                                  {a.activityName}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="col-6 col-md-4 col-xl-3" key={`machine-${index}`}>
                            <label className="form-label"><FieldIcon name="Machine" />Machine</label>
                            <select
                              value={pair.machineId}
                              onChange={(e) => handleMachineChangeForPair(index, e.target.value)}
                              className="form-select"
                              disabled={!pair.activityId}
                              required
                            >
                              <option value="">Select Machine</option>
                              {filteredMachinesForPair(pair.activityId).map(m => (
                                <option key={m._id} value={m._id}>
                                  {m.machineName}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="col-6 col-md-4 col-xl-2">
                            <label className="form-label"><FieldIcon name="From Time" />From Time</label>
                            <input
                              type="time"
                              name="productionFromTime"
                              value={form.productionFromTime}
                              onChange={handleChange}
                              required
                              className="form-control" placeholder=" "
                            />
                          </div>
                          <div className="col-6 col-md-4 col-xl-2">
                            <label className="form-label"><FieldIcon name="To Time" />To Time</label>
                            <input
                              type="time"
                              name="productionToTime"
                              value={form.productionToTime}
                              onChange={handleChange}
                              required
                              className="form-control" placeholder=" "
                            />
                          </div>

                        </Fragment>
                      ))}
                    </div>
                  </div>

                  <div className="gl-inner">
            
                    <div className="row g-3">
                      <div className="col-6 col-md-4 col-xl-2">
                        <label className="form-label"><FieldIcon name="Shift" />Shift</label>
                        <select
                          name="shift"
                          value={form.shift}
                          onChange={handleChange}
                          required
                          className="form-select"
                        >
                          <option value="">Select Shift</option>
                          <option value="Day">Day</option>
                          <option value="Night">Night</option>
                        </select>
                      </div>
                      <div className="col-6 col-md-4 col-xl-3">
                        <label className="form-label"><FieldIcon name="Machine Status" />Machine Status</label>
                        <select
                          name="machineStatus"
                          value={form.machineStatus}
                          onChange={handleChange}
                          required
                          className="form-select"
                        >
                          <option value="">Select Status</option>
                          {machineStatuses
                            .filter((s) => !isOffDay || s.statusName?.toLowerCase() !== "production")
                            .map((s) => (
                              <option key={s._id} value={s.statusName}>
                                {s.statusName}
                              </option>
                            ))}
                        </select>
                      </div>

                      {form.machineStatus?.toLowerCase() === "production" && (
                        <>
                          <div className="col-6 col-md-4 col-xl-3">
                            <label className="form-label" title="Production Impression"><FieldIcon name="Production Impression" />Production Impression</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              name="productionImpression"
                              value={form.productionImpression}
                              onChange={handleChange}
                              className="form-control" placeholder=" "
                              required
                            />
                          </div>

                          <div className="col-6 col-md-4 col-xl-2">
                            <label className="form-label" title="Waste Impression"><FieldIcon name="Waste Impression" />Waste Impression</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              name="wasteImpression"
                              value={form.wasteImpression}
                              onChange={handleChange}
                              className="form-control" placeholder=" "
                              required
                            />
                          </div>

                          <div className="col-6 col-md-4 col-xl-2">
                            <label className="form-label"><FieldIcon name="Production UPS" />Production UPS</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              name="productionUps"
                              list="production-ups-options"
                              value={form.productionUps}
                              onChange={handleChange}
                              className="form-control" placeholder=" "
                              required
                            />
                            <datalist id="production-ups-options">
                              {allowedProductionUps.map((u) => (
                                <option key={u} value={u} />
                              ))}
                            </datalist>
                          </div>

                          <div className="col-6 col-md-4 col-xl-3">
                            <label className="form-label"><FieldIcon name="Production Qty" />Production Qty</label>
                            <input type="text" inputMode="decimal" value={form.productionQty} readOnly className="form-control" placeholder=" " />
                            {isSheetFedSelected() && (
                              <div className="form-check mt-1">
                                <input
                                  type="checkbox"
                                  className="form-check-input"
                                  id="skipSheetFedDivide"
                                  checked={skipSheetFedDivide}
                                  onChange={(e) => setSkipSheetFedDivide(e.target.checked)}
                                />
                                <label className="form-check-label" htmlFor="skipSheetFedDivide" style={{ fontSize: 12, fontWeight: 600 }}>
                                  Don't divide by 2 (Sheet Fed)
                                </label>
                              </div>
                            )}
                          </div>

                          {Number(form.pages) > 0 && (
                            <div className="col-6 col-md-4 col-xl-3">
                              <label className="form-label"><FieldIcon name="Booklet Quantity" />Booklet Quantity</label>
                              <input type="text" inputMode="decimal" value={form.quantity2} readOnly className="form-control" placeholder=" " />
                            </div>
                          )}

                          <div className="col-6 col-md-4 col-xl-3">
                            <label className="form-label"><FieldIcon name="Wastage Qty" />Wastage Qty</label>
                            <input type="text" inputMode="decimal" value={form.wastageQty} readOnly className="form-control" placeholder=" " />
                          </div>

                          <div className="col-6 col-md-4 col-xl-3">
                            <label className="form-label"><FieldIcon name="Waste %" />Waste %</label>
                            <input type="text" value={wastePercent + "%"} readOnly className="form-control" placeholder=" " />
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="gl-inner">
                    <div className="gl-group">
                      <FiMessageSquare className="pd-ico" />
                      <span>Remarks</span>
                    </div>
                    <div className="row g-2 align-items-end">
                      <div className="col-md-9">
                        <textarea
                          name="remarks"
                          value={form.remarks}
                          onChange={handleChange}
                          className="form-control" placeholder=" "
                        />
                      </div>
                      <div className="col-md-3">
                        <button className="btn gl-btn" type="submit">
                          <FiSave className="pd-ico" /> Save
                        </button>
                      </div>
                    </div>
                  </div>

                </form>
            </div>
          </div>
        </div>
      )}

        {/* FILTERS */}
      <div className="card pd-section pd-filter mt-3">
        <div className="pd-section-head">
          <h5><FiFilter className="pd-ico" /> Filters</h5>
          <span className="pd-count">
            {serverTotal.toLocaleString("en-IN")} records
          </span>
        </div>

        <div className="pd-section-body">
          <div className="row g-2 align-items-end">

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="WO Number" />WO Number</label>
              <input
                type="text"
                name="workOrder"
                placeholder=" "
                value={filters.workOrder}
                onChange={handleFilterChange}
                className="form-control"
              />
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="From date" />From date</label>
              <input type="date" name="dateFrom" value={filters.dateFrom} onChange={handleFilterChange} className="form-control" placeholder=" " />
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="To date" />To date</label>
              <input type="date" name="dateTo" value={filters.dateTo} onChange={handleFilterChange} className="form-control" placeholder=" " />
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="Month" />Month</label>
              <input type="month" name="month" value={filters.month} onChange={handleFilterChange} className="form-control" placeholder=" " />
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="Product Type" />Product Type</label>
              <select name="productType" value={filters.productType} onChange={handleFilterChange} className="form-select">
                <option value="">All Product Types</option>
                {dropdownOptions.productTypes.map((type, i) => (
                  <option key={i} value={type}>{type}</option>
                ))}
              </select>
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="Customer" />Customer</label>
              <select name="customer" value={filters.customer} onChange={handleFilterChange} className="form-select">
                <option value="">All Customers</option>
                {dropdownOptions.customerNames.map((cust, i) => (
                  <option key={i} value={cust}>{cust}</option>
                ))}
              </select>
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="User Location" />User Location</label>
              <select
                value={locationFilter}
                onChange={(e) => {
                  setLocationFilter(e.target.value);
                  setFilters((prev) => ({ ...prev, machine: "" }));
                }}
                className="form-select"
              >
                <option value="">All Locations</option>
                {locationOptions.map((loc, i) => (
                  <option key={i} value={loc}>{loc}</option>
                ))}
              </select>
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="Shifts" />Shifts</label>
              <select name="shift" value={filters.shift} onChange={handleFilterChange} className="form-select">
                <option value="">All Shifts</option>
                <option value="Day">Day</option>
                <option value="Night">Night</option>
              </select>
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="Machines" />Machines</label>
              <select name="machine" value={filters.machine} onChange={handleFilterChange} className="form-select">
                <option value="">All Machines</option>
                {machineOptions.map((machine, i) => (
                  <option key={i} value={machine}>{machine}</option>
                ))}
              </select>
            </div>

            <div className="col-6 col-md-4 col-xl-2">
              <label className="form-label text-black"><FieldIcon name="Machine Status" />Machine Status</label>
              <select name="machineStatus" value={filters.machineStatus} onChange={handleFilterChange} className="form-select">
                <option value="">All Status</option>
                {machineStatuses.map((s) => (
                  <option key={s._id} value={s.statusName}>{s.statusName}</option>
                ))}
              </select>
            </div>

            {/* action buttons (2 x 2) */}
            <div className="col-12 col-xl-4">
              <div className="pd-filter-btns">
                <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                  <FiX className="pd-ico" /> Clear
                </button>
                <button className="btn btn-success" onClick={exportToExcel}>
                  <FiDownload className="pd-ico" /> Export Excel
                </button>
                <button type="button" className="btn btn-primary" onClick={exportActivityLastUsedPdf}>
                  <FiFileText className="pd-ico" /> Activity Last Used PDF
                </button>
                <button type="button" className="btn btn-success" onClick={exportActivityLastUsedExcel}>
                  <FiDownload className="pd-ico" /> Activity Last Used Excel
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* VIEW TOGGLE */}
      <div className="report-toggle-wrap">
        <div className="report-toggle">
          <button
            type="button"
            className={`btn ${recordsView === "summary" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setRecordsView("summary")}
          >
            <FiBarChart2 className="pd-ico" /> Summary Report
          </button>
          <button
            type="button"
            className={`btn ${recordsView === "details" ? "btn-primary" : "btn-secondary"} ms-2`}
            onClick={() => {
              if (recordsView === "details") return;
              listReqId.current++;      // ignore any Summary response that is still on its way
              setProductionList([]);    // drop the big Summary list from memory right away
              setServerTotal(0);
              setPage(1);
              setPageLoading(true);     // the fetch effect turns this off when page 1 arrives
              setRecordsView("details");
            }}
          >
            <FiList className="pd-ico" /> Detailed Records
          </button>
          <button
            type="button"
            className={`btn ${recordsView === "analysis" ? "btn-primary" : "btn-secondary"} ms-2`}
            onClick={() => setRecordsView("analysis")}
          >
            <FiTrendingUp className="pd-ico" /> Analysis Report
          </button>
        </div>
      </div>

      {recordsView === "summary" && (
        <div className="card mt-4 shadow-lg">
          <div className="card-header bg-primary text-white text-center">
            <strong><FiBarChart2 className="pd-ico" /> Production Summary Report</strong>
          </div>

          <div className="table-responsive" style={{ maxHeight: "500px", overflowX: "auto", overflowY: "auto" }}>
            <table className="table table-bordered mb-0 production-summary-table">
              <thead>
                <tr>
                  <th rowSpan="2">DEI Machine</th>
                  <th rowSpan="2">Machine</th>
                  <th colSpan="5">Date {getReportDateLabel()}</th>
                  <th colSpan={statusColumns.length + 2}>Machine Hours</th>
                </tr>
                <tr>
                  <th>Day Shift</th>
                  <th>Remarks</th>
                  <th>Night Shift</th>
                  <th>Remarks</th>
                  <th>Grand Total</th>
                  <th>Production Time</th>
                  {statusColumns.map((s) => (
                    <th key={s.key}>{s.label}</th>
                  ))}
                  <th>Total Timings</th>
                </tr>
              </thead>
              <tbody>
                {productionSummaryReport.length === 0 ? (
                  <tr className="report-empty-row">
                    <td colSpan={7 + statusColumns.length + 2}>No production found for selected filters</td>
                  </tr>
                ) : (
                  productionSummaryReport.map((group) =>
                    group.rows.map((row, rowIndex) => (
                      <tr key={`${group.activityName}-${row.machineName}`}>
                        {rowIndex === 0 && (
                          <td rowSpan={group.rows.length} className="report-group-cell">
                            {group.activityName}
                          </td>
                        )}
                        <td className="report-machine-cell">{row.machineName}</td>
                        <td className="report-number-cell">{formatReportNumber(row.dayQty, row.dayEntered)}</td>
                        <td
  className="report-remarks-cell"
  style={{
    cursor: "pointer",
    whiteSpace:
      expandedCell === `sumday-${group.activityName}-${row.machineName}` ? "normal" : "nowrap"
  }}
  title={row.dayRemarks}
  onClick={() =>
    setExpandedCell(
      expandedCell === `sumday-${group.activityName}-${row.machineName}`
        ? null
        : `sumday-${group.activityName}-${row.machineName}`
    )
  }
>
  {expandedCell === `sumday-${group.activityName}-${row.machineName}`
    ? row.dayRemarks
    : truncateText(row.dayRemarks)}
</td>
                        <td className="report-number-cell">{formatReportNumber(row.nightQty, row.nightEntered)}</td>
                        <td
  className="report-remarks-cell"
  style={{
    cursor: "pointer",
    whiteSpace:
      expandedCell === `sumnight-${group.activityName}-${row.machineName}` ? "normal" : "nowrap"
  }}
  title={row.nightRemarks}
  onClick={() =>
    setExpandedCell(
      expandedCell === `sumnight-${group.activityName}-${row.machineName}`
        ? null
        : `sumnight-${group.activityName}-${row.machineName}`
    )
  }
>
  {expandedCell === `sumnight-${group.activityName}-${row.machineName}`
    ? row.nightRemarks
    : truncateText(row.nightRemarks)}
</td>
                        <td className="report-number-cell">{formatReportNumber(row.grandTotal, row.dayEntered || row.nightEntered)}</td>
                        <td className="report-number-cell" style={{ textAlign: "center" }}>{formatHMS(row.prodMins)}</td>
                        {statusColumns.map((s) => (
                          <td key={s.key} className="report-number-cell" style={{ textAlign: "center" }}>
                            {formatHMS(row.statusMins[s.key] || 0)}
                          </td>
                        ))}
                        <td className="report-number-cell" style={{ textAlign: "center", fontWeight: 700 }}>{formatHMS(row.totalMins)}</td>
                      </tr>
                    ))
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {recordsView === "analysis" && (
        <div className="card mt-4 shadow-lg">
          <style>{`
          `}</style>
          <div className="card-header bg-primary text-white text-center">
            <strong><FiTrendingUp className="pd-ico" /> Analysis Report</strong>
          </div>

          <div className="table-responsive" style={{ maxHeight: "500px", overflow: "auto" }}>
            <table className="table table-bordered mb-0 text-center production-summary-table">
              <thead>
                <tr>
                  <th rowSpan="2">DEI Machine</th>
                  <th rowSpan="2">Machine</th>
                  <th></th>
                  <th colSpan="5">Date {getAnalysisRange().label}</th>
                  <th colSpan={statusColumns.length + 2}>Machine Hours</th>
                  <th></th>
                  <th></th>
                  <th></th>
                </tr>
                <tr>
                  <th className="pd-pink">Location</th>
                  <th>Day Shift Production</th>
                  <th>Night Shift Production</th>
                  <th>Grand Total Production</th>
                  <th className="pd-pink">Rated Capacity</th>
                  <th className="pd-pink">Capacity Utilization %</th>
                  <th>Production Time</th>
                  {statusColumns.map((s) => (
                    <th key={s.key}>{s.label}</th>
                  ))}
                  <th>Total Timings</th>
                  <th className="pd-pink">Time Utilization %</th>
                  <th className="pd-pink">Wastage</th>
                  <th className="pd-pink">Wastage %</th>
                </tr>
              </thead>
              <tbody>
                {analysisReport.length === 0 ? (
                  <tr className="report-empty-row">
                    <td colSpan={13 + statusColumns.length + 2}>No production found for selected filters</td>
                  </tr>
                ) : (
                  analysisReport.map((group) =>
                    group.rows.map((row, i) => (
                      <tr key={`${group.activityName}-${row.machineName}`}>
                        {i === 0 && (
                          <td rowSpan={group.rows.length} className="report-group-cell">{group.activityName}</td>
                        )}
                        <td className="report-machine-cell">{row.machineName}</td>
                        <td className="pd-pink">{row.location}</td>
                        <td>{row.dayQty.toLocaleString("en-IN")}</td>
                        <td>{row.nightQty.toLocaleString("en-IN")}</td>
                        <td>{row.total.toLocaleString("en-IN")}</td>
                        <td className="pd-pink">{row.capacity.toLocaleString("en-IN")}</td>
                        <td className="pd-pink">{row.capPct}</td>
                        <td>{formatHMS(row.prodMins)}</td>
                        {statusColumns.map((s) => (
                          <td key={s.key}>{formatHMS(row.statusMins[s.key] || 0)}</td>
                        ))}
                        <td>{formatHMS(row.totalMins)}</td>
                        <td className="pd-pink">{row.timePct}</td>
                        <td className="pd-pink">{row.waste.toLocaleString("en-IN")}</td>
                        <td className="pd-pink">{row.wastePct}</td>
                      </tr>
                    ))
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {recordsView === "details" && productionList.length > 0 && (
        <div className="card mt-4 shadow-lg">

          <div className="card-header bg-primary text-white text-center" >
            <strong><FiList className="pd-ico" /> Production Records</strong>
            <span className="pd-count ms-2">{serverTotal.toLocaleString("en-IN")} records</span>
          </div>

          <div className="table-responsive" ref={tableWrapRef} style={{ maxHeight: "62vh", overflowY: "auto" }}>
            <table className="table  table-striped table-bordered table-hover mb-0">
              <thead className="sticky-top">
                <tr>
                  <th>SL NO</th>
                  <th>WO No</th>
                  <th>Customer</th>
                  <th>Product Type</th>
                  <th>Job Description</th>
                  <th>Job Size</th>
                  <th>Planner UPS</th>
                  <th>Date</th>
                  <th>Shift</th>
                  <th>From Time</th>
                  <th>To Time</th>
                  <th>Activity</th>
                  <th>Machine</th>
                  <th>Material Code</th>
                  <th>Material Description</th>
                  <th>Material Group</th>
                  <th>Mill</th>
                  <th>GSM</th>
                  <th>Paper Size</th>
                  <th>Order Qty</th>
                  <th>Production Impression</th>
                  <th>Waste Impression</th>
                  <th>Production UPS</th>
                  <th>Pages</th>
                  <th>Production Qty</th>
                  <th>Booklet Quantity</th>
                  <th>Wastage</th>
                  <th>Waste %</th>
                  <th>Machine Status</th>
                  <th>User</th>
                  <th>Remarks</th>
                  <th>User Location</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {detailRows.length === 0 && (
                  <tr>
                    <td colSpan="33" className="pd-empty">No records match the selected filters</td>
                  </tr>
                )}
                {detailRows
                  .map((item, index) => (
                    <tr key={item._id}>
                      <td>{(safePage - 1) * pageSize + index + 1}</td>
                      <td>{item.workOrder}</td>
                      <td style={{
                        cursor: "pointer",
                        maxWidth: "250px",
                        whiteSpace: expandedCell === `customer-${item._id}` ? "normal" : "nowrap"
                      }}
                        onClick={() =>
                          setExpandedCell(
                            expandedCell === `customer-${item._id}` ? null : `customer-${item._id}`
                          )
                        }
                      >
                        {expandedCell === `customer-${item._id}`
                          ? item.customerName
                          : truncateText(item.customerName)}
                      </td>
                      <td>{item.productType || "-"}</td>

                      <td
                        style={{
                          cursor: "pointer",
                          maxWidth: "250px",
                          whiteSpace:
                            expandedCell === `jobdesc-${item._id}` ? "normal" : "nowrap"
                        }}
                        onClick={() =>
                          setExpandedCell(
                            expandedCell === `jobdesc-${item._id}` ? null : `jobdesc-${item._id}`
                          )
                        }
                      >
                        {expandedCell === `jobdesc-${item._id}`
                          ? item.jobDescription
                          : truncateText(item.jobDescription)}
                      </td>
                      <td>{item.jobSize}</td>
                      <td>
                        {Array.isArray(item.ups)
                          ? item.ups
                            .filter(v => v !== 0 && v !== null && v !== undefined && v !== "")
                            .join(", ")
                          : item.ups || ""}
                      </td>
                      <td>{new Date(item.productionDate).toLocaleDateString("en-IN")}</td>
                      <td>{item.shift}</td>
                      <td>{formatTime12Hour(item.productionFromTime)}</td>
                      <td>{formatTime12Hour(item.productionToTime)}</td>
                      <td>
                        {item.machiness
                          ?.map(pair => pair.activityId?.activityName)
                          .join(", ") || "-"}
                      </td>

                      <td
                        style={{
                          maxWidth: "180px",
                          cursor: "pointer",
                          whiteSpace: expandedCell === `machine-${item._id}` ? "normal" : "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis"
                        }}
                        onClick={() =>
                          setExpandedCell(
                            expandedCell === `machine-${item._id}` ? null : `machine-${item._id}`
                          )
                        }
                      >
                        {item.machiness
                          ?.map(pair => pair.machineId?.machineName)
                          .join(", ") || "-"}
                      </td>


                      <td>{item.materials?.[0]?.materialCode || "-"}</td>
                      <td
                        style={{
                          cursor: "pointer",
                          maxWidth: "220px",
                          whiteSpace:
                            expandedCell === `matdesc-${item._id}` ? "normal" : "nowrap"
                        }}
                        onClick={() =>
                          setExpandedCell(
                            expandedCell === `matdesc-${item._id}` ? null : `matdesc-${item._id}`
                          )
                        }
                      >
                        {expandedCell === `matdesc-${item._id}`
                          ? item.materials?.[0]?.materialDescription || "-"
                          : truncateText(item.materials?.[0]?.materialDescription)}
                      </td>
                      <td
                        style={{
                          cursor: "pointer",
                          maxWidth: "200px",
                          whiteSpace:
                            expandedCell === `matgroup-${item._id}` ? "normal" : "nowrap"
                        }}
                        onClick={() =>
                          setExpandedCell(
                            expandedCell === `matgroup-${item._id}` ? null : `matgroup-${item._id}`
                          )
                        }
                      >
                        {expandedCell === `matgroup-${item._id}`
                          ? item.materials?.[0]?.materialGroupDescription || "-"
                          : truncateText(item.materials?.[0]?.materialGroupDescription)}
                      </td>
                      <td>{item.materials?.[0]?.mill || "-"}</td>
                      <td>{item.materials?.[0]?.gsm || "-"}</td>
                      <td>{item.materials?.[0]?.paperSize || "-"}</td>
                      <td>{item.liveOrderQty ?? item.orderQty}</td>
                      <td>{item.productionImpression || "-"}</td>
                      <td>{item.wasteImpression || "-"}</td>
                      <td>{item.productionUps || "-"}</td>
                      <td>{item.pages || "-"}</td>
                      <td>{item.productionQty}</td>
                      <td>{item.quantity2 || "-"}</td>
                      <td>{item.wastageQty}</td>
                      <td>{item.wastePercent ? item.wastePercent + "%" : "0%"}</td>
                      <td>
                        <span
                          className="pd-status"
                          style={{
                            fontWeight: "bold",
                            color:
                              item.machineStatus?.toLowerCase() === "production"
                                ? "green"
                                : item.machineStatus?.toLowerCase() === "idle"
                                  ? "orange"
                                  : item.machineStatus?.toLowerCase() === "breakdown"
                                    ? "red"
                                    : "black"
                          }}
                        >
                          {item.machineStatus}
                        </span>
                      </td>

                      <td
                        style={{
                          cursor: "pointer",
                          maxWidth: "180px",
                          whiteSpace:
                            expandedCell === `user-${item._id}` ? "normal" : "nowrap"
                        }}
                        onClick={() =>
                          setExpandedCell(
                            expandedCell === `user-${item._id}` ? null : `user-${item._id}`
                          )
                        }
                      >
                        {expandedCell === `user-${item._id}` ? (
                          <>
                            {item.enteredBy}
                            <br />
                            <small className="text-muted">
                              {new Date(item.createdAt).toLocaleString()}
                            </small>
                          </>
                        ) : (
                          <>
                            {truncateText(item.enteredBy)}
                            <br />
                            <small className="text-muted">
                              {truncateText(new Date(item.createdAt).toLocaleString(), 15)}
                            </small>
                          </>
                        )}
                      </td>
                      <td
                        style={{
                          cursor: "pointer",
                          maxWidth: "220px",
                          whiteSpace:
                            expandedCell === `remarks-${item._id}` ? "normal" : "nowrap"
                        }}
                        onClick={() =>
                          setExpandedCell(
                            expandedCell === `remarks-${item._id}` ? null : `remarks-${item._id}`
                          )
                        }
                      >
                        {expandedCell === `remarks-${item._id}`
                          ? item.remarks
                          : truncateText(item.remarks)}
                      </td>
                      <td>{item.userLocations?.join(", ")}</td>
                      <td>
                        {isOwner(item) ? (
                          <div className="d-flex gap-2">
                            <button
                              className="btn btn-sm btn-warning"
                              onClick={() => handleEdit(item)}
                            >
                              <FiEdit2 className="pd-ico" /> Edit
                            </button>

                            <button
                              className="btn btn-sm btn-danger"
                              onClick={() => handleDelete(item._id)}
                            >
                              <FiTrash2 className="pd-ico" /> Delete
                            </button>
                          </div>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            pageSize={pageSize}
            total={serverTotal}
            onPage={goToPage}
            onPageSize={setPageSize}
          />
        </div>
      )}
    </div>
  );
}

export default ProductionRealDashboard;

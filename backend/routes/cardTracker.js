// Card Job Tracker (Planning)  ->  mounted at  /api/card-tracker
// Upload the File Track report (.xlsx). Rows are stored per dataset; the page does Production / Fulfilment /
// Dispatch pending, TAT and the dispatch matrix. NOTHING is built in: saved File Track columns, rules, priorities,
// TAT master and the customer->TAT mapping all live in MongoDB (card_tracker_config) and start empty;
// they are filled in Card Tracker Master.
const express = require("express");
const router = express.Router();
const multer = require("multer");
const XLSX = require("xlsx");
const fs = require("fs");
const os = require("os");
const path = require("path");
const mongoose = require("mongoose");
const { once } = require("node:events");

const protect = require("../middleware/authMiddleware");
const CardTrackerDataset = require("../models/CardTrackerDataset");
const CardTrackerJob = require("../models/CardTrackerJob");
const CardTrackerConfig = require("../models/CardTrackerConfig");

const httpError = (status, message, extra) => Object.assign(new Error(message), { status, extra });
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const userName = (u) => String(u?.name || u?.username || u?.email || "user");
const isAdmin = (u) => String(u?.role || "").toUpperCase() === "ADMIN";
const needAdmin = (req, res, next) =>
  isAdmin(req.user) ? next() : res.status(403).json({ error: "Admin access required" });
const oid = (id) => {
  if (!mongoose.isValidObjectId(id)) throw httpError(404, "Dataset not found");
  return new mongoose.Types.ObjectId(String(id));
};

const upload = multer({
  dest: path.join(os.tmpdir(), "card-tracker-uploads"),
  limits: { fileSize: (Number(process.env.MAX_UPLOAD_MB) || 200) * 1024 * 1024 },
});

/* =====================================================================
   CONFIGURATION (validated; stored in MongoDB; empty until the admin fills it in)
   ===================================================================== */
// Logical fields the tracker logic uses (their Excel headers + labels are configurable)
const FIELD_TYPES = { cust: "text", fa: "text", pa: "text", fn: "text", fq: "number", qc: "number", ful: "number", del: "text", pd: "date", pt: "time", courier: "number" };
const FIELD_LABELS = {
  cust: "Customer name", fa: "File Audit Sheet No", pa: "Perso Audit Sheet No", fn: "File name", fq: "File Qty",
  qc: "QC Completed Qty", ful: "Fulfilment Confirmed Qty", del: "Delivery Status", pd: "Process Date", pt: "Process Time", courier: "Courier Assigned Qty",
};
const REQUIRED = ["cust", "fq", "qc", "ful", "del", "pd"];

const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => String(v ?? "").trim();
const strs = (v) => [...new Set(arr(v).map(str).filter(Boolean))];
const pad = (n) => String(n).padStart(2, "0");

const checkRe = (p, where) => {
  try { new RegExp(p, "i"); } catch { throw httpError(400, `${where}: "${p}" is not a valid pattern`); }
};

// Default File Track column names (used when no custom headers are saved)
const DEFAULT_HEADERS = {
  cust: ["CM Customer Name", "SAP Customer Name", "Customer Name"],
  fa: ["File Audit Sheet No"],
  pa: ["Perso Audit Sheet No"],
  fn: ["File Name"],
  fq: ["File Qty"],
  qc: ["QC Completed Qty"],
  ful: ["Fulfilment Confirmed Qty"],
  del: ["Delivery Status"],
  pd: ["Process Date"],
  pt: ["Process Time"],
  courier: ["Courier Assigned Qty"],
};

function clean(raw) {
  if (!raw || typeof raw !== "object") throw httpError(400, "Invalid Card Tracker configuration");

  const fields = Object.keys(FIELD_TYPES).map((key) => {
    const f = arr(raw.fields).find((x) => str(x?.key) === key) || {};
    const headers = strs(f.headers);
    return { key, label: FIELD_LABELS[key], headers: headers.length ? headers : DEFAULT_HEADERS[key], type: FIELD_TYPES[key] };
  });

  const r = raw.rules || {};
  const rules = {
    threshold: Number(r.threshold) > 0 ? Number(r.threshold) : 0,
    dcStatuses: str(r.dcStatuses),
    top6: !!r.top6,
    dispatchedBy: r.dispatchedBy === "courier" ? "courier" : "status",
    dispatchedStatuses: str(r.dispatchedStatuses),
  };

  const o = raw.orderTypes || {};
  const orderTypes = {
    defaultLabel: str(o.defaultLabel),
    renewalLabel: str(o.renewalLabel),
    renewalPattern: str(o.renewalPattern),
  };
  if (orderTypes.renewalPattern) checkRe(orderTypes.renewalPattern, "Renewal pattern");

  const priorities = arr(raw.priorities).map((p) => [str(p?.[0]), str(p?.[1])]).filter((p) => p[0]);
  priorities.forEach((p) => checkRe(p[1], `Priority "${p[0]}"`));

  const tat = arr(raw.tat)
    .map((t) => {
      const m = str(t?.[4]).match(/^(\d{1,2}):(\d{2})$/);
      return [str(t?.[0]), str(t?.[1]), str(t?.[2]), Math.max(0, Math.round(Number(t?.[3]) || 0)), m ? `${pad(m[1])}:${m[2]}` : "17:30"];
    })
    .filter((t) => t[0]);

  const mp = new Map();
  arr(raw.map).forEach((m) => { const n = str(m?.[0]); if (n) mp.set(n, [n, str(m?.[1]), str(m?.[2])]); });

  return {
    fields, rules, orderTypes, priorities, tat, map: [...mp.values()],
    mapHidden: [...new Set(arr(raw.mapHidden).map(str).filter(Boolean))],
  };
}

async function getConfig() {
  const r = await CardTrackerConfig.findOne({ key: "default" }).lean();
  if (r?.value && Array.isArray(r.value.tat) && Array.isArray(r.value.fields)) {
    return { ...r.value, fields: clean({ fields: r.value.fields }).fields };
  }
  return clean({}); // nothing saved yet: empty settings
}

/* =====================================================================
   UPLOAD PARSING
   ===================================================================== */
const normHeader = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const DAY = 864e5;

function toIso(v) {
  if (v instanceof Date) return isNaN(v) ? "" : `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  if (typeof v === "number") return v > 20000 && v < 80000 ? new Date(Math.round((Math.floor(v) - 25569) * DAY)).toISOString().slice(0, 10) : "";
  const s = String(v ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
  return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : "";
}

function toSecs(v) {
  if (v == null || v === "") return 0;
  if (v instanceof Date) return isNaN(v) ? 0 : v.getUTCHours() * 3600 + v.getUTCMinutes() * 60 + v.getUTCSeconds();
  if (typeof v === "number") return Math.round((Math.abs(v) % 1) * 86400);
  const m = String(v).match(/(\d{1,2}):(\d{2}):?(\d{2})?/);
  return m ? +m[1] * 3600 + +m[2] * 60 + +(m[3] || 0) : 0;
}

const toNum = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

// the sheet whose header row has the configured File Qty column; with no mapping yet, the biggest sheet
function findSheet(wb, fields) {
  const want = new Set(fields.find((f) => f.key === "fq").headers.map(normHeader));
  let biggest = null;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws || !ws["!ref"]) continue;
    const rg = XLSX.utils.decode_range(ws["!ref"]);
    const size = (rg.e.r - rg.s.r + 1) * (rg.e.c - rg.s.c + 1);
    if (!biggest || size > biggest.size) biggest = { name, ws, size };
    if (!want.size) continue;
    for (let c = rg.s.c; c <= Math.min(rg.e.c, rg.s.c + 79); c++) {
      const cell = ws[XLSX.utils.encode_cell({ r: rg.s.r, c })];
      if (cell && want.has(normHeader(cell.v))) return { name, ws };
    }
  }
  return want.size ? null : biggest;
}

const sheetHeaders = (ws) => (XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", range: 0 })[0] || []).map(str).filter(Boolean);

// field key -> the actual sheet column names, in the configured order
function resolveHeaders(rowKeys, fields) {
  const have = new Map(rowKeys.map((k) => [normHeader(k), k]));
  const map = {};
  for (const f of fields) map[f.key] = f.headers.map((h) => have.get(normHeader(h))).filter((x) => x !== undefined);
  return map;
}

const pick = (row, cols) => {
  for (const c of cols) { const v = row[c]; if (v !== "" && v != null) return v; }
  return "";
};

function parseRow(row, map) {
  const g = (k) => pick(row, map[k] || []);
  const fq = toNum(g("fq"));
  if (fq <= 0) return null;
  const recv = toIso(g("pd"));
  const text = (k) => String(g(k) ?? "").replace(/\u00a0/g, " ").trim();
  return {
    recv,
    ts: recv ? Date.parse(recv) + toSecs(g("pt")) * 1000 : null,
    f: { cust: text("cust"), fa: text("fa"), pa: text("pa"), fn: text("fn"), fq, qc: toNum(g("qc")), ful: toNum(g("ful")), courier: toNum(g("courier")), del: text("del") },
  };
}

const dsOut = (d) => ({
  id: String(d._id), file_name: d.fileName, sheet_name: d.sheetName, row_count: d.rowCount, skipped_rows: d.skippedRows,
  min_date: d.minDate || null, max_date: d.maxDate || null,
  previous_dataset_id: d.previousDatasetId ? String(d.previousDatasetId) : null,
  previous_file_name: d.previousFileName || "",
  uploaded_by: d.uploadedBy, created_at: d.createdAt,
});

let datasetHistoryLinksReady = false;
let datasetHistoryLinksTask = null;

// Link datasets created before snapshot tracking was added, oldest to newest.
async function ensureDatasetHistoryLinks() {
  if (datasetHistoryLinksReady) return;
  if (!datasetHistoryLinksTask) {
    datasetHistoryLinksTask = (async () => {
      const hasUnlinked = await CardTrackerDataset.collection.findOne(
        { previousDatasetId: { $exists: false } },
        { projection: { _id: 1 } }
      );
      if (!hasUnlinked) return;

      const snapshots = await CardTrackerDataset.collection
        .find({}, { projection: { _id: 1, fileName: 1, previousDatasetId: 1 } })
        .sort({ _id: 1 })
        .toArray();
      const updates = [];
      for (let i = 0; i < snapshots.length; i++) {
        const current = snapshots[i];
        if (Object.prototype.hasOwnProperty.call(current, "previousDatasetId")) continue;
        const previous = snapshots[i - 1];
        updates.push({
          updateOne: {
            filter: { _id: current._id, previousDatasetId: { $exists: false } },
            update: { $set: { previousDatasetId: previous?._id || null, previousFileName: previous?.fileName || "" } },
          },
        });
      }
      if (updates.length) await CardTrackerDataset.collection.bulkWrite(updates, { ordered: false });
    })();
  }
  try {
    await datasetHistoryLinksTask;
    datasetHistoryLinksReady = true;
  } finally {
    datasetHistoryLinksTask = null;
  }
}

async function ingest({ file, originalName, user, cfg }) {
  const wb = XLSX.readFile(file, { cellDates: false });
  const hit = findSheet(wb, cfg.fields);
  const noMap = cfg.fields.filter((f) => REQUIRED.includes(f.key) && !f.headers.length);
  if (!hit || noMap.length) {
    const any = hit || (() => { const n = wb.SheetNames.find((x) => wb.Sheets[x]?.["!ref"]); return n ? { name: n, ws: wb.Sheets[n] } : null; })();
    throw httpError(400,
      noMap.length
        ? `Card Tracker column setup is incomplete for: ${noMap.map((f) => f.label).join(", ")}.`
        : `No sheet matches the saved File Qty column setup.`,
      { needsMapping: true, headers: any ? sheetHeaders(any.ws) : [] });
  }
  const rows = XLSX.utils.sheet_to_json(hit.ws, { defval: "", raw: true });
  if (!rows.length) throw httpError(400, "No rows found in the uploaded file");

  const map = resolveHeaders(Object.keys(rows[0]), cfg.fields);
  const missing = cfg.fields.filter((f) => REQUIRED.includes(f.key) && !map[f.key].length);
  if (missing.length) {
    throw httpError(400, `Required saved column(s) not found in the sheet: ${missing.map((f) => f.headers.join(" / ")).join(", ")}.`,
      { needsMapping: true, headers: Object.keys(rows[0]) });
  }

  await ensureDatasetHistoryLinks();
  const previous = await CardTrackerDataset.findOne().sort({ _id: -1 }).select("_id fileName").lean();
  const ds = await CardTrackerDataset.create({
    fileName: originalName,
    uploadedBy: userName(user),
    previousDatasetId: previous?._id || null,
    previousFileName: previous?.fileName || "",
  });
  try {
    const st = { total: 0, skipped: 0, min: null, max: null };
    let batch = [];
    const flush = async () => {
      if (!batch.length) return;
      await CardTrackerJob.insertMany(batch, { ordered: false });
      batch = [];
    };
    for (let i = 0; i < rows.length; i++) {
      const rec = parseRow(rows[i], map);
      if (!rec) { st.skipped++; continue; }
      st.total++;
      if (rec.recv && (!st.min || rec.recv < st.min)) st.min = rec.recv;
      if (rec.recv && (!st.max || rec.recv > st.max)) st.max = rec.recv;
      batch.push({ dataset: ds._id, rowNo: i, recv: rec.recv, ts: rec.ts, f: rec.f });
      if (batch.length >= 1000) await flush();
    }
    await flush();
    if (!st.total) throw httpError(400, "No usable rows found (File Qty must be greater than 0)");

    const done = await CardTrackerDataset.findByIdAndUpdate(
      ds._id,
      { rowCount: st.total, skippedRows: st.skipped, minDate: st.min || "", maxDate: st.max || "", sheetName: hit.name },
      { new: true }
    ).lean();
    return dsOut(done);
  } catch (err) {
    await CardTrackerJob.deleteMany({ dataset: ds._id }).catch(() => {});
    await CardTrackerDataset.deleteOne({ _id: ds._id }).catch(() => {});
    throw err;
  }
}

/* =====================================================================
   ROUTES
   ===================================================================== */
router.use(protect);

const listDatasets = async () => {
  await ensureDatasetHistoryLinks();
  return (await CardTrackerDataset.find().sort({ _id: -1 }).limit(50).lean()).map(dsOut);
};

// configuration + dataset list (the page calls this on open)
router.get("/config", ah(async (req, res) => {
  res.json({ configured: true, config: await getConfig(), datasets: await listDatasets() });
}));

// admin: save the Admin Master settings (validated) / go back to the seed values
router.put("/config", needAdmin, ah(async (req, res) => {
  const cfg = clean(req.body);
  await CardTrackerConfig.updateOne({ key: "default" }, { $set: { value: cfg } }, { upsert: true });
  res.json({ ok: true, config: cfg });
}));
router.delete("/config", needAdmin, ah(async (req, res) => {
  await CardTrackerConfig.deleteOne({ key: "default" });
  res.json({ ok: true });
}));

router.post("/datasets", upload.single("file"), ah(async (req, res) => {
  if (!req.file) throw httpError(400, "No file received");
  const ext = path.extname(req.file.originalname).toLowerCase();
  try {
    if (![".xlsx", ".xlsm", ".xls", ".csv"].includes(ext)) throw httpError(400, "Upload an .xlsx, .xls or .csv file");
    const dataset = await ingest({ file: req.file.path, originalName: req.file.originalname, user: req.user, cfg: await getConfig() });
    res.json({ dataset });
  } finally {
    fs.unlink(req.file.path, () => {});
  }
}));

router.delete("/datasets/:id", needAdmin, ah(async (req, res) => {
  await ensureDatasetHistoryLinks();
  const id = oid(req.params.id);
  const ds = await CardTrackerDataset.findByIdAndDelete(id);
  if (!ds) throw httpError(404, "Dataset not found");
  await CardTrackerDataset.updateMany(
    { previousDatasetId: ds._id },
    { $set: { previousDatasetId: ds.previousDatasetId || null, previousFileName: ds.previousFileName || "" } }
  );
  await CardTrackerJob.deleteMany({ dataset: id });
  res.json({ ok: true });
}));

// Stream rows in bounded batches so large datasets do not need to be copied into a second server-side array.
// All calculations (pending sets, TAT, matrix) remain in the page for the chosen "as on" time.
router.get("/datasets/:id", ah(async (req, res) => {
  const id = oid(req.params.id);
  const ds = await CardTrackerDataset.findById(id).lean();
  if (!ds) throw httpError(404, "Dataset not found");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const write = async (chunk) => {
    if (!res.write(chunk)) await once(res, "drain");
  };
  try {
    await write(`{"dataset":${JSON.stringify(dsOut(ds))},"rows":[`);
    const cursor = CardTrackerJob.find({ dataset: id })
      .sort({ rowNo: 1 })
      .select({ rowNo: 1, recv: 1, ts: 1, f: 1, _id: 0 })
      .lean()
      .cursor({ batchSize: 1000 });
    let batch = [];
    let first = true;
    const flush = async () => {
      if (!batch.length) return;
      await write(`${first ? "" : ","}${batch.map((row) => JSON.stringify(row)).join(",")}`);
      first = false;
      batch = [];
    };
    for await (const job of cursor) {
      const f = job.f || {};
      batch.push({
        i: job.rowNo,
        cust: str(f.cust), fa: str(f.fa), pa: str(f.pa), fn: str(f.fn),
        fq: Number(f.fq) || 0, qc: Number(f.qc) || 0, ful: Number(f.ful) || 0, courier: Number(f.courier) || 0, del: str(f.del),
        pd: job.recv ? Date.parse(job.recv) : null,
        ts: job.recv && job.ts != null ? Number(job.ts) : null,
      });
      if (batch.length >= 1000) await flush();
    }
    await flush();
    res.end("]}");
  } catch (err) {
    res.destroy(err);
  }
}));

// JSON errors for this router only
router.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "File too large" });
  if (err.name === "CastError" || err.name === "ValidationError") return res.status(400).json({ error: err.message });
  if (!err.status) console.error("card-tracker error:", err);
  res.status(err.status || 500).json({ error: err.status ? err.message : "Server error", ...(err.extra || {}) });
});

module.exports = router;
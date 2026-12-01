const ProductionLog = require("../models/ProductionLog");
const PlateShredding = require("../models/PlateShredding");

// WO number in the Plate Tracker Log is stored as text, so compare as text
const woQuery = (wo) => ({
  $expr: { $eq: [{ $toString: "$woNumber" }, String(wo).trim()] },
});

// plates available to shred from one tracker entry = fresh + wastage
const totalPlates = (l) =>
  (Number(l.producedQty) || 0) + (Number(l.wastageQty) || 0);

const doneMap = async (ids) => {
  const sums = await PlateShredding.aggregate([
    { $match: { plateRequestId: { $in: ids } } },
    { $group: { _id: "$plateRequestId", total: { $sum: "$qty" } } },
  ]);
  const m = {};
  sums.forEach((s) => (m[String(s._id)] = s.total));
  return m;
};

const mapLog = (l, done) => ({
  _id: l._id,
  wo: Number(l.woNumber) || 0,
  requestNo: `${l.woNumber}-${String(l._id).slice(-4).toUpperCase()}`,
  machine: Array.isArray(l.machine) ? l.machine.join(", ") : String(l.machine || ""),
  status: "Issued",
  isIssued: true,
  qty: totalPlates(l),
  shredded: done || 0,
  issuedAt: l.createdAt || l.date || null,
  // Reason = the Remark written in the Plate Tracker table
  reason: String(l.remark || l.reason || ""),
});

// GET /api/shredding/plates/pending   (optional ?wo=5316)
exports.getPendingPlates = async (req, res) => {
  try {
    const wo = String(req.query.wo || "").trim();
    const logs = await ProductionLog.find(wo ? woQuery(wo) : {})
      .sort({ createdAt: -1 })
      .limit(2000)
      .lean();

    const usable = logs.filter((l) => totalPlates(l) > 0);
    const done = await doneMap(usable.map((l) => l._id));

    const rows = usable
      .map((l) => mapLog(l, done[String(l._id)]))
      .filter((r) => r.qty - r.shredded > 0);

    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/shredding/plates/history   (optional ?wo=5316)
exports.getPlateHistory = async (req, res) => {
  try {
    const wo = String(req.query.wo || "").trim();
    const q = wo && !isNaN(Number(wo)) ? { efiWoNumber: Number(wo) } : {};
    const rows = await PlateShredding.find(q)
      .sort({ shreddingDate: -1 })
      .limit(300)
      .lean();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// (kept) GET /api/shredding/plates/wo/:wo
exports.getPlatesByWO = async (req, res) => {
  try {
    const logs = await ProductionLog.find(woQuery(req.params.wo))
      .sort({ createdAt: 1 })
      .lean();

    const usable = logs.filter((l) => totalPlates(l) > 0);
    const done = await doneMap(usable.map((l) => l._id));

    res.json(usable.map((l) => mapLog(l, done[String(l._id)])));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/shredding/plates
exports.savePlateShredding = async (req, res) => {
  try {
    const { plateRequestId, qty, reason, shreddingDate } = req.body;

    if (!plateRequestId || !shreddingDate) {
      return res.status(400).json({ message: "Plate entry and shredding date are required" });
    }

    const log = await ProductionLog.findById(plateRequestId).lean();
    if (!log) {
      return res.status(404).json({ message: "Plate tracker entry not found" });
    }

    const done = await doneMap([log._id]);
    const pending = totalPlates(log) - (done[String(log._id)] || 0);
    const q = Number(qty);

    if (!Number.isInteger(q) || q < 1 || q > pending) {
      return res.status(400).json({ message: `Enter 1 to ${pending} plates` });
    }

    const m = mapLog(log, 0);

    const saved = await PlateShredding.create({
      efiWoNumber: m.wo,
      plateRequestId: log._id,
      requestNo: m.requestNo,
      machine: m.machine,
      qty: q,
      reason: String(reason || m.reason || ""),
      shreddingDate: new Date(shreddingDate),
      planningUser: req.user.name,
    });

    res.status(201).json(saved);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// (kept) GET /api/shredding/plates/history/:wo
exports.getPlateHistoryByWO = async (req, res) => {
  try {
    const rows = await PlateShredding.find({ efiWoNumber: Number(req.params.wo) })
      .sort({ shreddingDate: -1 })
      .lean();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
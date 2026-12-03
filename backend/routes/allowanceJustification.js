const express = require("express");
const router = express.Router();
const AllowanceJustification = require("../models/AllowanceJustification");
const authMiddleware = require("../middleware/authMiddleware");

const allowanceLocationFilter = (user) => {
  if (String(user?.role || "").toLowerCase() === "admin") return {};

  const activeLocation = String(user?.loginLocation || "").trim();
  const locations = activeLocation
    ? [activeLocation]
    : (Array.isArray(user?.locations) ? user.locations : [])
        .map((location) => String(location || "").trim())
        .filter(Boolean);

  return { userLocations: { $in: locations } };
};

// list (filters: status, workOrder, checkType, dateFrom, dateTo)
router.get("/", authMiddleware, async (req, res) => {
  try {
    const q = req.query;
    const query = {};
    if (q.status) query.status = q.status;
    if (q.checkType) query.checkType = q.checkType;
    if (q.workOrder && Number.isFinite(Number(q.workOrder))) query.workOrder = Number(q.workOrder);
    if (q.dateFrom || q.dateTo) {
      query.productionDate = {};
      if (q.dateFrom) query.productionDate.$gte = new Date(`${q.dateFrom}T00:00:00.000Z`);
      if (q.dateTo) query.productionDate.$lte = new Date(`${q.dateTo}T23:59:59.999Z`);
    }
    if (String(req.user?.role || "").toLowerCase() === "admin") {
      if (q.userLocation) query.userLocations = q.userLocation;
    } else {
      Object.assign(query, allowanceLocationFilter(req.user));
    }
    const rows = await AllowanceJustification.find(query).sort({ updatedAt: -1 }).limit(2000).lean();
    res.json(rows);
  } catch (error) {
    console.error("Error fetching allowance records:", error);
    res.status(500).json({ message: "Error fetching allowance records" });
  }
});

// save / edit the justification of one row
router.put("/:id/justify", authMiddleware, async (req, res) => {
  try {
    const text = String(req.body.justification || "").trim();
    if (text.length < 5) {
      return res.status(400).json({ message: "Justification must be at least 5 characters" });
    }
    const updated = await AllowanceJustification.findOneAndUpdate(
      { _id: req.params.id, ...allowanceLocationFilter(req.user) },
      {
        justification: text,
        status: "JUSTIFIED",
        justifiedBy: req.user?.name || "",
        justifiedAt: new Date(),
      },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: "Record not found" });
    res.json(updated);
  } catch (error) {
    console.error("Error saving justification:", error);
    res.status(500).json({ message: "Error saving justification" });
  }
});

module.exports = router;

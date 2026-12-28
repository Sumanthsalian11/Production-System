const express = require("express");
const router = express.Router();
const AllowanceJustification = require("../models/AllowanceJustification");
const ProductionReal = require("../models/ProductionReal");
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
    const selectedLocation = String(q.location || q.userLocation || "").trim();
    const isAdmin = String(req.user?.role || "").trim().toLowerCase() === "admin";
    const query = {};
    if (q.status) query.status = q.status;
    if (q.checkType) query.checkType = q.checkType;
    if (q.workOrder) {
      query.$expr = { $eq: [{ $toString: "$workOrder" }, String(q.workOrder).trim()] };
    }
    if (q.dateFrom || q.dateTo) {
      query.productionDate = {};
      if (q.dateFrom) query.productionDate.$gte = new Date(`${q.dateFrom}T00:00:00.000Z`);
      if (q.dateTo) query.productionDate.$lte = new Date(`${q.dateTo}T23:59:59.999Z`);
    }
    if (!isAdmin) {
      Object.assign(query, allowanceLocationFilter(req.user));
    }

    let rows;
    if (selectedLocation) {
      rows = await AllowanceJustification.aggregate([
        { $match: query },
        {
          $lookup: {
            from: ProductionReal.collection.name,
            let: { productionEntryId: "$lastEntryId" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$_id", "$$productionEntryId"] },
                      {
                        $in: [
                          selectedLocation,
                          { $ifNull: ["$userLocations", []] },
                        ],
                      },
                    ],
                  },
                },
              },
              { $limit: 1 },
            ],
            as: "_matchingProduction",
          },
        },
        {
          $match: {
            $or: [
              { "_matchingProduction.0": { $exists: true } },
              {
                lastEntryId: null,
                userLocations: selectedLocation,
              },
            ],
          },
        },
        { $project: { _matchingProduction: 0 } },
        { $sort: { updatedAt: -1 } },
        { $limit: 2000 },
      ]);
    } else {
      rows = await AllowanceJustification.find(query)
        .sort({ updatedAt: -1 })
        .limit(2000)
        .lean();
    }

    // self-heal: drop rows whose production entries no longer exist
    if (rows.length) {
      const woList = [...new Set(rows.map((r) => r.workOrder))];
      const present = await ProductionReal.aggregate([
        { $match: { $expr: { $in: [{ $toString: "$workOrder" }, woList.map(String)] } } },
        { $unwind: "$machiness" },
        { $group: { _id: { w: "$workOrder", a: "$machiness.activityId" } } },
      ]);
      const alive = new Set(present.map((p) => `${p._id.w}_${String(p._id.a)}`));
      const orphans = rows.filter((r) => r.status !== "JUSTIFIED" && !alive.has(`${r.workOrder}_${String(r.activityId)}`));
      if (orphans.length) {
        await AllowanceJustification.deleteMany({ _id: { $in: orphans.map((o) => o._id) } });
        const gone = new Set(orphans.map((o) => String(o._id)));
        rows = rows.filter((r) => !gone.has(String(r._id)));
      }
    }

    // Older allowance rows predate productionUps; use their linked production entry for display.
    const rowsMissingUps = rows.filter((row) => row.productionUps == null && row.lastEntryId);
    if (rowsMissingUps.length) {
      const entries = await ProductionReal.find({
        _id: { $in: rowsMissingUps.map((row) => row.lastEntryId) },
      })
        .select("_id productionUps")
        .lean();
      const upsByEntryId = new Map(entries.map((entry) => [String(entry._id), entry.productionUps]));
      rows = rows.map((row) =>
        row.productionUps == null && upsByEntryId.has(String(row.lastEntryId))
          ? { ...row, productionUps: upsByEntryId.get(String(row.lastEntryId)) }
          : row
      );
    }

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

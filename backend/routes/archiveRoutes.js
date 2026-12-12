const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const IndentRequest = require("../models/Indentrequest");
const CustomerOrder = require("../models/CustomerOrder");
const WorkOrder = require("../models/WorkOrder");

router.use(authMiddleware, (req, res, next) => {
  if (String(req.user?.role || "").toUpperCase() !== "ADMIN") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
});

router.get("/", async (_req, res) => {
  try {
    const [indents, orders, workOrders] = await Promise.all([
      IndentRequest.find({ isArchived: true }).populate("location", "locationName").sort({ archivedAt: -1 }).lean(),
      CustomerOrder.find({ isArchived: true }).populate("location", "locationName").sort({ archivedAt: -1 }).lean(),
      WorkOrder.find({ isArchived: true })
        .populate({ path: "machines.machineId", select: "machineName" })
        .populate({ path: "machines.activityId", select: "activityName" })
        .populate({ path: "activity2", select: "activityName" })
        .sort({ archivedAt: -1 })
        .lean()
    ]);
    res.json({ indents, orders, workOrders });
  } catch (err) {
    res.status(500).json({ message: "Could not load archived records" });
  }
});

router.patch("/:type/:id/restore", async (req, res) => {
  try {
    const models = { indent: IndentRequest, order: CustomerOrder, planning: WorkOrder };
    const Model = models[req.params.type];
    if (!Model) return res.status(400).json({ message: "Invalid archive type" });
    const record = await Model.findOneAndUpdate(
      { _id: req.params.id, isArchived: true },
      { isArchived: false, archivedAt: null, archivedBy: "" },
      { new: true }
    );
    if (!record) return res.status(404).json({ message: "Archived record not found" });
    res.json({ message: "Record restored", record });
  } catch (err) {
    res.status(500).json({ message: "Could not restore record" });
  }
});

router.delete("/:type/:id", async (req, res) => {
  try {
    const models = { indent: IndentRequest, order: CustomerOrder, planning: WorkOrder };
    const Model = models[req.params.type];
    if (!Model) return res.status(400).json({ message: "Invalid archive type" });
    const record = await Model.findOneAndDelete({ _id: req.params.id, isArchived: true });
    if (!record) return res.status(404).json({ message: "Archived record not found" });
    res.json({ message: "Archived record permanently deleted" });
  } catch (err) {
    res.status(500).json({ message: "Could not delete archived record" });
  }
});

module.exports = router;

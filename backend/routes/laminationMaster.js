const express = require("express");
const router = express.Router();
const LaminationMaster = require("../models/LaminationMaster");
const authMiddleware = require("../middleware/authMiddleware");
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isAdmin = (req, res) => {
  if (String(req.user?.role || "").toUpperCase() === "ADMIN") return true;
  res.status(403).json({ message: "Admin access required" });
  return false;
};

router.get("/", authMiddleware, async (_req, res) => {
  try {
    res.json(await LaminationMaster.find().sort({ name: 1 }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  if (!isAdmin(req, res)) return;
  try {
    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ message: "Lamination is required" });
    const exists = await LaminationMaster.findOne({ name: new RegExp(`^${escapeRegex(name)}$`, "i") });
    if (exists) return res.status(400).json({ message: "Lamination already exists" });
    res.status(201).json(await LaminationMaster.create({ name }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  if (!isAdmin(req, res)) return;
  try {
    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ message: "Lamination is required" });
    const exists = await LaminationMaster.findOne({
      _id: { $ne: req.params.id },
      name: new RegExp(`^${escapeRegex(name)}$`, "i"),
    });
    if (exists) return res.status(400).json({ message: "Lamination already exists" });
    const updated = await LaminationMaster.findByIdAndUpdate(req.params.id, { name }, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ message: "Lamination not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  if (!isAdmin(req, res)) return;
  try {
    const deleted = await LaminationMaster.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Lamination not found" });
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

const express = require("express");
const router = express.Router();
const GradeMaster = require("../models/GradeMaster");
const authMiddleware = require("../middleware/authMiddleware");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isAdmin = (req, res) => {
  if (String(req.user?.role || "").toUpperCase() === "ADMIN") return true;
  res.status(403).json({ message: "Admin access required" });
  return false;
};

router.get("/", authMiddleware, async (_req, res) => {
  try {
    res.json(await GradeMaster.find().sort({ name: 1 }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  if (!isAdmin(req, res)) return;
  try {
    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ message: "Grade is required" });
    const exists = await GradeMaster.findOne({ name: new RegExp(`^${escapeRegex(name)}$`, "i") });
    if (exists) return res.status(400).json({ message: "Grade already exists" });
    res.status(201).json(await GradeMaster.create({ name }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  if (!isAdmin(req, res)) return;
  try {
    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ message: "Grade is required" });
    const exists = await GradeMaster.findOne({
      _id: { $ne: req.params.id },
      name: new RegExp(`^${escapeRegex(name)}$`, "i")
    });
    if (exists) return res.status(400).json({ message: "Grade already exists" });
    const updated = await GradeMaster.findByIdAndUpdate(req.params.id, { name }, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ message: "Grade not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  if (!isAdmin(req, res)) return;
  try {
    const deleted = await GradeMaster.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Grade not found" });
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

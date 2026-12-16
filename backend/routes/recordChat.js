const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const RecordChatMessage = require("../models/RecordChatMessage");

const cleanKey = (k) => String(k || "").trim().slice(0, 80);

// ---------- attachment upload (stored in uploads/recordchat) ----------
const uploadDir = path.join(__dirname, "..", "uploads", "recordchat");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_EXT = [
  ".jpg", ".jpeg", ".png", ".gif", ".webp",
  ".pdf", ".xls", ".xlsx", ".csv", ".doc", ".docx", ".ppt", ".pptx",
  ".txt", ".zip", ".ai", ".psd", ".cdr"
];

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, unique + path.extname(file.originalname).toLowerCase());
    }
  }),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) return cb(new Error("This file type is not allowed"));
    cb(null, true);
  }
});

// runs multer and turns its errors into a clean 400
const uploadOne = (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (!err) return next();
    const msg = err.code === "LIMIT_FILE_SIZE" ? "File is too large (max 15 MB)" : err.message || "Upload failed";
    res.status(400).json({ message: msg });
  });
};

// download / open an attachment (stored names are random, same as the other upload routes)
router.get("/file/:name", (req, res) => {
  const name = path.basename(String(req.params.name || ""));
  const full = path.join(uploadDir, name);
  if (!name || !fs.existsSync(full)) return res.status(404).json({ message: "File not found" });
  res.sendFile(full);
});

// messages of one record
router.get("/", authMiddleware, async (req, res) => {
  try {
    const key = cleanKey(req.query.key);
    if (!key) return res.status(400).json({ message: "key is required" });
    const rows = await RecordChatMessage.find({ key }).sort({ createdAt: 1 }).limit(500).lean();
    res.status(200).json(rows);
  } catch (err) {
    console.error("RECORD CHAT LIST ERROR:", err);
    res.status(500).json({ message: "Error loading chat" });
  }
});

// message count (and last message) for many records at once: feeds the Chat button badge
router.post("/counts", authMiddleware, async (req, res) => {
  try {
    const keys = [...new Set((req.body?.keys || []).map(cleanKey).filter(Boolean))].slice(0, 1000);
    if (!keys.length) return res.status(200).json({});
    const rows = await RecordChatMessage.aggregate([
      { $match: { key: { $in: keys } } },
      { $sort: { createdAt: 1 } },
      { $group: { _id: "$key", n: { $sum: 1 }, lastAt: { $last: "$createdAt" }, lastBy: { $last: "$by" } } }
    ]);
    const out = {};
    rows.forEach((r) => { out[r._id] = { n: r.n, lastAt: r.lastAt, lastBy: r.lastBy }; });
    res.status(200).json(out);
  } catch (err) {
    console.error("RECORD CHAT COUNTS ERROR:", err);
    res.status(500).json({ message: "Error loading chat counts" });
  }
});

// send a message (text, an attachment, or both)
router.post("/", authMiddleware, uploadOne, async (req, res) => {
  try {
    const key = cleanKey(req.body?.key);
    const text = String(req.body?.text || "").trim().slice(0, 2000);
    const file = req.file;
    if (!key || (!text && !file)) {
      if (file) fs.unlink(file.path, () => {});
      return res.status(400).json({ message: "Type a message or attach a file" });
    }
    const me = await User.findById(req.user.id).select("name role locations");
    if (!me) {
      if (file) fs.unlink(file.path, () => {});
      return res.status(404).json({ message: "User not found" });
    }
    const saved = await RecordChatMessage.create({
      key,
      text,
      by: me.name || "",
      byRole: String(me.role || req.user.role || ""),
      byLocation: Array.isArray(me.locations) ? me.locations.join(", ") : "",
      fileName: file ? file.originalname : "",
      filePath: file ? `/api/record-chat/file/${file.filename}` : "",
      fileSize: file ? file.size : 0
    });
    res.status(201).json(saved);
  } catch (err) {
    console.error("RECORD CHAT SEND ERROR:", err);
    res.status(500).json({ message: "Error sending message" });
  }
});

module.exports = router;
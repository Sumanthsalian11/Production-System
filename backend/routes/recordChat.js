const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const RecordChatMessage = require("../models/RecordChatMessage");
const RecordChatThread = require("../models/RecordChatThread");
const IndentRequest = require("../models/Indentrequest");
const CustomerOrder = require("../models/CustomerOrder");
const MailSettings = require("../models/MailSettings");
const sendMail = require("../utils/mailSender");
const mongoose = require("mongoose");
const crypto = require("crypto");

const cleanKey = (k) => String(k || "").trim().slice(0, 80);

async function resolveRecordOwner(key) {
  let indent = null;
  let order = null;
  if (key.startsWith("ORD_")) {
    const orderId = key.slice(4);
    if (mongoose.Types.ObjectId.isValid(orderId)) order = await CustomerOrder.findById(orderId).select("indentNo user userId customer").lean();
    if (order?.indentNo) indent = await IndentRequest.findOne({ indentNo: order.indentNo }).select("user userEmail userId").lean();
  } else {
    indent = await IndentRequest.findOne({ indentNo: key }).select("user userEmail userId").lean();
    if (!indent) order = await CustomerOrder.findOne({ indentNo: key }).select("user userId customer").lean();
  }
  let owner = null;
  if (indent?.userId) owner = await User.findById(indent.userId).select("name email").lean();
  if (!owner && indent?.userEmail) owner = await User.findOne({ email: String(indent.userEmail).toLowerCase() }).select("name email").lean();
  if (!owner && indent?.user) owner = await User.findOne({ name: indent.user }).select("name email").lean();
  if (!owner && order?.userId) owner = await User.findById(order.userId).select("name email").lean();
  if (!owner && order?.customer) owner = await User.findById(order.customer).select("name email").lean();
  if (!owner && order?.user) owner = await User.findOne({ name: order.user }).select("name email").lean();
  return owner;
}

async function ensureThread(key, claimUser = null) {
  let thread = await RecordChatThread.findOne({ key });
  const owner = thread
    ? { _id: thread.ownerId, name: thread.ownerName || "" }
    : await resolveRecordOwner(key);
  if (!owner?._id) return null;
  if (!thread) {
    try {
      thread = await RecordChatThread.create({ key, ownerId: owner._id, ownerName: owner.name || "" });
    } catch (err) {
      if (err.code !== 11000) throw err;
      thread = await RecordChatThread.findOne({ key });
    }
  }
  if (!thread) return null;
  if (thread.ownerName) await RecordChatMessage.updateMany({ key, by: thread.ownerName, byUserId: null }, { $set: { byUserId: thread.ownerId } });
  if (thread.counterpartId && thread.counterpartName) await RecordChatMessage.updateMany({ key, by: thread.counterpartName, byUserId: null }, { $set: { byUserId: thread.counterpartId } });

  // Earlier versions claimed the first user who opened a chat. Preserve that
  // restriction only when that user actually replied; otherwise restore sharing.
  if (thread.counterpartId) {
    const counterpartReplied = await RecordChatMessage.exists({ key, byUserId: thread.counterpartId });
    if (!counterpartReplied) {
      thread.counterpartId = null;
      thread.counterpartName = "";
      await thread.save();
    }
  }
  if (!thread.counterpartId) {
    const previousMessages = await RecordChatMessage.find({ key }).sort({ createdAt: 1 }).select("by byUserId").lean();
    for (const message of previousMessages) {
      if (String(message.byUserId || "") === String(owner._id) || (!message.byUserId && message.by === owner.name)) continue;
      const counterpart = message.byUserId
        ? await User.findById(message.byUserId).select("name").lean()
        : await User.findOne({ name: message.by }).select("name").lean();
      if (counterpart && String(counterpart._id) !== String(owner._id)) {
        thread.counterpartId = counterpart._id;
        thread.counterpartName = counterpart.name || message.by || "";
        await thread.save();
        break;
      }
    }
  }
  if (claimUser && String(claimUser._id) !== String(owner._id) && !thread.counterpartId) {
    thread = await RecordChatThread.findOneAndUpdate(
      { key, counterpartId: null },
      { $set: { counterpartId: claimUser._id, counterpartName: claimUser.name || "" } },
      { new: true }
    ) || await RecordChatThread.findOne({ key });
  }
  return thread;
}

const canViewThread = (thread, user) => !!thread && (
  String(thread.ownerId) === String(user?._id || "") ||
  (thread.counterpartId
    ? String(thread.counterpartId) === String(user?._id || "")
    : isOrderManagement(user))
);
const isOrderManagement = (user) => ["ADMIN", "ORDER MANAGEMENT", "PURCHASE ORDER"].includes(
  String(user?.role || "").trim().toUpperCase().replace(/[_-]+/g, " ")
);
const isThreadReviewer = (thread, user) => !!thread && (
  thread.counterpartId
    ? String(thread.counterpartId) === String(user?._id || "")
    : isOrderManagement(user)
);
const canSendThread = (thread, user) => !!thread && (
  String(thread.ownerId) === String(user?._id) || isThreadReviewer(thread, user)
);
const participantIds = (thread) => [thread.ownerId, thread.counterpartId].filter(Boolean);
const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uniqueEmails = (values) => [...new Set((values || []).map((x) => String(x || "").trim().toLowerCase()).filter(Boolean))];

router.get("/access", authMiddleware, async (req, res) => {
  try {
    const key = cleanKey(req.query.key);
    if (!key) return res.status(400).json({ message: "key is required" });
    const user = await User.findById(req.user._id || req.user.id).select("name role").lean();
    if (!user) return res.status(401).json({ message: "User not found" });
    const thread = await ensureThread(key);
    if (!thread) return res.status(404).json({ message: "Record owner not found" });
    res.status(200).json({ canView: canViewThread(thread, user), canSend: canSendThread(thread, user) });
  } catch (err) {
    console.error("RECORD CHAT ACCESS ERROR:", err);
    res.status(500).json({ message: "Could not load chat access" });
  }
});

async function emailChatMessage(thread, message, senderId) {
  const settings = await MailSettings.findOne({ key: "recordChat" }).lean();
  if (settings?.instantEnabled === false) return false;
  const recipientIds = participantIds(thread).filter((id) => String(id) !== String(senderId));
  const recipients = await User.find({ _id: { $in: recipientIds } }).select("email").lean();
  let to = uniqueEmails(recipients.map((u) => u.email));
  if (!to.length) to = uniqueEmails(settings?.toEmails);
  const cc = uniqueEmails(settings?.ccEmails).filter((email) => !to.includes(email));
  if (!to.length && cc.length) to = cc.splice(0);
  if (!to.length) return false;

  const messages = await RecordChatMessage.find({ key: message.key })
    .sort({ createdAt: 1 }).lean();
  const transcript = messages.map((row) => {
    const mine = String(row.byUserId) === String(senderId);
    const content = row.text
      ? `<div style="white-space:pre-wrap;word-break:break-word">${escapeHtml(row.text)}</div>`
      : `<div style="color:#52646d">${row.fileName ? `Attachment: ${escapeHtml(row.fileName)}` : "Attachment"}</div>`;
    const attachment = row.fileName && row.text
      ? `<div style="margin-top:7px;color:#637781;font-size:12px">Attachment: ${escapeHtml(row.fileName)}</div>`
      : "";
    const align = mine ? "right" : "left";
    const bubbleColor = mine ? "#d9fdd3" : "#ffffff";
    const authorColor = mine ? "#075e54" : "#128c7e";
    return `<tr><td align="${align}" style="padding:6px 0;text-align:${align}">
      <table role="presentation" width="82%" align="${align}" cellpadding="0" cellspacing="0" border="0" style="width:82%;border-collapse:separate;border-spacing:0">
        <tr><td bgcolor="${bubbleColor}" style="padding:11px 14px;background-color:${bubbleColor};border:1px solid #dfe7e9;border-radius:10px;color:#24343b;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.45">
          <div style="font-size:12px;font-weight:bold;color:${authorColor};margin-bottom:5px">${escapeHtml(row.by || "User")}${row.byLocation ? ` · ${escapeHtml(row.byLocation)}` : ""}</div>
          ${content}${attachment}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:7px"><tr><td align="right" style="font-size:10px;color:#718087">${escapeHtml(new Date(row.createdAt).toLocaleString("en-IN"))}</td></tr></table>
        </td></tr>
      </table>
    </td></tr>`;
  }).join("");
  const baseSubject = `Production Management System — Order Update for ${message.key}`;
  const previousIds = Array.isArray(thread.mailMessageIds) ? thread.mailMessageIds : [];
  const domain = String(process.env.EMAIL_USER || "localhost").split("@")[1] || "localhost";
  const currentMessageId = `<record-chat-${crypto.randomUUID()}@${domain}>`;
  const references = previousIds.length > 49
    ? [previousIds[0], ...previousIds.slice(-48)]
    : previousIds;
  await sendMail({
    to,
    cc,
    subject: previousIds.length ? `Re: ${baseSubject}` : baseSubject,
    messageId: currentMessageId,
    inReplyTo: previousIds.length ? previousIds[previousIds.length - 1] : undefined,
    references,
    html: `<!doctype html><html><body style="margin:0;padding:0;background-color:#eef2f3;font-family:Arial,Helvetica,sans-serif;color:#24343b">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eef2f3" style="background-color:#eef2f3"><tr><td align="center" style="padding:24px 10px">
        <table role="presentation" width="680" align="center" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:680px;border:1px solid #dce5e8;background-color:#ffffff;border-collapse:separate;border-spacing:0">
          <tr><td bgcolor="#075e54" style="padding:22px 26px;background-color:#075e54;color:#ffffff">
            <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#c4e6df">Production Management System — Order Update</div>
            <div style="margin-top:8px;font-size:23px;font-weight:bold;line-height:1.25">${escapeHtml(message.key)}</div>
            <div style="margin-top:5px;font-size:14px;color:#e0f2ee">New message from ${escapeHtml(message.by || "User")}</div>
          </td></tr>
          <tr><td bgcolor="#f2eee8" style="padding:18px 22px;background-color:#f2eee8">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${transcript}</table>
          </td></tr>
          <tr><td bgcolor="#f8fafb" style="padding:14px 22px;border-top:1px solid #e6ecee;background-color:#f8fafb;color:#6c7c83;font-size:11px;line-height:1.5">
            Full conversation for record ${escapeHtml(message.key)}<br>Production Management System
          </td></tr>
        </table>
      </td></tr></table>
    </body></html>`,
  });
  const storedIds = [...previousIds, currentMessageId];
  thread.mailSubject = baseSubject;
  thread.mailMessageIds = storedIds.length > 50
    ? [storedIds[0], ...storedIds.slice(-49)]
    : storedIds;
  await thread.save();
  return true;
}

// ---------- attachment upload (stored in uploads/recordchat) ----------
const uploadDir = path.join(__dirname, "..", "uploads", "recordchat");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_EXT = [
  ".jpg", ".jpeg", ".png", ".gif", ".webp",
  ".pdf", ".xls", ".xlsx", ".csv", ".doc", ".docx", ".ppt", ".pptx", ".msg",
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
router.get("/file/:name", authMiddleware, async (req, res) => {
  const name = path.basename(String(req.params.name || ""));
  const full = path.join(uploadDir, name);
  if (!name || !fs.existsSync(full)) return res.status(404).json({ message: "File not found" });
  try {
    const user = await User.findById(req.user._id || req.user.id).select("name role").lean();
    const message = await RecordChatMessage.findOne({ filePath: `/api/record-chat/file/${name}` }).select("key").lean();
    const thread = user && message ? await ensureThread(message.key) : null;
    if (!canViewThread(thread, user)) return res.status(404).json({ message: "Chat not found" });
    res.sendFile(full);
  } catch (err) {
    console.error("RECORD CHAT FILE ERROR:", err);
    res.status(500).json({ message: "Error loading attachment" });
  }
});

// messages of one record
router.get("/", authMiddleware, async (req, res) => {
  try {
    const key = cleanKey(req.query.key);
    if (!key) return res.status(400).json({ message: "key is required" });
    const user = await User.findById(req.user._id || req.user.id).select("name role").lean();
    if (!user) return res.status(401).json({ message: "User not found" });
    const thread = await ensureThread(key);
    if (!thread) return res.status(404).json({ message: "Record owner not found" });
    if (!canViewThread(thread, user)) return res.status(404).json({ message: "Chat not found" });
    const readAt = new Date();
    await RecordChatMessage.updateMany(
      { key, byUserId: { $ne: user._id }, readAt: null },
      { $set: { deliveredAt: readAt, readAt } }
    );
    const rows = await RecordChatMessage.find({ key }).sort({ createdAt: -1 }).limit(500).lean();
    rows.reverse();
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
    const me = await User.findById(req.user._id || req.user.id).select("name role").lean();
    if (!me) return res.status(401).json({ message: "User not found" });
    const readAt = req.body?.readAt && typeof req.body.readAt === "object" ? req.body.readAt : {};
    const threadRows = await RecordChatThread.find({ key: { $in: keys } });
    const threadsByKey = new Map(threadRows.map((thread) => [thread.key, thread]));
    await Promise.all(threadRows.map(async (thread) => {
      const migrated = await ensureThread(thread.key);
      if (migrated) threadsByKey.set(thread.key, migrated);
    }));
    const legacyKeys = await RecordChatMessage.distinct("key", { key: { $in: keys } });
    await Promise.all(legacyKeys.filter((key) => !threadsByKey.has(key)).map(async (key) => {
      const thread = await ensureThread(key);
      if (thread) threadsByKey.set(key, thread);
    }));
    const allowed = keys.flatMap((key) => {
      const thread = threadsByKey.get(key);
      if (!canViewThread(thread, me)) return [];
      return [{ key, ids: null, match: { key } }];
    });
    if (!allowed.length) return res.status(200).json({});
    const deliveredAt = new Date();
    await RecordChatMessage.updateMany(
      {
        $or: allowed.map(({ key, ids }) => ids
          ? { key, byUserId: { $in: ids, $ne: me._id } }
          : { key, byUserId: { $ne: me._id } }),
        deliveredAt: null
      },
      { $set: { deliveredAt } }
    );
    const rows = await RecordChatMessage.aggregate([
      { $match: { $or: allowed.map((x) => x.match) } },
      { $sort: { createdAt: 1 } },
      { $group: { _id: "$key", n: { $sum: 1 }, lastAt: { $last: "$createdAt" }, lastBy: { $last: "$by" }, lastById: { $last: "$byUserId" }, lastSourceModule: { $last: "$sourceModule" } } }
    ]);
    const out = {};
    rows.forEach((r) => {
      const canNotify = canSendThread(threadsByKey.get(r._id), me);
      out[r._id] = { n: r.n, unread: 0, canNotify, lastAt: r.lastAt, lastBy: r.lastBy, lastById: r.lastById, lastSourceModule: r.lastSourceModule };
    });
    const unreadMatch = allowed.map(({ key, ids }) => {
      const at = new Date(readAt[key] || 0);
      return {
        key,
        byUserId: ids ? { $in: ids, $ne: me._id } : { $ne: me._id },
        createdAt: { $gt: Number.isNaN(at.getTime()) ? new Date(0) : at }
      };
    });
    const unreadRows = await RecordChatMessage.aggregate([
      { $match: { $or: unreadMatch } },
      { $group: { _id: "$key", unread: { $sum: 1 } } }
    ]);
    unreadRows.forEach((r) => {
      if (out[r._id]?.canNotify) out[r._id].unread = r.unread;
    });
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
    const sourceModule = ({ "new-indent": "New Indent", "customer-dashboard": "Order Management" })[String(req.body?.sourceModule || "")] || "";
    const requestInfo = req.body?.requestInfo === true || String(req.body?.requestInfo || "") === "true";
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
    let thread = await ensureThread(key);
    if (!thread) {
      if (file) fs.unlink(file.path, () => {});
      return res.status(404).json({ message: "Chat not found" });
    }
    if (!canSendThread(thread, me)) {
      if (file) fs.unlink(file.path, () => {});
      return res.status(403).json({ message: "Only Order Management and the indent owner can send messages" });
    }
    if (String(thread.ownerId) !== String(me._id)) thread = await ensureThread(key, me);

    let infoRequestTargets = [];
    if (requestInfo) {
      if (!isThreadReviewer(thread, me)) {
        if (file) fs.unlink(file.path, () => {});
        return res.status(403).json({ message: "Only Order Management can request more information" });
      }
      if (key.startsWith("ORD_")) {
        if (file) fs.unlink(file.path, () => {});
        return res.status(400).json({ message: "More information requests must be linked to an indent" });
      }
      const indent = await IndentRequest.findOne({ indentNo: key });
      if (!indent) {
        if (file) fs.unlink(file.path, () => {});
        return res.status(404).json({ message: "Indent not found" });
      }
      if (!["PENDING_PO", "SAMPLE_REQUESTED"].includes(indent.status)) {
        if (file) fs.unlink(file.path, () => {});
        return res.status(400).json({ message: "Indent already processed" });
      }
      infoRequestTargets = [indent];
    } else if (!key.startsWith("ORD_") && isThreadReviewer(thread, me)) {
      // Every Order Management message in an indent's record chat asks the
      // indenter to respond before processing can continue.
      const indent = await IndentRequest.findOne({ indentNo: key });
      if (indent && ["PENDING_PO", "SAMPLE_REQUESTED"].includes(indent.status)) {
        infoRequestTargets = [indent];
      }
    }
    if (infoRequestTargets.length && infoRequestTargets[0].groupId) {
      const indent = infoRequestTargets[0];
      const siblings = await IndentRequest.find({
        isArchived: { $ne: true },
        groupId: indent.groupId,
        _id: { $ne: indent._id },
        status: { $in: ["PENDING_PO", "SAMPLE_REQUESTED"] }
      });
      infoRequestTargets.push(...siblings);
    }

    const saved = await RecordChatMessage.create({
      key,
      text,
      by: me.name || "",
      byUserId: me._id,
      byRole: String(me.role || req.user.role || ""),
      sourceModule,
      byLocation: Array.isArray(me.locations) ? me.locations.join(", ") : "",
      fileName: file ? file.originalname : "",
      filePath: file ? `/api/record-chat/file/${file.filename}` : "",
      fileSize: file ? file.size : 0
    });

    if (infoRequestTargets.length) {
      for (const target of infoRequestTargets) {
        target.infoState = "WAITING_INDENTER";
        await target.save();
      }
    }

    // A reply in an indent's record chat satisfies a pending info request.
    // Keep the legacy infoThread untouched so existing conversation data remains intact.
    if (text && !key.startsWith("ORD_")) {
      const indent = await IndentRequest.findOne({ indentNo: key }).select("user groupId status infoState");
      if (indent && indent.infoState === "WAITING_INDENTER" && String(indent.user || "") === String(me.name || "")) {
        const replyTargets = [indent];
        if (indent.groupId) {
          const siblings = await IndentRequest.find({
            isArchived: { $ne: true },
            groupId: indent.groupId,
            _id: { $ne: indent._id },
            status: { $in: ["PENDING_PO", "SAMPLE_REQUESTED"] },
            infoState: "WAITING_INDENTER"
          });
          replyTargets.push(...siblings);
        }
        for (const target of replyTargets) {
          target.infoState = "REPLIED";
          await target.save();
        }
      }
    }

    let mailSent = false;
    try {
      mailSent = await emailChatMessage(thread, saved, me._id);
    } catch (mailErr) {
      console.error("RECORD CHAT MESSAGE MAIL ERROR:", mailErr);
    }
    res.status(201).json({ ...saved.toObject(), mailSent });
  } catch (err) {
    console.error("RECORD CHAT SEND ERROR:", err);
    res.status(500).json({ message: "Error sending message" });
  }
});

module.exports = router;

const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const Item = require("../models/Item");
const IndentRequest = require("../models/Indentrequest");
const SapCodeRequest = require("../models/SapCodeRequest");
const MailSettings = require("../models/MailSettings");
const sendMail = require("../utils/mailSender");

const norm = (s) => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uniqueEmails = (values) => [...new Set((values || []).map((email) => String(email || "").trim().toLowerCase()).filter(Boolean))];

// =============================================
// RAISE A REQUEST (from Order Management when the order type's series code is missing)
// =============================================
router.post("/", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    const orderType = ["Inhouse", "Out Source"].includes(req.body.orderType) ? req.body.orderType : "Out Source";
    const series = orderType === "Inhouse" ? "28" : "30";
    const indent = await IndentRequest.findById(req.body.indentId).populate("location");
    if (!indent) return res.status(404).json({ message: "Indent not found" });

    let group = [indent];
    if (indent.groupId) {
      const sibs = await IndentRequest.find({
        groupId: indent.groupId,
        _id: { $ne: indent._id }
      }).populate("location");
      group = [indent, ...sibs];
    }
    const ids = group.map((d) => d._id);

    // one open request per indent group
    const open = await SapCodeRequest.findOne({ indentIds: { $in: ids }, orderType, status: "PENDING" });
    if (open) return res.status(200).json(open);

    const it = indent.items && indent.items[0] ? indent.items[0].toObject() : {};

    // A matching series code may already exist.
    const seriesItems = await Item.find({ itemCode: { $regex: "^" + series } })
      .select("itemCode customerName description")
      .lean();
    if (seriesItems.some((m) => norm(m.customerName) === norm(it.customerName) && norm(m.description) === norm(it.description))) {
      return res.status(400).json({ message: `A ${series} series code already exists for this customer and description. Refresh the list.` });
    }

    const { customerCopy, ...itemSnap } = it;

    const mailSettings = await MailSettings.findOne({ key: "sapCodeRequest" }).lean();
    const toEmails = uniqueEmails(mailSettings?.toEmails);
    const ccEmails = uniqueEmails(mailSettings?.ccEmails).filter((email) => !toEmails.includes(email));
    if (!toEmails.length) {
      return res.status(400).json({ message: "Configure SAP Code Request TO recipients in Admin > Mail Settings before sending a request." });
    }

    const doc = await SapCodeRequest.create({
      indentIds: ids,
      indentNos: group.map((d) => d.indentNo),
      groupId: indent.groupId || "",
      indentType: indent.indentType || "production",
      customerName: it.customerName || "",
      description: it.description || "",
      materialType: it.materialType || "",
      jobSize: it.jobSize || "",
      currentCode: it.productCode || "",
      quantity: group.reduce((s, d) => s + (Number(d.items?.[0]?.quantity) || 0), 0),
      locations: group.map((d) => ({
        name: d.location?.locationName || "",
        quantity: Number(d.items?.[0]?.quantity) || 0,
        deliveryDate: d.items?.[0]?.deliveryDate || null
      })),
      item: itemSnap,
      orderType,
      requestedBy: user ? user.name : "",
      status: "PENDING"
    });

    let mailSent = false;
    try {
      const locationRows = (doc.locations || []).map((loc) =>
        `<tr><td style="padding:7px 10px;border:1px solid #dfe5ea">${esc(loc.name || "-")}</td><td style="padding:7px 10px;border:1px solid #dfe5ea;text-align:right">${esc(loc.quantity || 0)}</td></tr>`
      ).join("");
      await sendMail({
        to: toEmails,
        cc: ccEmails,
        subject: `SAP Product Code Request - ${doc.indentNos.join(", ")}`,
        html: `<div style="font-family:Arial,Helvetica,sans-serif;color:#24343b;max-width:720px;margin:0 auto">
          <h2 style="color:#173b57;margin-bottom:6px">New SAP Product Code Request</h2>
          <p style="margin-top:0;color:#667681">New ${esc(doc.orderType)} product code request submitted by <strong>${esc(doc.requestedBy || "User")}</strong>.</p>
          <table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:13px">
            <tr><th align="left" style="padding:7px 10px;border:1px solid #dfe5ea;background:#f5f7f9">Indent No</th><td style="padding:7px 10px;border:1px solid #dfe5ea">${esc(doc.indentNos.join(", "))}</td></tr>
            <tr><th align="left" style="padding:7px 10px;border:1px solid #dfe5ea;background:#f5f7f9">Order Type</th><td style="padding:7px 10px;border:1px solid #dfe5ea">${esc(doc.orderType)}</td></tr>
            <tr><th align="left" style="padding:7px 10px;border:1px solid #dfe5ea;background:#f5f7f9">Required Series</th><td style="padding:7px 10px;border:1px solid #dfe5ea">${series}</td></tr>
            <tr><th align="left" style="padding:7px 10px;border:1px solid #dfe5ea;background:#f5f7f9">Customer</th><td style="padding:7px 10px;border:1px solid #dfe5ea">${esc(doc.customerName)}</td></tr>
            <tr><th align="left" style="padding:7px 10px;border:1px solid #dfe5ea;background:#f5f7f9">Description</th><td style="padding:7px 10px;border:1px solid #dfe5ea">${esc(doc.description)}</td></tr>
            <tr><th align="left" style="padding:7px 10px;border:1px solid #dfe5ea;background:#f5f7f9">Current Code</th><td style="padding:7px 10px;border:1px solid #dfe5ea">${esc(doc.currentCode || "-")}</td></tr>
            <tr><th align="left" style="padding:7px 10px;border:1px solid #dfe5ea;background:#f5f7f9">Requested By</th><td style="padding:7px 10px;border:1px solid #dfe5ea">${esc(doc.requestedBy || "-")}</td></tr>
            <tr><th align="left" style="padding:7px 10px;border:1px solid #dfe5ea;background:#f5f7f9">Quantity by Location</th><td style="padding:7px 10px;border:1px solid #dfe5ea;padding:0"><table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${locationRows}</table></td></tr>
          </table>
        </div>`
      });
      mailSent = true;
    } catch (mailErr) {
      console.error("SAP CODE REQUEST MAIL ERROR:", mailErr);
    }
    res.status(201).json({ ...doc.toObject(), mailSent });
  } catch (err) {
    console.error("SAP REQUEST CREATE ERROR:", err);
    res.status(500).json({ message: "Error sending request" });
  }
});

// =============================================
// LIST (SAP team page): paged + filtered on the server, never loads everything
// =============================================
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

router.get("/", authMiddleware, async (req, res) => {
  try {
    const f = {};
    if (["PENDING", "ASSIGNED"].includes(req.query.status)) f.status = req.query.status;

    const s = String(req.query.search || "").trim().slice(0, 60);
    if (s) {
      const pre = "^" + escapeRegex(s);
      const any = escapeRegex(s);
      f.$or = [
        { indentNos: { $regex: pre, $options: "i" } },
        { currentCode: { $regex: pre } },
        { productCode: { $regex: pre } },
        { customerName: { $regex: any, $options: "i" } },
        { description: { $regex: any, $options: "i" } }
      ];
    }

    // old callers (no "page"): plain array as before
    if (!req.query.page) {
      const rows = await SapCodeRequest.find(f).sort({ createdAt: -1 }).limit(1000).lean();
      return res.status(200).json(rows);
    }

    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 25, 1), 100);

    const [data, total, pending, assigned] = await Promise.all([
      SapCodeRequest.find(f)
        .select("-item") // the big form copy is loaded only when a row is opened
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SapCodeRequest.countDocuments(f),
      SapCodeRequest.countDocuments({ status: "PENDING" }),
      SapCodeRequest.countDocuments({ status: "ASSIGNED" })
    ]);

    res.status(200).json({ data, total, page, limit, counts: { PENDING: pending, ASSIGNED: assigned } });
  } catch (err) {
    console.error("SAP REQUEST LIST ERROR:", err);
    res.status(500).json({ message: "Error fetching requests" });
  }
});

// =============================================
// LATEST REQUEST OF AN INDENT (Order Management)
// =============================================
router.get("/by-indent/:indentId", authMiddleware, async (req, res) => {
  try {
    const filter = { indentIds: req.params.indentId };
    if (["Inhouse", "Out Source"].includes(req.query.orderType)) filter.orderType = req.query.orderType;
    const row = await SapCodeRequest.findOne(filter).sort({ createdAt: -1 }).lean();
    res.status(200).json(row || {});
  } catch (err) {
    res.status(200).json({});
  }
});

// =============================================
// ONE REQUEST WITH THE FULL FORM (View button)
// =============================================
router.get("/:id", authMiddleware, async (req, res) => {
  try {
    const row = await SapCodeRequest.findById(req.params.id).lean();
    if (!row) return res.status(404).json({ message: "Request not found" });
    res.status(200).json(row);
  } catch (err) {
    res.status(500).json({ message: "Error fetching request" });
  }
});

// =============================================
// SAP TEAM ENTERS THE 30 SERIES PRODUCT CODE
// =============================================
router.put("/:id/assign", authMiddleware, async (req, res) => {
  try {
    const code = String(req.body.productCode || "").trim();
    const r = await SapCodeRequest.findById(req.params.id);
    if (!r) return res.status(404).json({ message: "Request not found" });
    if (r.status !== "PENDING") return res.status(400).json({ message: "Code already added for this request" });
    const series = r.orderType === "Inhouse" ? "28" : "30";
    if (!new RegExp("^" + series + "\\d+$").test(code)) {
      return res.status(400).json({ message: `Product code must be numbers only and start with ${series}` });
    }

    const user = await User.findById(req.user.id);

    // the code must be new, or already belong to this same customer / description
    const exists = await Item.findOne({ itemCode: code }).select("customerName description").lean();
    if (exists) {
      if (norm(exists.customerName) !== norm(r.customerName) || norm(exists.description) !== norm(r.description)) {
        return res.status(400).json({ message: "This product code already belongs to another product" });
      }
    } else {
      const b = r.item || {};
      const sourceArtwork = Array.isArray(b.artworkVersions) ? b.artworkVersions : [];
      const artworkVersions = sourceArtwork
        .filter((v) => !v.status || v.status === "Approved")
        .map((v) => ({
          version: Number(v.version) || 1,
          fileName: v.fileName || "",
          filePath: v.filePath || "",
          note: v.note || "",
          uploadedBy: v.uploadedBy || "",
          uploadedAt: v.uploadedAt || new Date()
        }))
        .filter((v) => v.filePath);
      if (!artworkVersions.length && b.artwork?.filePath) {
        artworkVersions.push({
          version: 1,
          fileName: b.artwork.fileName || "",
          filePath: b.artwork.filePath,
          note: "Carried over from indent artwork",
          uploadedBy: r.requestedBy || "",
          uploadedAt: new Date()
        });
      }
      await Item.create({
        itemCode: code,
        customerName: r.customerName,
        description: r.description,
        materialType: r.materialType,
        colorFront: b.colorFront,
        colorBack: b.colorBack,
        wasteQty: Number(b.wasteQty) || 0,
        jobSize: b.jobSize,
        inkDetails: b.inkDetails,
        paperGroup: b.paperGroup || "",
        paperSize: b.paperSize || "",
        gsm: b.gsm || "",
        lamination: b.lamination || "",
        finish: b.finish || "",
        specification: b.specification || "",
        artworkVersions
      });
    }

    r.productCode = code;
    r.status = "ASSIGNED";
    r.assignedBy = user ? user.name : "";
    r.assignedAt = new Date();
    await r.save();
    res.status(200).json(r);
  } catch (err) {
    console.error("SAP REQUEST ASSIGN ERROR:", err);
    res.status(500).json({ message: "Error saving product code" });
  }
});

module.exports = router;

const express = require("express");
const router = express.Router();
const CustomerOrder = require("../models/CustomerOrder");
const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const Item = require("../models/Item");
const IndentRequest = require("../models/Indentrequest");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const artworkUploadDir = path.join(__dirname, "..", "uploads", "artwork");
if (!fs.existsSync(artworkUploadDir)) fs.mkdirSync(artworkUploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname);
  }
});

const upload = multer({ storage });
const artworkUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, artworkUploadDir),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`)
  }),
  limits: { fileSize: 50 * 1024 * 1024 }
});

const ORDER_INDENT_FIELDS = [
  "productCode", "materialType", "grade", "description", "customerName", "colorFront",
  "colorBack", "wasteQty", "jobSize", "inkDetails", "lamination", "finish",
  "jobNo", "sampleType", "paperGroup", "paperSize", "millName", "gsm",
  "specification", "itemPdfPath"
];

async function syncOrderCopies(order) {
  if (order.indentNo) {
    const first = await IndentRequest.findOne({ indentNo: order.indentNo }).select("groupId").lean();
    const indents = first?.groupId
      ? await IndentRequest.find({ groupId: first.groupId })
      : await IndentRequest.find({ indentNo: order.indentNo });
    const splits = order.locationSplits || [];
    const wasteFactor = 1 + (Number(order.orderWastePct) || 0) / 100;
    const targetBaseQty = Math.max(0, Math.round((Number(order.quantity) || 0) / wasteFactor));
    if (indents.length === 1) {
      if (splits[0]) splits[0].quantity = targetBaseQty;
    } else if (splits.length) {
      const oldTotal = splits.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
      let allocated = 0;
      splits.forEach((split, index) => {
        const qty = index === splits.length - 1
          ? targetBaseQty - allocated
          : oldTotal > 0
          ? Math.round(targetBaseQty * (Number(split.quantity) || 0) / oldTotal)
          : Math.floor(targetBaseQty / splits.length);
        split.quantity = Math.max(0, qty);
        allocated += split.quantity;
      });
    }
    for (const indent of indents) {
      const item = indent.items?.[0];
      if (!item) continue;
      for (const field of ORDER_INDENT_FIELDS) {
        if (order[field] !== undefined && order[field] !== null) item[field] = order[field];
      }
      if (order.remarks !== undefined) item.remark = order.remarks;
      const split = splits.find((s) => String(s.location || "") === String(indent.location || ""));
      if (split) {
        item.quantity = split.quantity;
        if (split.deliveryDate) item.deliveryDate = split.deliveryDate;
      } else if (indents.length === 1) {
        item.quantity = targetBaseQty;
      }
      if (!split && order.expectedDeliveryDate) item.deliveryDate = order.expectedDeliveryDate;
      indent.orderType = order.orderType || indent.orderType;
      await indent.save();
    }
    if (splits.length) {
      order.locationSplits = splits;
      await order.save();
    }
  }

  const WorkOrder = require("../models/WorkOrder");
  const workOrderFields = {
    customer: order.customerName,
    productCode: order.productCode,
    productName: order.description,
    purchaseOrderNo: order.purchaseOrderNo,
    poDate: order.poDate,
    expectedDeliveryDate: order.expectedDeliveryDate,
    location: order.location?.locationName || undefined,
    orderQty: order.quantity,
    totalQty: order.quantity,
    wasteQty: order.wasteQty,
    jobSize: order.jobSize,
    inkDetails: order.inkDetails,
    remarks: order.remarks,
    itemPdfPath: order.itemPdfPath
  };
  if (order.colorFront !== "" && order.colorFront != null && !Number.isNaN(Number(order.colorFront))) {
    workOrderFields.colorFront = Number(order.colorFront);
  }
  if (order.colorBack !== "" && order.colorBack != null && !Number.isNaN(Number(order.colorBack))) {
    workOrderFields.colorBack = Number(order.colorBack);
  }
  Object.keys(workOrderFields).forEach((key) => workOrderFields[key] === undefined && delete workOrderFields[key]);
  await WorkOrder.updateMany({ customerOrderId: order._id }, { $set: workOrderFields });
}

// =============================================
// CREATE CUSTOMER ORDER (Direct from Purchase Order)
// =============================================
router.post("/", authMiddleware, upload.single("attachment"), async (req, res) => {
  try {
    const userId = req.user.id;
    const userData = await User.findById(userId);

    if (!userData) {
      return res.status(404).json({ message: "User not found" });
    }

    const {
      purchaseOrderNo,
      poDate,
      expectedDeliveryDate,
      productCode,
      materialType,
      grade,
      description,
      customerName,
      colorFront,
      colorBack,
      wasteQty,
      jobSize,
      inkDetails,
      quantity,
      location,
      orderType,
      remarks,
      remarks2,
      itemPdfPath,
      user
    } = req.body;

    if (!productCode || !quantity || !location) {
      return res.status(400).json({ message: "Required fields missing" });
    }

    if (purchaseOrderNo && (!poDate || !expectedDeliveryDate)) {
      return res.status(400).json({ message: "PO Date and Expected Date required" });
    }

 let ticketNo = "";
    const ticketPrefixMap = { Inhouse: "IH", "Out Source": "OS" };
    const ticketPrefix = ticketPrefixMap[orderType];
    if (ticketPrefix) {
      const lastOrder = await CustomerOrder.find({
        orderType,
        ticketNo: { $regex: "^" + ticketPrefix + "_" }
      }).sort({ createdAt: -1 }).limit(1);

      let lastNumber = 0;
      if (lastOrder.length > 0 && lastOrder[0].ticketNo) {
        const parts = lastOrder[0].ticketNo.split("_");
        lastNumber = Number(parts[parts.length - 1]) || 0;
      }
      ticketNo = `${ticketPrefix}_${String(lastNumber + 1).padStart(2, "0")}`;
    }

    const attachment = req.file ? req.file.filename : "";

    // artwork must be one of the versions saved against this product code
    let artwork = { fileName: "", filePath: "" };
    if (req.body.artworkFilePath) {
      const master = await Item.findOne({ itemCode: String(productCode) })
        .select("artworkVersions")
        .lean();
      const hit = master && (master.artworkVersions || []).find((v) => v.filePath === req.body.artworkFilePath);
      if (hit) artwork = { fileName: hit.fileName, filePath: hit.filePath };
    }

    const newOrder = new CustomerOrder({
      ...(purchaseOrderNo && { purchaseOrderNo }),
      ...(poDate && { poDate }),
      ...(expectedDeliveryDate && { expectedDeliveryDate }),
      productCode,
      materialType,
      grade,
      description,
      customerName,
      colorFront,
      colorBack,
      wasteQty,
      jobSize,
      inkDetails,
      quantity,
      location,
      orderType,
      ticketNo,
      attachment,
      artwork,
      orderWastePct: Number(req.body.orderWastePct) || 0,
      itemPdfPath: itemPdfPath || "",
      remarks,
      remarks2,
      user: userData.name,
      userId: userData._id,
      userLocations: userData.locations || [],
      status: "ORDER_RECEIVED",
      plannerArtworkStatus: "Pending",
      source: "purchaseOrder"
    });

    const savedOrder = await newOrder.save();
    res.status(201).json(savedOrder);

  } catch (err) {
    console.error("CREATE ORDER ERROR:", err);
    if (err.code === 11000) {
      return res.status(400).json({ message: "PO Number already exists" });
    }
    res.status(500).json({ message: "Error creating order" });
  }
});

// =============================================
// GET CUSTOMER ORDERS (paged + filtered on server)
// =============================================
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let custCache = { list: null, at: 0 };

// Distinct customers for the dropdown
router.get("/customers", authMiddleware, async (req, res) => {
  try {
    if (!custCache.list || Date.now() - custCache.at > 60000) {
      const list = await CustomerOrder.distinct("customerName");
      custCache = { list: list.filter(Boolean).sort(), at: Date.now() };
    }
    res.status(200).json(custCache.list);
  } catch (err) {
    res.status(500).json({ message: "Error fetching customers" });
  }
});

// Which of the given order ids already have a work order
router.get("/converted", authMiddleware, async (req, res) => {
  try {
    const ids = String(req.query.ids || "").split(",").filter(Boolean);
    if (!ids.length) return res.status(200).json([]);
    const WorkOrder = require("../models/WorkOrder"); // <-- adjust to your model path/name
    const wos = await WorkOrder.find({ customerOrderId: { $in: ids } })
      .select("customerOrderId").lean();
    res.status(200).json(wos.map((w) => String(w.customerOrderId)));
  } catch (err) {
    res.status(200).json([]);
  }
});

router.get("/artwork-review-pending", authMiddleware, async (req, res) => {
  try {
    const orders = await CustomerOrder.find({
      isArchived: { $ne: true },
      status: "ARTWORK_REJECTED_BY_PLANNER",
      plannerArtworkStatus: "Rejected"
    })
      .populate("location", "locationName")
      .sort({ plannerArtworkReviewedAt: -1, createdAt: -1 })
      .lean();
    res.status(200).json(orders);
  } catch (err) {
    console.error("FETCH ARTWORK REVIEW PENDING ERROR:", err);
    res.status(500).json({ message: "Error fetching rejected artwork orders" });
  }
});

router.get("/", authMiddleware, async (req, res) => {
  try {
    const { status, orderType, source, po, ticketNo, indentNo, productCode, date, customer, all, from, to, search } = req.query;
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 30, 200);

    let filter = { isArchived: { $ne: true } };
    if (status) filter.status = status;
    if (orderType) filter.orderType = orderType;
    if (source) filter.source = source;
    if (po) filter.purchaseOrderNo = { $regex: "^" + escapeRegex(po) };
    if (ticketNo) filter.ticketNo = { $regex: "^" + escapeRegex(ticketNo), $options: "i" };
    if (indentNo) filter.indentNo = { $regex: "^" + escapeRegex(indentNo), $options: "i" };
    if (productCode && !isNaN(Number(productCode))) filter.productCode = Number(productCode);
    if (customer) filter.customerName = customer;
    const sTerm = String(search || "").trim().slice(0, 60);
    if (sTerm) {
      const pre = [sTerm, sTerm.toUpperCase()];
      const or = [];
      ["ticketNo", "indentNo", "purchaseOrderNo"].forEach((f) =>
        pre.forEach((t) => or.push({ [f]: { $regex: "^" + escapeRegex(t) } }))
      );
      or.push({ customerName: { $regex: escapeRegex(sTerm), $options: "i" } });
      if (!isNaN(Number(sTerm))) or.push({ productCode: Number(sTerm) });
      filter.$or = or;
    }
    if (date) {
      const start = new Date(date);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      filter.poDate = { $gte: start, $lt: end };
    }
    if (from || to) {
      const range = {};
      if (from) {
        const s = new Date(`${from}T00:00:00+05:30`);
        if (!isNaN(s)) range.$gte = s;
      }
      if (to) {
        const e = new Date(`${to}T23:59:59.999+05:30`);
        if (!isNaN(e)) range.$lte = e;
      }
      if (Object.keys(range).length) filter.createdAt = range;
    }

    let q = CustomerOrder.find(filter)
      .populate("location", "locationName")
      .sort({ createdAt: -1 })
      .lean();

    // Excel export: all matching rows (capped)
    if (all === "1") {
      const rows = await q.limit(100000);
      return res.status(200).json(rows);
    }

    // Old callers (e.g. Planner page) send no "page": return the plain array as before
    if (!req.query.page) {
      const rows = await q;
      return res.status(200).json(rows);
    }

    const [data, total] = await Promise.all([
      q.skip((page - 1) * limit).limit(limit),
      req.query.noCount === "1"
        ? Promise.resolve(null)
        : CustomerOrder.countDocuments(filter)
    ]);

    // Converted check done here, saves one extra request from the browser
    let converted = [];
    try {
      const WorkOrder = require("../models/WorkOrder"); // adjust path if needed
      const wos = await WorkOrder.find({
        customerOrderId: { $in: data.map((d) => d._id) }
      }).select("customerOrderId").lean();
      converted = wos.map((w) => String(w.customerOrderId));
    } catch (e) {}

    res.status(200).json({ data, total, page, limit, converted });
  } catch (err) {
    console.error("FETCH CUSTOMER ORDERS ERROR:", err);
    res.status(500).json({ message: "Error fetching customer orders" });
  }
});

// =============================================
// UPDATE ORDER STATUS
// =============================================
router.post("/:id/planner-artwork-review", authMiddleware, async (req, res) => {
  try {
    const action = String(req.body.action || "");
    const comment = String(req.body.comment || "").trim().slice(0, 500);
    if (!["approve", "reject"].includes(action)) {
      return res.status(400).json({ message: "Unknown artwork review action" });
    }
    if (action === "reject" && !comment) {
      return res.status(400).json({ message: "A comment is required to reject artwork" });
    }
    const order = await CustomerOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.status !== "ORDER_RECEIVED" || order.plannerArtworkStatus !== "Pending") {
      return res.status(400).json({ message: "This order is not waiting for planner artwork review" });
    }
    const reviewer = await User.findById(req.user.id).select("name");
    order.plannerArtworkStatus = action === "approve" ? "Approved" : "Rejected";
    order.plannerArtworkReviewedBy = reviewer?.name || req.user.name || "Planner";
    order.plannerArtworkReviewedAt = new Date();
    order.plannerArtworkComment = comment;
    if (action === "reject") order.status = "ARTWORK_REJECTED_BY_PLANNER";
    await order.save();
    res.status(200).json(order);
  } catch (err) {
    console.error("PLANNER ARTWORK REVIEW ERROR:", err);
    res.status(500).json({ message: "Error reviewing artwork" });
  }
});

router.post("/:id/resubmit-artwork", authMiddleware, artworkUpload.single("artwork"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "Please upload replacement artwork" });
    const order = await CustomerOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.status !== "ARTWORK_REJECTED_BY_PLANNER" || order.plannerArtworkStatus !== "Rejected") {
      return res.status(400).json({ message: "Only planner-rejected orders can be resubmitted" });
    }
    const reviewer = await User.findById(req.user.id).select("name");
    const uploadedBy = reviewer?.name || req.user.name || "Order Management";
    const artwork = {
      fileName: req.file.originalname,
      filePath: `/uploads/artwork/${req.file.filename}`
    };

    // Keep the linked indent's artwork and version history in sync without
    // reopening or otherwise changing the indent's workflow status.
    if (order.indentNo) {
      const anchor = await IndentRequest.findOne({ indentNo: order.indentNo, isArchived: { $ne: true } });
      if (!anchor) return res.status(404).json({ message: "Linked indent not found" });
      const linkedIndents = anchor.groupId
        ? await IndentRequest.find({ groupId: anchor.groupId, isArchived: { $ne: true } })
        : [anchor];
      for (const indent of linkedIndents) {
        const item = indent.items?.[0];
        if (!item) continue;
        const versions = item.artworkVersions || [];
        const nextVersion = versions.reduce((max, version) => Math.max(max, Number(version.version) || 0), 0) + 1;
        versions.push({
          version: nextVersion,
          ...artwork,
          note: "Replacement uploaded by Order Management after planner rejection",
          status: "Approved",
          comment: "",
          uploadedBy,
          uploadedAt: new Date(),
          reviewedBy: "",
          reviewedAt: null
        });
        item.artworkVersions = versions;
        item.artwork = artwork;
        indent.markModified("items");
        await indent.save();
      }
    }

    order.artwork = artwork;
    order.status = "ORDER_RECEIVED";
    order.plannerArtworkStatus = "Pending";
    order.plannerArtworkReviewedBy = "";
    order.plannerArtworkReviewedAt = null;
    order.plannerArtworkComment = "";
    order.orderManagementArtworkReviewedBy = uploadedBy;
    order.orderManagementArtworkReviewedAt = new Date();
    await order.save();
    res.status(200).json({ message: "Replacement artwork sent to Planner for review", order });
  } catch (err) {
    console.error("RESUBMIT ARTWORK ERROR:", err);
    res.status(500).json({ message: "Error sending replacement artwork to Planner" });
  }
});

router.patch("/:id", authMiddleware, async (req, res) => {
  try {
    const { status } = req.body;
    const order = await CustomerOrder.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }
    res.status(200).json(order);
  } catch (err) {
    console.error("UPDATE STATUS ERROR:", err);
    res.status(500).json({ message: "Error updating order status" });
  }
});

// =============================================
// ARCHIVE CUSTOMER ORDER
// =============================================
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const order = await CustomerOrder.findByIdAndUpdate(req.params.id, {
      isArchived: true,
      archivedAt: new Date(),
      archivedBy: req.user.name || ""
    }, { new: true });
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }
    res.status(200).json({ message: "Order archived successfully" });
  } catch (err) {
    console.error("ARCHIVE ORDER ERROR:", err);
    res.status(500).json({ message: "Error archiving order" });
  }
});

// =============================================
// UPDATE CUSTOMER ORDER
// =============================================
router.put("/:id", authMiddleware, upload.single("attachment"), async (req, res) => {
  try {
    const {
      purchaseOrderNo,
      poDate,
      expectedDeliveryDate,
      productCode,
      materialType,
      grade,
      description,
      customerName,
      colorFront,
      colorBack,
      wasteQty,
      jobSize,
      inkDetails,
      quantity,
      location,
      orderType,
      remarks,
      remarks2,
      itemPdfPath,
      user
    } = req.body;

    const userId = req.user.id;
    const userData = await User.findById(userId);
    const attachment = req.file ? req.file.filename : undefined;
    // order type changed on edit -> issue a fresh ticket number (IH_ / OS_)
    let newTicketNo;
    const existing = await CustomerOrder.findById(req.params.id).select("orderType indentNo").lean();
    if (existing?.indentNo) {
      const pending = await IndentRequest.findOne({ indentNo: existing.indentNo, isArchived: { $ne: true } }).select("checkStatus").lean();
      if (pending?.checkStatus) {
        return res.status(400).json({ message: `Order cannot be saved. Status is "${pending.checkStatus}".` });
      }
    }
    if (existing && orderType && existing.orderType !== orderType) {
      const prefix = { Inhouse: "IH", "Out Source": "OS" }[orderType];
      if (prefix) {
        const last = await CustomerOrder.find({
          orderType,
          ticketNo: { $regex: "^" + prefix + "_" }
        }).sort({ createdAt: -1 }).limit(1);
        let n = 0;
        if (last.length && last[0].ticketNo) n = Number(last[0].ticketNo.split("_").pop()) || 0;
        newTicketNo = `${prefix}_${String(n + 1).padStart(2, "0")}`;
      }
    }

    const order = await CustomerOrder.findByIdAndUpdate(
      req.params.id,
      {
        purchaseOrderNo,
        poDate,
        expectedDeliveryDate,
        productCode,
        materialType,
        grade,
        description,
        customerName,
        colorFront,
        colorBack,
        wasteQty,
        jobSize,
        inkDetails,
        quantity,
        location,
        orderType,
        remarks,
        remarks2,
        itemPdfPath: itemPdfPath !== undefined ? itemPdfPath : undefined,
        orderNature: req.body.orderNature !== undefined ? req.body.orderNature : undefined,
        orderWastePct:
          req.body.orderWastePct !== undefined
            ? Number(req.body.orderWastePct) || 0
            : undefined,
        estimatedCost:
          req.body.estimatedCost !== undefined
            ? Number(req.body.estimatedCost) || 0
            : undefined,

        user,
        ...(req.body.supplierSplits !== undefined
          ? {
              supplierSplits: JSON.parse(req.body.supplierSplits || "[]").map((s) => ({
                ...s,
                wastePct: Number(s.baseQty) > 0 ? ((s.quantity - s.baseQty) / s.baseQty) * 100 : 0
              }))
            }
          : {}),
        ...(newTicketNo ? { ticketNo: newTicketNo } : {}),
        ...(req.body.planningLocation !== undefined
          ? {
              userLocations: req.body.planningLocation
                ? [req.body.planningLocation]
                : (userData?.locations || [])
            }
          : {}),
        ...(attachment && { attachment })
      },
      { new: true }
    );

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }
    await syncOrderCopies(order);
    res.status(200).json(order);
  } catch (err) {
    console.error("UPDATE ORDER ERROR:", err);
    if (err.code === 11000) {
      return res.status(400).json({ message: "PO Number already exists" });
    }
    res.status(500).json({ message: "Error updating order" });
  }
});

module.exports = router;

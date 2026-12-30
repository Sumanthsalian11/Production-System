const express = require("express");
const router = express.Router();
const WorkOrder = require("../models/WorkOrder");
const CustomerOrder = require("../models/CustomerOrder");
const PrintingInstruction = require("../models/Print");
const authMiddleware = require("../middleware/authMiddleware");

const { autoScheduleWorkOrder } = require("../controllers/scheduleController");

// ---------- helpers ----------
// prefix match on a numeric field using index-friendly ranges
// "123" -> 123, 1230-1239, 12300-12399 ...
const prefixRanges = (field, raw) => {
  const s = String(raw).trim();
  if (!/^\d{1,15}$/.test(s)) return null; // null => matches nothing
  const n = Number(s);
  const ranges = [];
  for (let extra = 0; extra <= 8 && s.length + extra <= 15; extra++) {
    const m = 10 ** extra;
    ranges.push({ [field]: { $gte: n * m, $lt: (n + 1) * m } });
  }
  return { $or: ranges };
};

const workOrderNumberPrefix = (raw) => ({
  $expr: {
    $regexMatch: {
      input: { $toString: "$efiWoNumber" },
      regex: `^${String(raw).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
    }
  }
});

const buildFilter = (q) => {
  const and = [{ isArchived: { $ne: true } }];
  and.push({ status: q.status || "PLANNED" });

  if (q.customer) and.push({ customer: q.customer });
  if (q.location) and.push({ userLocations: q.location });

  if (q.machine && /^[a-f\d]{24}$/i.test(q.machine)) {
    and.push({ "machines.machineId": q.machine });
  }

   if (q.planningUser) {
    and.push({ planningUser: String(q.planningUser) });
  }

  if (q.woNo) {
    and.push(workOrderNumberPrefix(q.woNo));
  }
  if (q.productCode) {
    and.push(prefixRanges("productCode", q.productCode) || { _id: { $exists: false } });
  }

  if (q.from || q.to) {
    const r = {};
    if (q.from) r.$gte = new Date(`${q.from}T00:00:00.000Z`);
    if (q.to) r.$lte = new Date(`${q.to}T23:59:59.999Z`);
    and.push({ createdAt: r });
  }

  return and.length === 1 ? and[0] : { $and: and };
};

const countCache = new Map();
const cachedCount = async (filter) => {
  const key = JSON.stringify(filter);
  const hit = countCache.get(key);
  if (hit && Date.now() - hit.t < 60000) return hit.v;
  const v = await WorkOrder.countDocuments(filter);
  if (countCache.size > 200) countCache.clear();
  countCache.set(key, { v, t: Date.now() });
  return v;
};

const populateOpts = [
  { path: "machines.machineId", select: "machineName" },
  { path: "machines.activityId", select: "activityName" },
  { path: "activity2", select: "activityName" }
];

// =============================================
// GET ALL WORK ORDERS (legacy — other pages still use this)
// =============================================
router.get("/", authMiddleware, async (req, res) => {
  try {
    const workOrders = await WorkOrder.find({ isArchived: { $ne: true }, status: req.query.status || "PLANNED" })
      .sort({ createdAt: -1 })
      .limit(Math.min(parseInt(req.query.limit, 10) || 200, 1000))
      .populate("customer")
      .populate({ path: "machines.machineId", select: "machineName" })
      .populate({ path: "machines.activityId", select: "activityName" })
      .populate({ path: "activity2", select: "activityName" })
      .lean();
    workOrders.forEach((workOrder) => {
      if (workOrder.efiWoNumber !== undefined && workOrder.efiWoNumber !== null) {
        workOrder.efiWoNumber = String(workOrder.efiWoNumber);
      }
    });
    res.json(workOrders);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// PAGED + FILTERED LIST (used by Planner page)
// =============================================
router.get("/paged", authMiddleware, async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 1000);
    const filter = buildFilter(req.query);

    const [items, total] = await Promise.all([
      WorkOrder.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate(populateOpts)
        .lean(),
      cachedCount(filter)
    ]);

    // Keep printingId as its existing ObjectId in the response. Resolve the
    // ticket separately so older work orders also have their instruction ID
    // available to the work order PDF.
    const printingIds = items.map((wo) => wo.printingId).filter(Boolean);
    if (printingIds.length) {
      const instructions = await PrintingInstruction.find({ _id: { $in: printingIds } })
        .select("ticketId")
        .lean();
      const ticketById = new Map(instructions.map((instruction) => [String(instruction._id), instruction.ticketId]));
      items.forEach((wo) => {
        wo.printingTicketId = ticketById.get(String(wo.printingId)) || "";
      });
    }

    // Lean results can expose old numeric BSON values without Mongoose casting.
    // Return the work order number as text for both old and new records.
    items.forEach((workOrder) => {
      if (workOrder.efiWoNumber !== undefined && workOrder.efiWoNumber !== null) {
        workOrder.efiWoNumber = String(workOrder.efiWoNumber);
      }
    });

    res.json({ items, total, page, limit });
  } catch (err) {
    console.error("PAGED LIST ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// META: planned count + filter dropdown options
// =============================================
let metaCache = { t: 0, v: null };
const warmMeta = async () => {
  try {
    const [planned, customers, locations, planners] = await Promise.all([
      WorkOrder.countDocuments({ isArchived: { $ne: true }, status: "PLANNED" }),
      WorkOrder.distinct("customer", { isArchived: { $ne: true }, status: "PLANNED" }),
      WorkOrder.distinct("userLocations", { isArchived: { $ne: true }, status: "PLANNED" }),
      WorkOrder.distinct("planningUser", { isArchived: { $ne: true }, status: "PLANNED" })
    ]);
    metaCache = {
      t: Date.now(),
      v: {
        planned,
        customers: customers.filter(Boolean).sort(),
        locations: locations.filter(Boolean).sort(),
        planners: planners.filter(Boolean).sort()
      }
    };
  } catch (e) {
    console.error("META WARM ERROR:", e.message);
  }
};
setTimeout(warmMeta, 3000);
setInterval(warmMeta, 2 * 60 * 1000);
router.get("/meta", authMiddleware, async (req, res) => {
  try {
    if (metaCache.v && Date.now() - metaCache.t < 300000) return res.json(metaCache.v);
    const [planned, customers, locations, planners] = await Promise.all([
      WorkOrder.countDocuments({ isArchived: { $ne: true }, status: "PLANNED" }),
      WorkOrder.distinct("customer", { isArchived: { $ne: true }, status: "PLANNED" }),
      WorkOrder.distinct("userLocations", { isArchived: { $ne: true }, status: "PLANNED" }),
      WorkOrder.distinct("planningUser", { isArchived: { $ne: true }, status: "PLANNED" })
    ]);
    metaCache = {
      t: Date.now(),
      v: {
        planned,
        customers: customers.filter(Boolean).sort(),
        locations: locations.filter(Boolean).sort(),
        planners: planners.filter(Boolean).sort()
      }
    };
    return res.json(metaCache.v);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

router.get("/meta", authMiddleware, async (req, res) => {
  try {
    const [planned, customers, locations] = await Promise.all([
      WorkOrder.countDocuments({ isArchived: { $ne: true }, status: "PLANNED" }),
      WorkOrder.distinct("customer", { isArchived: { $ne: true }, status: "PLANNED" }),
      WorkOrder.distinct("userLocations", { isArchived: { $ne: true }, status: "PLANNED" })
    ]);
    res.json({
      planned,
      customers: customers.filter(Boolean).sort(),
      locations: locations.filter(Boolean).sort()
    });
  } catch (err) {
    console.error("META ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// WHICH CUSTOMER ORDERS ALREADY HAVE A WORK ORDER
// =============================================
router.post("/existing-order-ids", authMiddleware, async (req, res) => {
  try {
    const ids = (req.body.ids || []).filter((i) => /^[a-f\d]{24}$/i.test(String(i)));
    if (!ids.length) return res.json([]);
    const found = await WorkOrder.distinct("customerOrderId", {
      customerOrderId: { $in: ids }
    });
    res.json(found.map(String));
  } catch (err) {
    console.error("EXISTING IDS ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// ACTIVITIES SIGN-OFF ORDER (admin sets, everyone reads)
// =============================================
const SignoffOrder = require("../models/SignoffOrder");

router.get("/signoff-order", authMiddleware, async (req, res) => {
  try {
    const doc = await SignoffOrder.findOne({ key: "signoff" }).lean();
    res.json({ order: doc?.order || [] });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put("/signoff-order", authMiddleware, async (req, res) => {
  try {
    if (String(req.user.role || "").toUpperCase() !== "ADMIN") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const order = (req.body.order || []).map(String);
    const doc = await SignoffOrder.findOneAndUpdate(
      { key: "signoff" },
      { order },
      { upsert: true, new: true }
    );
    res.json({ order: doc.order });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// CREATE WORK ORDER
// =============================================
router.post("/create", authMiddleware, async (req, res) => {
  try {
    const {
      customerOrderId,
      printingId,
      workorder2,
      productCode,
      priority,
      inches,
      slitNumber,
      customer,
      purchaseOrderNo,
      poDate,
      dispatchLocation,
      boxQty,
      productName,
      location,
      qtyInLvs,
      machines,
      activity2,
      materials,
      colorFront,
      colorBack,
      orderQty,
      wasteQty,
      totalQty,
      jobSize,
      UPS,
      impFront,
      productType,
      impBack,
      totalImp,
      inkDetails,
      remarks,
      itemPdfPath,
      sentToPrepress
    } = req.body;

    let expectedDate = null;
    let coSplits = [];
    let customerOrderForCreate = null;
    if (customerOrderId) {
      customerOrderForCreate = await CustomerOrder.findById(customerOrderId).lean();
      if (customerOrderForCreate) {
        if (["Pending", "Rejected"].includes(customerOrderForCreate.plannerArtworkStatus)) {
          return res.status(400).json({ message: "Planner must approve the artwork before creating a work order" });
        }
        expectedDate = customerOrderForCreate.expectedDeliveryDate;
        coSplits = customerOrderForCreate.locationSplits || [];
      }
    }

    if (customerOrderId) {
      const already = await WorkOrder.findOne({ customerOrderId }).select("_id").lean();
      if (already) {
        return res.status(409).json({ message: "Work Order already exists for this order" });
      }
    }
    if (printingId) {
      const already = await WorkOrder.findOne({ printingId }).select("_id").lean();
      if (already) {
        return res.status(409).json({ message: "Work Order already exists for this printing order" });
      }
    }

    const sentSplits = Array.isArray(req.body.locationSplits) ? req.body.locationSplits : [];
    const locationSplits = (sentSplits.length ? sentSplits : coSplits).map((s) => {
      const m = coSplits.find(
        (c) =>
          String(c.location) === String(s.location) ||
          (c.locationName && c.locationName === s.locationName)
      );
      return { ...s, deliveryDate: s.deliveryDate || m?.deliveryDate || null };
    });

    const lastWorkOrder = await WorkOrder.findOne().sort({ slNo: -1 }).select("slNo").lean();
    const nextSlNo = lastWorkOrder ? lastWorkOrder.slNo + 1 : 1;

    const efiSequence = await WorkOrder.aggregate([
      { $addFields: { _efiNumeric: { $convert: { input: "$efiWoNumber", to: "double", onError: 0, onNull: 0 } } } },
      { $group: { _id: null, max: { $max: "$_efiNumeric" } } }
    ]);
    const nextEfiNumber = Math.max(Number(efiSequence[0]?.max) || 999, 999) + 1;

    const totalImpression =
      totalImp !== undefined ? totalImp : (Number(impFront) || 0) + (Number(impBack) || 0);

    const plannerName = req.user.name;
    const plannerLocations = req.user.locations || [];

    const newWorkOrder = new WorkOrder({
      slNo: nextSlNo,
      efiWoNumber: nextEfiNumber,
      customerOrderId,
      printingId,
      workorder2,
      productCode,
      priority,
      customer,
      productType,
      inches,
      slitNumber,
      purchaseOrderNo,
      poDate,
      productName,
      location,
      qtyInLvs,
      dispatchLocation,
      boxQty,
      machines,
      activity2,
      materials,
      colorFront,
      colorBack,
      orderQty,
      wasteQty,
      totalQty,
      jobSize,
      UPS,
      impFront,
      impBack,
      totalImp: totalImpression,
      inkDetails,
      remarks,
      itemPdfPath: itemPdfPath || "",
      sentToPrepress: !!sentToPrepress,
      locationSplits,
      planningUser: plannerName,
      userLocations: plannerLocations,
      status: "PLANNED",
      expectedDeliveryDate: expectedDate
    });

    await newWorkOrder.save();

    if (customerOrderId) {
      await CustomerOrder.findByIdAndUpdate(customerOrderId, { status: "PLANNED" });
    }

    if (printingId) {
      const PrintingInstruction = require("../models/Print");
      await PrintingInstruction.findByIdAndUpdate(printingId, { status: "PLANNED" });
    }

    let autoScheduleResult = null;
    try {
      autoScheduleResult = await autoScheduleWorkOrder(newWorkOrder._id);
    } catch (schedErr) {
      console.error("AUTO-SCHEDULE ON CREATE ERROR:", schedErr.message);
    }

    res.status(201).json({
      ...newWorkOrder.toObject(),
      autoSchedule: autoScheduleResult
    });
  } catch (err) {
    console.error("CREATE WORK ORDER ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// UPDATE WORK ORDER
// =============================================
router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const workOrder = await WorkOrder.findById(req.params.id);
    if (!workOrder) return res.status(404).json({ message: "Work Order not found" });

    const isAdminUser = String(req.user.role || "").toUpperCase() === "ADMIN";

    if (!isAdminUser && workOrder.planningUser !== req.user.name) {
      return res.status(403).json({ message: "Not authorized to edit this work order" });
    }

    // only admin may change the planner name
    if (!isAdminUser) delete req.body.planningUser;

    Object.assign(workOrder, req.body);
    await workOrder.save();
    res.json(workOrder);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// UPDATE OUTER LABEL INFO
// =============================================
router.patch("/:id/outer-label", authMiddleware, async (req, res) => {
  try {
    const workOrder = await WorkOrder.findById(req.params.id);
    if (!workOrder) return res.status(404).json({ message: "Work Order not found" });

    const { boxQty, dispatchLocation, boxQtyEntered, boxUnitType } = req.body;

    if (boxQty !== undefined) workOrder.boxQty = boxQty;
    if (dispatchLocation !== undefined) workOrder.dispatchLocation = dispatchLocation;
    if (boxQtyEntered !== undefined) workOrder.boxQtyEntered = boxQtyEntered;
    if (boxUnitType !== undefined) workOrder.boxUnitType = boxUnitType;

    await workOrder.save();
    res.json(workOrder);
  } catch (err) {
    console.error("OUTER LABEL UPDATE ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// SEND WORK ORDER TO PREPRESS
// =============================================
router.patch("/:id/send-to-prepress", authMiddleware, async (req, res) => {
  try {
    const workOrder = await WorkOrder.findByIdAndUpdate(
      req.params.id,
      { sentToPrepress: true, prepressRejected: false },
      { new: true }
    );
    if (!workOrder) return res.status(404).json({ message: "Work Order not found" });
    res.json(workOrder);
  } catch (err) {
    console.error("SEND TO PREPRESS ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// ADMIN: CHANGE PLANNER NAME (from the table)
// =============================================
router.patch("/:id/planning-user", authMiddleware, async (req, res) => {
  try {
    if (String(req.user.role || "").toUpperCase() !== "ADMIN") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const name = String(req.body.planningUser || "").trim();
    if (!name) return res.status(400).json({ message: "Planner name is required" });

    const workOrder = await WorkOrder.findByIdAndUpdate(
      req.params.id,
      { planningUser: name },
      { new: true }
    );
    if (!workOrder) return res.status(404).json({ message: "Work Order not found" });

    metaCache.t = 0; // refresh the planner filter list
    res.json({ planningUser: workOrder.planningUser });
  } catch (err) {
    console.error("PLANNER CHANGE ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// DELETE WORK ORDER
// =============================================
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const workOrder = await WorkOrder.findOne({ _id: req.params.id, isArchived: { $ne: true } });
    if (!workOrder) return res.status(404).json({ message: "Work Order not found" });

    if (workOrder.planningUser !== req.user.name) {
      return res.status(403).json({ message: "Not authorized to delete this work order" });
    }

    workOrder.isArchived = true;
    workOrder.archivedAt = new Date();
    workOrder.archivedBy = req.user.name || "";
    await workOrder.save();
    countCache.clear();
    metaCache = { t: 0, v: null };
    res.json({ message: "Work Order archived successfully" });
  } catch (err) {
    console.error("ARCHIVE ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// ADMIN: EDIT ORDER QTY
// =============================================
router.patch("/:id/order-qty", authMiddleware, async (req, res) => {
  try {
    if (String(req.user.role || "").toUpperCase() !== "ADMIN") {
      return res.status(403).json({ message: "Admin access required" });
    }

    const workOrder = await WorkOrder.findById(req.params.id);
    if (!workOrder) return res.status(404).json({ message: "Work Order not found" });

    const myLocs = req.user.locations || [];
    const woLocs = workOrder.userLocations || [];
    if (!woLocs.some((l) => myLocs.includes(l))) {
      return res.status(403).json({ message: "Not allowed for this location" });
    }

    const {
      orderQty,
      totalQty,
      impFront,
      impBack,
      totalImp,
      machinesImp = [],
      colorFront,
      colorBack,
      locationSplitQuantities
    } = req.body;

    if (!(Number(orderQty) > 0)) {
      return res.status(400).json({ message: "Invalid quantity" });
    }
    if (Number(workOrder.boxQty) > Number(orderQty)) {
      return res.status(400).json({ message: "Quantity in Box cannot exceed Order Qty" });
    }

    if (locationSplitQuantities !== undefined) {
      if (
        !Array.isArray(locationSplitQuantities) ||
        locationSplitQuantities.length !== workOrder.locationSplits.length ||
        locationSplitQuantities.some((quantity) => !Number.isFinite(Number(quantity)) || Number(quantity) < 0)
      ) {
        return res.status(400).json({ message: "Invalid location quantities" });
      }
      const splitTotal = locationSplitQuantities.reduce((sum, quantity) => sum + Number(quantity), 0);
      if (Math.abs(splitTotal - Number(orderQty)) > 0.000001) {
        return res.status(400).json({ message: "Location quantities must add up to Order Qty" });
      }
      workOrder.locationSplits.forEach((split, index) => {
        split.quantity = Number(locationSplitQuantities[index]);
      });
    }

    if (colorFront !== undefined) workOrder.colorFront = Number(colorFront) || 0;
    if (colorBack !== undefined) workOrder.colorBack = Number(colorBack) || 0;

    workOrder.orderQty = Number(orderQty);
    workOrder.totalQty = Number(totalQty) || 0;
    workOrder.impFront = Number(impFront) || 0;
    workOrder.impBack = Number(impBack) || 0;
    workOrder.totalImp = Number(totalImp) || 0;

    (workOrder.machines || []).forEach((m, i) => {
      if (machinesImp[i]) {
        m.impFront = machinesImp[i].impFront;
        m.impBack = machinesImp[i].impBack;
        m.totalImp = machinesImp[i].totalImp;
      }
    });
    workOrder.markModified("machines");

    await workOrder.save();
    res.json(workOrder);
  } catch (err) {
    console.error("ORDER QTY UPDATE ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// GET WORK ORDER BY EFI NUMBER
router.get("/efi/:efi", authMiddleware, async (req, res) => {
  try {
    const efiNumber = String(req.params.efi || "").trim();
    if (!efiNumber) {
      return res.status(404).json({ message: "Work Order not found" });
    }

    const wo = await WorkOrder.findOne({ $expr: { $eq: [{ $toString: "$efiWoNumber" }, efiNumber] } })
      .populate({ path: "machines.activityId", select: "activityName" })
      .populate({ path: "machines.machineId", select: "machineName" })
      .lean();

    if (!wo) return res.status(404).json({ message: "Work Order not found" });
    res.json(wo);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch("/:id/scheduler-hide", authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== "ADMIN") {
      return res.status(403).json({ message: "Admin access required" });
    }

    const workOrder = await WorkOrder.findByIdAndUpdate(
      req.params.id,
      { schedulerHidden: true },
      { new: true }
    );

    if (!workOrder) {
      return res.status(404).json({ message: "Work Order not found" });
    }

    res.json({ message: "Removed from scheduler", workOrder });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to remove Work Order" });
  }
});

// =============================================
// WORK ORDERS REJECTED BY PREPRESS (bell on the planner page)
// =============================================
router.get("/prepress-rejected", authMiddleware, async (req, res) => {
  try {
    const rows = await WorkOrder.find({
      planningUser: req.user.name,
      status: "PLANNED",
      prepressRejected: true,
      sentToPrepress: false
    })
      .sort({ prepressRejectedAt: -1 })
      .limit(100)
      .populate(populateOpts)
      .lean();
    res.json(rows);
  } catch (err) {
    console.error("PREPRESS REJECTED LIST ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// PLANNER HAS OPENED THE BELL (rejections are now "seen")
// =============================================
router.post("/prepress-rejected/seen", authMiddleware, async (req, res) => {
  try {
    await WorkOrder.updateMany(
      { planningUser: req.user.name, prepressRejected: true, rejectUnseenByPlanner: true },
      { $set: { rejectUnseenByPlanner: false } }
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("PREPRESS SEEN (PLANNER) ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// =============================================
// PLANNER REPLIES AND SENDS THE WORK ORDER TO PREPRESS AGAIN
// =============================================
router.post("/:id/prepress-resend", authMiddleware, async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim().slice(0, 1000);
    const update = {
      $set: {
        sentToPrepress: true,
        prepressRejected: false,
        rejectUnseenByPlanner: false,
        replyUnseenByPrepress: !!text
      }
    };
    if (text) {
      update.$push = { prepressChat: { from: "PLANNER", name: req.user.name, text, at: new Date() } };
    }

    const wo = await WorkOrder.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "PLANNED",
        planningUser: req.user.name,
        prepressRejected: true,
        sentToPrepress: false
      },
      update,
      { new: true }
    );
    if (!wo) {
      return res.status(404).json({ message: "This work order is not waiting for your reply" });
    }
    res.json({ ok: true, efiWoNumber: wo.efiWoNumber });
  } catch (err) {
    console.error("PREPRESS RESEND ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

// ===== UPLOADED EXCEL FILES (admin only) =====
const adminOnly = (req, res, next) =>
  String(req.user.role || "").toUpperCase() === "ADMIN"
    ? next()
    : res.status(403).json({ message: "Admin access required" });

router.get("/excel-files", authMiddleware, adminOnly, async (req, res) => {
  try {
    const files = await WorkOrder.aggregate([
      { $match: { uploadBatchId: { $nin: ["", null] } } },
      {
        $group: {
          _id: "$uploadBatchId",
          fileName: { $first: "$uploadFileName" },
          uploadedBy: { $first: "$planningUser" },
          uploadedAt: { $min: "$createdAt" },
          count: { $sum: 1 }
        }
      },
      { $sort: { uploadedAt: -1 } }
    ]);
    res.json(files);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete("/excel-files/:batchId", authMiddleware, adminOnly, async (req, res) => {
  try {
    const uploadBatchId = String(req.params.batchId);
    // work orders already in production or completed are kept
    const out = await WorkOrder.deleteMany({ uploadBatchId, status: "PLANNED" });
    const kept = await WorkOrder.countDocuments({ uploadBatchId });
    countCache.clear();
    metaCache = { t: 0, v: null };
    res.json({ deleted: out.deletedCount, kept });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ===== EXCEL UPLOAD =====
router.post("/excel-upload", authMiddleware, async (req, res) => {
  try {
    const orders = Array.isArray(req.body.orders) ? req.body.orders : [];
    if (!orders.length) return res.status(400).json({ message: "No rows to upload" });

    const result = { saved: [], skipped: [], failed: [] };

    for (const o of orders) {
      const efiWoNumber = String(o.efiWoNumber ?? "").trim();
      try {
        if (!efiWoNumber) throw new Error("Invalid EFI number");

        // never overwrite an existing work order
        if (await WorkOrder.exists({ $expr: { $eq: [{ $toString: "$efiWoNumber" }, String(efiWoNumber)] } })) {
          result.skipped.push(efiWoNumber);
          continue;
        }

        const last = await WorkOrder.findOne().sort({ slNo: -1 }).select("slNo").lean();
        const hasMachine = Array.isArray(o.machines) && o.machines.length > 0;
        const sum = (key) => (o.machines || []).reduce((s, m) => s + (Number(m[key]) || 0), 0);

        await WorkOrder.create({
          slNo: (last?.slNo || 0) + 1,
          efiWoNumber,
          customer: o.customer,
          productName: o.productName,
          productCode: o.productCode || undefined,
          productType: o.productType || "",
          orderQty: Number(o.orderQty),
          qtyInLvs: Number(o.orderQty),
          totalQty: Number(o.totalQty) || Number(o.orderQty),
          wasteQty: Number(o.wasteQty) || 0,
          jobSize: o.jobSize || "NA",
          inkDetails: o.inkDetails || "NA",
          colorFront: Number(o.colorFront) || 0,
          colorBack: Number(o.colorBack) || 0,
          priority: o.priority || "Normal",
          location: o.location,
          // UPS is kept on the machine row; top-level only when there is no machine
          UPS: hasMachine ? 0 : Number(o.UPS) || 0,
          machines: o.machines || [],
          materials: o.materials || [],
          uploadBatchId: String(req.body.batchId || ""),
          uploadFileName: String(req.body.fileName || "").slice(0, 200),
          impFront: sum("impFront"),
          impBack: sum("impBack"),
          totalImp: sum("totalImp"),
          planningUser: req.user.name,
          userLocations: req.user.locations || [],
          status: "PLANNED"
        });
        result.saved.push(efiWoNumber);
      } catch (err) {
        console.error("EXCEL UPLOAD ROW ERROR:", efiWoNumber, err.message);
        result.failed.push({ efiWoNumber: o.efiWoNumber, message: err.message });
      }
    }

    countCache.clear();
    metaCache = { t: 0, v: null };
    res.json(result);
  } catch (err) {
    console.error("EXCEL UPLOAD ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});
router.post("/excel-upload", authMiddleware, async (req, res) => {
  try {
    const orders = Array.isArray(req.body.orders) ? req.body.orders : [];
    if (!orders.length) return res.status(400).json({ message: "No rows to upload" });

    const result = { saved: [], skipped: [], failed: [] };

    for (const o of orders) {
      const efiWoNumber = String(o.efiWoNumber ?? "").trim();
      try {
        if (!efiWoNumber) throw new Error("Invalid EFI number");

        // never overwrite an existing work order
        if (await WorkOrder.exists({ $expr: { $eq: [{ $toString: "$efiWoNumber" }, String(efiWoNumber)] } })) {
          result.skipped.push(efiWoNumber);
          continue;
        }

        const last = await WorkOrder.findOne().sort({ slNo: -1 }).select("slNo").lean();
        const hasMachine = Array.isArray(o.machines) && o.machines.length > 0;

        await WorkOrder.create({
          slNo: (last?.slNo || 0) + 1,
          efiWoNumber,
          customer: o.customer,
          productName: o.productName,
          productCode: o.productCode || undefined,
          orderQty: Number(o.orderQty),
          qtyInLvs: Number(o.orderQty),
          totalQty: Number(o.orderQty),
          wasteQty: 0,
          location: o.location,
          // UPS is kept on the machine row; top-level only when there is no machine
          UPS: hasMachine ? 0 : Number(o.UPS) || 0,
          machines: o.machines || [],
          materials: o.materials || [],
          planningUser: req.user.name,
          userLocations: req.user.locations || [],
          status: "PLANNED"
        });
        result.saved.push(efiWoNumber);
      } catch (err) {
        console.error("EXCEL UPLOAD ROW ERROR:", efiWoNumber, err.message);
        result.failed.push({ efiWoNumber: o.efiWoNumber, message: err.message });
      }
    }

    countCache.clear();
    metaCache = { t: 0, v: null };
    res.json(result);
  } catch (err) {
    console.error("EXCEL UPLOAD ERROR:", err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

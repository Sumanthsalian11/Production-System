const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./config/db");

dotenv.config();
connectDB().then(async () => {
  try {
    const Item = require("./models/Item");
    const result = await Item.collection.updateMany(
      { lamination: { $exists: true } },
      { $unset: { lamination: 1 } }
    );
    if (result.modifiedCount) {
      console.log(`Removed lamination from ${result.modifiedCount} item record(s)`);
    }
  } catch (err) {
    console.error("ITEM LAMINATION CLEANUP ERROR:", err.message);
  }
});

const compression = require("compression");
const app = express();
app.use(compression());
require("./cron/indentMailScheduler");
require("./cron/productionMailCron");
require("./cron/Persoproductionmail")
require("./cron/dispatchMail");
require("./cron/recordChatMail");
require("./cron/formSheetSync");

// ================== MIDDLEWARES ==================
app.set("trust proxy", 1);

app.use(
  cors({
    origin: ["https://mpi2apps.mpimanipal.com", "http://localhost:5173"], // your frontend
    methods: ["GET", "POST", "PUT","PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Background"],
    exposedHeaders: ["X-Refreshed-Token", "Retry-After"],
    credentials: true,
  }),
);
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
// ================== ROUTES ==================
// Auth routes (if you have login system)
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/master/items", require("./routes/items"));
app.use("/api/master/roles", require("./routes/roleRoutes"));
app.use("/api/master", require("./routes/material"));
// Master data routes
app.use("/api/master", require("./routes/masterRoutes"));
app.use("/api/master/laminations", require("./routes/laminationMaster"));
app.use("/api/master/grades", require("./routes/gradeMaster"));
app.use("/api/schedule", require("./routes/scheduleRoutes"));
app.use("/api/capacity", require("./routes/capacityRoutes"));
// At the top of server.js, with other requires
const activityRoutes = require("./routes/activityRoutes"); // ✅ Import first
app.use("/api/master", require("./routes/branchRoutes"));
// Then below, after middlewares:
app.use("/api/master/activities", activityRoutes); 

app.use("/uploads", express.static("uploads"));
const newIndentRoute = require("./routes/indentRoutes");
app.use("/api/newindent", newIndentRoute);
// Work Order routes
app.use("/api/workorders", require("./routes/workOrderRoutes"));
const productionRealRoutes = require("./routes/productionreal");
app.use("/api/production-real", productionRealRoutes);
app.use("/api/allowance-justification", require("./routes/allowanceJustification"));

// Customer Order routes
const customerOrderRoutes = require("./routes/customerOrders");
app.use("/api/customer-orders", customerOrderRoutes);
app.use("/api/archives", require("./routes/archiveRoutes"));

app.use("/api/production", require("./routes/productionRoutes"));
// ================== TEST ROUTE ==================
app.get("/", (req, res) => {
  res.send("ERP WorkOrder API Running...");
});

const dispatchRoutes = require("./routes/dispatchRoutes");

app.use("/api/dispatch", dispatchRoutes);

const materialRoutes = require("./routes/material");
app.use("/api/master", materialRoutes);

const machineStatusRoutes = require("./routes/machineStatusRoutes");

app.use("/api/printing-instructions", require("./routes/printingInstructions"));
app.use("/api/master", require("./routes/innerPacking"));

app.use("/api/master/machine-status", machineStatusRoutes);
const manualBoxRoutes = require("./routes/manualBox");
app.use("/api/manual-box", manualBoxRoutes);
const scanLogRouter = require("./routes/scanLog");
app.use("/api/scan-log", scanLogRouter);
const productionMachineStatusRoutes = require("./routes/productionMachineStatus");
app.use(
  "/api/production-machine-status",
  productionMachineStatusRoutes
);
const paperSizePrinterRoutes = require("./routes/paperSizePrinterRoutes");
app.use("/api/master", paperSizePrinterRoutes);
const shreddingRoutes = require("./routes/shreddingRoutes");
app.use("/api/shredding", shreddingRoutes);

const inwardRoutes = require("./routes/inwardRegisterRoutes");
app.use("/api/inward-register", inwardRoutes);
const preprocessRoutes = require("./routes/Preprocessroutes");
app.use("/api/production-log", require("./routes/productionLogRoutes"));
app.use("/api/preprocess", preprocessRoutes);
const artworkRoutes = require("./routes/Artworkroutes");
app.use("/api/artwork", artworkRoutes);
app.use("/api/platerequest", require("./routes/Platerequest"));
const ocrHandwritingRoutes = require("./routes/Ocrhandwriting"); // adjust path to wherever you save the file
app.use(ocrHandwritingRoutes);
const billingReportRoutes = require("./routes/billingReport"); // adjust filename/path if different
app.use("/api/billing-report", billingReportRoutes);
const inventoryDashboardRoutes = require("./routes/Inventorydashboard");
app.use("/api/inventory-dashboard", inventoryDashboardRoutes);
app.use("/api/rir", require("./routes/receivingInspection"));
app.use("/api/calibration", require("./routes/Calibrationroutes"));
const clickReportRoutes = require("./routes/Clickreport");
app.use("/api/click-report", clickReportRoutes);
app.use("/api/master/gst", require("./routes/gstMaster"));
app.use("/api/numbering-jobs", require("./routes/Numberingjobs"));
app.use("/api/numbering-templates", require("./routes/Numberingtemplates"));

app.use("/api/mail-settings", require("./routes/mailSettingsRoutes"));
app.use("/api/csat", require("./routes/csatRoutes"));
app.use("/api/customer-onboarding", require("./routes/customerOnboarding"));
const supplierRoutes = require("./routes/supplierRoutes");
app.use("/api/master/suppliers", supplierRoutes);
app.use("/api/master/impression-waste", require("./routes/impressionWasteRoutes"));

app.use("/api/master/item-stages", require("./routes/itemStages"));
app.use("/api/tracking", require("./routes/tracking"));

const summaryDisplayRoutes = require("./routes/summaryDisplay");
app.use("/api/summary-display", summaryDisplayRoutes);
app.use("/api/indent-routing", require("./routes/indentRouting"));
app.use("/api/job-validation", require("./routes/Jobvalidation"));

const rawMaterialIndentRoutes = require("./routes/Rawmaterialindent");
app.use("/api/raw-material-indent", rawMaterialIndentRoutes);
app.use("/api/messenger", require("./routes/Chatmessenger"));
app.use("/api/paper-group", require("./routes/paperGroup"));
app.use("/api/form-responses", require("./routes/formResponses"));
app.use("/api/card-tracker", require("./routes/cardTracker"));
app.use("/api/sap-upload", require("./routes/sapUpload"));
app.use("/api/sap-reports", require("./routes/sapReports"));
app.use("/api/sap-admin", require("./routes/sapAdmin"));
app.use("/api/sap-code-requests", require("./routes/sapCodeRequests"));
app.use("/api/record-chat", require("./routes/recordChat"));
// ================== START SERVER ==================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => 
  console.log(`🚀 Server running on port ${PORT}`)
);

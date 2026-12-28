const mongoose = require("mongoose");

const allowanceJustificationSchema = new mongoose.Schema(
  {
    // EFI work order numbers can contain letters; old numeric values stay in MongoDB
    // and are compared through their string form in lookups.
    workOrder: { type: String, required: true },
    activityId: { type: mongoose.Schema.Types.ObjectId, ref: "ActivityMaster", required: true },
    activityName: { type: String, default: "" },
    machineName: { type: String, default: "" },
    checkType: { type: String, required: true }, // "IMPRESSION" or "QTY"

    customerName: { type: String, default: "" },
    jobDescription: { type: String, default: "" },
    productType: { type: String, default: "" },
    productionDate: { type: Date },
    shift: { type: String, default: "" },
    productionUps: { type: Number },
    lastEntryId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductionReal" },

    plannedValue: { type: Number, default: 0 },
    allowancePercent: { type: Number, default: 0 },
    allowedLimit: { type: Number, default: 0 },
    totalValue: { type: Number, default: 0 },
    excess: { type: Number, default: 0 },

    enteredBy: { type: String, default: "" },
    enteredById: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    userLocations: [{ type: String }],

    status: { type: String, default: "PENDING" }, // PENDING / JUSTIFIED
    justification: { type: String, default: "" },
    justifiedBy: { type: String, default: "" },
    justifiedAt: { type: Date },
  },
  { timestamps: true }
);

allowanceJustificationSchema.index({ workOrder: 1, activityId: 1, checkType: 1 });
allowanceJustificationSchema.index({ status: 1, updatedAt: -1 });

module.exports = mongoose.model("AllowanceJustification", allowanceJustificationSchema);

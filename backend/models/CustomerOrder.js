const mongoose = require("mongoose");

const customerOrderSchema = new mongoose.Schema(
  {
    purchaseOrderNo: {
      type: String,
      required: false
    },
    poDate: {
      type: Date,
      required: false
    },
    expectedDeliveryDate: {
      type: Date,
      required: false
    },
    productCode: {
      type: Number,
      required: true
    },
    materialType: String,
    grade: { type: String, default: "" },
    description: String,
    customerName: String,
    colorFront: {
      type: String,
      default: ""
    },
    colorBack: {
      type: String,
      default: ""
    },
    wasteQty: {
      type: Number,
      default: 0
    },
    jobSize: {
      type: String,
      default: ""
    },
    inkDetails: {
      type: String,
      default: ""
    },
    quantity: {
      type: Number,
      required: true
    },
    orderWastePct: {
      type: Number,
      default: 0
    },
    estimatedCost: {
      type: Number,
      default: 0
    },
    location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LocationMaster",
      required: true
    },
    locationSplits: [
      {
        _id: false,
        location: { type: mongoose.Schema.Types.ObjectId, ref: "LocationMaster" },
        locationName: { type: String, default: "" },
        quantity: { type: Number, default: 0 },
        deliveryDate: { type: Date, default: null }
      }
    ],
    supplierSplits: [{ _id: false, name: String, baseQty: Number, quantity: Number, wastePct: Number }],
    orderType: {
      type: String,
      enum: ["Inhouse", "Out Source"]
    },
    orderNature: {
      type: String,
      enum: ["", "Fresh", "Repeated"],
      default: ""
    },
    remarks: {
      type: String,
      default: ""
    },
    remarks2: {
      type: String,
      default: ""
    },
    finish: {
      type: String,
      default: ""
    },
      sampleType: { type: String, default: "" },
        artwork: { fileName: { type: String, default: "" }, filePath: { type: String, default: "" } },
    lamination: { type: String, default: "" },
    jobNo: { type: String, default: "" },
    paperGroup: { type: String, default: "" },
    paperSize:  { type: String, default: "" },
    millName:   { type: String, default: "" },
    gsm:        { type: String, default: "" },
    specification: {
      type: String,
      default: ""
    },
    ticketNo: {
      type: String,
      default: ""
    },
    attachment: {
      type: String,
      default: ""
    },
    itemPdfPath: {
      type: String,
      default: ""
    },
    user: {
      type: String,
      default: ""
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    userLocations: [
      {
        type: String,
        trim: true
      }
    ],
    indentNo: {
      type: String,
      default: ""
    },

    source: {
      type: String,
      enum: ["newIndent", "purchaseOrder"],
      default: "purchaseOrder"
    },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: String, default: "" },
    status: {
      type: String,
      enum: [
        "NEW_INDENT",
        "ORDER_RECEIVED",
        "ARTWORK_REJECTED_BY_PLANNER",
        "ARTWORK_RETURNED",
        "PLANNED",
        "IN_PRODUCTION",
        "QUALITY_CHECK",
        "DISPATCHED",
        "DELIVERED"
      ],
      default: "NEW_INDENT"
    },
    plannerArtworkStatus: { type: String, enum: ["Not Required", "Pending", "Approved", "Rejected"], default: "Approved" },
    plannerArtworkReviewedBy: { type: String, default: "" },
    plannerArtworkReviewedAt: { type: Date, default: null },
    plannerArtworkComment: { type: String, default: "" },
    orderManagementArtworkComment: { type: String, default: "" },
    orderManagementArtworkReviewedBy: { type: String, default: "" },
    orderManagementArtworkReviewedAt: { type: Date, default: null },
    artworkReturnedBy: { type: String, default: "" },
    artworkReturnedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

customerOrderSchema.index({ createdAt: -1 });
customerOrderSchema.index({ orderType: 1, createdAt: -1 }); // ticket number generation
customerOrderSchema.index({ productCode: 1, createdAt: -1 });
customerOrderSchema.index({ customerName: 1, createdAt: -1 });
customerOrderSchema.index({ poDate: 1, createdAt: -1 });
customerOrderSchema.index({ location: 1 }); 
customerOrderSchema.index({ purchaseOrderNo: 1 });
customerOrderSchema.index({ indentNo: 1 });
customerOrderSchema.index({ ticketNo: 1 });
module.exports = mongoose.model("CustomerOrder", customerOrderSchema);

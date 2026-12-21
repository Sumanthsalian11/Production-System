const mongoose = require("mongoose");

const IndentItemSchema = new mongoose.Schema({
  productCode:  { type: String, default: "" }, // optional for Sample Requests (the route checks it for production indents)
  materialType: { type: String, default: "" },
  grade:        { type: String, default: "" },
  description:  { type: String, default: "" },
  customerName: { type: String, default: "" },
  colorFront:   { type: String, default: "" },
  colorBack:    { type: String, default: "" },
  wasteQty:     { type: String, default: "" },
  jobSize:      { type: String, default: "" },
  inkDetails:   { type: String, default: "" },
  quantity:     { type: Number, required: true },
  deliveryDate: { type: Date },
  unitRate:     { type: Number, default: 0 },
  remark:       { type: String, default: "" },
  specification: { type: String, default: "" },

  // ===== NEW FIELDS =====
  lamination:          { type: String, default: "" },
  finish:              { type: String, default: "" },
  jobNo:               { type: String, default: "" },
  soNo:                { type: String, default: "" },
  soDate:               { type: Date },
  sampleType: {
    type: String,
    enum: ["", "Offset", "Digital"],
    default: ""
  },
  costingConfirmation: { type: String, default: "" },
  customerPoNo:        { type: String, default: "" },
  customerPoDate:       { type: Date },
  typeOfBilling: {
    type: String,
    enum: ["", "Billing", "Kit Billing"],
    default: ""
  },

  // ===== UPLOADED DOCUMENTS =====
  customerCopy: {
    fileName: { type: String, default: "" },
    filePath: { type: String, default: "" }
  },
  artwork: {
    fileName: { type: String, default: "" },
    filePath: { type: String, default: "" }
  },
  itemPdfPath: { type: String, default: "" },

  // ===== PAPER DETAILS =====
  millName:   { type: String, default: "" },
  paperGroup: { type: String, default: "" },
  paperSize:  { type: String, default: "" },
  gsm:        { type: String, default: "" },

  // ===== SAMPLE REQUEST =====
  sampleRequestType:     { type: String, default: "" },   // new | design | product
  provisionalCustomerId: { type: String, default: "" },
  productFamily:         { type: String, default: "" },   // Secure cards (EMV/ metal) | VDP (cheque/statement)
  physicalReference:     { type: String, default: "" },   // Yes | No
  expectedOrderValue:    { type: String, default: "" },

  // ===== ARTWORK MANAGEMENT (versions) =====
  artworkVersions: [
    {
      version:    { type: Number },
      fileName:   { type: String, default: "" },
      filePath:   { type: String, default: "" },
      note:       { type: String, default: "" },
      status:     { type: String, enum: ["Pending", "Approved", "Rejected", "Superseded"], default: "Pending" },
      comment:    { type: String, default: "" },
      uploadedBy: { type: String, default: "" },
      uploadedAt: { type: Date, default: Date.now },
      reviewedBy: { type: String, default: "" },
      reviewedAt: { type: Date },
    },
  ],
});

const IndentRequestSchema = new mongoose.Schema(
  {
    indentNo:   { type: String, unique: true },
    items:      [IndentItemSchema],
    location:   { type: mongoose.Schema.Types.ObjectId, ref: "LocationMaster" },
    user:       { type: String },
    userEmail: { type: String, default: "" },
    userId:     { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    userLocations: [{ type: String }],

    status: {
      type: String,
      enum: ["PENDING_PO", "APPROVED", "REJECTED", "SAMPLE_REQUESTED"],
      default: "PENDING_PO",
    },

    indentType: { type: String, enum: ["production", "sample"], default: "production" },
groupId: { type: String, default: "" },
    orderType:  { type: String, default: "" },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: String, default: "" },

    // ===== TRACKING =====
    trackLog: [
      {
        _id: false,
        stage: { type: String },
        at:    { type: Date, default: Date.now },
        by:    { type: String, default: "" },
        note:  { type: String, default: "" },
      },
    ],
    holdReason: { type: String, default: "" },
    checkStatus: { type: String, enum: ["", "Pending from Costing", "Pending from Finance"], default: "" },
    checkTrail: [
      {
        _id: false,
        from: { type: String, default: "" },
        to: { type: String, default: "" },
        remark: { type: String, default: "" },
        by: { type: String, default: "" },
        at: { type: Date, default: Date.now },
      },
    ],
    approvedAt: { type: Date },

    // ===== NEED MORE INFO (reviewer <-> indenter chat) =====
    infoState: { type: String, enum: ["", "WAITING_INDENTER", "REPLIED"], default: "" },
    infoThread: [
      {
        _id: false,
        from: { type: String, enum: ["reviewer", "indenter"] },
        by:   { type: String, default: "" },
        text: { type: String, default: "" },
        at:   { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

IndentRequestSchema.index({ createdAt: -1 });
IndentRequestSchema.index({ user: 1, createdAt: -1 });
IndentRequestSchema.index({ user: 1, status: 1, createdAt: -1 });
IndentRequestSchema.index({ location: 1, createdAt: -1 });
IndentRequestSchema.index({ indentType: 1, createdAt: -1 });
IndentRequestSchema.index({ status: 1, createdAt: -1 });
IndentRequestSchema.index({ groupId: 1 });
IndentRequestSchema.index({ "items.productCode": 1 });

module.exports = mongoose.model("IndentRequest", IndentRequestSchema);

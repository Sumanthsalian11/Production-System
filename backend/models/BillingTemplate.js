// models/BillingTemplate.js
// Master data for the "Summary" sheet (Type rows, BINs, flags, billing description, rate).
// Uploaded once from last month's billing workbook; re-upload only when types/BINs/rates change.
const mongoose = require('mongoose');

const TemplateRowSchema = new mongoose.Schema(
  {
    srNo: Number,
    binText: String,             // as written, e.g. "516640, 401780 & 401704"
    bins: [String],              // parsed from binText
    type: String,                // e.g. "Coral paywave (DI)"
    personalization: String,
    fulfillment: String,
    personalizedInsert: Number,
    nonPersonalizedInsert: Number,
    tapeSticking: String,
    baseLetter: String,
    plasticEnvelope: String,
    imagePrinting: String,
    tc: String,
    code: String,
    remarks: String,             // column Q  (e.g. "DI  Personalisation & Fulfillment+Base Letter")
    billingDesc: String,         // column R  (Desription for billing)
    rate: Number,                // column S
  },
  { _id: false }
);

const BillingTemplateSchema = new mongoose.Schema(
  {
    name: String,                // uploaded file name
    bank: { type: String, default: 'ICICI Debit' },
    active: { type: Boolean, default: true },
    rows: [TemplateRowSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('BillingTemplate', BillingTemplateSchema);
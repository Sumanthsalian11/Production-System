const mongoose = require("mongoose");

// Shared (default) movement classification rules. A bank/product template can have its own copy in SapTemplate.ruleSet.
const SapRuleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true }, // rc, dg, wa, tr or a custom key
    name: { type: String, required: true },              // report category name
    mt: { type: String, default: "" },
    fr: { type: String, default: "" },
    to: { type: String, default: "" },
    st: { type: String, default: "" },
    columns: { type: [{ _id: false, key: String, label: String }], default: [] },
    hiddenColumns: { type: [String], default: [] },
    rows: { type: [mongoose.Schema.Types.Mixed], default: [] },
    order: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "sap_rules" }
);

module.exports = mongoose.models.SapRule || mongoose.model("SapRule", SapRuleSchema);

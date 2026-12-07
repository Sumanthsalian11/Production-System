const mongoose = require("mongoose");

const laminationMasterSchema = new mongoose.Schema(
  { name: { type: String, required: true, trim: true } },
  { timestamps: true }
);

module.exports = mongoose.model("LaminationMaster", laminationMasterSchema);

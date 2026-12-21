const mongoose = require("mongoose");

const gradeMasterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }
  },
  { timestamps: true }
);

module.exports = mongoose.model("GradeMaster", gradeMasterSchema);

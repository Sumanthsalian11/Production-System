const mongoose = require("mongoose");

const PlateShreddingSchema = new mongoose.Schema(
  {
    efiWoNumber: { type: Number, required: true },
    plateRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Platerequest",
      required: true,
    },
    requestNo: { type: String, default: "" },
    machine: { type: String, default: "" },
    qty: { type: Number, required: true, min: 1 },
    reason: { type: String, default: "" },
    shreddingDate: { type: Date, required: true },
    planningUser: { type: String, required: true },
  },
  { timestamps: true }
);

PlateShreddingSchema.index({ efiWoNumber: 1, shreddingDate: -1 });
PlateShreddingSchema.index({ plateRequestId: 1 });

module.exports = mongoose.model("PlateShredding", PlateShreddingSchema);
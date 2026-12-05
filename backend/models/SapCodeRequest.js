const mongoose = require("mongoose");

// A request raised from Order Management when the order type's product code series is missing.
// The SAP team enters the new code, which is then added to Item Master for Order Management.
const sapCodeRequestSchema = new mongoose.Schema(
  {
    indentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "IndentRequest" }],
    indentNos: [{ type: String }],
    groupId: { type: String, default: "" },
    indentType: { type: String, default: "production" },

    customerName: { type: String, default: "" },
    description: { type: String, default: "" },
    materialType: { type: String, default: "" },
    jobSize: { type: String, default: "" },
    currentCode: { type: String, default: "" },
    quantity: { type: Number, default: 0 },
    locations: [
      {
        _id: false,
        name: { type: String, default: "" },
        quantity: { type: Number, default: 0 },
        deliveryDate: { type: Date, default: null }
      }
    ],

    // full copy of the indent form (without artwork files) so the SAP team sees everything
    item: { type: mongoose.Schema.Types.Mixed, default: {} },

    orderType: { type: String, enum: ["Inhouse", "Out Source"], default: "Out Source" },
    requestedBy: { type: String, default: "" },

    status: { type: String, enum: ["PENDING", "ASSIGNED"], default: "PENDING" },
    productCode: { type: String, default: "" },
    assignedBy: { type: String, default: "" },
    assignedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

sapCodeRequestSchema.index({ status: 1, createdAt: -1 });
sapCodeRequestSchema.index({ indentIds: 1 });
sapCodeRequestSchema.index({ createdAt: -1 });
sapCodeRequestSchema.index({ indentNos: 1 });
sapCodeRequestSchema.index({ currentCode: 1 });
sapCodeRequestSchema.index({ productCode: 1 });

module.exports = mongoose.model("SapCodeRequest", sapCodeRequestSchema);

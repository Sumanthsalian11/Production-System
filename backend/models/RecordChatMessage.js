const mongoose = require("mongoose");

// one message in the chat of one record (an indent, or an order that has no indent)
const recordChatMessageSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, index: true }, // indentNo, or "ORD_<order id>"
    text: { type: String, default: "", trim: true, maxlength: 2000 },
    by: { type: String, default: "" },
    byUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    byRole: { type: String, default: "" },
    sourceModule: { type: String, default: "" },
    byLocation: { type: String, default: "" },
    deliveredAt: { type: Date, default: null },
    readAt: { type: Date, default: null },
    // attachment (optional)
    fileName: { type: String, default: "" },  // original name, shown to users
    filePath: { type: String, default: "" },  // /api/record-chat/file/<stored name>
    fileSize: { type: Number, default: 0 }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

recordChatMessageSchema.index({ key: 1, createdAt: 1 });

module.exports = mongoose.model("RecordChatMessage", recordChatMessageSchema);

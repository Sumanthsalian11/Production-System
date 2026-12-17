const mongoose = require("mongoose");

const recordChatThreadSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, index: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  ownerName: { type: String, default: "" },
  counterpartId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  counterpartName: { type: String, default: "" },
  mailSubject: { type: String, default: "" },
  mailMessageIds: { type: [String], default: [] }
}, { timestamps: true });

module.exports = mongoose.model("RecordChatThread", recordChatThreadSchema);

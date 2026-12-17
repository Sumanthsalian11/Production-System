const cron = require("node-cron");
const MailSettings = require("../models/MailSettings");
const RecordChatMessage = require("../models/RecordChatMessage");
const RecordChatThread = require("../models/RecordChatThread");
const User = require("../models/User");
const sendMail = require("../utils/mailSender");

const pad = (n) => String(n).padStart(2, "0");
const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const unique = (values) => [...new Set((values || []).map((x) => String(x || "").trim().toLowerCase()).filter(Boolean))];
const digestDate = (date) => `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;
let lastRunKey = "";

function digestHtml(groups, from, to) {
  const sections = groups.map(({ key, messages }) => `
    <section style="margin:0 0 24px;padding:16px;border:1px solid #d8e2e8;border-radius:10px">
      <h3 style="margin:0 0 10px;color:#075e54">${escapeHtml(key)}</h3>
      ${messages.map((m) => `
        <div style="padding:8px 0;border-top:1px solid #edf1f3">
          <strong>${escapeHtml(m.by || "User")}</strong>
          <span style="color:#687780;font-size:12px"> · ${escapeHtml(new Date(m.createdAt).toLocaleString("en-IN"))}</span>
          <div style="margin-top:4px;white-space:pre-wrap">${escapeHtml(m.text || (m.fileName ? `Attachment: ${m.fileName}` : "Attachment"))}</div>
          ${m.fileName && m.text ? `<div style="color:#687780;font-size:12px">Attachment: ${escapeHtml(m.fileName)}</div>` : ""}
        </div>`).join("")}
    </section>`).join("");
  return `<div style="font-family:Arial,sans-serif;color:#25343b;max-width:760px;margin:auto">
    <h2 style="color:#075e54">Production Management System — Order Update Digest</h2>
    <p>Messages from ${escapeHtml(from.toLocaleString("en-IN"))} to ${escapeHtml(to.toLocaleString("en-IN"))}.</p>
    ${sections}
  </div>`;
}

async function sendParticipantDigests(groups, ccEmails, from, to) {
  const keys = groups.map((g) => g.key);
  const threads = await RecordChatThread.find({ key: { $in: keys } }).lean();
  const ids = [...new Set(threads.flatMap((t) => [t.ownerId, t.counterpartId].filter(Boolean).map(String)))];
  const users = await User.find({ _id: { $in: ids } }).select("email").lean();
  const emailById = new Map(users.map((u) => [String(u._id), String(u.email || "").toLowerCase()]));
  const threadByKey = new Map(threads.map((t) => [t.key, t]));

  for (const group of groups) {
    const thread = threadByKey.get(group.key);
    const toEmails = unique([thread?.ownerId, thread?.counterpartId].filter(Boolean).map((id) => emailById.get(String(id))));
    if (!toEmails.length) continue;
    const cc = unique(ccEmails).filter((email) => !toEmails.includes(email));
    await sendMail({
      to: toEmails,
      cc,
      subject: `Production Management System — Order Update Digest — ${digestDate(to)} — ${group.key}`,
      html: digestHtml([group], from, to),
    });
  }
}

cron.schedule("* * * * *", async () => {
  try {
    const settings = await MailSettings.findOne({ key: "recordChat" }).lean();
    if (settings?.dailyEnabled === false) return;
    const sendTime = settings?.sendTime || "15:00";
    const now = new Date();
    const nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    if (nowHM !== sendTime) return;
    const runKey = `${now.toDateString()} ${sendTime}`;
    if (lastRunKey === runKey) return;
    lastRunKey = runKey;

    const [hours, minutes] = sendTime.split(":").map(Number);
    const to = new Date(now);
    to.setHours(hours, minutes, now.getSeconds(), now.getMilliseconds());
    const from = new Date(to);
    from.setDate(from.getDate() - 1);

    const messages = await RecordChatMessage.find({ createdAt: { $gte: from, $lt: to } })
      .sort({ key: 1, createdAt: 1 }).lean();
    if (!messages.length) return;
    const byKey = new Map();
    messages.forEach((message) => {
      if (!byKey.has(message.key)) byKey.set(message.key, []);
      byKey.get(message.key).push(message);
    });
    const groups = [...byKey].map(([key, rows]) => ({ key, messages: rows }));
    const toEmails = unique(settings?.toEmails);
    const ccEmails = unique(settings?.ccEmails);

    if (toEmails.length || ccEmails.length) {
      const toList = toEmails.length ? toEmails : ccEmails;
      const ccList = toEmails.length ? ccEmails.filter((email) => !toEmails.includes(email)) : [];
      await sendMail({
        to: toList,
        cc: ccList,
        subject: `Production Management System — Order Update Digest — ${digestDate(to)}`,
        html: digestHtml(groups, from, to),
      });
    } else {
      await sendParticipantDigests(groups, [], from, to);
    }
    console.log(`Record chat daily digest sent for ${groups.length} chat(s).`);
  } catch (err) {
    console.error("RECORD CHAT DAILY MAIL ERROR:", err);
  }
});

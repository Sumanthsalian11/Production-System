const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",

  // host: "172.17.1.10",
  // port: 25,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
   tls: {
    rejectUnauthorized: false,
  },
});

const sendMail = async ({
  to,
  cc,
  subject,
  html,
  messageId,
  inReplyTo,
  references,
  attachments = [],
}) => {
  try {
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: Array.isArray(to) ? to.join(",") : to,
      cc: Array.isArray(cc) ? cc.join(",") : cc,
      subject,
      ...(messageId ? { messageId } : {}),
      ...(inReplyTo ? { inReplyTo } : {}),
      ...(references?.length ? { references } : {}),
        html,
      text: String(html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      attachments,
    });

    console.log("✅ Email sent successfully.");
  } catch (err) {
    console.error("❌ Email Error:", err);
    throw err;
  }
};

module.exports = sendMail;

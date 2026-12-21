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
    const bodyHtml = String(html || "");
    const signatureHtml = '<p style="margin-top:24px">Regards,<br/>Production Management System</p>';
    const finalHtml = /Regards,\s*<br\s*\/?\s*>\s*Production Management System/i.test(bodyHtml)
      ? bodyHtml
      : /<\/body>/i.test(bodyHtml)
      ? bodyHtml.replace(/<\/body>/i, `${signatureHtml}</body>`)
      : /<\/html>/i.test(bodyHtml)
      ? bodyHtml.replace(/<\/html>/i, `${signatureHtml}</html>`)
      : `${bodyHtml}${signatureHtml}`;
    const plainBody = finalHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: Array.isArray(to) ? to.join(",") : to,
      cc: Array.isArray(cc) ? cc.join(",") : cc,
      subject,
      ...(messageId ? { messageId } : {}),
      ...(inReplyTo ? { inReplyTo } : {}),
      ...(references?.length ? { references } : {}),
      html: finalHtml,
      text: plainBody,
      attachments,
    });

    console.log("✅ Email sent successfully.");
  } catch (err) {
    console.error("❌ Email Error:", err);
    throw err;
  }
};

module.exports = sendMail;

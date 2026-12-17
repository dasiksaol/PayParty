// Sends email through SMTP (e.g. a Gmail account with an app password).
// Needs in .env / Render:  SMTP_USER, SMTP_PASS   (optional: SMTP_HOST, SMTP_PORT, MAIL_FROM)
// Without SMTP settings, emails are printed in the server terminal instead (handy for local testing).
let transporter = null;

function getTransporter() {
    if (transporter) return transporter;
    const nodemailer = require('nodemailer');
    const port = Number(process.env.SMTP_PORT) || 465;
    transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port,
        secure: port === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    return transporter;
}

async function sendMail({ to, subject, text, html }) {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        console.log(`\n[email not sent: SMTP is not set up]\nTo: ${to}\nSubject: ${subject}\n${text}\n`);
        return;
    }
    await getTransporter().sendMail({
        from: process.env.MAIL_FROM || `PayParty <${process.env.SMTP_USER}>`,
        to,
        subject,
        text,
        html,
    });
}

module.exports = { sendMail };

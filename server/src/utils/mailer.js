// Sends PayParty emails (used by "Forgot password").
// Pick ONE way in .env / Render:
//   1. Brevo email API (works on Render's free plan, which blocks normal email ports):
//        BREVO_API_KEY, MAIL_FROM_EMAIL (a sender you verified in Brevo)
//   2. SMTP, e.g. Gmail with an app password (fine on your own computer):
//        SMTP_USER, SMTP_PASS   (optional: SMTP_HOST, SMTP_PORT)
// Optional for both: MAIL_FROM_NAME (default "PayParty").
// With neither set, emails are printed in the server terminal instead (handy for local testing).
const TIMEOUT_MS = 10000; // give up after 10 seconds instead of hanging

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
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: TIMEOUT_MS,
    });
    return transporter;
}

async function sendWithBrevo({ to, subject, text, html }) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            'api-key': process.env.BREVO_API_KEY,
            'content-type': 'application/json',
            accept: 'application/json',
        },
        body: JSON.stringify({
            sender: {
                name: process.env.MAIL_FROM_NAME || 'PayParty',
                email: process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER,
            },
            to: [{ email: to }],
            subject,
            textContent: text,
            htmlContent: html || undefined,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
        throw new Error(`Brevo answered ${res.status}: ${await res.text()}`);
    }
}

async function sendMail({ to, subject, text, html }) {
    if (process.env.BREVO_API_KEY) {
        return sendWithBrevo({ to, subject, text, html });
    }
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        console.log(`\n[email not sent: no email service set up]\nTo: ${to}\nSubject: ${subject}\n${text}\n`);
        return;
    }
    await getTransporter().sendMail({
        from: `${process.env.MAIL_FROM_NAME || 'PayParty'} <${process.env.SMTP_USER}>`,
        to,
        subject,
        text,
        html,
    });
}

module.exports = { sendMail };

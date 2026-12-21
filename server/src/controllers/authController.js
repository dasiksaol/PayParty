const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { sendMail } = require('../utils/mailer');
const { syncMemberNames } = require('../utils/names');
const { verifyGoogleToken } = require('../utils/google');

const RESET_MINUTES = 30;

function signToken(user) {
    return jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function publicUser(user) {
    return { id: user._id, name: user.name, email: user.email };
}

function checkPassword(password) {
    if (typeof password !== 'string' || password.length < 8) {
        throw new AppError('Password must be at least 8 characters', 400);
    }
}

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

exports.register = async (req, res) => {
    const { name, email, password } = req.body;
    checkPassword(password);
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
};

exports.login = async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        throw new AppError('Email and password are required', 400);
    }
    const user = await User.findOne({
        email: String(email).toLowerCase().trim(),
    }).select('+passwordHash');
    // Accounts made with Google have no password until they set one
    const ok = user && user.passwordHash && (await bcrypt.compare(String(password), user.passwordHash));
    if (!ok) throw new AppError('Invalid email or password', 401);
    // Fix up older parties that still show a typed name for me (runs in the background)
    syncMemberNames(user).catch((err) => console.error('Could not sync names:', err.message));
    res.json({ token: signToken(user), user: publicUser(user) });
};

// GET /auth/config  public settings the login page needs (the Google client id is not a secret)
exports.config = (req, res) => {
    res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null });
};

// POST /auth/google  { credential }  "Sign in with Google"
// Google tells us the (verified) email; same email = same PayParty account.
exports.google = async (req, res) => {
    const credential = String(req.body?.credential ?? '');
    if (!credential) throw new AppError('Google sign-in failed. Try again.', 400);
    const profile = await verifyGoogleToken(credential); // throws 401/503 on problems

    let user = await User.findOne({ email: profile.email });
    if (!user) {
        user = await User.create({
            name: (profile.name || profile.email.split('@')[0]).slice(0, 40),
            email: profile.email,
            googleId: profile.sub,
        });
    } else if (!user.googleId) {
        user.googleId = profile.sub;
        await user.save();
    }
    syncMemberNames(user).catch((err) => console.error('Could not sync names:', err.message));
    res.json({ token: signToken(user), user: publicUser(user) });
};

exports.me = async (req, res) => {
    res.json(publicUser(req.user));
};

// Step 1: "I forgot my password" -> email a one-time link.
// Always answers the same way, so nobody can use it to check which emails have accounts.
exports.forgotPassword = async (req, res) => {
    const email = String(req.body?.email ?? '').toLowerCase().trim();
    if (!email) throw new AppError('Email is required', 400);

    const user = await User.findOne({ email });
    if (user) {
        const token = crypto.randomBytes(32).toString('hex'); // goes in the email only
        user.resetTokenHash = hashToken(token); // the database only keeps a hash
        user.resetTokenExpires = new Date(Date.now() + RESET_MINUTES * 60 * 1000);
        await user.save();

        const appUrl = (process.env.APP_URL || 'http://localhost:4200').replace(/\/$/, '');
        const link = `${appUrl}/reset-password?token=${token}`;
        // Send in the background: the page answers right away (and just as fast
        // for unknown emails), and a slow email service can't make it hang.
        sendMail({
                to: user.email,
                subject: 'Reset your PayParty password',
                text:
                    `Hi ${user.name},\n\nUse this link to choose a new PayParty password. ` +
                    `It works once and expires in ${RESET_MINUTES} minutes:\n\n${link}\n\n` +
                    `If you didn't ask for this, you can ignore this email.`,
                html:
                    `<p>Hi ${escapeHtml(user.name)},</p>` +
                    `<p>Use this link to choose a new PayParty password. It works once and expires in ${RESET_MINUTES} minutes:</p>` +
                    `<p><a href="${link}">Reset my password</a></p>` +
                    `<p>If you didn't ask for this, you can ignore this email.</p>`,
        }).catch((err) => console.error('Could not send reset email:', err.message));
    }

    res.json({ message: 'If an account uses that email, we sent a link to reset the password.' });
};

// Step 2: the link's page sends the token + a new password
exports.resetPassword = async (req, res) => {
    const { token, password } = req.body ?? {};
    if (!token) throw new AppError('This reset link is invalid or has expired', 400);
    checkPassword(password);

    const user = await User.findOne({
        resetTokenHash: hashToken(token),
        resetTokenExpires: { $gt: new Date() },
    });
    if (!user) throw new AppError('This reset link is invalid or has expired', 400);

    user.passwordHash = await bcrypt.hash(password, 10);
    user.resetTokenHash = undefined; // the link only works once
    user.resetTokenExpires = undefined;
    user.passwordChangedAt = new Date(); // logs out old sessions on other devices
    await user.save();

    res.json({ token: signToken(user), user: publicUser(user) });
};

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Shared with the profile controller (change password gives a fresh token)
exports.signToken = signToken;
exports.publicUser = publicUser;

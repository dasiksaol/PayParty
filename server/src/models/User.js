const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Name is required'],
            trim: true,
            maxlength: [40, 'Name must be 40 characters or fewer'],
        },

        email: {
            type: String,
            required: [true, 'Email is required'],
            unique: true,
            lowercase: true,
            trim: true,
            match: [/^\S+@\S+\.\S+$/, 'Email is not valid'],
        },

        // Empty for people who only ever signed in with Google (they can set one later)
        passwordHash: {
            type: String,
            select: false,
        },

        // Google account id ("sub"), set the first time someone uses Sign in with Google
        googleId: { type: String, select: false },

        // Forgot password: we store only a hash of the emailed token
        resetTokenHash: { type: String, select: false },
        resetTokenExpires: { type: Date, select: false },

        // How friends can pay me (shown in parties I'm in)
        payNote: { type: String, trim: true, maxlength: 200, default: '' }, // e.g. "ABA 000 123 456"
        payLinks: {
            type: [{ _id: false, label: String, url: String }],
            default: [],
        },
        // QR code pictures (data URLs), each with a name like "ABA" or "Wing"
        payQrs: {
            type: [{ label: { type: String, trim: true, maxlength: 30 }, image: String }],
            default: [],
            select: false,
        },
        payQr: { type: String, select: false }, // old single QR (moved into payQrs when touched)

        // Login tokens issued before this moment stop working (set when the password changes)
        passwordChangedAt: { type: Date },
    },
    { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
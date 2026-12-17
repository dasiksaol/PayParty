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

        passwordHash: {
            type: String,
            required: true,
            select: false,
        },

        // Forgot password: we store only a hash of the emailed token
        resetTokenHash: { type: String, select: false },
        resetTokenExpires: { type: Date, select: false },

        // Login tokens issued before this moment stop working (set when the password changes)
        passwordChangedAt: { type: Date },
    },
    { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
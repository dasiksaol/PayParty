const mongoose = require('mongoose');

const memberSchema = new mongoose.Schema({
    name: {
        type: String, 
        required: [true, 'Member name is required'],
        trim: true,
        maxlength: [40, 'Member name must be 40 characters or fewer'],  
    },
    email: {
            type: String,
            // Not required here so parties made before emails existed still load and save.
            // New members must have one: partyController.cleanMembers checks that.
            lowercase: true,
            trim: true,
            match: [/^\S+@\S+\.\S+$/, 'Member email is not valid'],
    },

    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
    },

    role: {
        type: String,
        enum: ['member', 'mod'],
        default: 'member',
    },
});

const joinRequestSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        requestedAt: {
            type: Date,
            default: Date.now,
        },
    }
)
const partySchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Party name is required'],
            trim: true,
            maxlength: [60, 'Party name must be 60 characters or fewer'],
        },

        members: [memberSchema],

        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },

        inviteCode: {
            type: String,
            unique: true,
            sparse: true,

        },

        inviteExpiresAt: {
            type: Date,
        },

        joinRequests: [joinRequestSchema],

        // Archived parties are hidden in a list and read-only until restored
        archivedAt: {
            type: Date,
            default: null,
        },

        // Who a new receipt item is split between before anyone ticks boxes
        itemDefault: {
            type: String,
            enum: { values: ['everyone', 'none'], message: 'Pick "everyone" or "clear" for new items' },
            default: 'everyone',
        },
    },
    {timestamps: true}  
);

module.exports = mongoose.model('Party', partySchema);
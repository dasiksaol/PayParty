const mongoose = require('mongoose');

const memberSchema = new mongoose.Schema({
    name: {
        type: String, 
        required: [true, 'Member name is required'],
        trim: true,
        maxlength: [40, 'Member name must be 40 characters or fewer'],  
    },
});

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
    },
    {timestamps: true}  
);

module.exports = mongoose.model('Party', partySchema);
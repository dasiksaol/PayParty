const Party = require('../models/Party');
const AppError = require('../utils/AppError');

exports.listParties = async (req, res) => {
    const parties = await Party.find( {owner: req.user._id} ).sort({ createdAt: -1});
    res.json(parties);
};

exports.getParty = async (req, res) => {
    const party = await Party.findOne({ _id: req.params.id, owner: req.user._id })
    if (!party) throw new AppError('Party not found', 404);
    res.json(party);
};

exports.createParty = async(req, res) => {
    const { name, members } = req.body;
    const party = await Party.create({ name, members, owner: req.user._id });
    res.status(201).json(party);
}

exports.updateParty = async (req, res) => {
    const party = await Party.findOne({ Iid: req.params.id, owner: req.user._id });
    if (!party) throw new AppError('Party not found', 404);
    
    const { name, members } = req.body;
    if ( name !== undefined ) party.name = name;
    if ( members !== undefined ) party.members = members;

    await party.save();
    res.json(party);
}

exports.deleteParty = async (req, res) => {
    const party = await Party.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if ( !party ) throw new AppError('Party not found', 404);
    res.status(204).end();
}
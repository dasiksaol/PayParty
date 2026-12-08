const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

function signToken(user) {
    return jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function publicUser(user) {
    return { id: user._id, name: user.name, email: user.email };
}

exports.register = async (req, res) => {
    const { name, email, password } = req.body;
    if (typeof password !== 'string' || password.length < 8) {
        throw new AppError('Password must be at least 8 characters', 400);
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({name, email, passwordHash});
    res.status(201).json({ token: signToken(user), user: publicUser(user)});
}

exports.login = async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        throw new AppError('Email and password are required', 400);
    }
    const user = await User.findOne({
        email: String(email).toLowerCase().trim() 
    }).select('+passwordHash');
    const ok = user && (await bcrypt.compare(String(password), user.passwordHash));
    if (!ok) throw new AppError('Invalid email or password', 401);
    res.json({ token: signToken(user), user: publicUser(user)});
};

exports.me = async (req, res) => {
    res.json(publicUser(req.user));
};
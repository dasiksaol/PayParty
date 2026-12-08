const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

module.exports = async (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token ) {d
        throw new AppError('You must be signed in', 401);
    }

    let payload;
    try {
        payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        throw new AppError('Your session is invalid or has expired', 401);
    }

    const user = await User.findById(payload.id);
    if (!user) throw new AppError('Your account no longer exists', 401);

    req.user = user;
    next();
}
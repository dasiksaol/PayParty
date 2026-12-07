const mongoose = require('mongoose');

async function connectDB(uri) {
    if (!uri) throw new Error('MONGODR_URI is not set');
    await mongoose.connect(uri);
    console.log('Conntected to MongoDB');
}

module.exports = connectDB;
require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT || 3000;

async function start() {
    try {
        await connectDB(process.env.MONGODB_URI);
        app.listen(PORT, () => {
            console.log(`PayParty API is listening on port ${PORT}`);
        });
    }catch (err) {
        console.error('Failed to start server:', err.message);
        process.exit(1);
    }
}

start();
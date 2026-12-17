const express = require('express');
const cors = require('cors');

const app = express();

const partyRoutes = require('./routes/partyRoutes');
const authRoutes = require('./routes/authRoutes');
const inviteRoutes = require('./routes/inviteRoutes');

const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:4200')
    .split(',')
    .map((origin) => origin.trim());

app.use(cors({ origin: allowedOrigins }));
app.use(express.json()); //turn JSON request into req.body

app.get('/api/v1/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.use('/api/v1/parties', partyRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/invites', inviteRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
const express = require('express');
const cors = require('cors');

const app = express();

const partyRoutes = require('./routes/partyRoutes');
const authRoutes = require('./routes/authRoutes');

const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

app.use(cors());    //allow angular app to call 
app.use(express.json()); //turn JSON request into req.body

app.get('/api/v1/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.use('/api/v1/parties', partyRoutes);
app.use('/api/v1/auth', authRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
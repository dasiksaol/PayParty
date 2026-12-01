const express = require('express');
const cors = require('cors');

const app = express();

app.use(cors());    //allow angular app to call 
app.use(express.json()); //turn JSON request into req.body

app.get('/api/v1/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

module.exports = app;
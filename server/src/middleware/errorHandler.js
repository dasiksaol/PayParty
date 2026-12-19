module.exports = (err, req, res, next) => {
    // Mongoose schema validation failed (e.g. a required field is missing)
    if (err.name === 'ValidationError'){
        const details = Object.values(err.errors).map((e) => e.message);
        return res.status(400).json({ error: 'Validation failed', details});
    }

    // A badly formatted MongoDB id, like /parties/abc
    if (err.name === 'CastError') {
        return res.status(400).json({error: `Invalid id: ${err.value}`});
    }

    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({error: 'Request body is not valid JSON'});
    }

    if (err.type === 'entity.too.large') {
        return res.status(413).json({error: 'That is too big to upload. Try a smaller picture.'});
    }

    if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({ error: `That ${field} is already in use`});
    }

    const status = err.statusCode || 500;
    if (status === 500) console.error(err); 
    res.status(status).json({
        error: status === 500 ? 'Something went wrong on the server' : err.message
    });


};
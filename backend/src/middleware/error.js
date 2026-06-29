const logger = require('../lib/logger');

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    if (status >= 500) {
        logger.error('unhandled.error', {
            path: req.path,
            message: err.message,
            stack: err.stack,
        });
    }
    res.status(status).json({ error: err.message || 'Internal server error' });
}

module.exports = { HttpError, errorHandler };

class HttpError extends Error { constructor(status, text) { super(text); this.status = status; } }
module.exports = { HttpError };

// Error helpers: a typed HTTP error, an async wrapper, and the final error handler
// that turns MySQL errors into clear messages instead of crashing the server.

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Wrap async route handlers so a rejected promise reaches the error handler.
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Friendly messages for UNIQUE constraint names / columns that can be duplicated.
const DUPLICATE_MESSAGES = {
  uq_application: 'This applicant already has an application for that program, year and term.',
  email: 'An applicant with that email already exists.',
  username: 'That username is already taken.',
  uq_program: 'A program with that name and degree type already exists.',
  PRIMARY: 'That record already exists.',
};

function translateMysqlError(err) {
  // Error raised by our own trigger (SIGNAL SQLSTATE '45000')
  if (err.sqlState === '45000') return new HttpError(400, err.sqlMessage);

  switch (err.code) {
    case 'ER_DUP_ENTRY': { // 1062
      const key = Object.keys(DUPLICATE_MESSAGES).find(k => err.sqlMessage.includes(k));
      return new HttpError(409, DUPLICATE_MESSAGES[key] || 'That record already exists.');
    }
    case 'ER_NO_REFERENCED_ROW_2': // 1452
      return new HttpError(400, 'The applicant, program, test type or staff member referenced does not exist.');
    case 'ER_ROW_IS_REFERENCED_2': // 1451
      return new HttpError(409, 'This record is still in use and cannot be removed.');
    case 'ER_CHECK_CONSTRAINT_VIOLATED': // 3819 (MySQL)
    case 'ER_CONSTRAINT_FAILED': // 4025 (MariaDB)
      return new HttpError(400, 'A value is outside the allowed range.');
    case 'ER_DATA_TOO_LONG': // 1406
      return new HttpError(400, 'A value is too long.');
    case 'WARN_DATA_TRUNCATED': // 1265, e.g. a status that is not in the ENUM
    case 'ER_TRUNCATED_WRONG_VALUE':
    case 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD':
      return new HttpError(400, 'A value has the wrong format or is not an allowed option.');
    default:
      return null;
  }
}

// 404 for unknown /api routes
function notFound(req, res) {
  res.status(404).json({ error: 'Not found.' });
}

// Final error handler: every thrown error ends up here.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') err = new HttpError(400, 'Request body is not valid JSON.');
  const httpErr = err instanceof HttpError ? err : translateMysqlError(err);
  if (httpErr) {
    const body = { error: httpErr.message };
    if (httpErr.details) body.details = httpErr.details;
    return res.status(httpErr.status).json(body);
  }
  console.error(err); // unexpected: log it, but never send internals to the browser
  res.status(500).json({ error: 'Something went wrong on the server.' });
}

module.exports = { HttpError, asyncHandler, notFound, errorHandler };

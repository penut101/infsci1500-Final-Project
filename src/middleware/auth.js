// Route guards. Put these in front of any route that needs a logged-in staff member.
const { HttpError } = require('../errors');

function requireLogin(req, res, next) {
  if (!req.session.staff) return next(new HttpError(401, 'Please log in.'));
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.staff) return next(new HttpError(401, 'Please log in.'));
  if (req.session.staff.role !== 'admin') return next(new HttpError(403, 'Only administrators can do that.'));
  next();
}

module.exports = { requireLogin, requireAdmin };

// Staff login / logout / "who am I".
const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../database');
const { HttpError, asyncHandler } = require('../errors');
const { check } = require('../validate');

const router = express.Router();

// Compared against when the username doesn't exist, so a wrong username
// takes as long as a wrong password (doesn't reveal which usernames exist).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// POST /api/auth/login  { username, password }
router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = check(req.body, {
    username: { type: 'string', required: true, max: 30 },
    password: { type: 'string', required: true, max: 200 },
  });

  const [rows] = await pool.query(
    'SELECT staff_id, username, password_hash, first_name, last_name, role FROM staff_user WHERE username = ?',
    [username],
  );
  const user = rows[0];
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Wrong username or password.');

  // New session id on login (prevents session fixation)
  await new Promise((resolve, reject) => req.session.regenerate(err => (err ? reject(err) : resolve())));
  req.session.staff = {
    staff_id: user.staff_id,
    username: user.username,
    name: `${user.first_name} ${user.last_name}`,
    role: user.role,
  };
  res.json(req.session.staff);
}));

// POST /api/auth/logout
router.post('/logout', (req, res, next) => {
  req.session.destroy(err => {
    if (err) return next(err);
    res.clearCookie('sid');
    res.json({ ok: true });
  });
});

// GET /api/auth/me  -> the logged-in staff member, or 401
router.get('/me', (req, res, next) => {
  if (!req.session.staff) return next(new HttpError(401, 'Not logged in.'));
  res.json(req.session.staff);
});

module.exports = router;

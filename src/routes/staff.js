// Staff account management (admin only).
const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../database');
const { HttpError, asyncHandler } = require('../errors');
const { check } = require('../validate');

const router = express.Router();

// GET /api/staff
router.get('/', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT staff_id, username, first_name, last_name, role FROM staff_user ORDER BY last_name, first_name',
  );
  res.json(rows);
}));

// POST /api/staff 
router.post('/', asyncHandler(async (req, res) => {
  const s = check(req.body, {
    username: { type: 'string', required: true, max: 30 },
    password: { type: 'string', required: true, max: 200 },
    first_name: { type: 'string', required: true, max: 50 },
    last_name: { type: 'string', required: true, max: 50 },
    role: { type: 'enum', values: ['staff', 'admin'] },
  });
  if (s.password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');

  const hash = await bcrypt.hash(s.password, 10);
  const [result] = await pool.query(
    'INSERT INTO staff_user (username, password_hash, first_name, last_name, role) VALUES (?, ?, ?, ?, ?)',
    [s.username, hash, s.first_name, s.last_name, s.role || 'staff'],
  );
  res.status(201).json({ staff_id: result.insertId, username: s.username, role: s.role || 'staff' });
}));

module.exports = router;

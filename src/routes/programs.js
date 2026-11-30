// Programs and test types: public browsing, admin-only additions.
const express = require('express');
const { pool } = require('../database');
const { asyncHandler } = require('../errors');
const { check, LEVELS } = require('../validate');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/programs?level=UG|GR&search=text   (public: anyone can browse programs)
router.get('/programs', asyncHandler(async (req, res) => {
  const q = check(req.query, {
    level: { type: 'enum', values: LEVELS },
    search: { type: 'string', max: 100 },
  });
  const where = [];
  const params = [];
  if (q.level) { where.push('degree_level = ?'); params.push(q.level); }
  if (q.search) {
    where.push('(program_name LIKE ? OR department LIKE ?)');
    params.push(`%${q.search}%`, `%${q.search}%`);
  }
  const [rows] = await pool.query(
    `SELECT program_id, program_name, department, degree_level, degree_type
       FROM program
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY degree_level, program_name`,
    params,
  );
  res.json(rows);
}));

// POST /api/programs  (admin)
router.post('/programs', requireAdmin, asyncHandler(async (req, res) => {
  const p = check(req.body, {
    program_name: { type: 'string', required: true, max: 100 },
    department: { type: 'string', required: true, max: 100 },
    degree_level: { type: 'enum', required: true, values: LEVELS },
    degree_type: { type: 'string', required: true, max: 10 },
  });
  const [result] = await pool.query(
    'INSERT INTO program (program_name, department, degree_level, degree_type) VALUES (?, ?, ?, ?)',
    [p.program_name, p.department, p.degree_level, p.degree_type],
  );
  res.status(201).json({ program_id: result.insertId, ...p });
}));

// GET /api/test-types  (public)
router.get('/test-types', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT test_type_id, test_name, min_score, max_score, level FROM test_type ORDER BY test_name',
  );
  res.json(rows);
}));

module.exports = router;

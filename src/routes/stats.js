// Aggregation and grouping queries: the statistics requirement.
// Mounted behind requireLogin.
const express = require('express');
const { pool } = require('../database');
const { asyncHandler } = require('../errors');
const { check } = require('../validate');

const router = express.Router();

// GET /api/stats/years = every year that has applications (for the year dropdown)
router.get('/years', asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT DISTINCT apply_year FROM application ORDER BY apply_year DESC');
  res.json(rows.map(r => r.apply_year));
}));

// GET /api/stats?year=2026
router.get('/', asyncHandler(async (req, res) => {
  const { year } = check(req.query, {
    year: { type: 'int', required: true, minValue: 2000, maxValue: 2100 },
  });

  // 1 + 2. Number of applications and admission percentage.
  // Assumption: the percentage counts decided applications only (pending excluded).
  const [[summary]] = await pool.query(
    `SELECT COUNT(*)                     AS total,
            COALESCE(SUM(status = 'accept'), 0)  AS accepted,
            COALESCE(SUM(status = 'reject'), 0)  AS rejected,
            COALESCE(SUM(status = 'pending'), 0) AS pending,
            ROUND(100 * SUM(status = 'accept') / NULLIF(SUM(status <> 'pending'), 0), 1) AS admission_rate
       FROM application
      WHERE apply_year = ?`,
    [year],
  );

  // Same numbers broken down by undergraduate / graduate
  const [byLevel] = await pool.query(
    `SELECT p.degree_level,
            COUNT(*) AS total,
            SUM(ap.status = 'accept') AS accepted,
            ROUND(100 * SUM(ap.status = 'accept') / NULLIF(SUM(ap.status <> 'pending'), 0), 1) AS admission_rate
       FROM application ap JOIN program p ON p.program_id = ap.program_id
      WHERE ap.apply_year = ?
      GROUP BY p.degree_level
      ORDER BY p.degree_level DESC`,
    [year],
  );

  // Extra: per-program breakdown
  const [byProgram] = await pool.query(
    `SELECT p.program_id, p.program_name, p.degree_type, p.degree_level,
            COUNT(*) AS total,
            SUM(ap.status = 'accept') AS accepted,
            ROUND(100 * SUM(ap.status = 'accept') / NULLIF(SUM(ap.status <> 'pending'), 0), 1) AS admission_rate
       FROM application ap JOIN program p ON p.program_id = ap.program_id
      WHERE ap.apply_year = ?
      GROUP BY p.program_id, p.program_name, p.degree_type, p.degree_level
      ORDER BY total DESC, p.program_name`,
    [year],
  );

  // 3. Average score for undergraduate vs graduate applicants, per test.
  // Assumptions: each applicant's BEST score per test is used (retakes don't count twice),
  // and different tests are never averaged together (different scales).
  const [avgScores] = await pool.query(
    `SELECT lvl.degree_level, tt.test_name,
            ROUND(AVG(best.best_score), 1) AS avg_score,
            COUNT(*) AS applicants
       FROM (SELECT applicant_id, test_type_id, MAX(score) AS best_score
               FROM takes GROUP BY applicant_id, test_type_id) best
       JOIN (SELECT DISTINCT ap.applicant_id, p.degree_level
               FROM application ap JOIN program p ON p.program_id = ap.program_id
              WHERE ap.apply_year = ?) lvl ON lvl.applicant_id = best.applicant_id
       JOIN test_type tt ON tt.test_type_id = best.test_type_id
      GROUP BY lvl.degree_level, tt.test_name
      ORDER BY lvl.degree_level DESC, tt.test_name`,
    [year],
  );

  res.json({ year, ...summary, by_level: byLevel, by_program: byProgram, avg_scores: avgScores });
}));

module.exports = router;

// Browsing applications and changing their status.
// Mounted behind requireLogin.
const express = require('express');
const { pool, withTransaction } = require('../database');
const { HttpError, asyncHandler } = require('../errors');
const { check, parseId, STATUSES, TERMS, LEVELS } = require('../validate');

const router = express.Router();

// GET /api/applications?search=&status=&year=&term=&level=&program_id=
// One row per application: the main "browse" table.
router.get('/', asyncHandler(async (req, res) => {
  const q = check(req.query, {
    search: { type: 'string', max: 100 },
    status: { type: 'enum', values: STATUSES },
    year: { type: 'int', minValue: 2000, maxValue: 2100 },
    term: { type: 'enum', values: TERMS },
    level: { type: 'enum', values: LEVELS },
    program_id: { type: 'int', minValue: 1 },
  });

  const where = [];
  const params = [];
  if (q.search) {
    where.push(`(CONCAT(a.first_name, ' ', a.last_name) LIKE ? OR a.email LIKE ? OR p.program_name LIKE ?)`);
    params.push(`%${q.search}%`, `%${q.search}%`, `%${q.search}%`);
  }
  if (q.status) { where.push('ap.status = ?'); params.push(q.status); }
  if (q.year) { where.push('ap.apply_year = ?'); params.push(q.year); }
  if (q.term) { where.push('ap.term = ?'); params.push(q.term); }
  if (q.level) { where.push('p.degree_level = ?'); params.push(q.level); }
  if (q.program_id) { where.push('p.program_id = ?'); params.push(q.program_id); }

  const [rows] = await pool.query(
    `SELECT ap.application_id, ap.apply_year, ap.term, ap.submitted_on, ap.status,
            a.applicant_id, a.first_name, a.last_name, a.email,
            p.program_id, p.program_name, p.degree_level, p.degree_type
       FROM application ap
       JOIN applicant a ON a.applicant_id = ap.applicant_id
       JOIN program p   ON p.program_id = ap.program_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY ap.apply_year DESC, a.last_name, a.first_name
      LIMIT 500`,
    params,
  );
  res.json(rows);
}));

// PATCH /api/applications/:id/status  { status, note? }
// Updates the status AND writes a status_history row, in one transaction.
router.patch('/:id/status', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { status, note } = check(req.body, {
    status: { type: 'enum', required: true, values: STATUSES },
    note: { type: 'string', max: 255 },
  });

  await withTransaction(async conn => {
    // FOR UPDATE locks the row so two staff can't change it at the same moment
    const [[current]] = await conn.query(
      'SELECT status FROM application WHERE application_id = ? FOR UPDATE',
      [id],
    );
    if (!current) throw new HttpError(404, 'Application not found.');
    if (current.status === status) throw new HttpError(400, `Application is already '${status}'.`);

    await conn.query('UPDATE application SET status = ? WHERE application_id = ?', [status, id]);
    await conn.query(
      `INSERT INTO status_history (application_id, changed_by, old_status, new_status, note)
       VALUES (?, ?, ?, ?, ?)`,
      [id, req.session.staff.staff_id, current.status, status, note],
    );
  });
  res.json({ ok: true, application_id: id, status });
}));

// GET /api/applications/:id/history
router.get('/:id/history', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const [rows] = await pool.query(
    `SELECT h.changed_at, h.old_status, h.new_status, h.note,
            CONCAT(s.first_name, ' ', s.last_name) AS changed_by
       FROM status_history h JOIN staff_user s ON s.staff_id = h.changed_by
      WHERE h.application_id = ?
      ORDER BY h.changed_at`,
    [id],
  );
  res.json(rows);
}));

module.exports = router;

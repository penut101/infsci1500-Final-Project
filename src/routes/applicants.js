// Applicants, their address, their applications and their test scores.
// Every route here needs a logged-in staff member (mounted behind requireLogin).
const express = require('express');
const { pool, withTransaction } = require('../database');
const { HttpError, asyncHandler } = require('../errors');
const { check, parseId, TERMS } = require('../validate');

const router = express.Router();

// Shared validation rules keep create and update requests consistent.
const APPLICANT_RULES = {
  first_name: { type: 'string', required: true, max: 50 },
  last_name: { type: 'string', required: true, max: 50 },
  email: { type: 'email', required: true, max: 100 },
  phone: { type: 'string', max: 20 },
  date_of_birth: { type: 'date' },
  is_international: { type: 'bool' },
};
const ADDRESS_RULES = {
  street: { type: 'string', required: true, max: 100 },
  city: { type: 'string', required: true, max: 50 },
  state_region: { type: 'string', max: 50 },
  postal_code: { type: 'string', max: 10 },
  country: { type: 'string', required: true, max: 50 },
};

async function assertApplicantExists(conn, id) {
  const [rows] = await conn.query('SELECT 1 FROM applicant WHERE applicant_id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Applicant not found.');
}

// GET /api/applicants?search=text = list of applicants (searches name and email)
router.get('/', asyncHandler(async (req, res) => {
  const { search } = check(req.query, { search: { type: 'string', max: 100 } });
  const params = [];
  let where = '';
  if (search) {
    where = `WHERE CONCAT(a.first_name, ' ', a.last_name) LIKE ? OR a.email LIKE ?`;
    params.push(`%${search}%`, `%${search}%`);
  }
  const [rows] = await pool.query(
    `SELECT a.applicant_id, a.first_name, a.last_name, a.email, a.is_international,
            COUNT(ap.application_id) AS application_count
       FROM applicant a
       LEFT JOIN application ap ON ap.applicant_id = a.applicant_id
      ${where}
      GROUP BY a.applicant_id
      ORDER BY a.last_name, a.first_name
      LIMIT 500`,
    params,
  );
  res.json(rows);
}));

// GET /api/applicants/:id  = one applicant with addresses, applications (+ history) and scores
router.get('/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const [[applicant]] = await pool.query(
    `SELECT applicant_id, first_name, last_name, email, phone, date_of_birth, is_international,
            TIMESTAMPDIFF(YEAR, date_of_birth, CURDATE()) AS age   -- derived attribute age()
       FROM applicant WHERE applicant_id = ?`,
    [id],
  );
  if (!applicant) throw new HttpError(404, 'Applicant not found.');

  const [addresses] = await pool.query(
    'SELECT address_id, street, city, state_region, postal_code, country FROM address WHERE applicant_id = ?',
    [id],
  );
  const [applications] = await pool.query(
    `SELECT ap.application_id, ap.apply_year, ap.term, ap.submitted_on, ap.status,
            p.program_id, p.program_name, p.degree_level, p.degree_type
       FROM application ap JOIN program p ON p.program_id = ap.program_id
      WHERE ap.applicant_id = ?
      ORDER BY ap.apply_year DESC, ap.term`,
    [id],
  );
  const [history] = await pool.query(
    `SELECT h.application_id, h.changed_at, h.old_status, h.new_status, h.note,
            CONCAT(s.first_name, ' ', s.last_name) AS changed_by
       FROM status_history h
       JOIN application ap ON ap.application_id = h.application_id
       JOIN staff_user s ON s.staff_id = h.changed_by
      WHERE ap.applicant_id = ?
      ORDER BY h.changed_at`,
    [id],
  );
  const [scores] = await pool.query(
    `SELECT t.test_type_id, tt.test_name, t.score, t.test_date, tt.min_score, tt.max_score
       FROM takes t JOIN test_type tt ON tt.test_type_id = t.test_type_id
      WHERE t.applicant_id = ?
      ORDER BY tt.test_name, t.test_date`,
    [id],
  );

  // Attach each history entry to its application for the detail response.
  for (const app of applications) {
    app.history = history.filter(h => h.application_id === app.application_id);
  }
  res.json({ ...applicant, addresses, applications, scores });
}));

// POST /api/applicants
router.post('/', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const a = check(body, APPLICANT_RULES);
  const addr = check(body.address, ADDRESS_RULES);

  // Save the applicant and address together, or roll both back.
  const applicantId = await withTransaction(async conn => {
    const [result] = await conn.query(
      `INSERT INTO applicant (first_name, last_name, email, phone, date_of_birth, is_international)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [a.first_name, a.last_name, a.email, a.phone, a.date_of_birth, a.is_international ?? false],
    );
    await conn.query(
      `INSERT INTO address (applicant_id, street, city, state_region, postal_code, country)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [result.insertId, addr.street, addr.city, addr.state_region, addr.postal_code, addr.country],
    );
    return result.insertId;
  });
  res.status(201).json({ applicant_id: applicantId });
}));

// PUT /api/applicants/:id
router.put('/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body || {};
  const a = check(body, APPLICANT_RULES);
  const addr = body.address ? check(body.address, ADDRESS_RULES) : null;
  const addressId = body.address?.address_id ? parseId(body.address.address_id, 'address_id') : null;

  await withTransaction(async conn => {
    await assertApplicantExists(conn, id);
    await conn.query(
      `UPDATE applicant SET first_name = ?, last_name = ?, email = ?, phone = ?,
              date_of_birth = ?, is_international = ?
        WHERE applicant_id = ?`,
      [a.first_name, a.last_name, a.email, a.phone, a.date_of_birth, a.is_international ?? false, id],
    );
    // Only update an address that belongs to this applicant.
    if (addr && addressId) {
      const [r] = await conn.query(
        `UPDATE address SET street = ?, city = ?, state_region = ?, postal_code = ?, country = ?
          WHERE address_id = ? AND applicant_id = ?`,
        [addr.street, addr.city, addr.state_region, addr.postal_code, addr.country, addressId, id],
      );
      if (!r.affectedRows) throw new HttpError(404, 'Address not found for this applicant.');
    } else if (addr) {
      await conn.query(
        `INSERT INTO address (applicant_id, street, city, state_region, postal_code, country)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, addr.street, addr.city, addr.state_region, addr.postal_code, addr.country],
      );
    }
  });
  res.json({ ok: true });
}));

// POST /api/applicants/:id/applications
// Creates the application as 'pending' and logs that first status in status_history.
router.post('/:id/applications', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const today = new Date().toISOString().slice(0, 10);
  const ap = check(req.body, {
    program_id: { type: 'int', required: true, minValue: 1 },
    apply_year: { type: 'int', required: true, minValue: 2000, maxValue: 2100 },
    term: { type: 'enum', required: true, values: TERMS },
    submitted_on: { type: 'date' },
  });

  const applicationId = await withTransaction(async conn => {
    await assertApplicantExists(conn, id);
    const [result] = await conn.query(
      `INSERT INTO application (applicant_id, program_id, apply_year, term, submitted_on, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [id, ap.program_id, ap.apply_year, ap.term, ap.submitted_on || today],
    );
    await conn.query(
      `INSERT INTO status_history (application_id, changed_by, old_status, new_status, note)
       VALUES (?, ?, NULL, 'pending', 'Application created')`,
      [result.insertId, req.session.staff.staff_id],
    );
    return result.insertId;
  });
  res.status(201).json({ application_id: applicationId });
}));

// POST /api/applicants/:id/scores
router.post('/:id/scores', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const s = check(req.body, {
    test_type_id: { type: 'int', required: true, minValue: 1 },
    score: { type: 'int', required: true },
    test_date: { type: 'date', required: true },
  });

  // Range check: the database trigger is the backstop.
  const [[test]] = await pool.query(
    'SELECT test_name, min_score, max_score FROM test_type WHERE test_type_id = ?',
    [s.test_type_id],
  );
  if (!test) throw new HttpError(400, 'Unknown test type.');
  if (s.score < test.min_score || s.score > test.max_score) {
    throw new HttpError(400, `${test.test_name} scores must be between ${test.min_score} and ${test.max_score}.`);
  }
  if (s.test_date > new Date().toISOString().slice(0, 10)) {
    throw new HttpError(400, 'test_date cannot be in the future.');
  }

  await assertApplicantExists(pool, id);
  await pool.query(
    'INSERT INTO takes (applicant_id, test_type_id, test_date, score) VALUES (?, ?, ?, ?)',
    [id, s.test_type_id, s.test_date, s.score],
  );
  res.status(201).json({ ok: true });
}));

// DELETE /api/applicants/:id/scores/:testTypeId/:testDate
router.delete('/:id/scores/:testTypeId/:testDate', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const testTypeId = parseId(req.params.testTypeId, 'testTypeId');
  const { testDate } = check(req.params, { testDate: { type: 'date', required: true } });
  const [r] = await pool.query(
    'DELETE FROM takes WHERE applicant_id = ? AND test_type_id = ? AND test_date = ?',
    [id, testTypeId, testDate],
  );
  if (!r.affectedRows) throw new HttpError(404, 'Score not found.');
  res.json({ ok: true });
}));

module.exports = router;

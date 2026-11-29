// Server-side input checking. The browser's checks can be bypassed,
// so every route validates its input here before touching the database.
const { HttpError } = require('./errors');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Check `input` against `rules` and return a cleaned object.
 * Rule fields: type ('string'|'email'|'int'|'date'|'bool'|'enum'),
 * required, max (string length), min/maxValue (numbers), values (enum).
 * Throws a 400 HttpError listing every problem at once.
 */
function check(input, rules, { partial = false } = {}) {
  const src = input || {};
  const out = {};
  const problems = [];

  for (const [field, rule] of Object.entries(rules)) {
    let value = src[field];
    if (typeof value === 'string') value = value.trim();
    const missing = value === undefined || value === null || value === '';

    if (missing) {
      if (rule.required && !partial) problems.push(`${field} is required.`);
      else if (!partial || field in src) out[field] = null;
      continue;
    }

    switch (rule.type) {
      case 'string':
      case 'email':
        value = String(value);
        if (rule.max && value.length > rule.max) problems.push(`${field} must be at most ${rule.max} characters.`);
        if (rule.type === 'email' && !EMAIL.test(value)) problems.push(`${field} must be a valid email address.`);
        break;
      case 'int':
        value = Number(value);
        if (!Number.isInteger(value)) { problems.push(`${field} must be a whole number.`); break; }
        if (rule.minValue !== undefined && value < rule.minValue) problems.push(`${field} must be at least ${rule.minValue}.`);
        if (rule.maxValue !== undefined && value > rule.maxValue) problems.push(`${field} must be at most ${rule.maxValue}.`);
        break;
      case 'date':
        value = String(value);
        if (!DATE.test(value) || Number.isNaN(Date.parse(value))) problems.push(`${field} must be a date (YYYY-MM-DD).`);
        break;
      case 'bool':
        if (typeof value === 'string') value = ['true', '1', 'on', 'yes'].includes(value.toLowerCase());
        else value = Boolean(value);
        break;
      case 'enum':
        if (!rule.values.includes(value)) problems.push(`${field} must be one of: ${rule.values.join(', ')}.`);
        break;
      default:
        throw new Error(`Unknown rule type for ${field}`);
    }
    out[field] = value;
  }

  if (problems.length) throw new HttpError(400, problems[0], problems);
  return out;
}

// Parse an :id route parameter.
function parseId(raw, name = 'id') {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, `${name} must be a positive whole number.`);
  return id;
}

const STATUSES = ['pending', 'accept', 'reject'];
const TERMS = ['Fall', 'Spring', 'Summer'];
const LEVELS = ['UG', 'GR'];

module.exports = { check, parseId, STATUSES, TERMS, LEVELS };

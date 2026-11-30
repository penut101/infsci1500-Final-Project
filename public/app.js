// Keep track of the selected applicant and the form currently being edited.
const byId = id => document.getElementById(id);
const loginForm = byId('login-form');
const applicantForm = byId('applicant-form');
let selectedApplicant = null;
let editingApplicant = null;
let searchRequest = 0;

// Show feedback from an action or a failed request.
function showMessage(message, isError = false) {
  const element = byId('message');
  element.textContent = message;
  element.className = isError ? 'error' : '';
}

// Hide private data when the user signs out or the session expires.
function showLogin() {
  byId('login-section').hidden = false;
  byId('workspace').hidden = true;
  byId('details').hidden = true;
  selectedApplicant = null;
  resetApplicantForm();
}

// Send API requests and return to sign-in if the session has expired.
async function api(path, options = {}) {
  const response = await fetch('/api' + path, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') showLogin();
    throw new Error(data.error || 'The request failed. Please try again.');
  }
  return data;
}

// Use textContent so applicant data is displayed as text, not HTML.
function addCell(row, text) {
  const cell = row.insertCell();
  cell.textContent = text ?? '';
  return cell;
}

// Return the shared add/edit form to add mode.
function resetApplicantForm() {
  applicantForm.reset();
  editingApplicant = null;
  byId('form-heading').textContent = 'Add applicant';
  byId('save').textContent = 'Add applicant';
  byId('cancel').hidden = true;
}

// Show search results; ignore an older response if a newer search finished first.
async function loadApplicants() {
  const request = ++searchRequest;
  const query = encodeURIComponent(byId('search').value.trim());
  const applicants = await api('/applicants?search=' + query);
  if (request !== searchRequest) return;
  const table = byId('applicants');
  table.replaceChildren();
  for (const applicant of applicants) {
    const row = table.insertRow();
    addCell(row, applicant.first_name + ' ' + applicant.last_name);
    addCell(row, applicant.email);
    addCell(row, applicant.application_count);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'View';
    button.setAttribute('aria-label', 'View ' + applicant.first_name + ' ' + applicant.last_name);
    button.addEventListener('click', () => run(() => loadDetails(applicant.applicant_id)));
    row.insertCell().append(button);
  }
  byId('empty').hidden = applicants.length > 0;
}

// Show the selected applicant, applications, status controls, and scores.
async function loadDetails(id) {
  const applicant = await api('/applicants/' + id);
  selectedApplicant = applicant;
  byId('details').hidden = false;
  byId('details-heading').textContent = applicant.first_name + ' ' + applicant.last_name;
  const address = applicant.addresses[0];
  byId('details-contact').textContent = [
    applicant.email, applicant.phone,
    address && [address.street, address.city, address.state_region, address.postal_code, address.country].filter(Boolean).join(', ')
  ].filter(Boolean).join(' | ');

  const table = byId('applications');
  table.replaceChildren();
  for (const application of applicant.applications) {
    const row = table.insertRow();
    addCell(row, application.program_name + ' (' + application.degree_type + ')');
    addCell(row, application.apply_year);
    addCell(row, application.term);
    addCell(row, application.status);
    const cell = row.insertCell();
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Status for ' + application.program_name + ' ' + application.apply_year);
    for (const status of ['pending', 'accept', 'reject']) {
      const option = document.createElement('option');
      option.value = status;
      option.textContent = status;
      option.selected = status === application.status;
      select.append(option);
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Save';
    button.addEventListener('click', () => run(async () => {
      if (select.value === application.status) {
        showMessage('Choose a different status before saving.');
        return;
      }
      await api('/applications/' + application.application_id + '/status', {
        method: 'PATCH', body: JSON.stringify({ status: select.value })
      });
      showMessage('Application status updated.');
      await Promise.all([loadDetails(id), loadStatistics()]);
    }));
    cell.append(select, button);
  }
  byId('no-applications').hidden = applicant.applications.length > 0;
  const scores = byId('scores');
  scores.replaceChildren();
  for (const score of applicant.scores) {
    const item = document.createElement('li');
    item.textContent = score.test_name + ': ' + score.score + ' (' + score.test_date + ')';
    scores.append(item);
  }
  if (!applicant.scores.length) {
    const item = document.createElement('li');
    item.textContent = 'No test scores yet.';
    scores.append(item);
  }
}

// Fill the program and test dropdowns from the database.
async function loadOptions() {
  const [programs, tests] = await Promise.all([api('/programs'), api('/test-types')]);
  const programSelect = byId('programs');
  programSelect.replaceChildren();
  for (const program of programs) {
    const option = document.createElement('option');
    option.value = program.program_id;
    option.textContent = program.program_name + ' (' + program.degree_type + ')';
    programSelect.append(option);
  }
  const testSelect = byId('test-types');
  testSelect.replaceChildren();
  for (const test of tests) {
    const option = document.createElement('option');
    option.value = test.test_type_id;
    option.textContent = test.test_name + ' (' + test.min_score + '–' + test.max_score + ')';
    testSelect.append(option);
  }
}

// Refresh available years while keeping the current selection when possible.
async function loadStatistics() {
  const years = await api('/stats/years');
  const select = byId('stats-year');
  const previous = select.value;
  select.replaceChildren();
  for (const year of years) {
    const option = document.createElement('option');
    option.value = year;
    option.textContent = year;
    select.append(option);
  }
  if (years.map(String).includes(previous)) select.value = previous;
  await renderStatistics();
}

// Display the selected year’s totals and average scores.
async function renderStatistics() {
  const year = byId('stats-year').value;
  const list = byId('averages');
  list.replaceChildren();
  if (!year) {
    byId('summary').textContent = 'No applications yet.';
    return;
  }
  const stats = await api('/stats?year=' + encodeURIComponent(year));
  const rate = stats.admission_rate == null ? 'N/A' : stats.admission_rate + '%';
  byId('summary').textContent = 'Applications: ' + stats.total + ' | Accepted: ' + stats.accepted + ' | Admission percentage: ' + rate;
  for (const score of stats.avg_scores) {
    const item = document.createElement('li');
    item.textContent = (score.degree_level === 'UG' ? 'Undergraduate' : 'Graduate') + ' ' + score.test_name + ': ' + score.avg_score;
    list.append(item);
  }
  if (!stats.avg_scores.length) {
    const item = document.createElement('li');
    item.textContent = 'No scores for this year.';
    list.append(item);
  }
}

// After sign-in, load the data needed by the workspace.
async function showWorkspace(staff) {
  byId('staff-name').textContent = staff.name + ' (' + staff.role + ')';
  byId('login-section').hidden = true;
  byId('workspace').hidden = false;
  await Promise.all([loadApplicants(), loadOptions(), loadStatistics()]);
}

// Give event handlers one place to display request errors.
async function run(action) {
  try {
    await action();
  } catch (error) {
    showMessage(error.message, true);
  }
}

// The handlers below connect form actions to the API and refresh affected views.
loginForm.addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const staff = await api('/auth/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(loginForm))) });
    loginForm.reset();
    showMessage('');
    await showWorkspace(staff);
  });
});

byId('logout').addEventListener('click', () => run(async () => {
  await api('/auth/logout', { method: 'POST' });
  showLogin();
  showMessage('Signed out.');
}));

byId('search-form').addEventListener('submit', event => {
  event.preventDefault();
  run(loadApplicants);
});

// Load the first address into the shared form for editing.
byId('edit-applicant').addEventListener('click', () => {
  if (!selectedApplicant) return;
  editingApplicant = selectedApplicant;
  const address = selectedApplicant.addresses[0] || {};
  for (const field of ['first_name', 'last_name', 'email', 'phone', 'date_of_birth']) {
    applicantForm.elements[field].value = selectedApplicant[field] || '';
  }
  applicantForm.elements.is_international.value = selectedApplicant.is_international ? 'true' : 'false';
  for (const field of ['street', 'city', 'state_region', 'postal_code', 'country']) {
    applicantForm.elements[field].value = address[field] || '';
  }
  byId('form-heading').textContent = 'Edit applicant';
  byId('save').textContent = 'Save changes';
  byId('cancel').hidden = false;
  applicantForm.elements.first_name.focus();
});

byId('cancel').addEventListener('click', resetApplicantForm);

// Send an existing address ID when editing so the server updates that address.
applicantForm.addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const values = Object.fromEntries(new FormData(applicantForm));
    const address = {};
    for (const field of ['street', 'city', 'state_region', 'postal_code', 'country']) {
      address[field] = values[field];
      delete values[field];
    }
    if (editingApplicant?.addresses[0]) address.address_id = editingApplicant.addresses[0].address_id;
    values.address = address;
    values.is_international = values.is_international === 'true';
    const id = editingApplicant?.applicant_id;
    const result = await api(id ? '/applicants/' + id : '/applicants', {
      method: id ? 'PUT' : 'POST', body: JSON.stringify(values)
    });
    resetApplicantForm();
    showMessage(id ? 'Applicant updated.' : 'Applicant added.');
    await Promise.all([loadApplicants(), loadDetails(id || result.applicant_id)]);
  });
});

byId('application-form').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const id = selectedApplicant.applicant_id;
    await api('/applicants/' + id + '/applications', {
      method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))
    });
    event.target.reset();
    showMessage('Application added.');
    await Promise.all([loadDetails(id), loadApplicants(), loadStatistics()]);
  });
});

byId('score-form').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const id = selectedApplicant.applicant_id;
    await api('/applicants/' + id + '/scores', {
      method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))
    });
    event.target.reset();
    showMessage('Test score added.');
    await Promise.all([loadDetails(id), loadStatistics()]);
  });
});

byId('stats-year').addEventListener('change', () => run(renderStatistics));
// Restore the workspace if the browser already has a valid session.
run(async () => {
  try {
    const staff = await api('/auth/me');
    await showWorkspace(staff);
  } catch (error) {
    showLogin();
    if (error.message !== 'Not logged in.') showMessage(error.message, true);
  }
});

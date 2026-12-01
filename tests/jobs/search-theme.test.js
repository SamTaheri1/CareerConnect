const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadBrowserScript } = require("../helpers/browser-script");

function search(jobs, changes = {}) {
  const context = vm.createContext({});
  const filters = { query: '', location: '', types: [], arrangements: [], levels: [], category: '', sort: 'newest', ...changes };
  const { filteredJobs } = loadBrowserScript(context, "features/jobs.js", "CareerConnectJobs");
  return Array.from(filteredJobs(jobs, filters), job => job.id);
}
const job = { id: 'qa', title: 'Q & A Engineer', company: 'Example', description: 'Quality testing', tags: ['JavaScript'], location: 'Montréal, QC', status: 'Open', deadline: '2099-12-31', createdAt: '2026-11-01', type: 'Full-time', arrangement: 'Remote', level: 'Junior', category: 'Technology', max: 80000 };

test('job search normalizes accents, case and QA keywords and combines filters', () => {
  const jobs = [job, { ...job, id: 'different', type: 'Part-time' }];
  assert.deepEqual(search(jobs, { query: ' QA ', location: ' MONTREAL ', types: ['Full-time'], arrangements: ['Remote'], levels: ['Junior'], category: 'Technology' }), ['qa']);
  assert.deepEqual(search(jobs, { query: 'missing' }), []);
  assert.deepEqual(search(jobs, { arrangements: ['On-site'] }), []);
  assert.deepEqual(search(jobs, { query: 'javascript' }), ['qa', 'different']);
});

test('job search excludes unavailable postings and sorts without mutating saved jobs', () => {
  const jobs = [job, { ...job, id: 'higher', max: 100000, deadline: '2099-12-01', createdAt: '2026-11-02' }, ...['Closed', 'Archived'].map(status => ({ ...job, id: status, status })), { ...job, id: 'expired', deadline: '2000-01-01' }];
  const before = JSON.stringify(jobs);
  for (const sort of ['newest', 'salary', 'deadline']) assert.deepEqual(search(jobs, { sort }), ['higher', 'qa']);
  assert.deepEqual(search([]), []);
  assert.equal(JSON.stringify(jobs), before);
});

const themeSource = fs.readFileSync(path.join(__dirname, '../../frontend/theme.js'), 'utf8');
function theme(storage) {
  const context = { document: { documentElement: { dataset: {} } }, window: {}, localStorage: storage };
  vm.runInNewContext(themeSource, context);
  return context;
}
test('theme selection persists across initialization and invalid stored values use light', () => {
  let saved = 'dark';
  const storage = { getItem: () => saved, setItem: (key, value) => { assert.equal(key, 'careerconnect:theme'); saved = value; } };
  const first = theme(storage);
  assert.equal(first.document.documentElement.dataset.theme, 'dark');
  assert.equal(first.window.CareerConnectTheme.toggle(), 'light');
  assert.equal(theme(storage).document.documentElement.dataset.theme, 'light');
  saved = '<invalid>';
  assert.equal(theme(storage).document.documentElement.dataset.theme, 'light');
});
test('blocked theme storage still permits toggling without throwing', () => {
  const context = theme({ getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } });
  assert.equal(context.document.documentElement.dataset.theme, 'light');
  assert.equal(context.window.CareerConnectTheme.toggle(), 'dark');
  assert.equal(context.window.CareerConnectTheme.toggle(), 'light');
});

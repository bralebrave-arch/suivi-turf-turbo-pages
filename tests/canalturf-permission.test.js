const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/canalturf.js');

test('bloque le connecteur Canalturf sans autorisation explicite', async () => {
  const previous = process.env.TURF_CANALTURF_AUTOMATION_AUTHORIZED;
  delete process.env.TURF_CANALTURF_AUTOMATION_AUTHORIZED;
  const headers = {};
  let statusCode = 200;
  let payload;
  const res = {
    setHeader(name, value) { headers[name] = value; },
    status(code) { statusCode = code; return this; },
    json(value) { payload = value; return this; }
  };
  try {
    await handler({ method: 'GET', query: { url: 'https://www.canalturf.com/pronostics-PMU/2026-12-27/vincennes/123_test.html' } }, res);
    assert.equal(statusCode, 403);
    assert.equal(headers['X-Turf-Source-Status'], 'permission-required');
    assert.match(payload.error, /autorisation écrite/i);
  } finally {
    if (previous === undefined) delete process.env.TURF_CANALTURF_AUTOMATION_AUTHORIZED;
    else process.env.TURF_CANALTURF_AUTOMATION_AUTHORIZED = previous;
  }
});

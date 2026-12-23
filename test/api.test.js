import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPage, fetchAllPatients, submitAssessment } from '../src/api.js';

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers });

// Returns each queued response in order and records the calls.
function mockFetch(...responses) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { fetchImpl, calls };
}

const options = (fetchImpl, delays = []) => ({
  apiKey: 'test-key',
  fetchImpl,
  sleep: async (ms) => delays.push(ms),
});

test('retries 429, 500, 503 and network errors, honoring Retry-After', async () => {
  const delays = [];
  const { fetchImpl, calls } = mockFetch(
    json({}, 429, { 'retry-after': '2' }),
    json({}, 500),
    json({}, 503),
    new Error('socket hang up'),
    json({ data: [{ patient_id: 'A' }] }),
  );
  const page = await getPage(1, options(fetchImpl, delays));
  assert.equal(page.patients.length, 1);
  assert.equal(calls.length, 5);
  assert.deepEqual(delays, [2000, 1000, 2000, 4000]);
});

test('does not retry an auth error', async () => {
  const { fetchImpl, calls } = mockFetch(json({}, 401));
  await assert.rejects(getPage(1, options(fetchImpl)), /HTTP 401/);
  assert.equal(calls.length, 1);
});

test('gives up after the attempt limit', async () => {
  const { fetchImpl } = mockFetch(json({}, 503), json({}, 503));
  await assert.rejects(getPage(1, { ...options(fetchImpl), maxAttempts: 2 }), /Giving up/);
});

test('follows pagination and handles an alternate response shape', async () => {
  const { fetchImpl, calls } = mockFetch(
    json({ data: [{ patient_id: 'A' }], pagination: { hasNext: true, total: 2 } }),
    json({ unexpected: true }),
    json({ patients: [{ patient_id: 'B' }] }),
  );
  const patients = await fetchAllPatients({ ...options(fetchImpl), limit: 20 });
  assert.deepEqual(patients.map((p) => p.patient_id), ['A', 'B']);
  assert.match(calls[2].url, /page=2/);
});

test('refuses to return a partial patient list', async () => {
  const { fetchImpl } = mockFetch(
    json({ data: [{ patient_id: 'A' }], pagination: { hasNext: false, total: 2 } }),
  );
  await assert.rejects(fetchAllPatients(options(fetchImpl)), /Incomplete data/);
});

test('submission is sent once, even when it fails', async () => {
  const { fetchImpl, calls } = mockFetch(json({}, 500));
  await assert.rejects(submitAssessment({}, options(fetchImpl)), /HTTP 500/);
  assert.equal(calls.length, 1);
});

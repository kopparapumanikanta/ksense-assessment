// Client for the assessment API: retries, pagination, and submission.

export const BASE_URL = 'https://assessment.ksensetech.com/api';

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Accepts the documented { data: [...] } shape plus likely variations.
export function extractPatients(body) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.patients)) return body.patients;
  return null;
}

function retryDelay(response, attempt, baseDelayMs) {
  const retryAfter = Number(response?.headers.get('retry-after'));
  if (retryAfter > 0) return retryAfter * 1000;
  return baseDelayMs * 2 ** (attempt - 1);
}

// GETs one page, retrying network errors, retryable statuses, and unusable bodies.
export async function getPage(
  page,
  { apiKey, limit = 20, fetchImpl = fetch, sleep = defaultSleep, maxAttempts = 6, baseDelayMs = 500 },
) {
  const url = `${BASE_URL}/patients?page=${page}&limit=${limit}`;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await fetchImpl(url, {
        headers: { 'x-api-key': apiKey },
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        const body = await response.json();
        const patients = extractPatients(body);
        if (patients) return { patients, pagination: body.pagination };
        lastError = new Error(`Page ${page}: response had no patient list`);
      } else {
        lastError = new Error(`Page ${page}: HTTP ${response.status}`);
        if (!RETRYABLE_STATUS.has(response.status)) throw Object.assign(lastError, { fatal: true });
      }
    } catch (error) {
      if (error.fatal) throw error;
      lastError = error; // network error, timeout, or invalid JSON
    }
    if (attempt < maxAttempts) await sleep(retryDelay(response, attempt, baseDelayMs));
  }
  throw new Error(`Giving up after ${maxAttempts} attempts: ${lastError.message}`);
}

// Fetches every page. Throws rather than returning a silently partial list.
export async function fetchAllPatients(options) {
  const { limit = 20, maxPages = 100 } = options;
  const byId = new Map();
  let expectedTotal;
  let totalPages;

  for (let page = 1; page <= maxPages; page++) {
    const { patients, pagination } = await getPage(page, options);
    for (const patient of patients) byId.set(patient.patient_id, patient);

    expectedTotal = Number(pagination?.total) || expectedTotal;
    totalPages = Number(pagination?.totalPages) || totalPages;

    let hasNext;
    if (typeof pagination?.hasNext === 'boolean') hasNext = pagination.hasNext;
    else if (totalPages) hasNext = page < totalPages;
    else hasNext = patients.length >= limit;

    if (!hasNext) break;
    if (page === maxPages) throw new Error(`Stopped at ${maxPages} pages with more remaining`);
  }

  if (expectedTotal && byId.size < expectedTotal) {
    throw new Error(`Incomplete data: got ${byId.size} of ${expectedTotal} patients`);
  }
  return [...byId.values()];
}

// Sends exactly one POST. No automatic retry, because attempts are limited to 3.
export async function submitAssessment(lists, { apiKey, fetchImpl = fetch }) {
  const response = await fetchImpl(`${BASE_URL}/submit-assessment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
    body: JSON.stringify(lists),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Submit failed: HTTP ${response.status} ${text}`);
  return JSON.parse(text);
}

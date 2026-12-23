// Dry run by default. Pass --submit to use one of the 3 submission attempts.
import { writeFile } from 'node:fs/promises';
import { fetchAllPatients, submitAssessment } from './api.js';
import { buildAlertLists } from './scoring.js';

const apiKey = process.env.API_KEY;
if (!apiKey) {
  console.error('Set API_KEY in a .env file (see .env.example).');
  process.exit(1);
}

const patients = await fetchAllPatients({ apiKey });
const lists = buildAlertLists(patients);

console.log(`Fetched ${patients.length} patients`);
for (const [name, ids] of Object.entries(lists)) console.log(`${name} (${ids.length}):`, ids.join(', '));
await writeFile('results.json', JSON.stringify({ lists, patients }, null, 2));
console.log('Saved raw records and lists to results.json for checking by hand.');

if (process.argv.includes('--submit')) {
  console.log(JSON.stringify(await submitAssessment(lists, { apiKey }), null, 2));
} else {
  console.log('Dry run: nothing was submitted.');
}

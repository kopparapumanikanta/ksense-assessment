// Risk scoring rules for the Healthcare API assessment.
// Invalid or missing values score 0 and mark the patient for data quality review.

const isMissing = (value) =>
  value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

// Parses "120/80". Returns null for missing, empty, or non-numeric readings.
export function parseBloodPressure(bp) {
  if (isMissing(bp) || typeof bp !== 'string') return null;
  const match = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(bp);
  if (!match) return null;
  return { systolic: Number(match[1]), diastolic: Number(match[2]) };
}

// Uses the higher risk stage when systolic and diastolic fall into different stages.
export function scoreBloodPressure(bp) {
  const reading = parseBloodPressure(bp);
  if (!reading) return { score: 0, valid: false };

  const { systolic: s, diastolic: d } = reading;
  let score;
  if (s >= 140 || d >= 90) score = 3; // Stage 2
  else if ((s >= 130 && s <= 139) || (d >= 80 && d <= 89)) score = 2; // Stage 1
  else if (s >= 120 && s <= 129 && d < 80) score = 1; // Elevated
  else score = 0; // Normal (s < 120 and d < 80)

  return { score, valid: true };
}

// Parses a numeric temperature. Accepts numbers or numeric strings.
export function parseTemperature(temp) {
  if (isMissing(temp)) return null;
  const value = typeof temp === 'number' ? temp : Number(String(temp).trim());
  return Number.isFinite(value) ? value : null;
}

export function scoreTemperature(temp) {
  const t = parseTemperature(temp);
  if (t === null) return { score: 0, valid: false };
  if (t >= 101.0) return { score: 2, valid: true }; // High fever
  if (t >= 99.6) return { score: 1, valid: true }; // Low fever
  return { score: 0, valid: true }; // Normal (<= 99.5)
}

// Parses an age. Accepts numbers or numeric strings.
export function parseAge(age) {
  if (isMissing(age)) return null;
  const value = typeof age === 'number' ? age : Number(String(age).trim());
  return Number.isFinite(value) ? value : null;
}

export function scoreAge(age) {
  const a = parseAge(age);
  if (a === null) return { score: 0, valid: false };
  if (a > 65) return { score: 2, valid: true };
  if (a >= 40) return { score: 1, valid: true }; // 40 to 65 inclusive
  return { score: 0, valid: true }; // Under 40
}

// Scores one patient record and flags fever and data quality status.
export function scorePatient(patient) {
  const bp = scoreBloodPressure(patient.blood_pressure);
  const temp = scoreTemperature(patient.temperature);
  const age = scoreAge(patient.age);

  const parsedTemp = parseTemperature(patient.temperature);

  return {
    patient_id: patient.patient_id,
    total: bp.score + temp.score + age.score,
    hasDataQualityIssue: !bp.valid || !temp.valid || !age.valid,
    isFever: parsedTemp !== null && parsedTemp >= 99.6,
  };
}

// Builds the three alert lists required by the submission endpoint.
export function buildAlertLists(patients) {
  const high_risk_patients = [];
  const fever_patients = [];
  const data_quality_issues = [];

  for (const patient of patients) {
    const result = scorePatient(patient);
    if (result.total >= 4) high_risk_patients.push(result.patient_id);
    if (result.isFever) fever_patients.push(result.patient_id);
    if (result.hasDataQualityIssue) data_quality_issues.push(result.patient_id);
  }

  return { high_risk_patients, fever_patients, data_quality_issues };
}

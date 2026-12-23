import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  scoreBloodPressure,
  scoreTemperature,
  scoreAge,
  scorePatient,
  buildAlertLists,
} from '../src/scoring.js';

test('blood pressure stage boundaries', () => {
  assert.equal(scoreBloodPressure('119/79').score, 0); // Normal
  assert.equal(scoreBloodPressure('120/79').score, 1); // Elevated lower bound
  assert.equal(scoreBloodPressure('129/79').score, 1); // Elevated upper bound
  assert.equal(scoreBloodPressure('120/80').score, 2); // Stage 1 by diastolic
  assert.equal(scoreBloodPressure('130/70').score, 2); // Stage 1 lower bound
  assert.equal(scoreBloodPressure('139/89').score, 2); // Stage 1 upper bound
  assert.equal(scoreBloodPressure('140/70').score, 3); // Stage 2 by systolic
  assert.equal(scoreBloodPressure('110/90').score, 3); // Stage 2 by diastolic
});

test('blood pressure with systolic and diastolic in different stages uses the higher stage', () => {
  assert.equal(scoreBloodPressure('118/85').score, 2); // Normal systolic, Stage 1 diastolic
  assert.equal(scoreBloodPressure('142/60').score, 3); // Stage 2 systolic, normal diastolic
  assert.equal(scoreBloodPressure('125/95').score, 3); // Elevated systolic, Stage 2 diastolic
});

test('invalid or missing blood pressure scores 0 and is flagged invalid', () => {
  for (const bad of ['150/', '/90', 'INVALID', 'N/A', '', null, undefined, '150', 42]) {
    assert.deepEqual(scoreBloodPressure(bad), { score: 0, valid: false }, `input: ${bad}`);
  }
});

test('temperature bands', () => {
  assert.equal(scoreTemperature(98.6).score, 0);
  assert.equal(scoreTemperature(99.5).score, 0); // Normal upper bound
  assert.equal(scoreTemperature(99.6).score, 1); // Low fever lower bound
  assert.equal(scoreTemperature(100.9).score, 1); // Low fever upper bound
  assert.equal(scoreTemperature(101.0).score, 2); // High fever lower bound
  assert.equal(scoreTemperature('99.6').score, 1); // Numeric string
});

test('invalid or missing temperature scores 0 and is flagged invalid', () => {
  for (const bad of ['TEMP_ERROR', 'invalid', '', null, undefined]) {
    assert.deepEqual(scoreTemperature(bad), { score: 0, valid: false }, `input: ${bad}`);
  }
});

test('age bands', () => {
  assert.equal(scoreAge(39).score, 0);
  assert.equal(scoreAge(40).score, 1); // Inclusive lower bound
  assert.equal(scoreAge(65).score, 1); // Inclusive upper bound
  assert.equal(scoreAge(66).score, 2);
  assert.equal(scoreAge('45').score, 1); // Numeric string
});

test('invalid or missing age scores 0 and is flagged invalid', () => {
  for (const bad of ['fifty-three', 'unknown', '', null, undefined]) {
    assert.deepEqual(scoreAge(bad), { score: 0, valid: false }, `input: ${bad}`);
  }
});

test('total score is the sum of the three categories', () => {
  const result = scorePatient({
    patient_id: 'T1',
    age: 70, // 2
    blood_pressure: '150/95', // 3
    temperature: 98.6, // 0
  });
  assert.equal(result.total, 5);
  assert.equal(result.hasDataQualityIssue, false);
});

test('patient with bad data is still scored on valid fields and flagged', () => {
  const result = scorePatient({
    patient_id: 'T2',
    age: 'unknown', // 0, invalid
    blood_pressure: '150/95', // 3
    temperature: 101.5, // 2
  });
  assert.equal(result.total, 5);
  assert.equal(result.hasDataQualityIssue, true);
});

test('alert lists use the thresholds from the brief', () => {
  const patients = [
    { patient_id: 'A', age: 70, blood_pressure: '150/95', temperature: 98.6 }, // total 5, high risk
    { patient_id: 'B', age: 50, blood_pressure: '120/80', temperature: 99.6 }, // total 4, high risk, fever
    { patient_id: 'C', age: 30, blood_pressure: '118/70', temperature: 99.5 }, // total 0
    { patient_id: 'D', age: 'unknown', blood_pressure: '150/', temperature: 'TEMP_ERROR' }, // data quality only
    { patient_id: 'E', age: 45, blood_pressure: '120/79', temperature: 101.0 }, // total 4, fever
  ];

  assert.deepEqual(buildAlertLists(patients), {
    high_risk_patients: ['A', 'B', 'E'],
    fever_patients: ['B', 'E'],
    data_quality_issues: ['D'],
  });
});

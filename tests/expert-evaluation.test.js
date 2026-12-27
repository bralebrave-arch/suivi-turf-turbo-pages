const test = require('node:test');
const assert = require('node:assert/strict');
const Evaluation = require('../Suivi_Turf_Turbo_V4_Evaluation_Experts.js');

function row(raceId, evaluatedAt, coverage, winnerFound) {
  return {
    raceId, evaluatedAt,
    expertResults: [{ id: 'conseil', name: 'Conseil', top5Hits: 3, top7Hits: 5, arrivalCoverage: coverage, winnerFound }]
  };
}

test('plusieurs évaluations d’une même course ne comptent qu’une fois', () => {
  const result = Evaluation.summarize([
    row('race-1', '2026-12-20T12:00:00Z', 60, false),
    row('race-1', '2026-12-20T13:00:00Z', 80, true)
  ]);
  assert.equal(result[0].races, 1);
  assert.equal(result[0].averageArrivalCoverage, 80);
  assert.equal(result[0].winnersFound, 1);
});

test('deux courses distinctes comptent séparément', () => {
  const result = Evaluation.summarize([
    row('race-1', '2026-12-20T12:00:00Z', 60, false),
    row('race-2', '2026-12-21T12:00:00Z', 80, true)
  ]);
  assert.equal(result[0].races, 2);
  assert.equal(result[0].averageArrivalCoverage, 70);
  assert.equal(result[0].winnersFound, 1);
});

test('les pondérations restent en attente avant cinq courses distinctes', () => {
  const result = Evaluation.summarize([
    row('race-1', '2026-12-20T12:00:00Z', 60, false),
    row('race-2', '2026-12-21T12:00:00Z', 80, true),
    row('race-3', '2026-12-22T12:00:00Z', 70, false),
    row('race-4', '2026-12-23T12:00:00Z', 50, false)
  ]);
  assert.equal(result[0].races, 4);
  assert.equal(result[0].weightAdjustment, 1);
});

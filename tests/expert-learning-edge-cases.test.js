const test = require('node:test');
const assert = require('node:assert/strict');
const Evaluation = require('../Suivi_Turf_Turbo_V4_Evaluation_Experts.js');

function expert(id, coverage, winnerFound = false) {
  return { id, name: id, top5Hits: 2, top7Hits: 4, arrivalCoverage: coverage, winnerFound };
}
function row(raceId, evaluatedAt, results, extra = {}) {
  return { raceId, evaluatedAt, expertResults: results, ...extra };
}

test('cinq courses distinctes déclenchent une proposition, sans sortir des bornes', () => {
  const rows = [20, 40, 60, 80, 100].map((v, i) =>
    row('r' + i, `2026-12-2${i}T12:00:00Z`, [expert('conseil', v)])
  );
  const result = Evaluation.summarize(rows)[0];
  assert.equal(result.races, 5);
  assert.equal(result.averageArrivalCoverage, 60);
  assert.equal(result.weightAdjustment, 1.03);
});

test('la déduplication est indépendante pour chaque expert', () => {
  const result = Evaluation.summarize([
    row('r1', '2026-12-20T12:00:00Z', [expert('conseil', 40), expert('contradicteur', 70)]),
    row('r1', '2026-12-20T13:00:00Z', [expert('conseil', 90)])
  ]);
  const conseil = result.find(x => x.id === 'conseil');
  const contradicteur = result.find(x => x.id === 'contradicteur');
  assert.equal(conseil.races, 1);
  assert.equal(conseil.averageArrivalCoverage, 90);
  assert.equal(contradicteur.races, 1);
  assert.equal(contradicteur.averageArrivalCoverage, 70);
});

test('les anciennes évaluations sans identifiant utilisent nom et date de course', () => {
  const result = Evaluation.summarize([
    row(undefined, '2026-12-20T12:00:00Z', [expert('conseil', 30)], { raceName: 'Prix test', raceDate: '2026-12-20' }),
    row(undefined, '2026-12-20T13:00:00Z', [expert('conseil', 80)], { raceName: 'Prix test', raceDate: '2026-12-20' })
  ])[0];
  assert.equal(result.races, 1);
  assert.equal(result.averageArrivalCoverage, 80);
});

test('les entrées sans résultat expert ne créent pas de course artificielle', () => {
  assert.deepEqual(Evaluation.summarize([
    row('r1', '2026-12-20T12:00:00Z', [null, {}]),
    row('r2', '2026-12-21T12:00:00Z', [])
  ]), []);
});

test('une réévaluation plus ancienne ne remplace pas la plus récente', () => {
  const result = Evaluation.summarize([
    row('r1', '2026-12-20T14:00:00Z', [expert('conseil', 85)]),
    row('r1', '2026-12-20T12:00:00Z', [expert('conseil', 25)])
  ])[0];
  assert.equal(result.races, 1);
  assert.equal(result.averageArrivalCoverage, 85);
});

test('les résultats restent bornés à 0,85 et 1,15', () => {
  const make = coverage => Array.from({ length: 5 }, (_, i) =>
    row('r' + i, `2026-12-2${i}T12:00:00Z`, [expert('conseil', coverage)])
  );
  assert.equal(Evaluation.summarize(make(0))[0].weightAdjustment, 0.85);
  assert.equal(Evaluation.summarize(make(100))[0].weightAdjustment, 1.15);
});

test('deux courses différentes le même jour restent deux courses distinctes', () => {
  const result = Evaluation.summarize([
    row('race-a', '2026-12-27T10:00:00Z', [expert('conseil', 40)], { raceName: 'Prix A', raceDate: '2026-12-27' }),
    row('race-b', '2026-12-27T11:00:00Z', [expert('conseil', 80)], { raceName: 'Prix B', raceDate: '2026-12-27' })
  ])[0];
  assert.equal(result.races, 2);
  assert.equal(result.averageArrivalCoverage, 60);
});

test('les anciennes courses sans identifiant sont séparées par nom et date', () => {
  const result = Evaluation.summarize([
    row(undefined, '2026-12-27T10:00:00Z', [expert('conseil', 40)], { raceName: 'Prix A', raceDate: '2026-12-27' }),
    row(undefined, '2026-12-27T11:00:00Z', [expert('conseil', 80)], { raceName: 'Prix B', raceDate: '2026-12-27' })
  ])[0];
  assert.equal(result.races, 2);
  assert.equal(result.averageArrivalCoverage, 60);
});

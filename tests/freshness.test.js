const test = require('node:test');
const assert = require('node:assert/strict');
const Experts = require('../Suivi_Turf_Turbo_V4_Moteur_7_Experts.js');

function makeRunner(id, history) {
  return { id, number: Number(id), name: 'Cheval ' + id, status: 'runner',
    historicalPerformances: history || [] };
}
function run(runners) {
  return Experts.analyze({ date: '2026-12-14', runners },
    { ranked: runners.map(r => ({ id: r.id, form: 70, market: 50 })) },
    Object.fromEntries(runners.map(r => [r.id, { score: 60, dimensions: { conditionsScore: 60 } }])));
}

test('fraîcheur calculée depuis la dernière course vérifiée avant la course cible', () => {
  const result = run([
    makeRunner('1', [{ date: '2026-12-10', status: 'finished', sourceStatus: 'verified', source: 'Source officielle' }]),
    makeRunner('2', [{ date: '2026-12-01', status: 'finished', sourceStatus: 'corroborated', source: 'Deux sources' }]),
    makeRunner('3', [])
  ]);
  assert.equal(result.factorCoverage.fraicheur, 2);
  assert.match(result.factorStatus.fraicheur, /N° 1 : 4 jour\(s\)/);
  assert.match(result.factorStatus.fraicheur, /N° 2 : 13 jour\(s\)/);
});

test('performances non vérifiées, non terminées ou postérieures sont ignorées', () => {
  const result = run([
    makeRunner('1', [
      { date: '2026-12-13', status: 'finished', sourceStatus: 'unverified' },
      { date: '2026-12-12', status: 'unfinished', sourceStatus: 'verified' },
      { date: '2026-12-15', status: 'finished', sourceStatus: 'verified' }
    ]),
    makeRunner('2', []), makeRunner('3', [])
  ]);
  assert.equal(result.factorCoverage.fraicheur, 0);
  assert.equal(result.factorStatus.fraicheur, 'Aucun historique daté vérifié ou corroboré');
});

test('absence de profils tactiques ne bloque pas la confrontation des sept perspectives', () => {
  const result = run([makeRunner('1'), makeRunner('2'), makeRunner('3')]);
  assert.equal(result.selection5.length, 3);
  assert.equal(result.factorCoverage.scenarioCourse, 0);
});

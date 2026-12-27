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


const Core = require('../Suivi_Turf_Turbo_V4_Noyau_Donnees.js');
const Importer = require('../Suivi_Turf_Turbo_V4_Importateur.js');

test('une normalisation sans date de collecte ne fabrique pas une fraîcheur récente', () => {
  const race = Core.normalizeRace({
    raceName: 'Course test', date: '2026-12-27', track: 'Vincennes',
    discipline: 'trot_attele', distanceM: 2700,
    runners: [{ number: 1, name: 'CHEVAL TEST', status: 'runner' }]
  });
  assert.equal(race.collectedAt, null);
  assert.equal(Core.assessFreshness(race).status, 'missing');
  assert.equal(race.importedAt, null);
});

test('un import local distingue la date d’import de la collecte source inconnue', () => {
  const imported = Importer.fromRecords([
    { number: 1, name: 'CHEVAL TEST', status: 'runner', weightKg: 58 }
  ], {
    raceName: 'Course test', date: '2026-12-27', track: 'Vincennes',
    discipline: 'trot_attele', distanceM: 2700, source: 'PDF local'
  }).race;
  assert.equal(imported.collectedAt, null);
  assert.ok(imported.importedAt);
  assert.equal(Core.assessFreshness(imported).status, 'missing');
  assert.equal(imported.runners[0].provenance.weightKg.collectedAt, null);
});

test('une date de collecte explicitement fournie reste conservée', () => {
  const collectedAt = '2026-12-27T06:00:00.000Z';
  const race = Core.normalizeRace({
    raceName: 'Course test', date: '2026-12-27', track: 'Vincennes',
    discipline: 'trot_attele', distanceM: 2700, collectedAt,
    runners: [{ number: 1, name: 'CHEVAL TEST', status: 'runner' }]
  });
  assert.equal(race.collectedAt, collectedAt);
  assert.equal(Core.assessFreshness(race).status, 'fresh');
});

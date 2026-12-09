const test = require('node:test');
const assert = require('node:assert/strict');
const Scenario = require('../Suivi_Turf_Turbo_V4_Moteur_Scenario.js');
const Core = require('../Suivi_Turf_Turbo_V4_Noyau_Donnees.js');
const Importer = require('../Suivi_Turf_Turbo_V4_Importateur.js');

function runners(profiles) {
  return profiles.map((p, i) => ({
    number: i + 1, name: 'Cheval ' + (i + 1), status: 'runner',
    tacticalProfile: p
  }));
}
function profile(value, status = 'verified', source = 'Source officielle') {
  return { value, status, source };
}

test('aucun profil tactique : scénario non évaluable', () => {
  const result = Scenario.analyze({ runners: runners([null, null, null, null]) });
  assert.equal(result.status, 'insufficient');
  assert.equal(result.pace, null);
});

test('profils non vérifiés ou sans source exclus', () => {
  const result = Scenario.analyze({ runners: runners([
    profile('leader', 'unverified', 'Blog'),
    profile('forward', 'verified', ''),
    profile('closer', 'corroborated', 'Source'),
    null
  ]) });
  assert.equal(result.status, 'insufficient');
  assert.equal(result.known, 1);
});

test('profils contradictoires bloquent le scénario', () => {
  const result = Scenario.analyze({ runners: runners([
    profile('leader'), profile('closer'), profile('forward', 'conflicting', 'Sources'), null
  ]) });
  assert.equal(result.status, 'conflict');
  assert.equal(result.pace, null);
});

test('couverture suffisante : rythme potentiellement soutenu', () => {
  const result = Scenario.analyze({ runners: runners([
    profile('leader'), profile('forward'), profile('closer'), profile('hold_up')
  ]) });
  assert.equal(result.status, 'evaluated');
  assert.equal(result.coverage, 100);
  assert.equal(result.pace, 'potentiellement soutenu');
});

test('couverture inférieure à 60 % : pas de rythme calculé', () => {
  const result = Scenario.analyze({ runners: runners([
    profile('leader'), null, null, null
  ]) });
  assert.equal(result.status, 'insufficient');
  assert.equal(result.pace, null);
});

test('normalisation conserve profil tactique et provenance', () => {
  const runner = Core.normalizeRunner({
    number: 1, name: 'Test', status: 'runner',
    tacticalProfile: 'leader',
    provenance: { tacticalProfile: { status: 'verified', source: 'Source officielle' } }
  });
  assert.deepEqual(runner.tacticalProfile.value, 'leader');
  assert.equal(runner.tacticalProfile.status, 'verified');
  assert.equal(runner.tacticalProfile.source, 'Source officielle');
});

test('import CSV conserve le profil comme non vérifié', () => {
  const parsed = Importer.fromRecords([
    { number: '1', name: 'Test', status: 'partant', 'profil tactique': 'animateur' }
  ], { raceName: 'Course test', date: '2026-12-09', track: 'Test', discipline: 'plat', distanceM: 1600 });
  assert.equal(parsed.race.runners[0].tacticalProfile, 'animateur');
  assert.equal(parsed.race.runners[0].provenance.tacticalProfile.status, 'unverified');
});

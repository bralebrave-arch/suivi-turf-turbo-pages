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

test('importe séparément les cotes PMU, Paris-Turf et Tiercé Magazine', () => {
  const result = Importer.fromRecords([
    {
      number: '1', name: 'CHEVAL A', status: 'partant',
      'cote PMU officielle': '3,5',
      'cote Paris Turf': '4,2',
      'cote Tierce Magazine': '5,1'
    }
  ]);
  const runner = result.race.runners[0];
  assert.equal(runner.pmuOdds, 3.5);
  assert.equal(runner.parisTurfOdds, '4,2');
  assert.equal(runner.tierceMagazineOdds, '5,1');
  assert.equal(runner.odds, null);
});

test('ne transforme pas une cote générique en cote PMU', () => {
  const result = Importer.fromRecords([
    { number: '1', name: 'CHEVAL A', status: 'partant', cote: '3,5' }
  ]);
  const runner = result.race.runners[0];
  assert.equal(runner.odds, 3.5);
  assert.equal(runner.pmuOdds, null);
  assert.equal(runner.parisTurfOdds, null);
  assert.equal(runner.tierceMagazineOdds, null);
  assert.ok(result.warnings.some(w => w.includes('source n’est pas identifiée')));
});

test('accepte les abréviations de sources seulement quand elles sont explicites', () => {
  const result = Importer.fromRecords([
    { number: '1', name: 'CHEVAL A', 'cote PT': '4,2', 'cote TM': '5,1', PMU: '3,5' }
  ]);
  assert.equal(result.race.runners[0].pmuOdds, 3.5);
  assert.equal(result.race.runners[0].parisTurfOdds, '4,2');
  assert.equal(result.race.runners[0].tierceMagazineOdds, '5,1');
});

test('préserve la provenance détaillée des champs JSON déjà vérifiés', () => {
  const parsed = Importer.parseJSON({
    raceName: 'Course test', date: '2026-12-25', track: 'Vincennes',
    discipline: 'trot_attele', distanceM: 2700,
    runners: [{
      number: 1, name: 'CHEVAL A', status: 'runner',
      jockey: { value: 'M. Dupont', status: 'verified', source: 'LeTROT', sourceUrl: 'https://example.org/jockey', collectedAt: '2026-12-25T10:00:00.000Z' },
      weightKg: { value: 58.5, status: 'corroborated', source: 'Programme officiel' },
      pmuOdds: { value: 3.5, status: 'unverified', source: 'Import local' }
    }]
  });
  const runner = Core.normalizeRunner(parsed.race.runners[0]);
  assert.equal(runner.jockey.value, 'M. Dupont');
  assert.equal(runner.jockey.status, 'verified');
  assert.equal(runner.jockey.source, 'LeTROT');
  assert.equal(runner.jockey.sourceUrl, 'https://example.org/jockey');
  assert.equal(runner.weightKg.value, 58.5);
  assert.equal(runner.weightKg.status, 'corroborated');
  assert.equal(runner.pmuOdds.value, 3.5);
  assert.equal(runner.pmuOdds.source, 'Import local');
});

test('refuse un import contenant des numéros de chevaux dupliqués', () => {
  assert.throws(() => Importer.fromRecords([
    { number: '4', name: 'CHEVAL A', status: 'partant' },
    { number: '4', name: 'CHEVAL B', status: 'partant' }
  ]), /numéro de cheval dupliqué \(4\)/i);
});

test('refuse les métadonnées de course contradictoires dans les lignes importées', () => {
  assert.throws(() => Importer.fromRecords([
    { number: '1', name: 'CHEVAL A', date: '25/12/2026' },
    { number: '2', name: 'CHEVAL B', date: '26/12/2026' }
  ]), /métadonnée de course contradictoire \(date\)/i);
});

test('préserve les champs historiques et la provenance détaillée du JSON', () => {
  const parsed = Importer.parseJSON({
    raceName: 'Course test', date: '2026-12-25', track: 'Vincennes',
    discipline: 'trot_attele', distanceM: 2700,
    runners: [{
      number: 2, name: 'CHEVAL B', status: 'runner',
      historicalPerformances: [{ date: '2026-11-01', placing: 2, source: 'LeTROT' }],
      provenance: { trainer: { status: 'verified', source: 'France Galop' } },
      trainer: { value: 'Mme Martin', status: 'verified', source: 'France Galop' }
    }]
  });
  const runner = parsed.race.runners[0];
  assert.equal(runner.trainer.value, 'Mme Martin');
  assert.equal(runner.provenance.trainer.status, 'verified');
  assert.equal(runner.historicalPerformances[0].placing, 2);
});

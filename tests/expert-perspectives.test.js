const test = require('node:test');
const assert = require('node:assert/strict');
const Experts = require('../Suivi_Turf_Turbo_V4_Moteur_7_Experts.js');

function fixture() {
  const runners = [
    { id: 'a', number: 1, name: 'FORME', status: 'runner', valueSuitability: 45, scenarioSuitability: 60, jockey: 'Jockey A' },
    { id: 'b', number: 2, name: 'APTITUDE', status: 'runner', valueSuitability: 55, scenarioSuitability: 80, trainer: 'Entraineur B' },
    { id: 'c', number: 3, name: 'VALEUR', status: 'runner', valueSuitability: 96, scenarioSuitability: 45 },
    { id: 'd', number: 4, name: 'REGULIER', status: 'runner', valueSuitability: 70, scenarioSuitability: 72 },
    { id: 'e', number: 5, name: 'MARCHE', status: 'runner', valueSuitability: 35, scenarioSuitability: 50 }
  ];
  const ranked = [
    { id: 'a', form: 96, market: 78 },
    { id: 'b', form: 58, market: 55 },
    { id: 'c', form: 52, market: 24 },
    { id: 'd', form: 79, market: 66 },
    { id: 'e', form: 61, market: 92 }
  ];
  const aptitude = {
    a: { score: 62, dimensions: { conditionsScore: 55 } },
    b: { score: 98, dimensions: { conditionsScore: 94 } },
    c: { score: 65, dimensions: { conditionsScore: 68 } },
    d: { score: 76, dimensions: { conditionsScore: 75 } },
    e: { score: 54, dimensions: { conditionsScore: 48 } }
  };
  return { race: { date: '2026-12-29', runners }, stats: { ranked }, aptitude };
}

test('le moteur produit sept perspectives locales distinctes et traçables', () => {
  const { race, stats, aptitude } = fixture();
  const result = Experts.analyze(race, stats, aptitude);
  assert.equal(Experts.ROLES.length, 7);
  assert.equal(new Set(Experts.ROLES.map(role => role.id)).size, 7);
  assert.equal(result.reports.length, 7);
  assert.ok(result.reports.every(report => report.kind === 'perspective_locale_deterministe'));
  assert.ok(result.reports.every(report => report.ranking.length === 5));
  assert.equal(result.consensus.length, 5);
  assert.ok(result.warning.includes('ne s’agit pas de sept experts humains'));
  assert.ok(result.reports.every(report => Array.isArray(report.top5) && Array.isArray(report.top7)));
});

test('les mêmes entrées donnent un résultat déterministe', () => {
  const { race, stats, aptitude } = fixture();
  assert.deepEqual(Experts.analyze(race, stats, aptitude), Experts.analyze(race, stats, aptitude));
});

test('les champs manquants restent signalés sans être inventés', () => {
  const { race, stats } = fixture();
  const result = Experts.analyze(race, stats, {});
  assert.equal(result.factorCoverage.aptitude, 0);
  assert.equal(result.factorCoverage.conditions, 0);
  assert.ok(result.reports.every(report => report.ranking.every(row => row.missing.includes('aptitude'))));
  assert.ok(result.reports.every(report => report.ranking.every(row => row.missing.includes('conditions'))));
});

test('le moteur refuse moins de trois partants confirmés', () => {
  const { race, stats, aptitude } = fixture();
  race.runners = race.runners.slice(0, 2);
  assert.throws(() => Experts.analyze(race, stats, aptitude), /Au moins trois partants confirmés/);
});

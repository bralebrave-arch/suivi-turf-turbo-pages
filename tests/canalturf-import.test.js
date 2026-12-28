const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePage, validateUrl } = require('../api/canalturf');

const url = new URL('https://www.canalturf.com/pronostics-PMU/2026-12-28/vincennes/123_prix-test.html');
function page(headers, cells) {
  return `<html><h1>Le pronostic du Prix Test</h1><small>Trot attelé - 2700 m</small>
  <table><caption>Partants et cotes R1C2</caption>
  <thead><tr>${headers.map(x => '<th>'+x+'</th>').join('')}</tr></thead>
  <tbody><tr>${cells.map(x => '<td>'+x+'</td>').join('')}</tr></tbody></table></html>`;
}

test('Canalturf mappe les colonnes par leurs en-têtes et non par leur position historique', () => {
  const result = parsePage(page(
    ['N°','Cheval','Jockey / entraîneur','Poids','Corde','Valeur handicap','Cote PMU'],
    ['4','CHEVAL TEST','<strong>JOCKEY TEST</strong><small>ENTRAINEUR TEST</small>','58,5','7','42','6,2']
  ), url);
  const runner = result.race.runners[0];
  assert.equal(runner.number, 4);
  assert.equal(runner.name, 'CHEVAL TEST');
  assert.equal(runner.weightKg, 58.5);
  assert.equal(runner.draw, 7);
  assert.equal(runner.handicapValue, 42);
  assert.equal(runner.odds, 6.2);
  assert.equal(runner.jockey, 'JOCKEY TEST');
  assert.equal(runner.trainer, 'ENTRAINEUR TEST');
  assert.equal(runner.status, 'unknown');
});

test('Canalturf conserve un partant lorsque des colonnes facultatives sont absentes', () => {
  const result = parsePage(page(
    ['N°','Cheval','Jockey','Entraîneur'],
    ['2','CHEVAL SANS POIDS','JOCKEY TEST','ENTRAINEUR TEST']
  ), url);
  assert.equal(result.importedCount, 1);
  assert.equal(result.race.runners[0].weightKg, null);
  assert.equal(result.race.runners[0].handicapValue, null);
  assert.equal(result.race.runners[0].provenance.weightKg.status, 'missing');
});

test('Canalturf refuse les URLs hors domaine autorisé', () => {
  assert.throws(() => validateUrl('https://example.com/pronostics-PMU/2026-12-28/vincennes/123_prix-test.html'), /Source refusée/);
});

test('Canalturf récupère jockey et entraîneur depuis des colonnes distinctes réordonnées', () => {
  const result = parsePage(page(
    ['Cheval','N°','Entraîneur','Cote PMU','Jockey','Poids'],
    ['CHEVAL ORDRE','8','ENTRAINEUR TEST','4,5','JOCKEY TEST','60']
  ), url);
  const runner = result.race.runners[0];
  assert.equal(runner.number, 8);
  assert.equal(runner.name, 'CHEVAL ORDRE');
  assert.equal(runner.trainer, 'ENTRAINEUR TEST');
  assert.equal(runner.jockey, 'JOCKEY TEST');
  assert.equal(runner.odds, 4.5);
  assert.equal(runner.weightKg, 60);
});

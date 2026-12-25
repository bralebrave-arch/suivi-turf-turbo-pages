const test = require('node:test');
const assert = require('node:assert/strict');
const PdfLayout = require('../Suivi_Turf_Turbo_V4_Extraction_PDF.js');

function page(lines) {
  return { items: lines.flatMap(([label, value], index) => [
    { str: label, width: label.length * 4, transform: [1, 0, 0, 1, 10, 700 - index * 20] },
    { str: value, width: value.length * 4, transform: [1, 0, 0, 1, 100, 700 - index * 20] }
  ]) };
}

test('extrait uniquement les métadonnées de course explicitement libellées', () => {
  const result = PdfLayout.extractRaceMetadata([page([
    ['Date :', '25/12/2026'],
    ['Hippodrome :', 'Vincennes'],
    ['Course :', 'Prix du Bourbonnais'],
    ['Distance :', '2700 mètres'],
    ['Discipline :', 'Trot attelé']
  ])]);
  assert.equal(result.date, '25/12/2026');
  assert.equal(result.track, 'Vincennes');
  assert.equal(result.raceName, 'Prix du Bourbonnais');
  assert.equal(result.distanceM, 2700);
  assert.equal(result.discipline, 'Trot attelé');
  assert.equal(result.requiresVerification, true);
  assert.equal(result.detectedFields.length, 5);
});

test('ne déduit pas de métadonnées depuis des valeurs sans libellé', () => {
  const result = PdfLayout.extractRaceMetadata([page([
    ['Vincennes', 'Prix du Bourbonnais'],
    ['25/12/2026', '2700 mètres']
  ])]);
  assert.equal(result.confidence, 'none');
  assert.deepEqual(result.detectedFields, []);
  assert.equal(result.raceName, null);
  assert.equal(result.date, null);
});

test('retourne des champs vides pour un PDF sans texte exploitable', () => {
  const result = PdfLayout.extractRaceMetadata([]);
  assert.equal(result.confidence, 'none');
  assert.equal(result.distanceM, null);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const TextImporter = require('../Suivi_Turf_Turbo_V4_Importateur_Texte.js');
const Importer = require('../Suivi_Turf_Turbo_V4_Importateur.js');

test('lit un tableau copié avec tabulations et conserve les colonnes utiles', () => {
  const input = [
    'N°\tCHEVAUX\tJOCKEYS\tENTRAINEURS\tCORDE\tPOIDS\tPERF.',
    '1\tCHEVAL UN\tJ. TEST\tE. TEST\t4\t58,5\t3.2.1',
    '2\tCHEVAL DEUX\tM. TEST\tF. TEST\t7\t60\t1.4.2'
  ].join('\n');
  const rows = TextImporter.parseTable(input);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]['CHEVAUX'], 'CHEVAL UN');
  assert.equal(rows[0]['JOCKEYS'], 'J. TEST');
  assert.equal(rows[0]['POIDS'], '58,5');
});

test('importe une petite course de trois chevaux sans seuil artificiel de cinq lignes', () => {
  const input = [
    'N°;CHEVAUX;JOCKEYS;ENTRAINEURS;CORDE;POIDS;PERF.',
    '1;CHEVAL UN;J. TEST;E. TEST;4;58,5;3.2.1',
    '2;CHEVAL DEUX;M. TEST;F. TEST;7;60;1.4.2',
    '3;CHEVAL TROIS;A. TEST;G. TEST;2;57,5;2.1.3'
  ].join('\n');
  const result = TextImporter.importText(input, Importer, {
    raceName: 'Course test', date: '27/12/2026', track: 'Vincennes',
    discipline: 'trot_attele', distanceM: 2700, source: 'Tableau copié'
  });
  assert.equal(result.importedCount, 3);
  assert.deepEqual(result.race.runners.map(r => r.number), [1, 2, 3]);
  assert.equal(result.race.runners[0].name, 'CHEVAL UN');
  assert.equal(result.race.runners[0].weightKg, 58.5);
  assert.equal(result.race.runners[0].jockey, 'J. TEST');
});

test('un import manuel ne fabrique pas une date de collecte ni une fraîcheur', () => {
  const input = [
    'N°;CHEVAUX;POIDS',
    '1;CHEVAL UN;58,5',
    '2;CHEVAL DEUX;60'
  ].join('\n');
  const result = TextImporter.importText(input, Importer, {
    raceName: 'Course test', date: '27/12/2026', source: 'Copie manuelle'
  });
  assert.equal(result.race.collectionStatus, 'manual');
  assert.equal(result.race.collectedAt, null);
  assert.ok(result.race.importedAt);
  assert.equal(result.race.runners[0].provenance.weightKg.status, 'unverified');
  assert.equal(result.race.runners[0].provenance.weightKg.collectedAt, null);
});

test('refuse une ligne dont le nombre de cellules diffère des en-têtes', () => {
  const input = [
    'N°;CHEVAUX;POIDS',
    '1;CHEVAL UN;58,5',
    '2;CHEVAL DEUX'
  ].join('\n');
  assert.throws(() => TextImporter.parseTable(input), /colonnes au lieu de/);
});

test('refuse les en-têtes dupliqués après normalisation des accents et de la casse', () => {
  const input = [
    'N°;CHEVAUX;Chevaux',
    '1;CHEVAL UN;CHEVAL UN'
  ].join('\n');
  assert.throws(() => TextImporter.parseTable(input), /colonnes en double/);
});

test('prend en charge les cellules CSV entre guillemets contenant un séparateur', () => {
  const input = [
    'N°;CHEVAUX;JOCKEYS;POIDS',
    '1;"CHEVAL; UN";"M. TEST";58,5'
  ].join('\n');
  const rows = TextImporter.parseTable(input);
  assert.equal(rows[0]['CHEVAUX'], 'CHEVAL; UN');
});

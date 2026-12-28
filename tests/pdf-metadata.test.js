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

test('signale les métadonnées contradictoires entre pages au lieu de choisir arbitrairement', () => {
  const result = PdfLayout.extractRaceMetadata([
    page([['Date :', '25/12/2026'], ['Hippodrome :', 'Vincennes']]),
    page([['Date :', '26/12/2026'], ['Hippodrome :', 'Auteuil']])
  ]);
  assert.equal(result.confidence, 'conflict');
  assert.equal(result.date, null);
  assert.equal(result.track, null);
  assert.equal(result.conflicts.length, 2);
});

test('conserve les métadonnées identiques répétées sur plusieurs pages', () => {
  const result = PdfLayout.extractRaceMetadata([
    page([['Date :', '25/12/2026'], ['Hippodrome :', 'Vincennes']]),
    page([['Date :', '25/12/2026'], ['Hippodrome :', 'Vincennes']])
  ]);
  assert.equal(result.confidence, 'labelled');
  assert.equal(result.date, '25/12/2026');
  assert.equal(result.track, 'Vincennes');
  assert.deepEqual(result.conflicts, []);
});

test('rejette les numéros dupliqués au lieu de supprimer arbitrairement une ligne', () => {
  const result = PdfLayout.validateRunnerRows([
    { number: 7, name: 'CHEVAL A', weight: '58.5' },
    { number: 7, name: 'CHEVAL B', weight: '60' },
    { number: 8, name: 'CHEVAL C', weight: '57' }
  ]);
  assert.deepEqual(result.duplicateNumbers, [7]);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.accepted[0].number, 8);
  assert.equal(result.rejected.length, 2);
});

test('rejette les lignes sans nom ou avec poids hors plage plausible', () => {
  const result = PdfLayout.validateRunnerRows([
    { number: 1, name: '', weight: '58' },
    { number: 2, name: 'CHEVAL B', weight: '120' },
    { number: 3, name: 'CHEVAL C', weight: '58,5' }
  ]);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.accepted[0].weight, 58.5);
  assert.equal(result.rejected.length, 2);
});

test('ne modifie pas les lignes valides et conserve leur numéro, nom et poids', () => {
  const input = [{ number: 4, name: 'CHEVAL TEST', weight: '60.5', sourceRow: { id: 'source' } }];
  const result = PdfLayout.validateRunnerRows(input);
  assert.equal(result.accepted[0].number, 4);
  assert.equal(result.accepted[0].name, 'CHEVAL TEST');
  assert.equal(result.accepted[0].weight, 60.5);
  assert.equal(result.accepted[0].sourceRow.id, 'source');
});

test('ordonne les fragments PDF par position horizontale avant reconstruction', () => {
  const items = [
    { str: 'BARZALONA', width: 35, transform: [1, 0, 0, 1, 120, 700] },
    { str: 'M.', width: 8, transform: [1, 0, 0, 1, 100, 700] },
    { str: 'CHEVAL', width: 30, transform: [1, 0, 0, 1, 40, 700] }
  ];
  const result = PdfLayout.groupLines(items, 3.5);
  const ordered = [...result[0].items].sort((a, b) => a.x - b.x);
  assert.deepEqual(ordered.map(item => item.str), ['CHEVAL', 'M.', 'BARZALONA']);
});

test('conserve les fragments successifs d’une cellule dans l’ordre de lecture', () => {
  const fragments = [
    { str: 'M.', x: 100 },
    { str: 'BARZALONA', x: 112 },
    { str: 'CHEVAL', x: 40 }
  ].sort((a, b) => a.x - b.x);
  const jockey = fragments.filter(item => item.x >= 86 && item.x < 132)
    .map(item => item.str).join(' ').trim();
  assert.equal(jockey, 'M. BARZALONA');
});


function runnerTablePage(runners) {
  const items = [
    ['CHEVAUX', 40], ['JOCKEY', 90], ['ENTRAINEUR', 140],
    ['CORDE', 265], ['POIDS', 285], ['PERF', 315]
  ].map(([str, x]) => ({ str, width: str.length * 4, transform: [1, 0, 0, 1, x, 700] }));
  for (const runner of runners) {
    items.push(
      { str: String(runner.number), width: 8, transform: [1, 0, 0, 1, 20, 680 - runner.number * 10] },
      { str: runner.name, width: 35, transform: [1, 0, 0, 1, 40, 680 - runner.number * 10] },
      { str: 'JOCKEY', width: 30, transform: [1, 0, 0, 1, 90, 680 - runner.number * 10] },
      { str: 'ENTRAINEUR', width: 40, transform: [1, 0, 0, 1, 140, 680 - runner.number * 10] },
      { str: '1', width: 4, transform: [1, 0, 0, 1, 265, 680 - runner.number * 10] },
      { str: String(runner.weight), width: 12, transform: [1, 0, 0, 1, 285, 680 - runner.number * 10] }
    );
  }
  return { items };
}

test('accepte un tableau PDF de moins de cinq chevaux valides', () => {
  const result = PdfLayout.reconstructPage(runnerTablePage([
    { number: 1, name: 'CHEVAL UN', weight: '58' },
    { number: 2, name: 'CHEVAL DEUX', weight: '59' },
    { number: 3, name: 'CHEVAL TROIS', weight: '60' }
  ]));
  assert.equal(result.rowCount, 3);
  assert.match(result.text, /CHEVAL TROIS/);
});

test('agrège les partants de plusieurs pages avec en-têtes répétés', () => {
  const result = PdfLayout.reconstructDocument([
    runnerTablePage([{ number: 1, name: 'CHEVAL UN', weight: '58' }]),
    runnerTablePage([{ number: 2, name: 'CHEVAL DEUX', weight: '59' }])
  ]);
  assert.equal(result.rowCount, 2);
  assert.match(result.text, /CHEVAL UN/);
  assert.match(result.text, /CHEVAL DEUX/);
});


function runnerContinuationPage(runners) {
  const items = [];
  for (const runner of runners) {
    const y = 680 - runner.number * 10;
    items.push(
      { str: String(runner.number), width: 8, transform: [1, 0, 0, 1, 20, y] },
      { str: runner.name, width: 35, transform: [1, 0, 0, 1, 40, y] },
      { str: 'JOCKEY', width: 30, transform: [1, 0, 0, 1, 90, y] },
      { str: 'ENTRAINEUR', width: 40, transform: [1, 0, 0, 1, 140, y] },
      { str: '1', width: 4, transform: [1, 0, 0, 1, 265, y] },
      { str: String(runner.weight), width: 12, transform: [1, 0, 0, 1, 285, y] }
    );
  }
  return { items };
}

test('agrège une page de continuation sans répéter les en-têtes après une page reconnue', () => {
  const result = PdfLayout.reconstructDocument([
    runnerTablePage([{ number: 1, name: 'CHEVAL UN', weight: '58' }]),
    runnerContinuationPage([{ number: 2, name: 'CHEVAL DEUX', weight: '59' }])
  ]);
  assert.equal(result.rowCount, 2);
  assert.match(result.text, /CHEVAL UN/);
  assert.match(result.text, /CHEVAL DEUX/);
  assert.match(result.warnings.join(' '), /Page de continuation/);
});

test('ne traite pas une page sans en-têtes comme continuation si aucune table n’a été reconnue', () => {
  const result = PdfLayout.reconstructDocument([
    runnerContinuationPage([{ number: 1, name: 'CHEVAL UN', weight: '58' }])
  ]);
  assert.equal(result.rowCount, 0);
  assert.equal(result.pages[0].error.includes('En-têtes du tableau'), true);
});


test('rattache un fragment de nom sur la ligne suivante au cheval précédent sans créer un nouveau partant', () => {
  const items = [
    ...runnerTablePage([{ number: 1, name: 'CHEVAL', weight: '58' }]).items,
    { str: 'UN', width: 10, transform: [1, 0, 0, 1, 40, 660] },
    { str: '2', width: 8, transform: [1, 0, 0, 1, 20, 650] },
    { str: 'CHEVAL DEUX', width: 40, transform: [1, 0, 0, 1, 40, 650] },
    { str: 'JOCKEY', width: 30, transform: [1, 0, 0, 1, 90, 650] },
    { str: 'ENTRAINEUR', width: 40, transform: [1, 0, 0, 1, 140, 650] },
    { str: '1', width: 4, transform: [1, 0, 0, 1, 265, 650] },
    { str: '59', width: 12, transform: [1, 0, 0, 1, 285, 650] }
  ];
  const result = PdfLayout.reconstructPage({ items });
  assert.equal(result.rowCount, 2);
  assert.match(result.text, /CHEVAL UN/);
  assert.match(result.text, /CHEVAL DEUX/);
});


test('associe jockey et entraîneur aux colonnes identifiées par leurs en-têtes réels', () => {
  const items = [
    { str: 'CHEVAUX', width: 30, transform: [1, 0, 0, 1, 40, 700] },
    { str: 'JOCKEY', width: 30, transform: [1, 0, 0, 1, 110, 700] },
    { str: 'ENTRAINEUR', width: 40, transform: [1, 0, 0, 1, 180, 700] },
    { str: 'CORDE', width: 20, transform: [1, 0, 0, 1, 265, 700] },
    { str: 'POIDS', width: 20, transform: [1, 0, 0, 1, 300, 700] },
    { str: 'PERF', width: 20, transform: [1, 0, 0, 1, 335, 700] },
    { str: '1', width: 8, transform: [1, 0, 0, 1, 20, 680] },
    { str: 'CHEVAL ALPHA', width: 45, transform: [1, 0, 0, 1, 40, 680] },
    { str: 'JOCKEY ALPHA', width: 48, transform: [1, 0, 0, 1, 110, 680] },
    { str: 'ENTRAINEUR ALPHA', width: 58, transform: [1, 0, 0, 1, 180, 680] },
    { str: '1', width: 4, transform: [1, 0, 0, 1, 265, 680] },
    { str: '58', width: 12, transform: [1, 0, 0, 1, 300, 680] },
    { str: '2', width: 8, transform: [1, 0, 0, 1, 20, 660] },
    { str: 'CHEVAL BETA', width: 42, transform: [1, 0, 0, 1, 40, 660] },
    { str: 'JOCKEY BETA', width: 42, transform: [1, 0, 0, 1, 110, 660] },
    { str: 'ENTRAINEUR BETA', width: 55, transform: [1, 0, 0, 1, 180, 660] },
    { str: '1', width: 4, transform: [1, 0, 0, 1, 265, 660] },
    { str: '59', width: 12, transform: [1, 0, 0, 1, 300, 660] }
  ];
  const result = PdfLayout.reconstructPage({ items });
  const rows = result.text.split('\n').filter(Boolean).slice(1);
  assert.equal(result.rowCount, 2);
  assert.match(rows[0], /CHEVAL ALPHA/);
  assert.match(rows[0], /JOCKEY ALPHA/);
  assert.match(rows[0], /ENTRAINEUR ALPHA/);
  assert.match(rows[1], /CHEVAL BETA/);
  assert.match(rows[1], /JOCKEY BETA/);
  assert.match(rows[1], /ENTRAINEUR BETA/);
});


test('conserve un partant dont le poids est absent et signale le champ à vérifier', () => {
  const items = [
    { str: 'CHEVAUX', width: 30, transform: [1, 0, 0, 1, 40, 700] },
    { str: 'JOCKEY', width: 30, transform: [1, 0, 0, 1, 110, 700] },
    { str: 'ENTRAINEUR', width: 40, transform: [1, 0, 0, 1, 180, 700] },
    { str: 'CORDE', width: 20, transform: [1, 0, 0, 1, 265, 700] },
    { str: 'POIDS', width: 20, transform: [1, 0, 0, 1, 300, 700] },
    { str: 'PERF', width: 20, transform: [1, 0, 0, 1, 335, 700] },
    { str: '1', width: 8, transform: [1, 0, 0, 1, 20, 680] },
    { str: 'CHEVAL SANS POIDS', width: 55, transform: [1, 0, 0, 1, 40, 680] },
    { str: 'JOCKEY TEST', width: 48, transform: [1, 0, 0, 1, 110, 680] },
    { str: 'ENTRAINEUR TEST', width: 58, transform: [1, 0, 0, 1, 180, 680] },
    { str: '1', width: 4, transform: [1, 0, 0, 1, 265, 680] }
  ];
  const result = PdfLayout.reconstructPage({ items });
  const row = result.text.split('\\n')[1].split('\\t');
  assert.equal(result.rowCount, 1);
  assert.equal(row[0], '1');
  assert.match(row[1], /CHEVAL SANS POIDS/);
  assert.equal(row[7], '');
  assert.match(result.warnings.join(' '), /poids manquant ou illisible/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
require('../Suivi_Turf_Turbo_V4_Sauvegarde.js');
const Backup = globalThis.TurfV4Backup;

const race = (id, extra = {}) => ({ id, raceName: 'Prix test', date: '2026-12-26', runners: [{ id: 'runner-1', number: 1, name: 'CHEVAL TEST' }], ...extra });

test('une sauvegarde complète conserve les données et est indépendante des objets d’origine', () => {
  const original = race('race-1', {
    expertPredictions: [{ selection5: [1, 2, 3, 4, 5] }],
    expertEvaluations: [{ officialArrival: [2, 1, 3] }],
    officialArrival: [2, 1, 3],
    runners: [{ id: 'runner-1', number: 1, name: 'CHEVAL TEST', historicalPerformances: [{ date: '2026-01-01', placing: 2 }] }]
  });
  const backup = Backup.buildBackup([original], '2026-12-26T10:00:00.000Z');
  original.runners[0].historicalPerformances[0].placing = 9;
  assert.equal(backup.races[0].runners[0].historicalPerformances[0].placing, 2);
  assert.deepEqual(backup.races[0].expertPredictions, [{ selection5: [1, 2, 3, 4, 5] }]);
  assert.deepEqual(backup.races[0].expertEvaluations[0].officialArrival, [2, 1, 3]);
  assert.deepEqual(backup.races[0].officialArrival, [2, 1, 3]);
  assert.deepEqual(Backup.validateBackup(backup), { valid: true, count: 1 });
});

test('le validateur refuse un format inconnu, un compte incohérent et les courses sans partants', () => {
  assert.equal(Backup.validateBackup({ app: 'autre', backupSchema: 1, races: [] }).valid, false);
  assert.equal(Backup.validateBackup({ app: 'Suivi Turf Turbo V4', backupSchema: 1, raceCount: 2, races: [race('r1')] }).valid, false);
  assert.equal(Backup.validateBackup({ app: 'Suivi Turf Turbo V4', backupSchema: 1, races: [{ id: 'r1' }] }).valid, false);
});

test('la fusion ajoute les nouvelles courses, ignore les doublons identiques et isole les conflits', () => {
  const existing = [race('race-1')];
  const incoming = [race('race-1'), race('race-2'), race('race-1', { raceName: 'Données divergentes' })];
  const merged = Backup.mergeRaces(existing, incoming);
  assert.equal(merged.added, 1);
  assert.equal(merged.duplicates, 1);
  assert.equal(merged.conflicts, 1);
  assert.equal(merged.races.length, 2);
  assert.equal(merged.races[0].raceName, 'Prix test');
  assert.equal(merged.conflictItems[0].reason, 'same_id_different_data');
});

test('un enregistrement crée une copie de sécurité et une écriture échouée restaure les données précédentes', () => {
  const values = new Map([['races', JSON.stringify([race('old')])]]);
  const storage = {
    failNextWrite: false,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (this.failNextWrite && key === 'races') { this.failNextWrite = false; throw new Error('quota'); }
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); }
  };
  const previous = values.get('races');
  Backup.writeStoredRaces(storage, 'races', 'snapshot', [race('new')]);
  assert.equal(values.get('snapshot'), previous);
  assert.equal(JSON.parse(values.get('races'))[0].id, 'new');

  const beforeFailure = values.get('races');
  storage.failNextWrite = true;
  assert.throws(() => Backup.writeStoredRaces(storage, 'races', 'snapshot', [race('third')]), /Écriture non confirmée/);
  assert.equal(values.get('races'), beforeFailure);
});

test('la restauration refuse un stockage local illisible au lieu de le remplacer', () => {
  const storage = { getItem() { return '{invalide'; }, setItem() { throw new Error('ne doit pas écrire'); } };
  assert.throws(() => Backup.writeStoredRaces(storage, 'races', 'snapshot', [race('new')]), /endommagé/);
});

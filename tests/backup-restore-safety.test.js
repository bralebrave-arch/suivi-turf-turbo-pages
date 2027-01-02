const test = require('node:test');
const assert = require('node:assert/strict');
require('../Suivi_Turf_Turbo_V4_Sauvegarde.js');
const Backup = globalThis.TurfV4Backup;
const Core = require('../Suivi_Turf_Turbo_V4_Noyau_Donnees.js');

const race = (id, extra = {}) => ({ id, raceName: 'Prix test', date: '2026-12-26', runners: [{ id: 'runner-1', number: 1, name: 'CHEVAL TEST' }], ...extra });

test('une sauvegarde complète conserve les données et est indépendante des objets d’origine', () => {
  const original = race('race-1', {
    expertPredictions: [{ selection5: [1, 2, 3, 4, 5] }],
    expertEvaluations: [{ officialArrival: [2, 1, 3] }],
    ground: { value: 'souple', status: 'verified', source: 'France Galop' },
    surface: { value: 'gazon', status: 'verified', source: 'France Galop' },
    startType: { value: 'autostart', status: 'verified', source: 'LeTROT' },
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


test('la détection des doublons ignore l’ordre des propriétés JSON', () => {
  const existing = [{ id: 'same', runners: [{ id: 'h1', name: 'CHEVAL', number: 1 }], raceName: 'Prix test' }];
  const incoming = [{ raceName: 'Prix test', id: 'same', runners: [{ number: 1, name: 'CHEVAL', id: 'h1' }] }];
  const merged = Backup.mergeRaces(existing, incoming);
  assert.equal(merged.added, 0);
  assert.equal(merged.duplicates + merged.conflicts, 1);
  if (merged.conflicts) assert.equal(merged.conflictItems[0].reason, 'same_id_different_data');
  assert.deepEqual(merged.races, existing);
});

test('la fusion préserve intégralement les courses existantes et isole les conflits', () => {
  const existingRace = race('race-1', {
    runners: [{ id: 'runner-1', number: 1, name: 'CHEVAL EXISTANT', historicalPerformances: [{ date: '2026-10-01', placing: 2 }] }],
    expertPredictions: [{ selection5: [1, 2, 3, 4, 5] }],
    officialArrival: [2, 1, 3],
    learning: { experts: { Conseil: { evaluatedRaces: 5 } } }
  });
  const existing = [existingRace];
  const incoming = [
    JSON.parse(JSON.stringify(existingRace)),
    race('race-2'),
    race('race-1', { raceName: 'Données divergentes', runners: [{ id: 'runner-x', number: 9, name: 'AUTRE CHEVAL' }] })
  ];
  const merged = Backup.mergeRaces(existing, incoming);
  assert.equal(merged.added, 1);
  assert.equal(merged.duplicates, 1);
  assert.equal(merged.conflicts, 1);
  assert.equal(merged.races.length, 2);
  assert.deepEqual(merged.races[0], existingRace);
  assert.equal(merged.races[0].runners[0].name, 'CHEVAL EXISTANT');
  assert.deepEqual(merged.races[0].expertPredictions, [{ selection5: [1, 2, 3, 4, 5] }]);
  assert.deepEqual(merged.races[0].officialArrival, [2, 1, 3]);
  assert.deepEqual(merged.races[0].learning, { experts: { Conseil: { evaluatedRaces: 5 } } });
  assert.equal(merged.conflictItems[0].reason, 'same_id_different_data');
  assert.equal(merged.conflictItems[0].incoming.raceName, 'Données divergentes');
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


test('une seconde lecture locale défaillante bloque toute écriture', () => {
  let reads = 0;
  let writes = 0;
  const storage = {
    getItem() { reads++; if (reads === 2) throw new Error('lecture interrompue'); return JSON.stringify([race('old')]); },
    setItem() { writes++; },
    removeItem() { writes++; }
  };
  assert.throws(() => Backup.writeStoredRaces(storage, 'races', 'snapshot', [race('new')]), /Seconde lecture du stockage impossible/);
  assert.equal(writes, 0);
});


test('une première sauvegarde non vérifiable retire les données partielles', () => {
  const values = new Map();
  let failVerification = true;
  const storage = {
    getItem(key) {
      if (key === 'races' && failVerification && values.has(key)) {
        failVerification = false;
        throw new Error('lecture de vérification interrompue');
      }
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  assert.throws(
    () => Backup.writeStoredRaces(storage, 'races', 'snapshot', [race('first')]),
    /Écriture non confirmée/
  );
  assert.equal(values.has('races'), false);
  assert.equal(values.has('snapshot'), false);
});

test('la restauration refuse un stockage local illisible au lieu de le remplacer', () => {
  const storage = { getItem() { return '{invalide'; }, setItem() { throw new Error('ne doit pas écrire'); } };
  assert.throws(() => Backup.writeStoredRaces(storage, 'races', 'snapshot', [race('new')]), /endommagé/);
});



test('une seconde lecture du stockage en erreur bloque toute écriture', () => {
  let reads = 0;
  let writes = 0;
  const storage = {
    getItem() {
      reads++;
      if (reads === 2) throw new Error('lecture interrompue');
      return JSON.stringify([race('existing')]);
    },
    setItem() { writes++; },
    removeItem() { writes++; }
  };
  assert.throws(
    () => Backup.writeStoredRaces(storage, 'races', 'snapshot', [race('replacement')]),
    /Seconde lecture du stockage impossible/
  );
  assert.equal(writes, 0);
});

test('le parcours complet normalise puis fusionne sans écraser une course déjà enregistrée', () => {
  const alreadySaved = race('already-saved', {
    runners: [{ id: 'saved-runner', number: 8, name: 'CHEVAL À CONSERVER', historicalPerformances: [{ date: '2026-09-01', placing: 1 }] }],
    expertPredictions: [{ selection7: [8, 2, 3, 4, 5, 6, 7] }],
    officialArrival: [8, 2, 3],
    learning: { experts: { Conseil: { evaluatedRaces: 7 } } }
  });
  const imported = race('incoming-course', {
    runners: [{ id: 'incoming-runner', number: 1, name: 'CHEVAL IMPORTÉ', jockey: 'JOCKEY', historicalPerformances: [{ date: '2026-10-01', placing: 2 }] }],
    expertPredictions: [{ selection5: [1, 2, 3, 4, 5] }],
    officialArrival: [1, 2, 3],
    learning: { experts: { Conseil: { evaluatedRaces: 2 } } }
  });
  const payload = Backup.buildBackup([imported]);
  const normalized = Backup.normalizeImportedRaces(payload, Core.normalizeRace);
  const merged = Backup.mergeRaces([alreadySaved], normalized);
  assert.equal(merged.added, 1);
  assert.equal(merged.duplicates, 0);
  assert.equal(merged.conflicts, 0);
  assert.equal(merged.races.length, 2);
  assert.deepEqual(merged.races[0], alreadySaved);
  assert.equal(merged.races[1].runners[0].name, 'CHEVAL IMPORTÉ');
  assert.equal(merged.races[1].runners[0].jockey.value, 'JOCKEY');
  assert.deepEqual(merged.races[1].expertPredictions, imported.expertPredictions);
  assert.deepEqual(merged.races[1].officialArrival, imported.officialArrival);
  assert.deepEqual(merged.races[1].learning, imported.learning);
});



test('une sauvegarde invalide est rejetée avant tout appel au normaliseur', () => {
  let normalizeCalls = 0;
  const invalid = { app: 'Suivi Turf Turbo V4', backupSchema: 1, raceCount: 2, races: [race('only-one')] };
  assert.throws(
    () => Backup.normalizeImportedRaces(invalid, value => { normalizeCalls++; return value; }),
    /nombre de courses annoncé/
  );
  assert.equal(normalizeCalls, 0);
});

test('la normalisation d’une sauvegarde ne modifie pas le fichier importé', () => {
  const original = race('immutable-import', {
    runners: [{ id: 'runner-immutable', number: 3, name: 'CHEVAL INTACT', jockey: 'JOCKEY', historicalPerformances: [{ date: '2026-10-01', placing: 2 }] }],
    expertPredictions: [{ selection5: [3, 1, 2, 4, 5] }],
    officialArrival: [3, 1, 2],
    learning: { experts: { Conseil: { evaluatedRaces: 6 } } }
  });
  const payload = Backup.buildBackup([original]);
  const before = JSON.stringify(payload);
  const normalized = Backup.normalizeImportedRaces(payload, Core.normalizeRace);
  normalized[0].runners[0].historicalPerformances[0].placing = 9;
  normalized[0].expertPredictions[0].selection5[0] = 99;
  assert.equal(JSON.stringify(payload), before);
  assert.equal(payload.races[0].runners[0].historicalPerformances[0].placing, 2);
  assert.equal(payload.races[0].expertPredictions[0].selection5[0], 3);
});

test('l’import normalisé restitue chevaux, performances, pronostics, arrivées et apprentissage', () => {
  const original = race('restore-roundtrip', {
    runners: [{
      id: 'runner-1', number: 1, name: 'CHEVAL TEST', jockey: 'JOCKEY', trainer: 'ENTRAINEUR',
      weightKg: 58, pmuOdds: { value: 4.2, source: 'PMU' },
      provenance: { pmuOdds: { sourceUrl: 'https://example.test/odds', verified: true } },
      historicalPerformances: [{ date: '2026-10-01', placing: 1, distance: 1600 }]
    }],
    expertPredictions: [{ expert: 'Conseil', selection5: [1, 2, 3, 4, 5], selection7: [1, 2, 3, 4, 5, 6, 7] }],
    expertEvaluations: [{ expert: 'Conseil', found: [1, 2] }],
    ground: { value: 'souple', status: 'verified', source: 'France Galop' },
    surface: { value: 'gazon', status: 'verified', source: 'France Galop' },
    startType: { value: 'autostart', status: 'verified', source: 'LeTROT' },
    officialArrival: [2, 1, 3],
    learning: { experts: { Conseil: { evaluatedRaces: 6, coverage: 0.67 } } },
    learningSummary: { evaluatedRaces: 6 },
    predictionHistory: [{ version: 'initial', picks: [1, 2, 3, 4, 5] }],
    evaluationHistory: [{ arrival: [2, 1, 3] }]
  });
  const backup = Backup.buildBackup([original]);
  // Utilise le véritable noyau V4, comme le parcours d’import de l’application.
  const restored = Backup.normalizeImportedRaces(backup, Core.normalizeRace)[0];
  assert.equal(restored.runners[0].name, 'CHEVAL TEST');
  assert.equal(restored.runners[0].jockey.value, 'JOCKEY');
  assert.equal(restored.runners[0].trainer.value, 'ENTRAINEUR');
  assert.equal(restored.runners[0].weightKg.value, 58);
  assert.deepEqual(restored.runners[0].historicalPerformances, original.runners[0].historicalPerformances);
  assert.deepEqual(restored.runners[0].provenance, original.runners[0].provenance);
  for (const field of ['ground', 'surface', 'startType']) {
    assert.equal(restored[field].value, original[field].value);
    assert.equal(restored[field].status, original[field].status);
    assert.equal(restored[field].source, original[field].source);
  }
  assert.equal(restored.runners[0].pmuOdds.value, 4.2);
  assert.deepEqual(restored.expertPredictions, original.expertPredictions);
  assert.deepEqual(restored.expertEvaluations, original.expertEvaluations);
  assert.deepEqual(restored.officialArrival, original.officialArrival);
  assert.deepEqual(restored.learning, original.learning);
  assert.deepEqual(restored.learningSummary, original.learningSummary);
  assert.deepEqual(restored.predictionHistory, original.predictionHistory);
  assert.deepEqual(restored.evaluationHistory, original.evaluationHistory);
});


test('la restauration conserve la source et la fraîcheur de collecte de la course', () => {
  const collectedAt = new Date().toISOString();
  const original = race('restore-source-metadata', {
    source: 'PMU',
    sourceUrl: 'https://www.pmu.fr/course/test',
    collectedAt,
    collectionStatus: 'partial',
    localTime: '14:25',
    runners: [{ id: 'runner-source', number: 4, name: 'CHEVAL SOURCE' }]
  });
  const backup = Backup.buildBackup([original]);
  const restored = Backup.normalizeImportedRaces(backup, Core.normalizeRace)[0];
  assert.equal(restored.source, 'PMU');
  assert.equal(restored.sourceUrl, original.sourceUrl);
  assert.equal(restored.collectedAt, collectedAt);
  assert.equal(restored.collectionStatus, 'partial');
  assert.equal(restored.localTime, '14:25');
  assert.equal(Core.assessFreshness(restored).status, 'fresh');
});


test('réimporter deux fois la même course reste idempotent et conserve apprentissage et pronostic initial', () => {
  const saved = race('race-stable', {
    runners: [{ id: 'runner-stable', number: 4, name: 'CHEVAL STABLE', historicalPerformances: [{ date: '2026-11-01', placing: 3 }] }],
    expertPredictions: [{ createdAt: '2026-12-01T10:00:00.000Z', selection5: [4, 2, 1, 3, 5], selection7: [4, 2, 1, 3, 5, 6, 7] }],
    officialArrival: [2, 4, 1],
    expertEvaluations: [{ expert: 'Conseil', coverage: 2 }],
    learning: { experts: { Conseil: { evaluatedRaces: 6, coverage: 0.72 } } }
  });
  const incoming = JSON.parse(JSON.stringify(saved));
  const first = Backup.mergeRaces([saved], [incoming]);
  const second = Backup.mergeRaces(first.races, [incoming]);
  assert.equal(first.duplicates, 1);
  assert.equal(second.duplicates, 1);
  assert.equal(second.added, 0);
  assert.equal(second.conflicts, 0);
  assert.equal(second.races.length, 1);
  assert.deepEqual(second.races[0].expertPredictions, saved.expertPredictions);
  assert.deepEqual(second.races[0].officialArrival, saved.officialArrival);
  assert.deepEqual(second.races[0].expertEvaluations, saved.expertEvaluations);
  assert.deepEqual(second.races[0].learning, saved.learning);
  assert.deepEqual(second.races[0].runners[0].historicalPerformances, saved.runners[0].historicalPerformances);
});

test('un conflit de même identifiant ne remplace jamais les données de la course déjà enregistrée', () => {
  const saved = race('race-conflict', {
    runners: [{ id: 'saved-horse', number: 7, name: 'CHEVAL SAUVEGARDÉ' }],
    expertPredictions: [{ selection7: [7, 1, 2, 3, 4, 5, 6] }],
    officialArrival: [7, 2, 1],
    learning: { experts: { Contradicteur: { evaluatedRaces: 5 } } }
  });
  const altered = race('race-conflict', {
    runners: [{ id: 'other-horse', number: 7, name: 'CHEVAL DIFFÉRENT' }],
    expertPredictions: [{ selection7: [1, 2, 3, 4, 5, 6, 7] }],
    officialArrival: [1, 2, 3],
    learning: { experts: { Contradicteur: { evaluatedRaces: 99 } } }
  });
  const merged = Backup.mergeRaces([saved], [altered]);
  assert.equal(merged.conflicts, 1);
  assert.equal(merged.added, 0);
  assert.equal(merged.races.length, 1);
  assert.deepEqual(merged.races[0], saved);
  assert.equal(merged.conflictItems[0].reason, 'same_id_different_data');
});

test('la restauration inclut une course active non encore enregistrée',()=>{
 const existing=[race('saved')],active=race('active',{expertPredictions:[{selection5:[1,2,3,4,5]}],officialArrival:[2,1,3]});
 const prepared=Backup.includeActiveRace(existing,active);
 assert.equal(prepared.length,2);assert.equal(prepared[0].id,'active');
 assert.deepEqual(prepared[0].expertPredictions,active.expertPredictions);
 assert.deepEqual(prepared[0].officialArrival,active.officialArrival);
 assert.equal(existing.length,1);
});
test('la version active d’une course ouverte est conservée avant de fusionner la sauvegarde',()=>{
 const stored=race('same',{raceName:'Ancien nom',runners:[{id:'runner-old',number:1,name:'ANCIEN CHEVAL'}]});
 const active=race('same',{raceName:'Nom modifié',runners:[{id:'runner-new',number:2,name:'CHEVAL ACTUEL'}],expertPredictions:[{selection5:[2,3,4,5,6]}]});
 const prepared=Backup.includeActiveRace([stored],active);
 const incoming=race('same',{raceName:'Version fichier',runners:[{id:'runner-file',number:9,name:'CHEVAL FICHIER'}]});
 const merged=Backup.mergeRaces(prepared,[incoming]);
 assert.equal(merged.conflicts,1);
 assert.equal(merged.races.length,1);
 assert.equal(merged.races[0].raceName,'Nom modifié');
 assert.equal(merged.races[0].runners[0].name,'CHEVAL ACTUEL');
 assert.deepEqual(merged.races[0].expertPredictions,active.expertPredictions);
 assert.equal(merged.conflictItems[0].incoming.raceName,'Version fichier');
});
test('sans course active, la préparation de restauration laisse les courses existantes intactes',()=>{
 const existing=[race('saved')];
 assert.deepEqual(Backup.includeActiveRace(existing,null),existing);
});
test('refuse une course active invalide avant toute fusion',()=>{
 assert.throws(()=>Backup.includeActiveRace([race('saved')],{id:'broken',runners:null}),/invalide/);
});


test('parcours complet sauvegarde JSON → restauration → fusion → stockage conserve les pronostics, arrivées et historiques', () => {
  const localOriginal = race('local-course', {
    runners: [{ id: 'local-runner', number: 9, name: 'CHEVAL LOCAL', historicalPerformances: [{ date: '2026-08-01', placing: 2 }] }],
    expertPredictions: [{ version: 'initiale', selection5: [9, 2, 3, 4, 5], selection7: [9, 2, 3, 4, 5, 6, 7] }],
    expertEvaluations: [{ expert: 'Conseil', found: [9, 2] }],
    officialArrival: [2, 9, 4],
    learning: { experts: { Conseil: { evaluatedRaces: 8, coverage: 0.75 } } }
  });
  const activeUnsaved = race('active-course', {
    runners: [{ id: 'active-runner', number: 1, name: 'CHEVAL ACTIF', historicalPerformances: [{ date: '2026-07-01', placing: 1 }] }],
    expertPredictions: [{ version: 'initiale', selection5: [1, 3, 2, 4, 5] }],
    expertEvaluations: [{ expert: 'Contradicteur', found: [1] }],
    officialArrival: [3, 1, 2],
    learning: { experts: { Contradicteur: { evaluatedRaces: 6, coverage: 0.66 } } }
  });
  const incoming = race('incoming-course', {
    source: 'LeTROT',
    sourceUrl: 'https://www.letrot.com/courses/2026-12-28/3302/2',
    collectedAt: '2026-12-28T09:30:00.000Z',
    collectionStatus: 'complete',
    raceCode: 'R2C2',
    expectedRunners: 13,
    prizeEur: 29000,
    runners: [{ id: 'incoming-runner', number: 4, name: 'CHEVAL IMPORTÉ', jockey: 'DRIVER TEST', trainer: 'ENTRAÎNEUR TEST', status: 'runner', historicalPerformances: [{ date: '2026-10-01', placing: 3 }] }],
    expertPredictions: [{ version: 'initiale', selection5: [4, 1, 2, 3, 5], selection7: [4, 1, 2, 3, 5, 6, 7] }],
    expertEvaluations: [{ expert: 'Architecte', found: [4, 1] }],
    officialArrival: [4, 1, 7],
    learning: { experts: { Architecte: { evaluatedRaces: 5, coverage: 0.8 } } },
    predictionHistory: [{ version: 'initiale', picks: [4, 1, 2, 3, 5] }],
    evaluationHistory: [{ arrival: [4, 1, 7] }]
  });

  // Sauvegarde locale complète, puis passage par un vrai aller-retour JSON.
  const persistedLocal = Core.normalizeRace(localOriginal);
  const payload = JSON.parse(JSON.stringify(Backup.buildBackup([persistedLocal, incoming])));
  assert.deepEqual(Backup.validateBackup(payload), { valid: true, count: 2 });

  // Même préparation que l'application : ne pas perdre la course active non encore enregistrée.
  const existingWithActive = Backup.includeActiveRace([persistedLocal], activeUnsaved);
  const normalized = Backup.normalizeImportedRaces(payload, Core.normalizeRace);
  const merged = Backup.mergeRaces(existingWithActive, normalized);

  assert.equal(merged.added, 1);
  assert.equal(merged.duplicates, 0);
  assert.equal(merged.conflicts, 1);
  assert.equal(merged.conflictItems[0].reason, 'same_id_different_data');
  assert.deepEqual(merged.races.map(item => item.id), ['active-course', 'local-course', 'incoming-course']);

  // Écriture réelle avec snapshot, relecture et contrôle des données après persistance.
  const values = new Map([['races', JSON.stringify([localOriginal])]]);
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  Backup.writeStoredRaces(storage, 'races', 'snapshot', merged.races);
  const persisted = Backup.readStoredRaces(storage, 'races');
  const restoredIncoming = persisted.find(item => item.id === 'incoming-course');
  const restoredLocal = persisted.find(item => item.id === 'local-course');
  const restoredActive = persisted.find(item => item.id === 'active-course');

  assert.equal(persisted.length, 3);
  assert.equal(restoredIncoming.source, 'LeTROT');
  assert.equal(restoredIncoming.raceCode, 'R2C2');
  assert.equal(restoredIncoming.expectedRunners, 13);
  assert.equal(restoredIncoming.prizeEur, 29000);
  assert.equal(restoredIncoming.runners[0].jockey.value, 'DRIVER TEST');
  assert.deepEqual(restoredIncoming.runners[0].historicalPerformances, incoming.runners[0].historicalPerformances);
  assert.deepEqual(restoredIncoming.expertPredictions, incoming.expertPredictions);
  assert.deepEqual(restoredIncoming.expertEvaluations, incoming.expertEvaluations);
  assert.deepEqual(restoredIncoming.officialArrival, incoming.officialArrival);
  assert.deepEqual(restoredIncoming.learning, incoming.learning);
  assert.deepEqual(restoredIncoming.predictionHistory, incoming.predictionHistory);
  assert.deepEqual(restoredIncoming.evaluationHistory, incoming.evaluationHistory);

  assert.deepEqual(restoredLocal.expertPredictions, persistedLocal.expertPredictions);
  assert.deepEqual(restoredLocal.officialArrival, persistedLocal.officialArrival);
  assert.deepEqual(restoredLocal.runners[0].historicalPerformances, persistedLocal.runners[0].historicalPerformances);
  assert.deepEqual(restoredActive.expertPredictions, activeUnsaved.expertPredictions);
  assert.deepEqual(restoredActive.officialArrival, activeUnsaved.officialArrival);
  assert.deepEqual(restoredActive.runners[0].historicalPerformances, activeUnsaved.runners[0].historicalPerformances);
  assert.ok(values.has('snapshot'), 'la copie de sécurité locale doit exister avant la nouvelle écriture');
});

test('l’import historique Ténor de Baune est compatible avec la restauration JSON sans écraser les courses locales', () => {
  const fixture = require('./fixtures/prix-tenor-de-baune-2026-12-27.json');
  const payload = JSON.parse(JSON.stringify(fixture));
  assert.deepEqual(Backup.validateBackup(payload), { valid: true, count: 1 });
  const imported = Backup.normalizeImportedRaces(payload, Core.normalizeRace);
  assert.equal(imported.length, 1);
  assert.deepEqual(imported[0].officialArrival, [4,18,7,8,11,14,13]);
  assert.equal(imported[0].expertPredictions[0].initial5.length, 5);
  assert.equal(imported[0].expertEvaluations[0].historicalImport, true);
  const existing = [race('existing-local', { officialArrival: [1,2,3], expertPredictions: [{ id: 'keep-this', selection5: [1,2,3,4,5] }] })];
  const first = Backup.mergeRaces(existing, imported);
  assert.equal(first.added, 1);
  assert.equal(first.conflicts, 0);
  assert.deepEqual(first.races[0], existing[0]);
  const second = Backup.mergeRaces(first.races, imported);
  assert.equal(second.added, 0);
  assert.equal(second.duplicates, 1);
  assert.equal(second.conflicts, 0);
  assert.deepEqual(second.races[0], existing[0]);
});

test('une archive historique documentée sans partants est acceptée mais ne devient pas analysable', () => {
  const historical = race('historical-only', {
    runners: [],
    historicalImport: true,
    officialArrival: [4, 18, 7, 8, 11, 14, 13],
    expertPredictions: [{ initial5: [8, 4, 18, 17, 15] }],
    expertEvaluations: [{ historicalImport: true, learningEligible: false, baselineResults: [] }]
  });
  const payload = Backup.buildBackup([historical]);
  assert.deepEqual(Backup.validateBackup(payload), { valid: true, count: 1 });
  const restored = Backup.normalizeImportedRaces(payload, Core.normalizeRace)[0];
  assert.deepEqual(restored.runners, []);
  assert.deepEqual(restored.officialArrival, historical.officialArrival);
  assert.equal(restored.historicalImport, true);
});

test('une course sans partants et sans marqueur historique explicite reste refusée', () => {
  const payload = Backup.buildBackup([race('empty-not-historical', { runners: [], officialArrival: [1, 2, 3] })]);
  assert.equal(Backup.validateBackup(payload).valid, false);
});

test('l’archive historique sans partants est visible comme archive et conserve les sélections au bilan', () => {
  const historical = race('historical-visible', {
    runners: [],
    historicalImport: true,
    officialArrival: [4, 18, 7, 8, 11, 14, 13],
    expertPredictions: [{ initial5: [8, 4, 18, 17, 15] }],
    expertEvaluations: [{
      raceId: 'historical-visible',
      historicalImport: true,
      learningEligible: false,
      baselineResults: [
        { id: 'initial5', name: 'Pronostic initial à 5', top5Hits: 3, top7Hits: 3, winnerFound: true },
        { id: 'balanced5', name: 'Combinaison équilibrée à 5', top5Hits: 3, top7Hits: 4, winnerFound: true },
        { id: 'offensive5', name: 'Combinaison offensive à 5', top5Hits: 3, top7Hits: 3, winnerFound: true },
        { id: 'selection7', name: 'Combinaison finale à 7', top5Hits: 3, top7Hits: 4, winnerFound: true }
      ]
    }]
  });
  const summary = require('../Suivi_Turf_Turbo_V4_Evaluation_Experts.js').summarizeBaselines(historical.expertEvaluations);
  assert.equal(summary.find(x => x.id === 'initial5').top5Hits, 3);
  assert.equal(summary.find(x => x.id === 'balanced5').top7Hits, 4);
  assert.equal(historical.expertEvaluations[0].learningEligible, false);
});

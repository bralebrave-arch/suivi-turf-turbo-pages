const test=require('node:test');
const assert=require('node:assert/strict');
const {sameRace,reconcileRace}=require('../api/reconcile-race');
const base={date:'2026-12-28',track:'Bordeaux-Le Bouscat',meeting:2,raceNumber:2,raceCode:'R2C2',discipline:'trot_attele',distanceM:2550,source:'LeTROT',runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown',jockey:null,trainer:'A. TRAINER'}]};
test('refuse le rapprochement si un critère d’identité de course diffère ou manque',()=>{
 assert.equal(sameRace(base,{...base,track:'Laval'}),false);
 const result=reconcileRace(base,{...base,meeting:null,source:'Canalturf',runners:[]});
 assert.equal(result.matched,false);assert.equal(result.race,base);
});
test('enrichit un champ vide uniquement sur numéro et nom exacts, sans changer le statut',()=>{
 const other={...base,source:'Canalturf',sourceUrl:'https://www.canalturf.com/example',runners:[{number:1,name:'Igliano des Iris',jockey:{value:'P. LERENARD',status:'unverified',source:'Canalturf',sourceUrl:'https://www.canalturf.com/example'}}]};
 const result=reconcileRace(base,other);
 assert.equal(result.matched,true);assert.equal(result.race.runners[0].jockey.value,'P. LERENARD');
 assert.equal(result.race.runners[0].status,'unknown');assert.equal(result.enriched.length,1);
});
test('conserve les contradictions au lieu d’écraser la donnée primaire',()=>{
 const other={...base,source:'Canalturf',runners:[{number:1,name:'IGLIANO DES IRIS',jockey:'AUTRE DRIVER'}]};
 const result=reconcileRace(base,other);
 assert.equal(result.race.runners[0].trainer,'A. TRAINER');
 assert.equal(result.conflicts[0].type,'field_conflict');
});
test('n’associe jamais un cheval sur le nom seul',()=>{
 const other={...base,source:'Canalturf',runners:[{number:7,name:'IGLIANO DES IRIS',jockey:'P. LERENARD'}]};
 const result=reconcileRace(base,other);
 assert.equal(result.conflicts[0].type,'runner_unmatched');
});
test('préserve toutes les données déjà connues du cheval lors d’un import LeTROT incomplet',()=>{
 const primary={...base,runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown',jockey:null,trainer:null,weightKg:null,handicapValue:null,shoeing:null,earningsEur:null,recentForm:null,pmuOdds:null,historicalPerformances:[]}]};
 const secondary={...base,source:'Canalturf',sourceUrl:'https://www.canalturf.com/race',surface:'herbe',ground:'souple',runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner',jockey:{value:'P. LERENARD',source:'Canalturf',status:'unverified'},trainer:{value:'A. TRAINER',source:'Canalturf',status:'unverified'},weightKg:{value:62,source:'Canalturf',status:'unverified'},handicapValue:{value:38,source:'Canalturf',status:'unverified'},shoeing:{value:'déferré',source:'Canalturf',status:'unverified'},earningsEur:{value:125000,source:'Canalturf',status:'unverified'},recentForm:{value:['1a','2a'],source:'Canalturf',status:'unverified'},pmuOdds:{value:4.2,source:'Canalturf',status:'unverified'},historicalPerformances:[{date:'2026-11-01',placing:2}],notes:'note conservée'}]};
 const result=reconcileRace(primary,secondary),runner=result.race.runners[0];
 for(const field of ['jockey','trainer','weightKg','handicapValue','shoeing','earningsEur','recentForm','pmuOdds'])assert.ok(runner[field]?.value!==undefined,field+' doit être préservé');
 assert.equal(runner.status,'unknown');assert.equal(runner.historicalPerformances.length,1);
 assert.equal(runner.notes.value,'note conservée');assert.equal(result.race.surface,'herbe');assert.equal(result.race.ground,'souple');
});

test('garde la course et les données déjà enregistrées comme source prioritaire',()=>{
 const primary={...base,raceName:'Prix conservé',surface:'cendrée',runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner',jockey:{value:'Driver validé',status:'verified'},weightKg:{value:62,status:'verified'},notes:{value:'note utilisateur',status:'manual'},historicalPerformances:[{date:'2026-11-01',placing:2}]}],expertPredictions:[{id:'pred-1'}],expertEvaluations:[{predictionId:'pred-1'}],officialArrival:[1]};
 const secondary={...base,raceName:'Nom concurrent',surface:'herbe',source:'LeTROT',runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown',jockey:'Autre driver',weightKg:58,notes:'note importée',historicalPerformances:[]}]};
 const result=reconcileRace(primary,secondary),runner=result.race.runners[0];
 assert.equal(result.race.raceName,'Prix conservé');assert.equal(result.race.surface,'cendrée');
 assert.equal(runner.status,'runner');assert.equal(runner.jockey.value,'Driver validé');assert.equal(runner.weightKg.value,62);assert.equal(runner.notes.value,'note utilisateur');
 assert.deepEqual(runner.historicalPerformances,[{date:'2026-11-01',placing:2}]);
 assert.deepEqual(result.race.expertPredictions,[{id:'pred-1'}]);assert.deepEqual(result.race.expertEvaluations,[{predictionId:'pred-1'}]);assert.deepEqual(result.race.officialArrival,[1]);
});

const Core = require('../Suivi_Turf_Turbo_V4_Noyau_Donnees');
test('la normalisation V4 conserve les métadonnées étendues de la course et des chevaux',()=>{
 const input={...base,id:'race-preserve-meta',customRaceField:{origin:'manual'},expertPredictions:[{id:'prediction-1',balanced5:[1,2,3,4,5],offensive5:[6,7,8,9,10]}],expertEvaluations:[{predictionId:'prediction-1',score:4}],officialArrival:[1,3,2],runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner',customRunnerField:{source:'user'},notes:'note personnelle',historicalPerformances:[{date:'2026-11-01',placing:2}]}]};
 const normalized=Core.normalizeRace(input);
 assert.deepEqual(normalized.customRaceField,{origin:'manual'});
 assert.deepEqual(normalized.expertPredictions,input.expertPredictions);
 assert.deepEqual(normalized.expertEvaluations,input.expertEvaluations);
 assert.deepEqual(normalized.officialArrival,[1,3,2]);
 assert.deepEqual(normalized.runners[0].customRunnerField,{source:'user'});
 assert.equal(normalized.runners[0].notes,'note personnelle');
 assert.deepEqual(normalized.runners[0].historicalPerformances,[{date:'2026-11-01',placing:2,discipline:'',distanceM:null,track:'',ground:'',surface:'',fieldSize:null,status:'',sourceStatus:'',source:'',sourceUrl:null}]);
 assert.equal(normalized.runners[0].jockey.value,null);
});

test('applique un statut confirmé importé si le statut existant est inconnu',()=>{ const primary={...base,runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown'}]}; const secondary={...base,source:'LeTROT',runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner'}]}; const result=reconcileRace(primary,secondary); assert.equal(result.race.runners[0].status,'runner'); assert.ok(result.enriched.some(x=>x.field==='status')); });
test('préserve un statut déjà confirmé et signale une contradiction',()=>{ const primary={...base,runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner'}]}; const secondary={...base,source:'LeTROT',runners:[{number:1,name:'IGLIANO DES IRIS',status:'non_runner'}]}; const result=reconcileRace(primary,secondary); assert.equal(result.race.runners[0].status,'runner'); assert.equal(result.conflicts[0].type,'status_conflict'); });

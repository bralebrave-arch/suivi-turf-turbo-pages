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

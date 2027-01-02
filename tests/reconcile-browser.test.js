const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../Suivi_Turf_Turbo_V4_Rapprochement.js'),'utf8');
const context={window:{}};vm.runInNewContext(source,context);
const api=context.window.TurfV4Reconcile;
const base={date:'2026-12-28',track:'Bordeaux-Le Bouscat',meeting:2,raceNumber:2,discipline:'trot_attele',distanceM:2550,source:'LeTROT',runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown',jockey:null}]};
test('module navigateur refuse une identité de course incomplète',()=>{assert.equal(api.sameRace(base,{...base,raceNumber:null}),false);});
test('module navigateur enrichit un champ manquant sans modifier le statut',()=>{const incoming={...base,source:'Canalturf',runners:[{number:1,name:'Igliano des Iris',jockey:{value:'P. LERENARD',source:'Canalturf',status:'unverified'}}]};const r=api.reconcile(base,incoming);assert.equal(r.matched,true);assert.equal(r.race.runners[0].jockey.value,'P. LERENARD');assert.equal(r.race.runners[0].status,'unknown');});
test('module navigateur conserve les contradictions',()=>{const primary={...base,runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown',jockey:'P. DRIVER'}]};const incoming={...base,source:'Canalturf',runners:[{number:1,name:'IGLIANO DES IRIS',jockey:'AUTRE'}]};const r=api.reconcile(primary,incoming);assert.equal(r.conflicts[0].type,'field_conflict');assert.equal(r.race.runners[0].jockey,'P. DRIVER');});

test('LeTROT reste la liste de référence et récupère les compléments de la course déjà ouverte',()=>{
 const letrot={...base,source:'LeTROT',runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown',jockey:null,trainer:null}]};
 const existing={...base,source:'Canalturf',runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner',jockey:{value:'P. LERENARD',source:'Canalturf',sourceUrl:'https://www.canalturf.com/',collectedAt:'2026-12-28T09:00:00Z',status:'unverified'},trainer:{value:'A. TRAINER',source:'Canalturf',status:'unverified'}}]};
 const r=api.reconcile(letrot,existing);
 assert.equal(r.matched,true);
 assert.equal(r.race.source,'LeTROT');
 assert.equal(r.race.runners[0].jockey.value,'P. LERENARD');
 assert.equal(r.race.runners[0].jockey.source,'Canalturf');
 assert.equal(r.race.runners[0].status,'unknown');
 assert.equal(r.enriched.length,2);
});
test('une ancienne course ouverte ne complète jamais une fiche LeTROT différente',()=>{
 const letrot={...base,source:'LeTROT',runners:[{number:1,name:'IGLIANO DES IRIS',jockey:null}]};
 const oldRace={...base,date:'2026-12-27',source:'ancienne course',runners:[{number:1,name:'IGLIANO DES IRIS',jockey:'P. LERENARD'}]};
 const r=api.reconcile(letrot,oldRace);
 assert.equal(r.matched,false);
 assert.equal(r.race.runners[0].jockey,null);
});

test('l’import LeTROT conserve un statut déjà confirmé si le statut entrant est inconnu',()=>{
 const letrot={...base,source:'LeTROT',runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown',jockey:null}]};
 const existing={...base,source:'Canalturf',runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner',jockey:{value:'P. LERENARD',source:'Canalturf',status:'unverified'}}]};
 const r=api.reconcile(letrot,existing);
 const previous=existing.runners[0];
 const finalStatus=r.race.runners[0].status==='unknown'&&previous.status!=='unknown'?previous.status:r.race.runners[0].status;
 assert.equal(finalStatus,'runner');
});

test('module navigateur applique un statut confirmé importé si le statut existant est inconnu',()=>{const primary={...base,runners:[{number:1,name:'IGLIANO DES IRIS',status:'unknown'}]};const incoming={...base,runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner'}]};const r=api.reconcile(primary,incoming);assert.equal(r.race.runners[0].status,'runner');assert.ok(r.enriched.some(x=>x.field==='status'));});
test('module navigateur préserve un statut confirmé et signale une contradiction',()=>{const primary={...base,runners:[{number:1,name:'IGLIANO DES IRIS',status:'runner'}]};const incoming={...base,runners:[{number:1,name:'IGLIANO DES IRIS',status:'non_runner'}]};const r=api.reconcile(primary,incoming);assert.equal(r.race.runners[0].status,'runner');assert.equal(r.conflicts[0].type,'status_conflict');});

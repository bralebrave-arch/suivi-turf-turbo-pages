/* Suivi Turf Turbo V4 — évaluation des sept perspectives après arrivée officielle.
 * Mesures descriptives uniquement. Aucune modification rétroactive des pronostics.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.TurfV4ExpertEvaluation=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function evaluate(prediction, arrival){
 if(!prediction||!Array.isArray(prediction.reports)||!Array.isArray(arrival)||arrival.length<3)throw new Error('Pronostic initial et arrivée officielle (au moins 3 chevaux) requis.');
 if(arrival.some(n=>!Number.isSafeInteger(n)||n<1))throw new Error('Chaque numéro d’arrivée doit être un entier positif.');
 const allowed=new Set((prediction.runnerNumbers||[]).map(Number));
 if(allowed.size&&arrival.some(n=>!allowed.has(n)))throw new Error('L’arrivée contient un numéro qui ne figure pas parmi les partants confirmés.');
 if(allowed.size&&arrival.length>allowed.size)throw new Error('L’arrivée contient plus de chevaux que le nombre de partants confirmés.');
 const unique=new Set(arrival);
 if(unique.size!==arrival.length)throw new Error('Un numéro apparaît plusieurs fois dans l’arrivée.');
 const reports=prediction.reports.map(expert=>{
  const top5=Array.isArray(expert.top5)?expert.top5:[];
  const top7=Array.isArray(expert.top7)?expert.top7:[];
  const first5=new Set(arrival.slice(0,5));
  const first7=new Set(arrival.slice(0,7));
  const hits5=top5.filter(n=>first5.has(n));
  const hits7=top7.filter(n=>first7.has(n));
  const winner=arrival[0];
  return {id:expert.id,name:expert.name,top5Hits:hits5.length,top7Hits:hits7.length,top5Found:hits5,top7Found:hits7,winnerFound:top7.includes(winner),arrivalCoverage:Math.round(hits7.length/Math.min(7,arrival.length)*100)};
 });
 const first5=new Set(arrival.slice(0,5)),first7=new Set(arrival.slice(0,7)),winner=arrival[0];
 const baselines=[['initial5','Pronostic initial à 5'],['balanced5','Combinaison équilibrée à 5'],['offensive5','Combinaison offensive à 5'],['statisticalTop5','Classement statistique'],['selection5','Combinaison finale à 5'],['selection7','Combinaison finale à 7']].map(([key,name])=>{const picks=Array.isArray(prediction[key])?prediction[key]:[];const hits5=picks.filter(n=>first5.has(n)),hits7=picks.filter(n=>first7.has(n));return {id:key,name,picks:picks.slice(),top5Hits:hits5.length,top7Hits:hits7.length,top5Found:hits5,top7Found:hits7,winnerFound:picks.includes(winner),arrivalCoverage:picks.length?Math.round(hits7.length/Math.min(picks.length,7)*100):null};});
 return {version:'1.1',evaluatedAt:new Date().toISOString(),officialArrival:arrival.slice(),expertResults:reports,baselineResults:baselines,method:'Comparaison descriptive des sept perspectives, du classement statistique et des combinaisons finales. Aucun score n’est une probabilité.',learningEligible:reports.length===7&&['conseil','contradicteur','architecte','optimiste','exterieur','executant','president'].every(id=>reports.some(x=>x.id===id&&Number.isFinite(x.arrivalCoverage)))};
}
function generateCombinations(result){
 if(!result||!Array.isArray(result.consensus)||!Array.isArray(result.reports))throw new Error('Classements des sept perspectives requis pour construire les deux combinaisons.');
 const active=result.consensus.filter(x=>Number.isFinite(Number(x.number)));
 const balanced=active.slice().sort((a,b)=>(b.score??-1)-(a.score??-1)).slice(0,5).map(x=>Number(x.number));
 const roleIds=['optimiste','exterieur','contradicteur'];
 const roleRanks=roleIds.map(id=>result.reports.find(r=>r.id===id)).filter(Boolean);
 const offensiveOrder=active.map(x=>{
  const ranks=roleRanks.map(r=>{const i=(r.ranking||[]).findIndex(y=>Number(y.number)===Number(x.number));return i<0?null:i+1;}).filter(Number.isFinite);
  return {number:Number(x.number),score:x.score??0,rank:ranks.length?ranks.reduce((a,b)=>a+b,0)/ranks.length:999};
 }).sort((a,b)=>a.rank-b.rank||b.score-a.score);
 let offensive=offensiveOrder.slice(0,5).map(x=>x.number);
 if(balanced.length===5&&offensive.length===5&&offensive.every(n=>balanced.includes(n))){
  const alternative=offensiveOrder.find(x=>!balanced.includes(x.number));
  if(alternative)offensive=[...offensive.slice(0,4),alternative.number];
 }
 return {balanced5:balanced,offensive5:offensive,method:'Équilibrée : consensus des sept perspectives. Offensive : classement croisé des perspectives Optimiste, Extérieur et Contradicteur, avec recherche d’un profil différent du consensus lorsque les données le permettent.',warning:'Deux sélections exploratoires, non probabilistes. Les cinq chevaux restent à vérifier selon les partants confirmés et les données disponibles.'};
}
function summarize(evaluations){
 const rows=Array.isArray(evaluations)?evaluations:[];
 const roles=new Map();
 rows.forEach((e,index)=>{
  if(e?.learningEligible===false)return;
  const raceKey=String(e.raceId||e.raceKey||((e.raceName||'course-inconnue')+'|'+(e.raceDate||e.predictionId||('evaluation-'+index))));
  (e.expertResults||[]).forEach(r=>{
   if(!r||!r.id)return;
   const x=roles.get(r.id)||{id:r.id,name:r.name,races:0,top5Hits:0,top7Hits:0,winnersFound:0,coverageTotal:0,_byRace:new Map()};
   const previous=x._byRace.get(raceKey);
   const stamp=Date.parse(e.evaluatedAt||'')||index;
   if(!previous||stamp>=previous.stamp)x._byRace.set(raceKey,{stamp,result:r});
   roles.set(r.id,x);
  });
 });
 return [...roles.values()].map(x=>{
  const distinct=[...x._byRace.values()].map(v=>v.result);
  x.races=distinct.length;
  distinct.forEach(r=>{x.top5Hits+=r.top5Hits||0;x.top7Hits+=r.top7Hits||0;x.winnersFound+=r.winnerFound?1:0;x.coverageTotal+=r.arrivalCoverage||0;});
  const averageArrivalCoverage=Math.round(x.coverageTotal/x.races*10)/10;
  return {id:x.id,name:x.name,races:x.races,top5Hits:x.top5Hits,top7Hits:x.top7Hits,winnersFound:x.winnersFound,averageArrivalCoverage,weightAdjustment:x.races<5?1:Math.round(Math.max(.85,Math.min(1.15,.85+(averageArrivalCoverage/100)*.30))*1000)/1000};
 });
}

function summarizeBaselines(rows){
 const latest=new Map();
 (Array.isArray(rows)?rows:[]).forEach((e,index)=>{
  const key=String(e.raceId||e.raceKey||((e.raceName||'course-inconnue')+'|'+(e.raceDate||e.predictionId||('evaluation-'+index))));
  const stamp=Date.parse(e.evaluatedAt||'')||index;
  const previous=latest.get(key);
  if(!previous||stamp>=previous.stamp)latest.set(key,{stamp,e});
 });
 const totals=new Map();
 [...latest.values()].forEach(({e})=>(Array.isArray(e.baselineResults)?e.baselineResults:[]).forEach(r=>{
  if(!r||!['initial5','balanced5','offensive5','statisticalTop5','selection5','selection7'].includes(r.id))return;
  const x=totals.get(r.id)||{id:r.id,name:r.name||r.id,races:0,top5Hits:0,top7Hits:0,winnersFound:0};
  x.races++;x.top5Hits+=Number(r.top5Hits)||0;x.top7Hits+=Number(r.top7Hits)||0;x.winnersFound+=r.winnerFound?1:0;totals.set(r.id,x);
 }));
 return [...totals.values()].map(x=>({...x,averageTop5Hits:x.races?Math.round(x.top5Hits/x.races*100)/100:0,averageTop7Hits:x.races?Math.round(x.top7Hits/x.races*100)/100:0,top5Rate:x.races?Math.round(x.top5Hits/(5*x.races)*1000)/10:0,top7Rate:x.races?Math.round(x.top7Hits/(7*x.races)*1000)/10:0}));
}
return {version:'1.2',evaluate,generateCombinations,summarize,summarizeBaselines};
});
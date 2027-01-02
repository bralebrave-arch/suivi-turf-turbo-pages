'use strict';
const text=v=>v==null?'':String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function raceIdentity(r){
 const date=text(r?.date),track=text(r?.track),meeting=Number(r?.meeting),raceNumber=Number(r?.raceNumber),discipline=text(r?.discipline),distance=Number(r?.distanceM);
 return {date,track,meeting:Number.isInteger(meeting)?meeting:null,raceNumber:Number.isInteger(raceNumber)?raceNumber:null,discipline,distance:Number.isFinite(distance)&&distance>0?distance:null};
}
function sameRace(a,b){
 const x=raceIdentity(a),y=raceIdentity(b);
 return !!(x.date&&x.track&&x.meeting&&x.raceNumber&&x.discipline&&x.distance&&x.date===y.date&&x.track===y.track&&x.meeting===y.meeting&&x.raceNumber===y.raceNumber&&x.discipline===y.discipline&&x.distance===y.distance);
}
function valueOf(v){return v&&typeof v==='object'&&Object.prototype.hasOwnProperty.call(v,'value')?v.value:v;}
function empty(v){const x=valueOf(v);return x==null||x===''||(Array.isArray(x)&&!x.length);}
const runnerFields=['jockey','trainer','shoeing','sexAge','distanceM','record','earningsEur','averageEarningsEur','trainerOpinion','draw','weightKg','handicapValue','odds','pmuOdds','parisTurfOdds','tierceMagazineOdds','recentForm','distanceSuitability','trackSuitability','groundSuitability','disciplineSuitability','valueSuitability','scenarioSuitability','tacticalProfile','notes'];
const raceFields=['localTime','country','prizeEur','surface','ground','startType'];
function reconcileRace(primary,secondary){
 if(!primary||!Array.isArray(primary.runners)||!secondary||!Array.isArray(secondary.runners))throw new TypeError('Deux courses avec une liste runners sont requises.');
 if(!sameRace(primary,secondary))return {matched:false,reason:'Identité de course incomplète ou différente : aucune fusion effectuée.',race:primary,conflicts:[{type:'race_identity',primary:raceIdentity(primary),secondary:raceIdentity(secondary)}],matchedRunners:0};
 const byKey=new Map(primary.runners.map(r=>[String(r.number)+'|'+text(r.name),r]));
 const conflicts=[],enriched=[];
 for(const other of secondary.runners){
  const key=String(other.number)+'|'+text(other.name),target=byKey.get(key);
  if(!target){conflicts.push({type:'runner_unmatched',number:other.number,name:other.name,source:secondary.source||null});continue;}
  const previousStatus=target.status||'unknown',incomingStatus=other.status||'unknown';
  if(previousStatus==='unknown'&&incomingStatus!=='unknown'){target.status=incomingStatus;enriched.push({number:target.number,field:'status',source:secondary.source||null});}
  else if(incomingStatus!=='unknown'&&previousStatus!=='unknown'&&previousStatus!==incomingStatus)conflicts.push({type:'status_conflict',number:target.number,name:target.name,primary:previousStatus,secondary:incomingStatus,secondarySource:secondary.source||null});
  for(const field of runnerFields){
   const incoming=other[field],existing=target[field],iv=valueOf(incoming),ev=valueOf(existing);
   if(empty(incoming))continue;
   if(empty(existing)){
    const meta=incoming&&typeof incoming==='object'?incoming:{value:iv,status:'unverified',source:secondary.source||null,sourceUrl:secondary.sourceUrl||null,collectedAt:secondary.collectedAt||null};
    target[field]=meta;enriched.push({number:target.number,field,source:meta.source||secondary.source||null});
   }else if(JSON.stringify(ev)!==JSON.stringify(iv))conflicts.push({type:'field_conflict',number:target.number,name:target.name,field,primary:ev,secondary:iv,secondarySource:incoming?.source||secondary.source||null});
  }
  if((!Array.isArray(target.historicalPerformances)||!target.historicalPerformances.length)&&Array.isArray(other.historicalPerformances)&&other.historicalPerformances.length){target.historicalPerformances=other.historicalPerformances;enriched.push({number:target.number,field:'historicalPerformances'});}
  if(!target.id&&other.id)target.id=other.id;
 }
 const race={...primary};
 for(const field of raceFields)if(empty(race[field])&&!empty(secondary[field]))race[field]=secondary[field];
 if(!race.sourceUrl&&secondary.sourceUrl)race.sourceUrl=secondary.sourceUrl;
 if(!race.collectedAt&&secondary.collectedAt)race.collectedAt=secondary.collectedAt;
 return {matched:true,race:{...race,runners:primary.runners},matchedRunners:primary.runners.length-conflicts.filter(c=>c.type==='runner_unmatched').length,enriched,conflicts,secondarySource:secondary.source||null};
}
module.exports={raceIdentity,sameRace,reconcileRace};

'use strict';
const text=v=>v==null?'':String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function raceIdentity(r){
 const date=text(r?.date),track=text(r?.track),meeting=Number(r?.meeting),raceNumber=Number(r?.raceNumber),discipline=text(r?.discipline),distance=Number(r?.distanceM);
 return {date,track,meeting:Number.isInteger(meeting)?meeting:null,raceNumber:Number.isInteger(raceNumber)?raceNumber:null,discipline,distance:Number.isFinite(distance)&&distance>0?distance:null};
}
function sameRace(a,b){
 const x=raceIdentity(a),y=raceIdentity(b);
 return !!(x.date&&x.track&&x.meeting&&x.raceNumber&&x.discipline&&x.distance&&
 x.date===y.date&&x.track===y.track&&x.meeting===y.meeting&&x.raceNumber===y.raceNumber&&x.discipline===y.discipline&&x.distance===y.distance);
}
function valueOf(v){return v&&typeof v==='object'&&Object.prototype.hasOwnProperty.call(v,'value')?v.value:v;}
function reconcileRace(primary,secondary){
 if(!primary||!Array.isArray(primary.runners)||!secondary||!Array.isArray(secondary.runners))throw new TypeError('Deux courses avec une liste runners sont requises.');
 if(!sameRace(primary,secondary))return {matched:false,reason:'Identité de course incomplète ou différente : aucune fusion effectuée.',race:primary,conflicts:[{type:'race_identity',primary:raceIdentity(primary),secondary:raceIdentity(secondary)}],matchedRunners:0};
 const byKey=new Map(primary.runners.map(r=>[String(r.number)+'|'+text(r.name),r]));
 const conflicts=[],enriched=[];
 for(const other of secondary.runners){
  const key=String(other.number)+'|'+text(other.name),target=byKey.get(key);
  if(!target){conflicts.push({type:'runner_unmatched',number:other.number,name:other.name,source:secondary.source||null});continue;}
  const fields=['jockey','trainer','draw','weightKg','handicapValue','recentForm','odds'];
  for(const field of fields){
   const incoming=other[field],existing=target[field],iv=valueOf(incoming),ev=valueOf(existing);
   if(iv==null||iv===''||(Array.isArray(iv)&&!iv.length))continue;
   if(ev==null||ev===''||(Array.isArray(ev)&&!ev.length)){
    const meta=incoming&&typeof incoming==='object'?incoming:{value:iv,status:'unverified',source:secondary.source||null,sourceUrl:secondary.sourceUrl||null,collectedAt:secondary.collectedAt||null};
    target[field]=meta;enriched.push({number:target.number,field,source:meta.source||secondary.source||null});
   }else if(JSON.stringify(ev)!==JSON.stringify(iv)){
    conflicts.push({type:'field_conflict',number:target.number,name:target.name,field,primary:ev,secondary:iv,secondarySource:incoming?.source||secondary.source||null});
   }
  }
 }
 // Never import/override runner status or the primary runner list from a secondary source.
 return {matched:true,race:{...primary,runners:primary.runners},matchedRunners:primary.runners.length-conflicts.filter(c=>c.type==='runner_unmatched').length,enriched,conflicts,secondarySource:secondary.source||null};
}
module.exports={raceIdentity,sameRace,reconcileRace};

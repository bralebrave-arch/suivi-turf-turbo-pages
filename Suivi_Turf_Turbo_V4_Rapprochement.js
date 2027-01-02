'use strict';
(function(root){
 const norm=v=>v==null?'':String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 function identity(r){return {date:norm(r?.date),track:norm(r?.track),meeting:Number(r?.meeting)||null,raceNumber:Number(r?.raceNumber)||null,discipline:norm(r?.discipline),distance:Number(r?.distanceM)||null};}
 function sameRace(a,b){const x=identity(a),y=identity(b);return !!(x.date&&x.track&&x.meeting&&x.raceNumber&&x.discipline&&x.distance&&x.date===y.date&&x.track===y.track&&x.meeting===y.meeting&&x.raceNumber===y.raceNumber&&x.discipline===y.discipline&&x.distance===y.distance);}
 function val(v){return v&&typeof v==='object'&&Object.prototype.hasOwnProperty.call(v,'value')?v.value:v;}
 const runnerFields=['jockey','trainer','shoeing','sexAge','distanceM','record','earningsEur','averageEarningsEur','trainerOpinion','draw','weightKg','handicapValue','odds','pmuOdds','parisTurfOdds','tierceMagazineOdds','recentForm','distanceSuitability','trackSuitability','groundSuitability','disciplineSuitability','valueSuitability','scenarioSuitability','tacticalProfile','notes'];
 const raceFields=['localTime','country','prizeEur','surface','ground','startType'];
 function empty(v){const x=val(v);return x==null||x===''||(Array.isArray(x)&&!x.length);}
 function reconcile(primary,secondary){
  if(!primary||!Array.isArray(primary.runners)||!secondary||!Array.isArray(secondary.runners))throw new TypeError('Deux courses avec partants sont requises.');
  if(!sameRace(primary,secondary))return {matched:false,race:primary,conflicts:[{type:'race_identity'}],enriched:[]};
  const index=new Map(primary.runners.map(r=>[String(r.number)+'|'+norm(r.name),r])),conflicts=[],enriched=[];
  for(const incoming of secondary.runners){
   const target=index.get(String(incoming.number)+'|'+norm(incoming.name));
   if(!target){conflicts.push({type:'runner_unmatched',number:incoming.number,name:incoming.name});continue;}
   const previousStatus=target.status||'unknown',incomingStatus=incoming.status||'unknown';
   if(previousStatus==='unknown'&&incomingStatus!=='unknown'){target.status=incomingStatus;enriched.push({number:target.number,field:'status'});}
   else if(incomingStatus!=='unknown'&&previousStatus!=='unknown'&&previousStatus!==incomingStatus)conflicts.push({type:'status_conflict',number:target.number,name:target.name,primary:previousStatus,secondary:incomingStatus});
   for(const field of runnerFields){
    const next=incoming[field],nv=val(next),old=target[field],ov=val(old);
    if(empty(next))continue;
    if(empty(old)){target[field]=next&&typeof next==='object'?next:{value:nv,status:'unverified',source:secondary.source||null,sourceUrl:secondary.sourceUrl||null,collectedAt:secondary.collectedAt||null};enriched.push({number:target.number,field});}
    else if(JSON.stringify(ov)!==JSON.stringify(nv))conflicts.push({type:'field_conflict',number:target.number,name:target.name,field,primary:ov,secondary:nv});
   }
   if((!Array.isArray(target.historicalPerformances)||!target.historicalPerformances.length)&&Array.isArray(incoming.historicalPerformances)&&incoming.historicalPerformances.length){target.historicalPerformances=incoming.historicalPerformances;enriched.push({number:target.number,field:'historicalPerformances'});}
   if(!target.id&&incoming.id)target.id=incoming.id;
  }
  const race={...primary};
  for(const field of raceFields)if(empty(race[field])&&!empty(secondary[field]))race[field]=secondary[field];
  if(!race.sourceUrl&&secondary.sourceUrl)race.sourceUrl=secondary.sourceUrl;
  if(!race.collectedAt&&secondary.collectedAt)race.collectedAt=secondary.collectedAt;
  return {matched:true,race,enriched,conflicts};
 }
 root.TurfV4Reconcile={identity,sameRace,reconcile};
})(typeof window!=='undefined'?window:globalThis);

'use strict';
(function(root){
 const norm=v=>v==null?'':String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 function identity(r){return {date:norm(r?.date),track:norm(r?.track),meeting:Number(r?.meeting)||null,raceNumber:Number(r?.raceNumber)||null,discipline:norm(r?.discipline),distance:Number(r?.distanceM)||null};}
 function sameRace(a,b){const x=identity(a),y=identity(b);return !!(x.date&&x.track&&x.meeting&&x.raceNumber&&x.discipline&&x.distance&&x.date===y.date&&x.track===y.track&&x.meeting===y.meeting&&x.raceNumber===y.raceNumber&&x.discipline===y.discipline&&x.distance===y.distance);}
 function val(v){return v&&typeof v==='object'&&Object.prototype.hasOwnProperty.call(v,'value')?v.value:v;}
 function reconcile(primary,secondary){
  if(!primary||!Array.isArray(primary.runners)||!secondary||!Array.isArray(secondary.runners))throw new TypeError('Deux courses avec partants sont requises.');
  if(!sameRace(primary,secondary))return {matched:false,race:primary,conflicts:[{type:'race_identity'}],enriched:[]};
  const index=new Map(primary.runners.map(r=>[String(r.number)+'|'+norm(r.name),r])),conflicts=[],enriched=[];
  for(const incoming of secondary.runners){
   const target=index.get(String(incoming.number)+'|'+norm(incoming.name));
   if(!target){conflicts.push({type:'runner_unmatched',number:incoming.number,name:incoming.name});continue;}
   for(const field of ['jockey','trainer','draw','weightKg','handicapValue','recentForm','odds','historicalPerformances','distanceSuitability','trackSuitability','groundSuitability','disciplineSuitability','valueSuitability','scenarioSuitability','tacticalProfile','notes']){
    const next=incoming[field],nv=val(next),old=target[field],ov=val(old);
    if(nv==null||nv===''||(Array.isArray(nv)&&!nv.length))continue;
    if(ov==null||ov===''||(Array.isArray(ov)&&!ov.length)){
     target[field]=next&&typeof next==='object'?next:{value:nv,status:'unverified',source:secondary.source||null,sourceUrl:secondary.sourceUrl||null,collectedAt:secondary.collectedAt||null};
     enriched.push({number:target.number,field});
    }else if(JSON.stringify(ov)!==JSON.stringify(nv))conflicts.push({type:'field_conflict',number:target.number,name:target.name,field,primary:ov,secondary:nv});
   }
  }
  return {matched:true,race:primary,enriched,conflicts};
 }
 root.TurfV4Reconcile={identity,sameRace,reconcile};
})(typeof window!=='undefined'?window:globalThis);

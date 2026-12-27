/* Suivi Turf Turbo V4 — moteur prudent de scénario de course
 * N'infère jamais le style tactique depuis la corde, la forme ou l'arrivée.
 * Seuls les profils documentés, vérifiés/corroborés et compatibles sont retenus.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.TurfV4Scenario=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const PROFILES=new Set(['leader','forward','hold_up','closer']);
 const TRUSTED=new Set(['verified','corroborated']);
 const label={leader:'animateur',forward:'allant de l’avant',hold_up:'attentiste',closer:'finisseur'};
 function unwrap(field){const raw=field&&typeof field==='object'&&'value'in field?field.value:field;const key=String(raw||'').trim().toLowerCase();return ({'animateur':'leader','meneur':'leader','va devant':'forward','allant de l’avant':'forward','allant de l\'avant':'forward','attentiste':'hold_up','en retrait':'hold_up','finisseur':'closer','termine vite':'closer'}[key]||raw);}
 function statusOf(r){return r.tacticalProfile&&typeof r.tacticalProfile==='object'?r.tacticalProfile.status:'unverified';}
 function analyze(race){
  const active=(race?.runners||[]).filter(r=>r.status==='runner');
  if(active.length<3)return {status:'insufficient',label:'Scénario non évaluable',reason:'Moins de trois partants confirmés.',coverage:0,known:0,pace:null,profiles:[]};
  const accepted=[],excluded=[];
  for(const r of active){
   const profile=unwrap(r.tacticalProfile);
   const status=statusOf(r);
   if(status==='conflicting'){excluded.push({number:r.number,name:r.name,reason:'profils contradictoires'});continue;}
   if(!PROFILES.has(profile)){excluded.push({number:r.number,name:r.name,reason:'profil absent ou inconnu'});continue;}
   if(!TRUSTED.has(status)||!r.tacticalProfile?.source){excluded.push({number:r.number,name:r.name,reason:'source absente ou non vérifiée'});continue;}
   accepted.push({number:r.number,name:r.name,profile,status,source:r.tacticalProfile.source});
  }
  const conflicts=active.filter(r=>statusOf(r)==='conflicting');
  const coverage=accepted.length/active.length;
  if(conflicts.length)return {status:'conflict',label:'Scénario non évaluable',reason:'Des profils tactiques sont contradictoires.',coverage:Math.round(coverage*100),known:accepted.length,pace:null,profiles:accepted,excluded:[...excluded,...conflicts.map(r=>({number:r.number,name:r.name,reason:'profils contradictoires'}))]};
  if(accepted.length<3||coverage<0.6)return {status:'insufficient',label:'Scénario non évaluable',reason:'Couverture des profils tactiques insuffisante (minimum 3 chevaux et 60 % des partants).',coverage:Math.round(coverage*100),known:accepted.length,pace:null,profiles:accepted,excluded};
  const pressure=accepted.filter(x=>x.profile==='leader'||x.profile==='forward').length;
  const pressureRate=pressure/accepted.length;
  const pace=pressureRate>=0.5?'potentiellement soutenu':pressureRate<=0.2?'peu soutenu':'régulier';
  return {status:'evaluated',label:'Scénario indicatif',reason:'Lecture qualitative fondée uniquement sur les profils tactiques vérifiés ou corroborés disponibles.',coverage:Math.round(coverage*100),known:accepted.length,pace,pressureCount:pressure,profiles:accepted.map(x=>({...x,label:label[x.profile]})),excluded};
 }
 return {version:'0.1.0',PROFILES,analyze};
});

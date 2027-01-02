/* Import officiel LeTROT — aperçu avant transfert dans V4. */
(() => {
"use strict";
const Core=window.TurfV4DataCore;
const anchor=document.getElementById("canalturfImport")||document.getElementById("pdfInput")?.closest("section");
if(!Core||!anchor)return;
const section=document.createElement("section");section.className="card";section.id="letrotImport";
section.innerHTML='<h2>Import officiel des partants — LeTROT</h2><p class="hint">Source officielle complémentaire pour les courses de trot. Aucun cheval n’est transféré avant confirmation.</p><label>Lien de la fiche LeTROT<input id="letrotUrl" type="url" inputmode="url" placeholder="https://www.letrot.com/courses/AAAA-MM-JJ/…"></label><div class="actions"><button type="button" id="letrotFetch">Récupérer les partants officiels</button></div><p id="letrotStatus" class="small" aria-live="polite">En attente d’un lien LeTROT.</p><div id="letrotPreview" class="hidden"><div id="letrotMeta" class="status warn"></div><div id="letrotWarnings" class="status warn"></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.86rem"><thead><tr><th>N°</th><th>Cheval</th><th>Driver</th><th>Entraîneur</th><th>Ferrure</th><th>Musique</th><th>Gains</th><th>Statut à confirmer</th></tr></thead><tbody id="letrotRows"></tbody></table></div><p class="small">La présence dans la liste ne suffit pas à confirmer le statut actuel de partant. Les cotes absentes ne sont pas inventées.</p><div class="actions"><button type="button" id="letrotConfirm">Confirmer et transmettre à la course</button><button type="button" class="secondary" id="letrotCancel">Annuler l’aperçu</button></div></div>';
anchor.insertAdjacentElement("afterend",section);
const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let pending=null;
function selects(){return [...$("letrotRows").querySelectorAll("select[data-status]")];}
function clear(){pending=null;$("letrotPreview").classList.add("hidden");$("letrotRows").innerHTML="";}
function error(m){$("letrotStatus").textContent=m;$("letrotStatus").className="status bad";}
$("letrotFetch").addEventListener("click",async()=>{
const url=$("letrotUrl").value.trim();if(!url){error("Colle d’abord le lien LeTROT.");return;}
let parsed;try{parsed=new URL(url);}catch{error("Lien invalide.");return;}
if(parsed.protocol!=="https:"||!["letrot.com","www.letrot.com"].includes(parsed.hostname.toLowerCase())){error("Seuls les liens HTTPS officiels LeTROT sont acceptés.");return;}
$("letrotFetch").disabled=true;clear();$("letrotStatus").textContent="Lecture sécurisée de la fiche officielle…";
try{
const response=await fetch("/api/letrot?url="+encodeURIComponent(url),{method:"GET",credentials:"same-origin",headers:{Accept:"application/json"}});
const data=await response.json();if(!response.ok)throw new Error(data.error||"Import impossible (HTTP "+response.status+").");
if(!data.race||!Array.isArray(data.race.runners)||!data.race.runners.length)throw new Error("Aucun partant exploitable reçu.");
pending=data;const race=data.race;
$("letrotMeta").textContent=race.raceName+" · "+race.date+" · "+race.track+" · "+race.raceCode+" · "+race.distanceM+" m · "+race.runners.length+"/"+(race.expectedRunners||"?")+" chevaux extraits";
$("letrotWarnings").textContent=(data.warnings||[]).join("\n");
$("letrotRows").innerHTML=race.runners.map((r,i)=>'<tr><td>'+esc(r.number)+'</td><td><strong>'+esc(r.name)+'</strong></td><td>'+esc(r.jockey||"—")+'</td><td>'+esc(r.trainer||"—")+'</td><td>'+esc(r.shoeing||"—")+'</td><td>'+esc((r.recentForm||[]).join(" ")||"—")+'</td><td>'+esc(r.earningsEur==null?"—":r.earningsEur.toLocaleString("fr-FR")+" €")+'</td><td><select data-status="'+i+'" aria-label="Statut du cheval '+esc(r.number)+'"><option value="unknown">À confirmer</option><option value="runner">Partant confirmé</option><option value="non_runner">Non-partant confirmé</option></select></td></tr>').join("");
$("letrotPreview").classList.remove("hidden");$("letrotStatus").textContent="Extraction terminée. Vérifie chaque cheval et son statut avant transfert.";$("letrotStatus").className="status warn";
}catch(e){error(e.message||"Erreur de lecture LeTROT.");}finally{$("letrotFetch").disabled=false;}
});
$("letrotConfirm").addEventListener("click",()=>{
if(!pending)return;const choices=selects();
if(choices.length!==pending.race.runners.length){error("L’aperçu des partants est incomplet. Aucun transfert effectué.");return;}
const race={...pending.race,runners:pending.race.runners.map((r,i)=>({...r,status:choices[i].value}))};
window.dispatchEvent(new CustomEvent("turfv4:import-letrot",{detail:race}));
$("letrotStatus").textContent="Données LeTROT transmises. Les statuts laissés « à confirmer » restent inconnus et bloqueront l’analyse jusqu’à vérification.";$("letrotStatus").className="status warn";clear();
});
$("letrotCancel").addEventListener("click",()=>{clear();$("letrotStatus").textContent="Aperçu annulé. Aucune donnée intégrée.";$("letrotStatus").className="small";});
})();
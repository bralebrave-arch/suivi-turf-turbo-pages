/* Suivi Turf Turbo V4 — importateur contrôlé v0.1.0
 * Transforme des fichiers locaux JSON/CSV en données normalisées.
 * Aucun téléchargement web, scraping ou contournement de source.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.TurfV4Importer=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const text=v=>v==null?'':String(v).trim();
const aliases={number:['number','numero','numéro','n°','no','num','n° cheval','numero cheval','numéro cheval'],name:['name','nom','cheval','chevaux','horse','nom du cheval'],status:['status','statut','partant','etat','état'],odds:['odds','cote','côtes','rapport','cote probable'],pmuOdds:['pmuOdds','pmu','cote pmu','cote officielle pmu','cote pmu officielle','cotes pmu','pmu odds'],parisTurfOdds:['paristurfodds','paris turf','cote paris turf','cotes paris turf','cote pt','cotes pt'],tierceMagazineOdds:['tiercemagazineodds','tierce magazine','cote tierce magazine','cotes tierce magazine','cote tm','cotes tm'],jockey:['jockey','jockeys','driver','driver_jockey','monte'],trainer:['trainer','entraineur','entraîneur','entraineurs'],recentForm:['recentform','forme','musique','forme_recente','forme récente','perf.','perf','performances'],draw:['draw','corde','n° corde','numero corde'],weightKg:['weightkg','poids','poids_kg','poids porte','poids porté'],handicapValue:['handicapvalue','valeur handicap','valeur handicap officielle','valeur','handicap','valeur kg'],raceName:['racename','course','nom_course','nom de course'],date:['date','date_course'],track:['track','hippodrome','piste'],discipline:['discipline','specialite','spécialité'],distanceM:['distancem','distance','distance_m'],source:['source','origine','source_donnee','source donnée'],sourceUrl:['sourceurl','url_source','lien_source'],tacticalProfile:['tacticalprofile','profil tactique','style de course','style course','profil course']};
const key=s=>text(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\s-]+/g,'_');
function get(row,k){const wanted=aliases[k]||[k];for(const [rk,v] of Object.entries(row)){if(wanted.some(a=>key(a)===key(rk)))return v;}return null;}
function num(v,label='valeur'){if(v==null||text(v)==='')return null;let source=String(v).trim();if(label==='Poids')source=source.replace(/\s*\.?\s*kg\s*$/i,'');const raw=source.replace(/\s/g,'').replace(',','.');if(!/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw))throw new Error(`${label} invalide : « ${text(v)} » n'est pas un nombre exploitable.`);const n=Number(raw);if(!Number.isFinite(n))throw new Error(`${label} invalide.`);return n;}
// Les journaux hippiques ajoutent parfois l’unité sous la forme « 60,5.KG ».
// On retire uniquement le suffixe d’unité pour convertir le poids, sans toucher aux autres champs.
function weightNumber(v){if(v==null||text(v)==='')return null;const normalized=String(v).trim().replace(/\s+/g,'').replace(/\.?kg$/i,'');return num(normalized,'Poids');}
/* Certains journaux placent la corde et le nom du jockey dans la même cellule
 * reconstruite par PDF.js (ex. « 1 – M. BARZALONA »). On récupère uniquement
 * le numéro initial, sans transformer le texte du jockey en valeur numérique. */
function drawNumber(v){
 if(v==null||text(v)==='')return null;
 const source=String(v).trim();
 // PDF.js peut fusionner le numéro de corde avec le jockey ou une marque.
 // Si un numéro entier est clairement en tête, on le récupère ; sinon on laisse
 // la corde vide et on avertit l'utilisateur au lieu de bloquer tout l'import.
 const leading=source.match(/^\s*(\d{1,2})/u);
 if(leading){const value=Number(leading[1]);if(value>=1&&value<=30)return value;}
 if(/^\d+$/.test(source))return Number(source);
 return null;
}
function normalizeDate(v){const s=text(v);if(!s)return '';let y,m,d;let hit=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(hit){y=+hit[1];m=+hit[2];d=+hit[3];}else{hit=s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);if(!hit)throw new Error(`Date invalide : « ${s} ». Utilise JJ/MM/AAAA ou AAAA-MM-JJ.`);d=+hit[1];m=+hit[2];y=+hit[3];}const dt=new Date(Date.UTC(y,m-1,d));if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)throw new Error(`Date impossible ou invalide : « ${s} ».`);return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;}
function checkedNumber(v,label,{min=-Infinity,max=Infinity,integer=false}={}){const n=num(v,label);if(n!==null&&(n<min||n>max||(integer&&!Number.isInteger(n))))throw new Error(`${label} hors limites ou invalide : « ${text(v)} ».`);return n;}
function detectDelimiter(line){let commas=0,semicolons=0,quoted=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){i++;continue;}quoted=!quoted;}else if(!quoted&&c===',')commas++;else if(!quoted&&c===';')semicolons++;}return semicolons>=commas?';':',';}
function parseCSV(input){
 const src=String(input||'').replace(/^\uFEFF/,'');
 const firstLine=src.split(/\r?\n/,1)[0]||'';const delimiter=detectDelimiter(firstLine);
 const rows=[];let row=[],cell='',quoted=false,afterQuote=false;
 for(let i=0;i<src.length;i++){
  const c=src[i],next=src[i+1];
  if(quoted){if(c==='"'&&next==='"'){cell+='"';i++;}else if(c==='"'){quoted=false;afterQuote=true;}else cell+=c;continue;}
  if(afterQuote&&c!==delimiter&&c!=='\n'&&c!=='\r'&&c!==' '&&c!=='\t')throw new Error('Le CSV contient des caractères inattendus après un guillemet fermant.');
  if(c==='"'){if(cell.trim()!=='')throw new Error('Guillemet inattendu dans une cellule CSV.');quoted=true;afterQuote=false;}
  else if(c===delimiter){row.push(cell.trim());cell='';afterQuote=false;}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&next==='\n')i++;row.push(cell.trim());if(row.some(x=>x!==''))rows.push(row);row=[];cell='';afterQuote=false;}
  else {cell+=c;if(c!==' '&&c!=='\t')afterQuote=false;}
 }
 if(quoted)throw new Error('Le CSV contient un guillemet non fermé.');
 row.push(cell.trim());if(row.some(x=>x!==''))rows.push(row);
 if(rows.length<2)throw new Error('Le CSV doit contenir un en-tête et au moins un partant.');
 const headers=rows.shift().map(text);
 if(headers.some(h=>!h))throw new Error('Le CSV contient un en-tête de colonne vide.');
 const normalized=headers.map(key);if(new Set(normalized).size!==normalized.length)throw new Error('Le CSV contient des en-têtes en double.');
 const records=rows.map((r,i)=>{if(r.length!==headers.length)throw new Error(`La ligne ${i+2} contient ${r.length} cellules au lieu de ${headers.length} : import interrompu pour éviter une perte de données.`);return Object.fromEntries(headers.map((h,j)=>[h,r[j]]));});
 if(!records.length)throw new Error('Aucune ligne de partant exploitable.');return records;
}
function fromRecords(records,meta={}){if(!Array.isArray(records)||!records.length)throw new Error('Aucun partant à importer.');const first=records[0],source=text(meta.source||get(first,'source'))||'Fichier importé par l’utilisateur';const sourceUrl=text(meta.sourceUrl||get(first,'sourceUrl'))||'';if(sourceUrl&&!/^https?:\/\//i.test(sourceUrl))throw new Error('Le lien de provenance doit commencer par http:// ou https://.');const importedAt=new Date().toISOString();const collectedAt=meta.collectedAt||null;const rawDiscipline=text(meta.discipline||get(first,'discipline')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[ -]+/g,'_');const discipline=({'trot':'trot_attele','trot_attele':'trot_attele','trot_monte':'trot_monte','plat':'plat','galop':'plat','haie':'haies','haies':'haies','steeple':'steeple','cross':'cross'}[rawDiscipline]||rawDiscipline||'autre');let recoveredDrawCount=0;const runners=records.map((r,i)=>{const number=checkedNumber(get(r,'number'),'Numéro du cheval',{min:1,integer:true}),name=text(get(r,'name'));const rawStatus=key(get(r,'status'));const status=['partant','runner','oui','1'].includes(rawStatus)?'runner':['non_partant','non_runner','nonpartant','np'].includes(rawStatus)?'non_runner':'unknown';const form=text(get(r,'recentForm'));const provenance={};['jockey','trainer','odds','pmuOdds','parisTurfOdds','tierceMagazineOdds','recentForm','draw','weightKg','handicapValue','tacticalProfile'].forEach(k=>{const value=get(r,k);if(value!=null&&text(value)!=='')provenance[k]={status:'unverified',source,sourceUrl,collectedAt,note:'Import local : à vérifier avant analyse'};});return {number,name,status,odds:checkedNumber(get(r,'odds'),'Cote',{min:Number.MIN_VALUE}),pmuOdds:checkedNumber(get(r,'pmuOdds'),'Cote PMU',{min:Number.MIN_VALUE}),parisTurfOdds:text(get(r,'parisTurfOdds'))||null,tierceMagazineOdds:text(get(r,'tierceMagazineOdds'))||null,jockey:text(get(r,'jockey'))||null,trainer:text(get(r,'trainer'))||null,recentForm:form?form.split(/[\s,;|/]+/).filter(Boolean):null,draw:(()=>{const raw=get(r,'draw');const parsed=drawNumber(raw);if(raw!=null&&text(raw)!==''&&String(raw).trim()!==String(parsed))recoveredDrawCount++;return parsed;})(),weightKg:checkedNumber(weightNumber(get(r,'weightKg')),'Poids',{min:Number.MIN_VALUE}),handicapValue:checkedNumber(get(r,'handicapValue'),'Valeur handicap',{min:0}),tacticalProfile:text(get(r,'tacticalProfile'))||null,provenance};});
const raceDate=normalizeDate(meta.date||get(first,'date'));const distanceM=checkedNumber(meta.distanceM??get(first,'distanceM'),'Distance',{min:1});
const race={raceName:text(meta.raceName||get(first,'raceName'))||'Course importée',date:raceDate,track:text(meta.track||get(first,'track')),discipline,distanceM,sourceUrl,collectionStatus:meta.collectionStatus||'manual',source,sourceUrl,collectedAt,importedAt, runners};
const warnings=[];if(recoveredDrawCount)warnings.push(`${recoveredDrawCount} valeur(s) de corde non numériques ou fusionnées ont été laissées vides ; vérifier la colonne corde sur le journal original.`);
const raceFields=['date','track','discipline','distanceM','raceName'];for(const field of raceFields){const distinct=new Set(records.map(r=>text(get(r,field))).filter(Boolean));if(distinct.size>1)throw new Error(`Import interrompu : métadonnée de course contradictoire (${field}). Les lignes du fichier ne décrivent pas toutes la même course.`);}const seenNumbers=new Set();for(const runner of runners){if(!Number.isInteger(runner.number)||runner.number<1)throw new Error('Import interrompu : numéro de cheval absent ou invalide.');if(seenNumbers.has(runner.number))throw new Error(`Import interrompu : numéro de cheval dupliqué (${runner.number}). Aucune ligne n’a été supprimée automatiquement.`);seenNumbers.add(runner.number);if(!runner.name)throw new Error(`Import interrompu : nom absent pour le cheval n° ${runner.number}.`);}if(runners.some(r=>r.status==='unknown'))warnings.push('Certains statuts de partants sont absents ou non reconnus : ils restent « à confirmer ».');if(runners.some(r=>!r.name||!Number.isInteger(r.number)||r.number<1))warnings.push('Des numéros ou noms sont manquants ou invalides.');if(runners.some(r=>r.pmuOdds===null))warnings.push('Aucune cote PMU officielle n’est fournie pour certains chevaux ; les cotes des journaux restent dans leurs champs distincts.');if(runners.some(r=>r.odds!==null)&&runners.every(r=>r.pmuOdds===null&&r.parisTurfOdds===null&&r.tierceMagazineOdds===null))warnings.push('Une cote générique est présente, mais sa source n’est pas identifiée : elle n’est attribuée ni au PMU ni à un journal.');warnings.push('Les données importées sont marquées non vérifiées : contrôler la source, les partants et les non-partants avant analyse.');return {race,warnings,source,importedCount:runners.length};}
function parseJSON(input,meta={}){
 const obj=typeof input==='string'?JSON.parse(input):input;
 const race=Array.isArray(obj)?obj[0]:obj;
 if(!race||!Array.isArray(race.runners))throw new Error('Le JSON doit contenir une course avec un tableau runners.');
 const fields={
  odds:['odds','cote'],pmuOdds:['pmuOdds','cotePmu','cote_pmu'],
  parisTurfOdds:['parisTurfOdds','paris_turf'],tierceMagazineOdds:['tierceMagazineOdds','tierce_magazine'],
  jockey:['jockey','driver'],trainer:['trainer','entraineur'],recentForm:['recentForm','forme'],
  draw:['draw','corde'],weightKg:['weightKg','poids'],handicapValue:['handicapValue','valeurHandicap','handicap'],
  tacticalProfile:['tacticalProfile','profilTactique','styleCourse']
 };
 const records=race.runners.map(r=>{
  const row={number:r.number??r.numero,name:r.name??r.nom,status:r.status??r.statut};
  const provenance={...(r.provenance||{})};
  for(const [field,keys] of Object.entries(fields)){
   let raw;for(const keyName of keys){if(r[keyName]!==undefined){raw=r[keyName];break;}}
   if(raw&&typeof raw==='object'&&!Array.isArray(raw)&&Object.prototype.hasOwnProperty.call(raw,'value')){
    row[field]=raw.value;
    const metadata={status:raw.status,source:raw.source,sourceUrl:raw.sourceUrl,collectedAt:raw.collectedAt,note:raw.note};
    provenance[field]={...(provenance[field]||{}),...Object.fromEntries(Object.entries(metadata).filter(([,v])=>v!==undefined&&v!==null&&v!==''))};
   }else row[field]=raw??null;
  }
  row.provenance=provenance;
  return row;
 });
 const result=fromRecords(records,{...race,...meta});
 result.race={
  ...result.race,...race,...meta,
  runners:result.race.runners.map((runner,i)=>{
   const original=race.runners[i]||{};
   const provenance={...runner.provenance,...(records[i].provenance||{}),...(original.provenance||{})};
   const preserve=(field,value)=>value&&typeof value==='object'&&Object.prototype.hasOwnProperty.call(value,'value')?value:(value==null?null:{value,...(provenance[field]||{})});
   return {
    ...original,...runner,
    jockey:preserve('jockey',original.jockey)??preserve('jockey',runner.jockey),
    trainer:preserve('trainer',original.trainer)??preserve('trainer',runner.trainer),
    weightKg:preserve('weightKg',original.weightKg)??preserve('weightKg',runner.weightKg),
    pmuOdds:preserve('pmuOdds',original.pmuOdds)??preserve('pmuOdds',runner.pmuOdds),
    odds:preserve('odds',original.odds)??preserve('odds',runner.odds),
    tacticalProfile:original.tacticalProfile?.value??original.tacticalProfile??runner.tacticalProfile,
    historicalPerformances:Array.isArray(original.historicalPerformances)?original.historicalPerformances:[],
    provenance
   };
  })
 };
 return result;
}
return {parseCSV,fromRecords,parseJSON};
});

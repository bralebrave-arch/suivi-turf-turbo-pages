/* Suivi Turf Turbo V4 — reconstruction prudente de tableaux depuis les éléments texte PDF.js.
 * Ce module ne charge pas PDF.js et ne réalise aucun OCR. Il transforme uniquement
 * les items positionnés fournis par PDF.js en texte tabulé à prévisualiser.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.TurfV4PdfLayout=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
function normalize(s){return clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');}
function itemPosition(item){const t=item?.transform;if(!Array.isArray(t)||t.length<6)return null;const x=Number(t[4]),y=Number(t[5]);if(!Number.isFinite(x)||!Number.isFinite(y))return null;const str=clean(item.str);if(!str)return null;const width=Number(item.width);return {str,x,y,width:Number.isFinite(width)&&width>0?width:Math.max(1,str.length*3),endX:x+(Number.isFinite(width)&&width>0?width:Math.max(1,str.length*3))};}
function groupLines(items,tolerance=3.5){
 const positioned=(items||[]).map(itemPosition).filter(Boolean).sort((a,b)=>b.y-a.y||a.x-b.x);
 const lines=[];
 for(const item of positioned){
  // Comparer à la ligne de base initiale évite qu'une longue ligne dérive progressivement.
  let line=lines.find(l=>Math.abs(l.anchorY-item.y)<=tolerance);
  if(!line){line={y:item.y,anchorY:item.y,items:[]};lines.push(line);}
  line.items.push(item);
 }
 for(const line of lines){line.items.sort((a,b)=>a.x-b.x);line.y=line.items.reduce((s,x)=>s+x.y,0)/line.items.length;}
 return lines.sort((a,b)=>b.y-a.y);
}
function validateRunnerRows(rows,options={}){
 const input=Array.isArray(rows)?rows:[];
 const numberCounts=new Map();
 for(const row of input){const n=Number(row?.number);if(Number.isInteger(n)&&n>=1&&n<=30)numberCounts.set(n,(numberCounts.get(n)||0)+1);}
 const duplicateNumbers=[...numberCounts.entries()].filter(([,count])=>count>1).map(([number])=>number).sort((a,b)=>a-b);
 const accepted=[],rejected=[];
 for(const row of input){
  const number=Number(row?.number),name=clean(row?.name),rawWeight=clean(row?.weight),weight=rawWeight===''?null:Number(rawWeight.replace(',','.'));
  const reasons=[];
  if(!Number.isInteger(number)||number<1||number>30)reasons.push('numéro invalide');
  if(name.length<2)reasons.push('nom absent ou trop court');
  if((weight===null&&!options.allowMissingWeight)|| (weight!==null&&(!Number.isFinite(weight)||weight<35||weight>100)))reasons.push('poids absent ou hors plage plausible (35–100 kg)');
  if(duplicateNumbers.includes(number))reasons.push('numéro dupliqué dans le PDF');
  const normalized={...row,number,name,weight};
  if(reasons.length)rejected.push({row:normalized,reasons});else accepted.push(normalized);
 }
 const warnings=[];
 if(duplicateNumbers.length)warnings.push('Numéros dupliqués détectés : '+duplicateNumbers.join(', ')+'. Toutes les lignes portant ces numéros sont exclues pour éviter une attribution erronée.');
 if(rejected.length)warnings.push(rejected.length+' ligne(s) rejetée(s) : numéro, nom ou poids incomplet/incohérent.');
 return {accepted,rejected,duplicateNumbers,warnings};
}
// Rattache prudemment les fragments d'une ligne immédiatement précédente au partant
// courant lorsque le PDF a séparé le nom, le jockey ou l'entraîneur sur plusieurs lignes.
function mergeRunnerFragments(lines,headerY){
 const ordered=[...lines].filter(line=>line.y<headerY-3).sort((a,b)=>b.y-a.y);
 const merged=[];
 let pending=[];
 const isNumberLine=line=>line.items.some(x=>x.x>=15&&x.x<35&&/^\d{1,2}$/.test(x.str));
 const identityFragments=line=>line.items.filter(x=>x.x>=35&&x.x<244&&/[A-Za-zÀ-ÿ]{2,}/.test(x.str));
 for(const line of ordered){
  if(isNumberLine(line)){
   const current={...line,items:[...line.items]};
   const close=pending.filter(p=>Math.abs(p.y-current.y)<=24);
   for(const fragment of close)current.items.push(...identityFragments(fragment));
   current.items.sort((a,b)=>a.x-b.x);
   merged.push(current);
   pending=pending.filter(p=>Math.abs(p.y-current.y)>24);
   continue;
  }
  const fragments=identityFragments(line);
  if(!fragments.length)continue;
  const previous=merged[merged.length-1];
  if(previous&&Math.abs(previous.y-line.y)<=24){
   previous.items.push(...fragments);
   previous.items.sort((a,b)=>a.x-b.x);
  }else pending.push(line);
 }
 return merged;
}
function reconstructPage(textContent,options={}){
 const items=textContent?.items||textContent||[];
 const lines=groupLines(items,Number.isFinite(options.lineTolerance)?options.lineTolerance:3.5).map(line=>({...line,items:[...line.items].sort((a,b)=>a.x-b.x)}));
 if(!lines.length)throw new Error('Aucun texte positionné exploitable dans cette page PDF. Le document est peut-être scanné ou vide.');
 // Les en-têtes de certains PDF sont répartis sur plusieurs lignes de base.
 // On repère CHEVAUX, puis on vérifie les autres colonnes dans une bande verticale proche.
 let headerIndex=-1,headerY=null;
 for(let i=0;i<lines.length;i++){
  if(!lines[i].items.some(x=>['chevaux','cheval'].includes(normalize(x.str))))continue;
  const band=lines.flatMap(l=>Math.abs(l.y-lines[i].y)<=9?l.items:[]);
  const words=band.map(x=>normalize(x.str));
  const has=(part)=>words.some(w=>w.includes(part));
  if(has('jockey')&&has('entraineur')&&has('poids')&&has('corde')&&has('perf')){headerIndex=i;headerY=lines[i].y;break;}
 }
 // Les pages de continuation d'un même PDF omettent souvent les en-têtes.
 // On ne les traite comme telles que si reconstructDocument a déjà identifié
 // le tableau sur une page précédente du même document.
 const headerless=headerIndex<0&&options.allowHeaderless===true;
 if(headerIndex<0&&!headerless)throw new Error('En-têtes du tableau des partants non reconnus sur cette page. Le PDF contient du texte, mais sa structure de colonnes n’a pas été identifiée.');
 if(headerless)headerY=Infinity;
 // Colonnes du tableau principal LONAB : les pronostics des médias commencent à droite
 // de x≈410 et ne doivent jamais être pris pour des chevaux.
 const boundaries=[34,86,132,184,244,260,280,310,335,365,386,430];
 const headers=['numero','cheval','jockey','entraineur','proprietaire','sexe_age','corde','poids','perf','gains','parisTurfOdds','tierceMagazineOdds'];
 // Lorsque les libellés sont lisibles, les positions réelles des en-têtes
 // ajustent les limites des colonnes afin d'éviter les décalages de jockey/entraîneur.
 const headerAnchors={};
 const headerTerms={1:['chevaux','cheval'],2:['jockey','driver'],3:['entraineur','entraineurs'],4:['proprietaire'],5:['sexe','age'],6:['corde'],7:['poids'],8:['perf','musique'],9:['gains']};
 for(const [column,terms] of Object.entries(headerTerms)){
  const found=lines.flatMap(l=>Math.abs(l.y-headerY)<=9?l.items:[]).find(x=>terms.includes(normalize(x.str)));
  if(found)headerAnchors[Number(column)]=found.x;
 }
 const adaptiveBoundaries=[...boundaries];
 const anchorIndexes=Object.keys(headerAnchors).map(Number).sort((a,b)=>a-b);
 for(let i=0;i<anchorIndexes.length-1;i++){
  const left=anchorIndexes[i],right=anchorIndexes[i+1];
  if(right===left+1){
   const midpoint=(headerAnchors[left]+headerAnchors[right])/2;
   if(Number.isFinite(midpoint)&&midpoint>0)adaptiveBoundaries[left]=midpoint;
  }
 }
 const rows=[];
 const dataLines=mergeRunnerFragments(lines.filter(l=>l.y<headerY-3),headerY);
 for(const line of dataLines){
  const main=line.items.filter(x=>x.x<410);
  const first=main.find(x=>x.x>=15&&x.x<35&&/^\d{1,2}$/.test(x.str));
  if(!first)continue;
  const number=Number(first.str);
  if(!Number.isInteger(number)||number<1||number>30)continue;
  const cells=Array(headers.length).fill('');
  for(const item of main){
   if(item===first){cells[0]=String(number);continue;}
   const col=adaptiveBoundaries.findIndex(edge=>item.x<edge);
   if(col>=0)cells[col]=clean(cells[col]+' '+item.str);
  }
  const name=clean(cells[1]);
  let weight=clean(cells[7]).replace(/\s+/g,'').replace(/\.?kg$/i,'').replace(',','.');
  if(!/^\d{1,2}(?:\.\d)?$/.test(weight)){
   const weightToken=main.find(x=>x.x>=280&&x.x<310&&/^\d{1,2}(?:[,.]\d)?\.?kg$/i.test(x.str));
   if(weightToken)weight=weightToken.str.replace(/\.?kg$/i,'').replace(',','.');
  }
  if(name.length<2)continue;
  if(!/^\\d{1,2}(?:\\.\\d)?$/.test(weight))weight='';
  cells[7]=weight;
  rows.push({number,cells});
 }
 rows.sort((a,b)=>a.number-b.number);
 const checked=validateRunnerRows(rows.map(r=>({number:r.number,name:r.cells[1],weight:r.cells[7],sourceRow:r})),{allowMissingWeight:true});
 const valid=checked.accepted.map(r=>r.sourceRow);
 if(!valid.length)throw new Error('Le tableau a été repéré, mais aucune ligne de partant n’a passé les contrôles numéro/nom/poids. '+checked.warnings.join(' '));
 const output=[headers.join('\t'),...valid.map(r=>r.cells.join('\t'))];
 const missingWeight=valid.filter(r=>!r.cells[7]).length;
 return {text:output.join('\n'),headers,rowCount:valid.length,ignoredLineCount:Math.max(0,dataLines.length-valid.length),rejectedRows:checked.rejected,warnings:['Tableau des partants extrait depuis les positions réelles du texte PDF. Les cotes Paris Turf et Tiercé Magazine sont conservées séparément des cotes PMU.','Les statuts non indiqués restent à confirmer ; les données restent à vérifier avant intégration.',...(missingWeight?[missingWeight+' partant(s) conservé(s) avec poids manquant ou illisible : compléter depuis le document original avant analyse.']:[]),...checked.warnings]};
}
function reconstructDocument(pages){
 if(!Array.isArray(pages)||!pages.length)throw new Error('Aucune page PDF à analyser.');
 const results=[];
 let tableIdentified=false;
 for(let i=0;i<pages.length;i++){
  try{
   let result;
   try{result=reconstructPage(pages[i],{pageNumber:i+1});tableIdentified=true;}
   catch(error){
    if(tableIdentified&&/En-têtes du tableau des partants non reconnus/.test(error.message)){
     result=reconstructPage(pages[i],{pageNumber:i+1,allowHeaderless:true});
     result.warnings.unshift('Page de continuation : en-têtes absents, colonnes interprétées selon le tableau identifié sur une page précédente. Vérification visuelle recommandée.');
    }else throw error;
   }
   results.push(result);
  }catch(error){results.push({pageNumber:i+1,error:error.message,text:'',rowCount:0,headers:[],warnings:[]});}
 }
 const usable=results.filter(x=>x.text),errors=results.filter(x=>x.error&&!/En-têtes du tableau des partants non reconnus/.test(x.error)).map(x=>({pageNumber:x.pageNumber,message:x.error}));
 let combined='',rowCount=0,canonical=null;
 for(const page of usable){
  const normalized=page.headers.map(normalize);
  if(canonical===null){canonical=normalized;combined=page.text;rowCount=page.rowCount;continue;}
  if(normalized.length!==canonical.length||normalized.some((h,i)=>h!==canonical[i])){errors.push({pageNumber:page.pageNumber,message:'Les colonnes de cette page diffèrent des en-têtes de la première page exploitable ; cette page n’a pas été fusionnée.'});continue;}
  const dataLines=page.text.split('\n').slice(1);if(dataLines.length){combined+='\n'+dataLines.join('\n');rowCount+=page.rowCount;}
 }
 const skipped=results.filter(x=>x.error&&/En-têtes du tableau des partants non reconnus/.test(x.error));
 return {pages:results,text:combined,rowCount,warnings:[...new Set([...results.flatMap(x=>x.warnings||[]),...(skipped.length?[String(skipped.length)+' page(s) sans tableau de partants reconnu(s) ont été ignorées.'] : [])])],errors};
}

function extractRaceMetadata(pages){
 const pageValues=(Array.isArray(pages)?pages:[]).map(page=>{
  const lines=groupLines(page?.items||[],3.5).map(line=>clean(line.items.map(x=>x.str).join(' '))).filter(Boolean);
  const all=lines.join('\n');
  const match=pattern=>{const m=all.match(pattern);return m?clean(m[1]):null;};
  return {
   raceName:match(/(?:nom\s+de\s+la\s+course|course|prix)\s*[:\-]\s*((?:prix|grand prix|critérium|handicap|prix d[e'u]|prix du|prix de la)\b[^\n]{2,90}?)(?=\s+(?:date|distance|discipline|hippodrome|lieu)\s*[:\-]|\n|$)/i),
   date:match(/(?:date(?:\s+de\s+la\s+course)?|jour)\s*[:\-]\s*(\d{1,2}[\/.]\d{1,2}[\/.]\d{4}|\d{4}-\d{2}-\d{2})/i),
   track:match(/(?:hippodrome|lieu)\s*[:\-]\s*([A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÿ'’ .-]{1,48}?)(?=\s+(?:date|distance|discipline|course|prix)\s*[:\-]|\n|$)/i),
   discipline:match(/(?:discipline|spécialité)\s*[:\-]\s*(plat|trot(?:\s+attelé|\s+monté)?|haies|steeple(?:-chase)?|cross)/i),
   distanceM:(()=>{const v=match(/(?:distance)\s*[:\-]\s*(\d{3,4})\s*(?:m(?:ètres?)?)?\b/i);return v?Number(v):null;})()
  };
 });
 const metadata={},conflicts=[];
 for(const field of ['raceName','date','track','discipline','distanceM']){
  const values=[...new Set(pageValues.map(x=>x[field]).filter(v=>v!==null&&v!==''))];
  if(values.length>1){metadata[field]=null;conflicts.push({field,values});}
  else metadata[field]=values[0]??null;
 }
 const detectedFields=Object.entries(metadata).filter(([,v])=>v!==null).map(([field])=>field);
 return {...metadata,detectedFields,conflicts,confidence:conflicts.length?'conflict':detectedFields.length?'labelled':'none',method:'labels explicites du PDF',requiresVerification:true};
}

return {groupLines,validateRunnerRows,reconstructPage,reconstructDocument,extractRaceMetadata};
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePage, validateUrl } = require('../api/letrot');
const url = validateUrl('https://www.letrot.com/courses/2026-12-28/3302/2');
const names = ['IGLIANO DES IRIS','JACK L\'EVENTREUR','IL MAGNIFICO','IRRATI DUEM','JAG ROYAL','INCREDIBLE GO','JET JET JET','KANCALAIS','KEYS','IGOR DU PLANTIS','INVINCIBLE BOURBON','ILLICO PRESTO FAC','KALINKA DU GRENAT'];
function officialFixture() {
 const drivers=['P. LERENARD','P. BOUGON BOUGEARD','TH. GOUT','Y. BOUISSON','E. SALMON','L. GUENET','M. CATHERINE-PEZET','A. VELANY','M. CINIER','A. DUPUIS','A. JANNIER','PIERRE ABRIVARD','CL. CIMAROSTI'];
 const trainers=['L. LERENARD','F. TERRY','C. BOUVIER','C. HERSERANT','F. TERRY','F. TERRY','Y. HENRY','C.A. MARY','J. FOIN','Y. LACOMBE','B. OLICARD','G. DELAUNE','E. SZIRMAY'];
 const rows=names.map((name,i)=>'<tr><td>'+(i+1)+'</td><td>'+name+'<br/>696</td><td>D4</td><td>H8</td><td><b>2550</b></td><td>'+drivers[i]+'<br/>'+trainers[i]+'</td><td></td><td><ul><li>5a</li><li>Da</li><li>Da</li><li>Da</li><li>1a</li></ul></td><td>1’12”8</td><td>166 270 €</td><td>4 263 €</td></tr>').join('');
 return '<main><meeting-module><p>R2 BORDEAUX - LE BOUSCAT</p><p>12:17</p></meeting-module><race-information><p>R2 BORDEAUX - LE BOUSCAT</p><p>12:17</p><h1>C2 PRIX DE L\'HIPPODROME DE LAVAL</h1><p>Course D - 13 partants - 2550m - 29000€</p></race-information><race-detail><h2>PARTANTS</h2><table><thead><tr><th>N°</th><th>Cheval<br/>Crack series au Partant</th><th>Fer</th><th>SA</th><th>Dist.</th><th>Driver<br/>Entraîneur</th><th>Avis Entraineur</th><th>Musique</th><th>Record</th><th>Gains (€)</th><th>Moyenne Gains (€)</th></tr></thead><tbody>'+rows+'</tbody></table></race-detail></main>';
}
test('LeTROT importe les 13 partants de Bordeaux R2C2 avec driver, entraîneur et musique',()=>{
 const result=parsePage(officialFixture(),url);
 assert.equal(result.importedCount,13); assert.equal(result.race.raceName,"PRIX DE L'HIPPODROME DE LAVAL");
 assert.equal(result.race.date,'2026-12-28'); assert.equal(result.race.track,'Bordeaux-Le Bouscat');
 assert.equal(result.race.raceCode,'R2C2'); assert.equal(result.race.distanceM,2550);
 assert.equal(result.race.expectedRunners,13); assert.equal(result.race.collectionStatus,'complete');
 assert.equal(result.race.runners[0].name,'IGLIANO DES IRIS'); assert.equal(result.race.runners[0].jockey,'P. LERENARD');
 assert.equal(result.race.runners[0].trainer,'L. LERENARD'); assert.deepEqual(result.race.runners[0].recentForm,['5a','Da','Da','Da','1a']);
 assert.equal(result.race.runners[0].odds,null);
});
test('LeTROT refuse les domaines externes et chemins arbitraires',()=>{
 assert.throws(()=>validateUrl('https://example.com/courses/2026-12-28/3302/2'),/Source refusée/);
 assert.throws(()=>validateUrl('https://www.letrot.com/chevaux/123'),/format d\'une fiche course/);
});
test('LeTROT signale un import partiel si le nombre extrait diffère du nombre annoncé',()=>{
 const result=parsePage(officialFixture().replace('13 partants','14 partants'),url);
 assert.equal(result.importedCount,13); assert.equal(result.race.collectionStatus,'partial');
 assert.match(result.warnings.join(' '),/diffère du nombre annoncé/);
});
const Core = require('../Suivi_Turf_Turbo_V4_Noyau_Donnees');

test('LeTROT conserve les champs spécifiques et leur provenance après normalisation V4',()=>{
 const imported=parsePage(officialFixture(),url).race;
 const normalized=Core.normalizeRace(imported);
 const horse=normalized.runners[0];
 for(const key of ['shoeing','sexAge','distanceM','record','earningsEur','averageEarningsEur','trainerOpinion']){
  assert.ok(horse[key] && Object.prototype.hasOwnProperty.call(horse[key],'value'),key+' doit être normalisé');
  assert.equal(horse[key].source,'LeTROT',key+' doit conserver sa source');
  assert.ok(horse[key].sourceUrl,key+' doit conserver son URL source');
  assert.ok(horse[key].collectedAt,key+' doit conserver sa date de collecte');
 }
 const summary=Core.summarizeSources(normalized);
 assert.ok(summary.counts.unverified>0);
 assert.ok(summary.sourceUrls.includes(url.toString()));
 assert.equal(normalized.raceCode,'R2C2');
 assert.equal(normalized.expectedRunners,13);
 assert.equal(normalized.prizeEur,29000);
});

test('LeTROT ne déclare pas complet un import sans nombre officiel de partants',()=>{
 const result=parsePage(officialFixture().replace('13 partants','Course D'),url);
 assert.equal(result.importedCount,13);
 assert.equal(result.race.expectedRunners,null);
 assert.equal(result.race.collectionStatus,'unknown');
 assert.match(result.warnings.join(' '),/statuts restent à confirmer/);
});

test('LeTROT distingue explicitement attelé et monté sans inventer la discipline',()=>{
 const unknown=parsePage(officialFixture(),url);
 const attele=parsePage(officialFixture().replace('Course D - 13 partants','Course D - Attelé - 13 partants'),url);
 const monte=parsePage(officialFixture().replace('Course D - 13 partants','Course D - Monté - 13 partants'),url);
 assert.equal(unknown.race.discipline,null);
 assert.equal(attele.race.discipline,'trot_attele');
 assert.equal(monte.race.discipline,'trot_monte');
});

test('LeTROT signale les numéros de partants dupliqués et ne déclare pas la collecte complète',()=>{
 const html=officialFixture().replace('<td>2</td><td>JACK L', '<td>1</td><td>JACK L');
 const result=parsePage(html,url);
 assert.equal(result.importedCount,13);
 assert.equal(result.race.uniqueRunnerCount,12);
 assert.deepEqual(result.race.duplicateRunnerNumbers,[1]);
 assert.equal(result.race.collectionStatus,'partial');
 assert.match(result.warnings.join(' '),/Numéros de partants répétés détectés/);
});

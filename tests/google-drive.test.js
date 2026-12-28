const test=require('node:test');
const assert=require('node:assert/strict');
const {createGoogleDriveBackup,FILE_NAME,SCOPE}=require('../Suivi_Turf_Turbo_V4_GoogleDrive.js');
require('../Suivi_Turf_Turbo_V4_Sauvegarde.js');
const Backup=globalThis.TurfV4Backup;
const Core=require('../Suivi_Turf_Turbo_V4_Noyau_Donnees.js');
const Evaluation=require('../Suivi_Turf_Turbo_V4_Evaluation_Experts.js');
const clientId='123456789-test.apps.googleusercontent.com';
const backup={app:'Suivi Turf Turbo V4',backupSchema:1,createdAt:'2026-12-28T00:00:00.000Z',raceCount:1,races:[{id:'race-1',runners:[{id:'runner-1',number:1,name:'CHEVAL TEST'}]}]};
function setup(fetch,expiresIn=3600){
 const values=new Map();const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
 const requests=[];const google={accounts:{oauth2:{initTokenClient:options=>({requestAccessToken:requestOptions=>{requests.push(requestOptions);options.callback({access_token:'test-token',expires_in:expiresIn});}})}}};
 return {drive:createGoogleDriveBackup({fetch,storage,google,loadGIS:async()=>{},validateBackup:data=>data?.app==='Suivi Turf Turbo V4'&&Array.isArray(data.races)?{valid:true,count:data.races.length}:{valid:false,reason:'invalid backup'}}),storage,values,requests};
}
test('Google Drive exige un Client ID OAuth valide avant connexion',async()=>{
 const {drive}=setup(async()=>{throw new Error('fetch ne doit pas être appelé');});
 await assert.rejects(drive.connect('mauvais-id'),/invalide ou manquant/);
});
test('connexion Google Drive utilise uniquement le scope privé appDataFolder',async()=>{
 const {drive}=setup(async()=>{throw new Error('aucune requête attendue');});
 const result=await drive.connect(clientId);
 assert.equal(result.connected,true);assert.equal(drive.isConnected(),true);assert.equal(drive.scope,SCOPE);
});
test('envoi Drive valide la sauvegarde, crée le fichier privé et mémorise son identifiant',async()=>{
 let request;
 const {drive,values}=setup(async(url,options)=>{request={url,options};return {ok:true,json:async()=>({id:'drive-file-1',modifiedTime:'2026-12-28T12:00:00Z',size:'123'})};});
 await drive.connect(clientId);
 const result=await drive.uploadBackup(backup);
 assert.equal(result.saved,true);assert.equal(result.fileId,'drive-file-1');assert.equal(values.get('turf-v4-drive-backup-file-id'),'drive-file-1');
 assert.match(request.url,/uploadType=multipart/);assert.equal(request.options.method,'POST');
 assert.match(request.options.body,/appDataFolder/);assert.match(request.options.headers.Authorization,/Bearer test-token/);
});
test('restauration Drive valide le JSON téléchargé avant de le rendre',async()=>{
 const {drive,values}=setup(async(url)=>({ok:true,json:async()=>backup}));
 values.set('turf-v4-drive-backup-file-id','drive-file-1');
 await drive.connect(clientId);
 const restored=await drive.downloadBackup();
 assert.deepEqual(restored,backup);
});
test('une sauvegarde invalide ne part jamais vers Google Drive',async()=>{
 let calls=0;const {drive}=setup(async()=>{calls++;throw new Error('requête inattendue');});
 await drive.connect(clientId);
 await assert.rejects(drive.uploadBackup({app:'autre',races:[]}),/invalid backup/);
 assert.equal(calls,0);
});
test('la déconnexion invalide le jeton courant',async()=>{
 const {drive}=setup(async()=>{throw new Error('aucune requête attendue');});
 await drive.connect(clientId);assert.equal(drive.isConnected(),true);
 drive.disconnect();assert.equal(drive.isConnected(),false);
});

test('un identifiant de fichier Drive périmé est recherché puis recréé à l’envoi',async()=>{
 const calls=[];
 const {drive,values}=setup(async(url,options)=>{
  calls.push({url,method:options.method});
  if(options.method==='PATCH')return {ok:false,status:404,json:async()=>({error:{message:'File not found'}})};
  if((!options.method||options.method==='GET') && url.includes('/files?'))return {ok:true,json:async()=>({files:[]})};
  if(options.method==='POST')return {ok:true,json:async()=>({id:'drive-file-new',size:'88'})};
 });
 values.set('turf-v4-drive-backup-file-id','drive-file-old');
 await drive.connect(clientId);
 const result=await drive.uploadBackup(backup);
 assert.equal(result.fileId,'drive-file-new');
 assert.equal(values.get('turf-v4-drive-backup-file-id'),'drive-file-new');
 assert.deepEqual(calls.map(x=>x.method),['PATCH',undefined,'POST']);
});
test('une référence de téléchargement périmée est retrouvée par recherche du fichier privé',async()=>{
 const calls=[];
 const {drive,values}=setup(async(url)=>{
  calls.push(url);
  if(url.includes('/files/drive-file-old?alt=media'))return {ok:false,status:404,json:async()=>({error:{message:'File not found'}})};
  if(url.includes('/files?q='))return {ok:true,json:async()=>({files:[{id:'drive-file-new'}]})};
  if(url.includes('/files/drive-file-new?alt=media'))return {ok:true,json:async()=>backup};
  throw new Error('URL inattendue '+url);
 });
 values.set('turf-v4-drive-backup-file-id','drive-file-old');
 await drive.connect(clientId);
 const restored=await drive.downloadBackup();
 assert.deepEqual(restored,backup);
 assert.equal(values.get('turf-v4-drive-backup-file-id'),'drive-file-new');
 assert.equal(calls.length,3);
});
test('une erreur serveur Drive ne déclenche pas une création de doublon',async()=>{
 let calls=0;
 const {drive,values}=setup(async()=>{calls++;return {ok:false,status:500,json:async()=>({error:{message:'Server error'}})};});
 values.set('turf-v4-drive-backup-file-id','drive-file-1');
 await drive.connect(clientId);
 await assert.rejects(drive.uploadBackup(backup),/500/);
 assert.equal(calls,1);
});

test('la reconnexion ne force pas à chaque fois une nouvelle demande de consentement',async()=>{
 const {drive,requests}=setup(async()=>{throw new Error('aucune requête attendue');});
 await drive.connect(clientId);
 assert.deepEqual(requests,[{prompt:''}]);
});
test('un jeton expiré désactive la session et bloque les sauvegardes',async()=>{
 const originalNow=Date.now;let now=1000000;Date.now=()=>now;
 try{
  const {drive}=setup(async()=>{throw new Error('aucune requête attendue');},120);
  await drive.connect(clientId);
  assert.equal(drive.isConnected(),true);
  now+=61000;
  assert.equal(drive.isConnected(),false);
  await assert.rejects(drive.uploadBackup(backup),/connexion Google a expiré/i);
 }finally{Date.now=originalNow;}
});

test('aller-retour complet Drive conserve prédictions, évaluations, arrivée officielle et historique des chevaux',async()=>{
 let cloudFile=null;
 const {drive}=setup(async(url,options={})=>{
  if(url.includes('/drive/v3/files?q='))return {ok:true,json:async()=>({files:[]})};
  if(url.includes('/upload/drive/v3/files') && options.method==='POST'){
   const body=String(options.body||'');
   const marker='{"app":"Suivi Turf Turbo V4"';
   const start=body.indexOf(marker),end=body.lastIndexOf('\r\n--');
   assert.ok(start>=0&&end>start,'le corps multipart doit contenir la sauvegarde JSON V4');
   const payload=JSON.parse(body.slice(start,end));
   cloudFile={id:'drive-roundtrip-file',payload};
   return {ok:true,json:async()=>({id:cloudFile.id,size:String(JSON.stringify(payload).length)})};
  }
  if(url.includes('/files/drive-roundtrip-file?alt=media'))return {ok:true,json:async()=>cloudFile.payload};
  throw new Error('Requête Drive inattendue : '+url);
 });
 const original={
  id:'drive-roundtrip-race',raceName:'Prix de test',date:'2026-12-28',track:'Bordeaux-Le Bouscat',
  discipline:'trot_attele',distanceM:2550,source:'LeTROT',
  runners:[{id:'drive-roundtrip-runner',number:4,name:'CHEVAL DRIVE',status:'runner',jockey:'DRIVER',historicalPerformances:[{date:'2026-10-01',placing:2,distanceM:2550}]}],
  expertPredictions:[{version:'initiale',runnerNumbers:[4,1,2,3,5,6,7,8],reports:[{id:'conseil',name:'Conseil',top5:[4,1,2,3,5],top7:[4,1,2,3,5,6,7]}],statisticalTop5:[4,1,2,3,5],balanced5:[4,1,2,3,5],offensive5:[6,7,8,4,1],selection5:[4,1,2,3,5],selection7:[4,1,2,3,5,6,7]}],
  expertEvaluations:[{expert:'Conseil',found:[4,1]}],officialArrival:[4,1,7],
  learning:{experts:{Conseil:{evaluatedRaces:6,coverage:0.7}}}
 };
 const payload=Backup.buildBackup([Core.normalizeRace(original)]);
 await drive.connect(clientId);
 await drive.uploadBackup(payload);
 const downloaded=await drive.downloadBackup();
 const restored=Backup.normalizeImportedRaces(downloaded,Core.normalizeRace);
 const merged=Backup.mergeRaces([],restored);
 assert.equal(merged.added,1);
 const result=merged.races[0];
 assert.deepEqual(result.expertPredictions,original.expertPredictions);
 const evaluated=Evaluation.evaluate(result.expertPredictions[0],[4,1,7,2,3,6,8]);
 assert.deepEqual(evaluated.baselineResults.find(x=>x.id==='balanced5').picks,[4,1,2,3,5]);
 assert.deepEqual(evaluated.baselineResults.find(x=>x.id==='offensive5').picks,[6,7,8,4,1]);
 assert.deepEqual(result.expertEvaluations,original.expertEvaluations);
 assert.deepEqual(result.officialArrival,original.officialArrival);
 assert.deepEqual(result.learning,original.learning);
 assert.deepEqual(result.runners[0].historicalPerformances,Core.normalizeRace(original).runners[0].historicalPerformances);
 assert.equal(result.runners[0].jockey.value,'DRIVER');
});

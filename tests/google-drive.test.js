const test=require('node:test');
const assert=require('node:assert/strict');
const {createGoogleDriveBackup,FILE_NAME,SCOPE}=require('../Suivi_Turf_Turbo_V4_GoogleDrive.js');
const clientId='123456789-test.apps.googleusercontent.com';
const backup={app:'Suivi Turf Turbo V4',backupSchema:1,createdAt:'2026-12-28T00:00:00.000Z',raceCount:1,races:[{id:'race-1',runners:[{id:'runner-1',number:1,name:'CHEVAL TEST'}]}]};
function setup(fetch){
 const values=new Map();const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
 const google={accounts:{oauth2:{initTokenClient:options=>({requestAccessToken:()=>options.callback({access_token:'test-token',expires_in:3600})})}}};
 return {drive:createGoogleDriveBackup({fetch,storage,google,loadGIS:async()=>{},validateBackup:data=>data?.app==='Suivi Turf Turbo V4'&&Array.isArray(data.races)?{valid:true,count:data.races.length}:{valid:false,reason:'invalid backup'}}),storage,values};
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

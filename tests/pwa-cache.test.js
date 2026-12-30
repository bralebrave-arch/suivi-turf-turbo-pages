const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
test('le cache PWA inclut tous les scripts locaux chargés par index.html',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 const cached=new Set([...sw.matchAll(/['"]\.\/([^'"]+\.js)['"]/g)].map(m=>m[1]));
 const scripts=[...html.matchAll(/<script\s+src=["']\.\/([^"']+\.js)["']/g)].map(m=>m[1]);
 const missing=scripts.filter(file=>!cached.has(file));
 assert.deepEqual(missing,[], 'Scripts absents du précache : '+missing.join(', '));
 for(const file of scripts)assert.ok(fs.existsSync(path.join(root,file)),'Script local manquant : '+file);
});
test('la version du cache PWA est renouvelée et identifiable',()=>{
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 assert.match(sw,/suivi-turf-v4-pwa-v4-26/);
});

test('le fichier historique Ténor est accessible depuis la section restauration et précaché',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 const file='tests/fixtures/prix-tenor-de-baune-2026-12-27.json';
 assert.ok(html.includes('./'+file),'Lien de téléchargement historique absent');
 assert.ok(sw.includes('./'+file),'Fichier historique absent du précache PWA');
 assert.ok(fs.existsSync(path.join(root,file)),'Fichier historique absent du dépôt');
});

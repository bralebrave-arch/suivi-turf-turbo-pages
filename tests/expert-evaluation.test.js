const test = require('node:test');
const assert = require('node:assert/strict');
const Evaluation = require('../Suivi_Turf_Turbo_V4_Evaluation_Experts.js');

function row(raceId, evaluatedAt, coverage, winnerFound) {
  return {
    raceId, evaluatedAt,
    expertResults: [{ id: 'conseil', name: 'Conseil', top5Hits: 3, top7Hits: 5, arrivalCoverage: coverage, winnerFound }]
  };
}

test('plusieurs évaluations d’une même course ne comptent qu’une fois', () => {
  const result = Evaluation.summarize([
    row('race-1', '2026-12-20T12:00:00Z', 60, false),
    row('race-1', '2026-12-20T13:00:00Z', 80, true)
  ]);
  assert.equal(result[0].races, 1);
  assert.equal(result[0].averageArrivalCoverage, 80);
  assert.equal(result[0].winnersFound, 1);
});

test('deux courses distinctes comptent séparément', () => {
  const result = Evaluation.summarize([
    row('race-1', '2026-12-20T12:00:00Z', 60, false),
    row('race-2', '2026-12-21T12:00:00Z', 80, true)
  ]);
  assert.equal(result[0].races, 2);
  assert.equal(result[0].averageArrivalCoverage, 70);
  assert.equal(result[0].winnersFound, 1);
});

test('les pondérations restent en attente avant cinq courses distinctes', () => {
  const result = Evaluation.summarize([
    row('race-1', '2026-12-20T12:00:00Z', 60, false),
    row('race-2', '2026-12-21T12:00:00Z', 80, true),
    row('race-3', '2026-12-22T12:00:00Z', 70, false),
    row('race-4', '2026-12-23T12:00:00Z', 50, false)
  ]);
  assert.equal(result[0].races, 4);
  assert.equal(result[0].weightAdjustment, 1);
});

function comboFixture() {
  const numbers=[1,2,3,4,5,6,7,8];
  const consensus=numbers.map((number,i)=>({number,score:90-i}));
  const ranking=(ordered)=>ordered.map((number,i)=>({number,score:90-i}));
  return {
    consensus,
    reports:[
      {id:'optimiste',ranking:ranking([6,7,8,5,4,3,2,1])},
      {id:'exterieur',ranking:ranking([7,8,6,5,4,3,2,1])},
      {id:'contradicteur',ranking:ranking([8,6,7,5,4,3,2,1])}
    ]
  };
}

test('génère deux combinaisons de cinq chevaux distinctes et sans doublons', () => {
  const result=Evaluation.generateCombinations(comboFixture());
  assert.equal(result.balanced5.length,5);
  assert.equal(result.offensive5.length,5);
  assert.equal(new Set(result.balanced5).size,5);
  assert.equal(new Set(result.offensive5).size,5);
  assert.notDeepEqual(result.balanced5,result.offensive5);
});

test('les deux combinaisons sont évaluées séparément après l’arrivée officielle', () => {
  const prediction={runnerNumbers:[1,2,3,4,5,6,7,8],reports:[],balanced5:[1,2,3,4,5],offensive5:[6,7,8,4,5]};
  const result=Evaluation.evaluate(prediction,[6,1,2,3,4,5,7]);
  const balanced=result.baselineResults.find(x=>x.id==='balanced5');
  const offensive=result.baselineResults.find(x=>x.id==='offensive5');
  assert.equal(balanced.top7Hits,5);
  assert.equal(balanced.winnerFound,false);
  assert.equal(offensive.top7Hits,4);
  assert.equal(offensive.winnerFound,true);
});


test('le bilan cumulatif compare séparément les combinaisons équilibrée et offensive', () => {
  const rows=[
    {raceId:'r1',evaluatedAt:'2026-12-20T10:00:00Z',baselineResults:[
      {id:'balanced5',name:'Équilibrée',top5Hits:3,top7Hits:5,winnerFound:false},
      {id:'offensive5',name:'Offensive',top5Hits:2,top7Hits:4,winnerFound:true}
    ]},
    {raceId:'r2',evaluatedAt:'2026-12-21T10:00:00Z',baselineResults:[
      {id:'balanced5',name:'Équilibrée',top5Hits:4,top7Hits:6,winnerFound:true},
      {id:'offensive5',name:'Offensive',top5Hits:1,top7Hits:3,winnerFound:false}
    ]}
  ];
  const result=Evaluation.summarizeBaselines(rows);
  const balanced=result.find(x=>x.id==='balanced5');
  const offensive=result.find(x=>x.id==='offensive5');
  assert.equal(balanced.races,2);
  assert.equal(balanced.top5Hits,7);
  assert.equal(balanced.top7Hits,11);
  assert.equal(balanced.winnersFound,1);
  assert.equal(balanced.top5Rate,70);
  assert.equal(balanced.averageTop5Hits,3.5);
  assert.equal(balanced.averageTop7Hits,5.5);
  assert.equal(offensive.races,2);
  assert.equal(offensive.top5Hits,3);
  assert.equal(offensive.winnersFound,1);
  assert.equal(offensive.top5Rate,30);
});

test('le bilan cumulatif ne compte qu’une seule évaluation par course et retient la plus récente', () => {
  const result=Evaluation.summarizeBaselines([
    {raceId:'r1',evaluatedAt:'2026-12-20T10:00:00Z',baselineResults:[{id:'balanced5',top5Hits:1,top7Hits:2,winnerFound:false}]},
    {raceId:'r1',evaluatedAt:'2026-12-20T11:00:00Z',baselineResults:[{id:'balanced5',top5Hits:4,top7Hits:6,winnerFound:true}]},
    {raceId:'r2',evaluatedAt:'2026-12-21T10:00:00Z',baselineResults:[{id:'balanced5',top5Hits:3,top7Hits:5,winnerFound:false}]}
  ]);
  assert.equal(result[0].races,2);
  assert.equal(result[0].top5Hits,7);
  assert.equal(result[0].winnersFound,1);
});


test('la proposition de pondération utilise toute la plage 0,85–1,15 après cinq courses distinctes', () => {
  const makeRows = coverage => Array.from({ length: 5 }, (_, i) => row('calibration-' + i, '2026-12-' + String(20 + i) + 'T12:00:00Z', coverage, false));
  const low = Evaluation.summarize(makeRows(0));
  const high = Evaluation.summarize(makeRows(100));
  assert.equal(low[0].weightAdjustment, 0.85);
  assert.equal(high[0].weightAdjustment, 1.15);
});

test('évalue séparément le pronostic initial, les deux combinaisons et le final à 7 du 27 décembre 2026', () => {
  const prediction = {
    runnerNumbers: Array.from({length:18}, (_,i)=>i+1),
    reports: [],
    initial5: [8,4,18,17,15],
    balanced5: [8,4,18,15,13],
    offensive5: [4,8,17,16,7],
    selection7: [8,4,18,17,15,16,13]
  };
  const result = Evaluation.evaluate(prediction, [4,18,7,8,11,14,13]);
  const byId = Object.fromEntries(result.baselineResults.map(x=>[x.id,x]));
  assert.equal(byId.initial5.top5Hits,3);
  assert.equal(byId.initial5.top7Hits,3);
  assert.equal(byId.balanced5.top5Hits,3);
  assert.equal(byId.balanced5.top7Hits,4);
  assert.equal(byId.offensive5.top5Hits,3);
  assert.equal(byId.offensive5.top7Hits,3);
  assert.equal(byId.selection7.top5Hits,3);
  assert.equal(byId.selection7.top7Hits,4);
  const summary = Evaluation.summarizeBaselines([{raceId:'tenor-baune-2026-12-27',evaluatedAt:'2026-12-27T20:00:00Z',baselineResults:result.baselineResults}]);
  assert.equal(summary.find(x=>x.id==='initial5').races,1);
  assert.equal(summary.find(x=>x.id==='balanced5').top7Hits,4);
});

test('le bilan historique du Prix Ténor de Baune distingue les sélections sans inventer les rapports experts', () => {
  const fixture = require('./fixtures/prix-tenor-de-baune-2026-12-27.json');
  const race = fixture.races[0];
  const summary = Evaluation.summarizeBaselines(race.expertEvaluations);
  const byId = Object.fromEntries(summary.map(x => [x.id, x]));
  assert.equal(fixture.raceCount, 1);
  assert.deepEqual(race.officialArrival, [4,18,7,8,11,14,13]);
  assert.equal(race.expertPredictions[0].reports.length, 0);
  assert.equal(race.expertEvaluations[0].learningEligible, false);
  assert.equal(byId.initial5.top5Hits, 3);
  assert.equal(byId.initial5.winnersFound, 1);
  assert.equal(byId.balanced5.winnersFound, 1);
  assert.equal(byId.offensive5.winnersFound, 1);
  assert.equal(byId.selection7.winnersFound, 1);
  assert.equal(byId.initial5.top7Hits, 3);
  assert.equal(byId.balanced5.top5Hits, 3);
  assert.equal(byId.balanced5.top7Hits, 4);
  assert.equal(byId.offensive5.top5Hits, 3);
  assert.equal(byId.offensive5.top7Hits, 3);
  assert.equal(byId.selection7.top5Hits, 3);
  assert.equal(byId.selection7.top7Hits, 4);
});

test('une comparaison sans les sept perspectives ne devient pas éligible à l’apprentissage expert',()=>{
 const prediction={runnerNumbers:[1,2,3,4,5,6,7],reports:[],initial5:[1,2,3,4,5],balanced5:[1,2,3,4,5],offensive5:[1,2,3,4,5],selection7:[1,2,3,4,5,6,7]};
 const result=Evaluation.evaluate(prediction,[1,2,3,4,5,6,7]);
 assert.equal(result.learningEligible,false);
 assert.equal(result.expertResults.length,0);
 assert.equal(result.baselineResults.length,6);
});

test('une évaluation explicitement non éligible ne modifie pas le bilan des experts',()=>{
 const result=Evaluation.summarize([
  {...row('race-ok','2026-12-20T12:00:00Z',60,false),learningEligible:true},
  {...row('race-incomplete','2026-12-21T12:00:00Z',100,true),learningEligible:false}
 ]);
 assert.equal(result[0].races,1);
 assert.equal(result[0].averageArrivalCoverage,60);
 assert.equal(result[0].winnersFound,0);
});

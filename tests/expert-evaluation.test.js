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


test('refuse de générer les combinaisons si moins de cinq partants distincts sont disponibles', () => {
  const fixture=comboFixture();
  fixture.consensus=fixture.consensus.slice(0,4);
  assert.throws(()=>Evaluation.generateCombinations(fixture),/Au moins cinq partants confirmés/);
});

test('ignore les numéros invalides et les doublons avant la génération', () => {
  const fixture=comboFixture();
  fixture.consensus.push({number:0,score:1000},{number:1,score:999});
  const result=Evaluation.generateCombinations(fixture);
  assert.equal(result.balanced5.length,5);
  assert.equal(new Set(result.balanced5).size,5);
  assert.ok(result.balanced5.every(n=>Number.isSafeInteger(n)&&n>0));
  assert.equal(result.offensive5.length,5);
  assert.equal(new Set(result.offensive5).size,5);
});


test('refuse de générer les combinaisons si moins de cinq partants distincts sont disponibles', () => {
  const fixture=comboFixture();
  fixture.consensus=fixture.consensus.slice(0,4);
  assert.throws(()=>Evaluation.generateCombinations(fixture),/Au moins cinq partants confirmés/);
});

test('ignore les numéros invalides et les doublons avant la génération', () => {
  const fixture=comboFixture();
  fixture.consensus.push({number:0,score:1000},{number:1,score:999});
  const result=Evaluation.generateCombinations(fixture);
  assert.equal(result.balanced5.length,5);
  assert.equal(new Set(result.balanced5).size,5);
  assert.ok(result.balanced5.every(n=>Number.isSafeInteger(n)&&n>0));
  assert.equal(result.offensive5.length,5);
  assert.equal(new Set(result.offensive5).size,5);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
require('./shim.cjs');

const player = name => Object.values(WORLD.players).find(p => p.name === name);
const oldNeuerValues = [3,11,5,6,3,4,2,3,3,2,11,11,8,11,2,5,13,5,5,4,7,17,7,12,14,14,14,15,15,14];

function verifyOpeningRoster(seed) {
  newWorld(seed, 'Bayern Munich');
  validateWorld(WORLD);
  const real = Object.values(WORLD.players).filter(p => p.realData && !p.squadSourceId);
  for (const p of real) {
    const rows = REAL_ROSTERS[C(p.clubId).en];
    const source = rows.find(row => row[0] === p.name && row[1] === p.pos && row[3] === p.age);
    assert(source, p.name);
    assert(Math.abs(ovr(p) - source[4]) <= 1, p.name);
    assert.equal(p.ca, calcCA(p.a, p.pos));
    assert(p.pa >= p.ca && p.pa <= 200, p.name);
    assert(ATTR_KEYS.every(key => Number.isInteger(p.a[key]) && p.a[key] >= 1 && p.a[key] <= 20), p.name);
  }
  const neuer = player('Manuel Neuer'), urbig = player('Jonas Urbig');
  assert.deepEqual([ovr(neuer), Math.round(neuer.pa / 2), ovr(urbig)], [81, 81, 79]);
  assert.equal(neuer.wage, calcWage(neuer, UC().rep));
  assert.equal(neuer.value, calcValue(neuer));
  neuer.morale = urbig.morale;
  neuer.sharp = urbig.sharp;
  assert.equal(autoPickLineup(UC())[0], neuer.id);
  assert.equal(ovr(player('Luka Modrić')), 85);

  const matches = query => real.filter(p => playerNameMatches(p, legendSearchKey(query)));
  const vitinhas = matches('Vitinha');
  assert.deepEqual(vitinhas.map(p => [C(p.clubId).en, p.pos, ovr(p)]).sort(), [
    ['Genoa', 'ST', 75], ['Paris Saint-Germain', 'MC', 90]
  ]);
  assert.deepEqual(vitinhas.map(p => [C(p.clubId).en,p.height,p.weight]).sort(), [
    ['Genoa',178,74], ['Paris Saint-Germain',172,64]
  ]);
  assert.equal(matches('Vitor Machado Ferreira')[0].id, vitinhas.find(p => p.pos === 'MC').id);
  assert.equal(matches('Vitor Manuel Carvalho de Oliveira')[0].id, vitinhas.find(p => p.pos === 'ST').id);
  assert.equal(matches('Djeidi Gassama').length, 1);
  const davies = Object.values(WORLD.players).filter(p => p.realData && p.name === 'Ben Davies');
  assert.deepEqual(davies.map(p => C(p.clubId).en).sort(), ['Bolton Wanderers','Tottenham Hotspur']);
  assert.equal(davies.find(p => C(p.clubId).en === 'Bolton Wanderers').squadSourceId, 257097);
  assert.equal(matches('莱昂内尔·梅西')[0].id, player('Lionel Messi').id);
  assert(!playerNameMatches({name:'Lionel Messi',cn:'利昂内尔·梅西',nat:'阿根廷'}, legendSearchKey('莱昂内尔·梅西')));
  assert(!playerNameMatches({name:'Lionel Messi',cn:'利昂内尔·梅西',nat:'西班牙',realData:true}, legendSearchKey('莱昂内尔·梅西')));
  assert.equal(STAR_REBIRTH_BY_NAME.get('lionelmessi')[1], player('Lionel Messi').cn);
  assert.equal(player('Gavin Bazunu').cn, '加文·巴祖努');
  assert.equal(player('Eiji Kawashima').cn, '川岛永嗣');
  assert.equal(playerOriginalNameHTML({cn:'Only One',name:'Only One'}), '');
  assert.equal(shortPlayerName({cn:'朗达尔·科洛·穆阿尼'}), '科洛·穆阿尼');
  assert.equal(shortPlayerName({cn:'张伟'}), '张伟');
  console.log('PASS opening ratings, names and same-name identities', {seed, players:real.length});
}

async function verifyLegacySave(file) {
  const save = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : structuredClone(WORLD);
  const pick = name => Object.values(save.players).find(p => p.name === name);
  const neuer = pick('Manuel Neuer'), moved = pick('Luka Modrić'), bazunu = pick('Gavin Bazunu');
  if (!file) {
    delete save.realRosterRatingsV2;
    Object.assign(neuer, {a:Object.fromEntries(ATTR_KEYS.map((key,i) => [key, oldNeuerValues[i]])), ca:113, ca0:113, pa:114});
    neuer.development.startCA = neuer.ca;
    bazunu.cn = bazunu.name;
  }
  assert.equal(ovr(neuer), 57);
  assert.equal(bazunu.cn, 'Gavin Bazunu');
  moved.development.weeks = 1;
  const movedAttrs = structuredClone(moved.a);
  const originalLineup = [...save.clubs[save.userClub].lineup];
  const runtime = {rng:RNGSTATE, pid:PID, clk:FIN_CLK};
  const prepared = await processSaveTask({op:'decode', payload:'Z0:'+JSON.stringify(save), mode:'adopt', runtime});
  adoptPreparedSave(prepared);
  assert.equal(P(neuer.id).ca, calcCA(P(neuer.id).a, 'GK'));
  assert.deepEqual([ovr(P(neuer.id)), Math.round(P(neuer.id).pa / 2)], [81, 81]);
  assert.equal(P(neuer.id).wage, neuer.wage);
  assert.equal(P(neuer.id).contract, neuer.contract);
  assert.deepEqual(UC().lineup, originalLineup);
  assert.equal(P(moved.id).ca, moved.ca);
  assert.deepEqual(P(moved.id).a, movedAttrs);
  assert.equal(P(bazunu.id).cn, '加文·巴祖努');
  const genoa = Object.values(WORLD.players).find(p => p.name==='Vitinha' && C(p.clubId).en==='Genoa');
  assert.deepEqual([genoa.height,genoa.weight,ovr(genoa)],[178,74,75]);
  assert.equal(ovr(neuer), 57);
  const once = structuredClone(P(neuer.id));
  adoptWorld(WORLD);
  assert.deepEqual(P(neuer.id), once);
  console.log('PASS legacy save correction, training guard and second load', {source:file ? 'old release' : 'fixture'});
}

(async () => {
  for (const seed of [4242, 90210, 20261130]) verifyOpeningRoster(seed);
  await verifyLegacySave(process.argv[2]);
  clearTimeout(SAVE_TIMER);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

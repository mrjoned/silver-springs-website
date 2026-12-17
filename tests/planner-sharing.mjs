import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync('src/catalog-templates/hub_build_planner.html','utf8');
const start=source.indexOf('  function snapshot()'),end=source.indexOf('  function saveCurrent()',start);
const envyStart=source.indexOf('  const envyName');
const envyEnd=source.indexOf('  const groupConflict',envyStart);
const context={state:{items:[],nextId:1},DATA:{items:['Swords'],enchantments:[{name:'Test 🌟',items:['Swords'],maxLevel:2}]},initGems:item=>Object.assign(item,{gems:['','','',''],armorBase:'',toughnessBase:'',preservation:0,fortitude:0}),categoryName:e=>e.category,namesConflict:(a,b)=>a.name===b?.name,maxFor:e=>e.maxLevel,hasGemSockets:()=>false,render:()=>{},notice:message=>context.message=message,confirm:()=>true};
vm.createContext(context);
vm.runInContext(source.slice(envyStart,envyEnd),context);
vm.runInContext(source.slice(start,end),context);
const build={version:1,items:[{type:'Swords',enchants:[{name:'Test 🌟',level:9},{name:'Removed',level:1}]}]};
assert(context.loadBuild(build));assert.equal(context.state.items[0].enchants[0].level,2);assert.match(context.message,/Removed/);assert.match(context.message,/adjusted/);
const saved=context.snapshot();context.state.items=[];assert(context.loadBuild(saved));assert.equal(context.state.items[0].enchants[0].name,'Test 🌟');
assert.throws(()=>context.loadBuild({version:2,items:[]}));
const before=context.state.items;context.confirm=()=>false;assert.equal(context.loadBuild(saved),false);assert.equal(context.state.items,before);
const token=Buffer.from(JSON.stringify(saved),'utf8').toString('base64url');assert.deepEqual(JSON.parse(Buffer.from(token,'base64url').toString('utf8')),JSON.parse(JSON.stringify(saved)));

context.confirm=()=>true;
context.DATA.items.push('Helmets','Boots','Elytra');
context.DATA.enchantments.push(
  {name:'Paradigm of Envy',items:['Helmets'],category:'Paradigm',maxLevel:1},
  {name:'Paradigm of Pride',items:['Helmets'],category:'Paradigm',maxLevel:1},
  {name:'Aphelion of Mars',items:['Boots'],category:'Aphelion',maxLevel:1},
  {name:'Avatar of Bats',items:['Elytra'],category:'Avatar',maxLevel:1},
);
const helm={type:'Helmets',enchants:[{name:'Paradigm of Envy',level:1,envyTarget:'Paradigm of Pride'}]};
const boots={type:'Boots',enchants:[{name:'Aphelion of Mars',level:1}]};
assert(context.loadBuild({version:1,items:[helm]}));
assert.equal(context.envyTargetCategory(context.state.items),'Paradigm');
assert.deepEqual([...context.envyTargets('Paradigm')],['Paradigm of Pride']);
assert.equal(context.snapshot().items[0].enchants[0].envyTarget,'Paradigm of Pride');

const avatarHelm={...helm,enchants:[{...helm.enchants[0],envyTarget:'Avatar of Bats'}]};
assert(context.loadBuild({version:1,items:[avatarHelm,boots]}));
assert.equal(context.envyTargetCategory(context.state.items),'Avatar');
assert.deepEqual([...context.envyTargets('Avatar')],['Avatar of Bats']);
const avatarSave=JSON.parse(JSON.stringify(context.snapshot()));
assert(context.loadBuild(avatarSave));
assert.equal(context.state.items[0].enchants[0].envyTarget,'Avatar of Bats');

assert(context.loadBuild({version:1,items:[avatarHelm]}));
assert.equal(context.state.items[0].enchants[0].envyTarget,undefined);
assert.match(context.message,/Avatar of Bats: unavailable Envy target/);
assert(context.loadBuild({version:1,items:[helm,boots]}));
assert.equal(context.state.items[0].enchants[0].envyTarget,undefined);
assert.match(context.message,/Paradigm of Pride: unavailable Envy target/);
assert(context.loadBuild({version:1,items:[boots]}));
assert.equal(context.state.items[0].enchants[0].envyTarget,undefined);

console.log('Planner sharing: legacy builds, Envy target round-trips and validation, and catalog adjustments passed.');

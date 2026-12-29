import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync('src/catalog-templates/hub_build_planner.html','utf8');
const start=source.indexOf('  function snapshot()'),end=source.indexOf('  function saveCurrent()',start);
const envyStart=source.indexOf('  const envyName');
const envyEnd=source.indexOf('  const groupConflict',envyStart);
const context={state:{items:[],nextId:1},DATA:{items:['Swords'],enchantments:[{name:'Test 🌟',items:['Swords'],maxLevel:2}]},initGems:item=>Object.assign(item,{gems:['','','',''],armorBase:'',toughnessBase:'',preservation:0,fortitude:0}),categoryName:e=>e.category,namesConflict:(a,b)=>a.name===b?.name,maxFor:e=>e.maxLevel,hasGemSockets:()=>false,render:()=>{},notice:message=>context.message=message,confirm:()=>true};
vm.createContext(context);
context.window = context;
vm.runInContext(fs.readFileSync('public/assets/enchantment-name.js','utf8'),context);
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
  {name:'Paradigm of Envy',items:['Helmets'],category:'Paradigm',maxLevel:1,costMode:'runes',runes:['Void','Arcanum','Opulence','Vitality','Void']},
  {name:'Paradigm of Pride',items:['Helmets'],category:'Paradigm',maxLevel:1,costMode:'runes',runes:['Aegis','Aegis','Aegis','Aegis','Mortus'],
    description:'Ignore the first hits from enemies, but otherwise take double damage.',envyEffect:'Ignore the first hits from enemies.'},
  {name:'Aphelion of Mars',items:['Boots'],category:'Aphelion',maxLevel:1,costMode:'runes',runes:['Void','Stones','Vitality','Vitality','Void']},
  {name:'Avatar of Bats',items:['Elytra'],category:'Avatar',maxLevel:1,costMode:'runes',runes:['Gusts','Vitality','Void','Vitality','Void'],
    description:'Echolocate while gliding and see in the dark.'},
);
context.enchantByName=new Map(context.DATA.enchantments.map(e=>[e.name.toLowerCase(),e]));
context.runeNames=['Aegis','Arcanum','Gusts','Mortus','Opulence','Stones','Vitality','Void'];
context.hasFixedRomanLevel=()=>false;
context.esc=String;
context.formatDescription=description=>description;
const recipesStart=source.indexOf('  function runeMultiplier');
const recipesEnd=source.indexOf('  function renderReview',recipesStart);
vm.runInContext(source.slice(recipesStart,recipesEnd),context);

const helm={type:'Helmets',enchants:[{name:'Paradigm of Envy',level:1,envyTarget:'Paradigm of Pride'}]};
const boots={type:'Boots',enchants:[{name:'Aphelion of Mars',level:1}]};
assert(context.loadBuild({version:1,items:[helm]}));
assert.equal(context.envyTargetCategory(context.state.items),'Paradigm');
assert.deepEqual([...context.envyTargets('Paradigm')],['Paradigm of Pride']);
assert.equal(context.snapshot().items[0].enchants[0].envyTarget,'Paradigm of Pride');
const prideEffect=context.renderEnviedEffect(context.state.items[0].enchants[0]);
assert.match(prideEffect,/Ignore the first hits from enemies\./);
assert.match(prideEffect,/enchantment-paradigm">Paradigm of Pride</);
assert.doesNotMatch(prideEffect,/take double damage/);
const prideRequirements=context.buildRuneRequirements();
assert.deepEqual({...prideRequirements.totals},{Aegis:4,Arcanum:1,Gusts:0,Mortus:1,Opulence:1,Stones:0,Vitality:1,Void:2});
assert.equal(prideRequirements.equippedCount,1);
assert.equal(prideRequirements.donorCount,1);

const avatarHelm={...helm,enchants:[{...helm.enchants[0],envyTarget:'Avatar of Bats'}]};
assert(context.loadBuild({version:1,items:[avatarHelm,boots]}));
assert.equal(context.envyTargetCategory(context.state.items),'Avatar');
assert.deepEqual([...context.envyTargets('Avatar')],['Avatar of Bats']);
const avatarSave=JSON.parse(JSON.stringify(context.snapshot()));
assert(context.loadBuild(avatarSave));
assert.equal(context.state.items[0].enchants[0].envyTarget,'Avatar of Bats');
assert.match(context.renderEnviedEffect(context.state.items[0].enchants[0]),/Echolocate while gliding/);
assert.match(context.renderEnviedEffect(context.state.items[0].enchants[0]),/enchantment-avatar">Avatar of Bats</);
const marsRequirements=context.buildRuneRequirements();
assert.deepEqual({...marsRequirements.totals},{Aegis:0,Arcanum:1,Gusts:1,Mortus:0,Opulence:1,Stones:1,Vitality:5,Void:6});
assert.equal(marsRequirements.equippedCount,2);
assert.equal(marsRequirements.donorCount,1);
assert.deepEqual(Array.from(marsRequirements.recipes, r => [r.name, r.donor]), [
  ['Paradigm of Envy', false], ['Avatar of Bats', true], ['Aphelion of Mars', false],
]);

const elytra={type:'Elytra',enchants:[{name:'Avatar of Bats',level:1}]};
assert(context.loadBuild({version:1,items:[avatarHelm,boots,elytra]}));
assert.equal(context.buildRuneRequirements().totals.Gusts,2);

assert(context.loadBuild({version:1,items:[avatarHelm]}));
assert.equal(context.state.items[0].enchants[0].envyTarget,undefined);
assert.match(context.message,/Avatar of Bats: unavailable Envy target/);
assert.equal(context.buildRuneRequirements().donorCount,0);
assert.equal(context.buildRuneRequirements().totals.Gusts,0);
assert(context.loadBuild({version:1,items:[helm,boots]}));
assert.equal(context.state.items[0].enchants[0].envyTarget,undefined);
assert.match(context.message,/Paradigm of Pride: unavailable Envy target/);
assert(context.loadBuild({version:1,items:[boots]}));
assert.equal(context.state.items[0].enchants[0].envyTarget,undefined);

console.log('Planner sharing: legacy builds, borrowed effects, Envy recipes, and target round-trips passed.');

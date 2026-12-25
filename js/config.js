export const TAU = Math.PI * 2;
export const VIEW = { dpr: 2, fov: 43, near: .1, far: 420, height: 44, follow: 4.8, fog: [92, 235], sky: 0xa0e8ed, shadow: 1024, shadowSpan: 43, sun: [-29, 48, 23], sunPower: 2.1, ambient: 1.65, shadowBias: -.00028, maxDelta: .04, visibleDistance: 115, maxFrame: .1 };
export const WATER = { size: 380, segments: 154, snap: 8, shallow: 12, foam: 1.6, foamSpeed: 1.5, foamNoise: 13, foamThreshold: .67, bands: 4.5, glint: .24, waves: [[.24,.23,.14,1.35],[.16,-.11,.34,1.85],[.07,.51,-.25,2.55]], deep: 0x087fa7, blue: 0x13b7ce, shallowColor: 0x52dfc9, foamColor: 0xd9fff5 };
export const WORLD = {
  home: [-12,-11,12], start: [5,8], startHeading: -.67,
  islands: [[45,-21,8],[-21,47,9],[83,42,7],[-75,-62,12],[42,-112,14],[-126,44,10],[155,-64,13],[-155,-135,16],[64,222,16],[253,24,12],[-247,148,17],[323,-127,15]],
  rocks: [[20,-20,3.2],[-23,22,3.4],[41,28,2.7],[57,-26,3],[-85,-52,3],[-118,54,4],[150,-81,4],[246,44,4],[-257,162,5]],
  flotsam: [[8,-10,'chest'],[16,-5,'barrel'],[-4,19,'drift'],[24,15,'barrel'],[37,-11,'drift'],[-19,33,'barrel'],[57,38,'chest'],[104,62,'barrel'],[-68,99,'barrel'],[142,86,'chest'],[204,56,'chest'],[-206,84,'chest'],[78,267,'chest'],[-78,372,'chest']],
  edge: 450, shoreRatio: .89, bob: .18, lighthouseSpeed: 1.25,
  rings: 17, palmLeaves: 7, portDeckLength: 14, plankSpacing: .65,
  colors: { sand:0xf8ce7b, wet:0xeab774, grass:0x7ec171, rock:0x7d9b9d, bark:0x926041, leaf:0x258f70, lightLeaf:0x59bd70, dock:0xb77c52, wall:0xffe1a4, roof:0xb15340, white:0xfff1d4, gold:0xffcf63 }
};
export const PLAYER = { hpGrowth:1.18, damage:10, damageGrowth:1.15, speed:9, speedStep:.6, cargoStep:6, costGrowth:1.45, baseCosts:[50,60,40,45], maxLevel:5, tierLevels:[5,10,15,40], costPivot:14, lateCostGrowth:1.30, cooldown:1.6 };
export const SHIP = { turnLean:.23, pitch:.12, poseEase:6, bounce:.38, separation:.035, collisionPasses:3, recoil:.26, recoilDecay:4, sink:2.4, sinkDepth:5, sway:.055, tiers:[[4.1,1.66,1,1],[5,1.95,1,2],[6.14,2.32,2,3],[7.55,2.78,3,4],[9.4,3.5,3,4]], flagshipSail:0x85182d, flagshipAccent:0xffd675, hull:0x835034, upper:0xba7846, deck:0xdca76b, trim:0x483235, gold:0xf4bb56, iron:0x292b35, canvas:0xffecd0, red:0xc84c42, black:0x422d3c, sailGrid:[9,7], flagGrid:[9,5], sailBend:.24, sailMotion:.075, flagMotion:.14 };
export const FLEET = {
  sloop:{name:'輕型單桅帆船',tier:0,plan:'sloop',hp:100,cargo:20,speed:9,turn:1.6,guns:1,gold:0,duplicateGold:150,gems:0,quest:0,zone:0},
  schooner:{name:'雙桅縱帆船',tier:2,plan:'schooner',hp:125,cargo:26,speed:10,turn:1.72,guns:2,gold:450,gems:0,quest:6,zone:1},
  frigate:{name:'三桅巡防艦',tier:3,plan:'frigate',hp:165,cargo:34,speed:9.6,turn:1.82,guns:3,gold:1400,gems:3,quest:8,zone:1},
  galleon:{name:'重型戰列艦',tier:4,plan:'galleon',hp:230,cargo:46,speed:8.8,turn:1.86,guns:4,gold:5500,gems:8,quest:12,zone:2},
  brig:{name:'傳說旗艦',tier:2,plan:'schooner',hp:142,cargo:28,speed:10.4,turn:1.62,guns:2,cooldown:.8,gold:8200,gems:12,quest:15,zone:2},
  ram:{name:'破浪撞角艦',tier:2,plan:'ram',rankAs:'brig',hpScale:1.3,cargoScale:.8,speedBonus:.6,turn:1.5,guns:2,cooldown:.8/.6,gold:30000,gems:30,quest:0,zone:2}
};
export const RAM = {
  threshold:.7,cosAngle:Math.cos(Math.PI/6),power:9,cooldown:4,retain:.45,push:4,reach:4.58,animation:2.4
};
export const FLEET_ORDERS = {
  prices:[[1800,4],[4500,9],[9000,16]],
  tick:.1,
  spacing:12, arrival:8,
  clearance:.84, separation:9, separationForce:2.8, lookAhead:9, avoidance:2.6,
  search:42, protectRange:24, targetMemory:8, flankRadius:17, flankAngle:.72, attackSpeed:.48,
  enemyGroups:[0,1,2], enemyEscorts:[2,3,4], spawnRings:6, spawnSamples:16
};
export const FLEET_FOLLOW = {
  catchupStart:8, catchupEnd:2, catchupMaxDistance:22, catchupBoost:1.3, catchupTurn:1.4,
  positionGain:.85, teleportDistance:144, teleportDelay:6,
  stuckTime:2, progressDistance:1, sidewaysTime:1.25,
  salvageRange:55, claimTimeout:12, salvageVolume:.35
};
export const FLEET_TACTICS = ['surround','free','highest'];
export const fleetTypes = Object.keys(FLEET);
export const escortSlots = data=>Object.keys(data.fleet).length>=2?1+data.fleetTech:0;
export const LEGACY_SHIPS = ['sloop','sloop','schooner','frigate','galleon'];
const pirateColors = [
  ['烏木黑',0x282226],['深海藍',0x1c4868],['酒紅',0x822e44],['象牙白',0xede0bd],
  ['舊金',0xad803d],['海綠',0x36705d],['鐵灰',0x5c646b],['紫羅蘭',0x63487c]
];
export const PAINT = {
  hull:{name:'船殼',colors:pirateColors},
  sail:{name:'船帆',colors:pirateColors},
  trim:{name:'裝飾與旗幟',colors:pirateColors},
  cannons:{name:'火砲',colors:[['黑鐵',0x33343b],['青銅',0x8a6547],['黃銅',0xc9a04b],['銀',0xb7c3ca]]}
};
export const AUTOPILOT = {
  targetMemory:10,resumeWindow:25,clearance:4.5,waypointSamples:12,waypointReach:1.6,
  tightDistance:12,turnSlow:.48,turnPivot:1.05,arrival:3,combatArrival:18,replan:.85,
  targetMove:5,stallTime:18,progressDistance:2,brakeMargin:.9
};
export const SAIL = {
  speeds:[1,.6,.25,0], cloth:[1,.63,.3,.08], initial:1, anchor:3,
  animation:5, anchorDrop:1.65, anchorOpacity:.78, anchorStow:.02, furledBillow:.3
};
export const HANDLING = {
  referenceLength:4.1, turnSizePower:.7, radiusSizePower:.85, radius:4.2, pivotSpeed:.1,
  minSteer:.25, speedSteer:.7, anchorSteer:.45, headingResponse:2.4,
  waterDrag:.47, thrust:1.1, thrustSizePower:.35, lateralDrag:3.5,
  anchorBrake:4.8, stopSpeed:.07, anchoredCurrent:.16,
  rudderEase:9, maxWheel:540, wheelReturn:8, wheelDead:.015, creakAngle:.32,
  enemyAlignFloor:.22, enemyAvoidanceSize:1.5
};
export const AIM = {
  minFlight:.8, maxFlight:1.5, gravity:9.8, warningTime:.8, eliteTier:3,
  spreadSmall:3, spreadElite:1.75, spreadBoss:1.35, hitRadius:.95, hullRadiusFactor:.63,
  damageSmall:1.18, damageElite:1.12, circleSegments:32, circleHeight:.15
};
export const COMBAT = { range:26, armorFloor:.2, halfAngle:35*Math.PI/180, gunDelay:.08, arcSegments:34, fanHeight:.13, fanOpacity:.15, activeOpacity:.32, neutral:0xe5fff7, active:0xff6457, flightSpeed:30, minFlight:.24, minApex:1, apexRatio:.15, overshoot:1.2, ballRadius:.15, hitHeight:2.15, muzzleHeight:.86, smokeStep:.065, warningColor:0xff4848, warningOpacity:.55, warningDim:.45, warningPulses:2, impactSmokeGuns:4, balanceHitChance:.75 };
export function unlockedZoneIndex(unlocked) {
  let index=0;
  for(const gate of unlocked) if(gate) index++;
  return index;
}

export const ENEMIES = {
  cripple:.2, respawn:25, patrol:16, waypointRadius:3, distanceBand:2, broadsideSpeed:.40, avoidance:9, avoidanceStrength:2.6, labelRange:49, healthSegments:8, modeTick:.65, spawnTries:160, clearance:9, fireInterval:.16, sloopGunLevel:7,
  zones:[{min:60,max:180,ships:{merchant:8}},{min:180,max:320,ships:{sloop:5,merchant:2}},{min:320,max:450,ships:{galleon:2,sloop:1}}],
  gates:[[500,0],[3000,10]],
  types:{
    merchant:{levels:[1,3],hp:38,hpGrowth:1.12,damage:0,damageGrowth:1,guns:0,cooldown:0,speed:6,turn:1.45,tier:0,sailColor:0xfff4df,hullColor:0x906444, gold:8,cargo:3,gems:[0,0],fleeBoost:1.22,fleeTime:5},
    sloop:{levels:[4,8],hp:132,hpGrowth:1.17,damage:15,damageGrowth:1.12,guns:1,cooldown:2.2,speed:8,turn:1.45,tier:1,sailColor:0x513543,hullColor:0x664339, gold:25,cargo:6,gems:[0,0],aggro:35,forget:60,keep:18},
    galleon:{levels:[10,12],hp:480,hpGrowth:1.18,damage:14,damageGrowth:1.09,guns:4,cooldown:2.6,speed:6.5,turn:1.05,tier:3,sailColor:0xa63138,hullColor:0x684039,trim:0xf4bb56,gold:200,cargo:15,gems:[3,5],aggro:45,forget:65,keep:20}
  }
};
export const FX = {
  pool:380, damagePool:24, wakePoints:28,wakeStep:.095,wakeMinSpeed:.75,wakeY:.08,wakeWidth:.43,wakeTime:2.5,
  shakeTime:.28, shakeHit:.27, shakeHurt:.55, shakeHz:57, gravity:7,
  groups:{
    flash:{count:3,color:0xffad38,size:.52,life:.15,speed:2,rise:1,spread:.22,grow:.2,shape:'spark'},
    hullSmoke:{count:5,color:0x383635,size:.48,life:1.35,speed:.45,rise:1.45,spread:.42,grow:.9,opacity:.58},
    smoke:{count:8,color:0xc2c7c9,size:.26,life:.38,speed:2.2,rise:.75,spread:.32,grow:.38,opacity:.19},
    trail:{count:1,color:0x9ca8a4,size:.13,life:.28,speed:.2,rise:.42,spread:.05,grow:.35,opacity:.16},
    fire:{count:6,color:0xff792c,size:.39,life:.54,speed:2.6,rise:3,spread:.42,grow:.4,shape:'spark'},
    wood:{count:9,color:0x985333,size:.21,life:.72,speed:5,rise:4,spread:.5,grow:0,shape:'wood',fall:true},
    splash:{count:8,color:0xd7f2ee,size:.20,life:.39,speed:1.6,rise:3.8,spread:.28,grow:.12,opacity:.34,fall:true},
    burn:{count:2,color:0xff8a27,size:.37,life:.55,speed:.65,rise:1.7,spread:.65,grow:.35,shape:'spark'},
    ghost:{count:5,color:0x4bffa0,size:.42,life:.62,speed:1.2,rise:3.8,spread:.55,grow:.44,shape:'spark'},
    coins:{count:32,color:0xffce47,size:.38,life:1.45,speed:5,rise:10,spread:1,grow:0,shape:'coin',fall:true},
    tutorialComplete:{count:36,color:0xffd768,size:.42,life:1.2,speed:6.4,rise:4.6,spread:1.1,grow:.55,shape:'spark'},
    glint:{count:1,color:0xffe995,size:.13,life:.45,speed:.05,rise:.35,spread:.1,grow:.08,shape:'spark'},
    bubble:{count:5,color:0xb9fff0,size:.24,life:.62,speed:1.5,rise:2.1,spread:1.15,grow:.42},
    soot:{count:2,color:0x303144,size:.36,life:1.35,speed:.55,rise:2.45,spread:.6,grow:2}
  }, damageLife:.89, damageRise:2.4
};
export const UI = { stick:55, deadzone:.11, fullPriceLimit:10000, coinBounce:.32, coinScale:1.16, formatDigits:1, moneyUnits:[[1e9,'B'],[1e6,'M'],[1e3,'K']], fpsEase:2.5 };

export const REPAIR = { goldPerHp:.75, speed:.6, reload:2, openDelay:.6, openCooldown:30 };
export const PORT = {
  unload:[-1,8], yard:[-23,6], warehouse:[-15,2.9,-7], radius:5.5,
  speed:1.4, unloadStep:.07, flight:.63, arc:8,
  pickup:2.05, crateRespawn:40, chestRespawn:90, barrelValue:6,
  chestValue:15, chestUnits:3, chestGems:1, caution:.7, fullRepeat:3,
  crateLife:180, crateScatter:3.7, sparkleStep:.7, victoryDelay:1.6
};
export const BOARD = {
  time:1.5, slowTime:.35, slowScale:.4, drain:2, timeout:30, salvage:.4, margin:4.25,
  segments:48, ribbon:.31, height:.2, ropes:3, ropeSegments:16, sag:.8,
  pirates:5, jump:.92, apex:2.5, coinCount:18, coinFlight:.78,
  coinArc:5.5, sinkBeat:.19
};
export const GATES = {
  angles:[[0,Math.PI*2/3,Math.PI*4/3],[0,Math.PI*2/3,Math.PI*4/3]],
  approach:15, gap:7, buoySpacing:19, bounce:2.6, braking:3, opening:1.5, messageRepeat:2.4,
  boss:{x:405,z:85,level:15,hpScale:1.15,scale:1.26,sailColor:0x231b26,sailAccent:0xd1a452,trim:0xe8ac42}
};
export const NAV = { hostiles:3, range:160, tick:.12, measure:.5, offset:19, labelHeight:1.2 };
export const QUALITY = { width:700, fps:40, duration:3, shadow:512, segments:80, dpr:1.25, manualDpr:1, particles:.45, memoryDays:14 };
export const TUTORIAL = { sail:0, combat:1, board:2, unload:3, upgrade:4, done:5 };
export const SAVE = { key:'seaPlunder.v1', version:10, interval:5 };
export const FLOW = { hudStep:.08, coinEase:7, toast:2.8, chapterToast:4.5, orbit:.21, orbitRadius:40, debugScale:20, introHint:8, rewardFlight:.62, steps:20, thudMin:1.6, thudMax:8 };
export const CHAPTERS = [
  [5,'第一章　初出茅廬'],[10,'第二章　海域擴張與海怪初探'],
  [15,'第三章　深海霸主與戰艦'],[20,'第四章　傳說考驗與終局事件']
];
export const BOUNTY = { after:12, gold:2600, gems:12 };
export const QUESTS = [
  ['撈取 5 個漂流物資','pickup',5,40,0],
  ['回港完成第一次卸貨','unload',30,60,0],
  ['在造船廠升級任意船艦裝備 2 次','upgrade',2,140,0],
  ['擊沉或登船掠奪 3 艘商船','merchant',3,200,1],
  ['將單桅帆船的貨艙升到 Lv.4','cargo',4,300,2],
  ['解鎖骷髏海峽','gate',1,250,2],
  ['將單桅帆船的火砲升到 Lv.4','cannon',4,300,2],
  ['擊沉或登船掠奪 5 艘巡邏海盜船','sloop',5,500,3],
  ['在深水區擊殺 3 隻海怪','monster',3,700,3],
  ['單次卸貨賺取 600 金幣','batch',600,900,4],
  ['解鎖王冠深海並擊沉或登船掠奪 10 艘皇家戰艦','galleon',10,4000,8],
  ['在王冠深海討伐 5 隻海怪','monster:zone3',5,6000,10],
  ['購買重型戰列艦','ship:galleon',1,8000,10],
  ['累計獲得 60 顆寶石','gems',60,10000,0],
  ['戰列艦任兩項裝備升到 Lv.2','twoStats',2,15000,10],
  ['傳說旗艦任三項裝備升到 Lv.2','threeStats',2,25000,15],
  ['通關「末日漩渦風暴」','event:maelstrom',1,10000,10],
  ['擊敗「幽靈旗艦」','event:armada',1,10000,10],
  ['討伐「深淵海神」','event:sovereign',1,15000,15],
  ['成為傳說海盜王：單艘船的裝備總階級達 96','total',96,30000,20]
];
export const ENDLESS = [
  ['討伐 3 隻海怪','monster',3,700,3],
  ['擊沉或登船掠奪 2 艘皇家戰艦','galleon',2,1600,7],
  ...QUESTS.filter(([,kind])=>kind.startsWith('event:'))
];
export const MONSTERS = {
  respawn:60, clearance:13, spacing:32, orbitRange:19, aggro:42, leash:58, dashChecks:8,
  sinkTime:2.4, sinkDepth:8, warningY:.24, warningSegments:32, warningWidth:.16,
  wakeStep:.09, rippleTime:.85, rippleScale:1.8, biteRadius:2, lavaApex:10, lavaSpread:5, lavaAimSteps:8,
  small:{hp:250,max:4,count:2,recast:16,reach:9,radius:1.4,damage:28},
  types:{
    kraken:{name:'深海觸手怪',baseLevel:8,zones:[[1,2,8,10],[2,2,12,14]],hp:900,hpGrowth:1.15,
      damage:28,damageGrowth:1.12,armor:0,radius:3,wake:30,tentacles:4,tentacleRatio:.18,reach:9,
      slamRadius:6,warning:1,recast:3.5,gold:300,gems:[1,2],cargo:6,value:40},
    serpent:{name:'狂暴海蛇',baseLevel:9,zones:[[1,1,9,11],[2,1,13,15]],hp:650,hpGrowth:1.15,
      damage:45,damageGrowth:1.12,armor:0,radius:2.7,speed:16,dashSpeed:30,dashLength:28,
      warning:1.1,exhausted:1.8,vulnerable:1.5,recast:6,gold:260,gems:[1,1],cargo:4,value:40},
    behemoth:{name:'熔岩礁石龜',baseLevel:14,zones:[[2,1,14,16]],hp:4200,hpGrowth:1.15,
      damage:38,damageGrowth:1.1,armor:20,radius:4.7,speed:3.5,lavaCount:3,lavaRadius:4,
      warning:1.2,recast:5,gold:1500,gems:[4,6],cargo:12,value:60}
  }
};
export function monsterStats(type,level){
  const spec=MONSTERS.types[type], offset=level-spec.baseLevel;
  return {hp:spec.hp*spec.hpGrowth**offset,damage:spec.damage*spec.damageGrowth**offset};
}
export const AUDIO = {
  ambienceFade:1.4, ambienceLevel:.34,
  master:.75, sfx:.78, music:.32, voices:24, headroom:.72,
  musicLevel:1.4, musicFade:1.5,
  noiseSeconds:2, oceanFrequency:410, oceanGain:.12, swell:.13,
  pitchJitter:.065, floor:.001, beat:.185, lookahead:.19, interval:65,
  melody:[62,66,69,69,71,69,66,64,62,57,62,64,66,69,74,73,71,69,66,64,62,64,62,57],
  bass:[38,43,45,38], lowpass:1650, distance:45,
  sampleMax:4, sampleGap:.045, sampleGain:{default:.8,cannon:.7,coin:.6,click:.5,cheer:.7},
  optionalSamples:['ship_repair','sail_unfurl','sail_furl','anchor_drop','anchor_raise','rudder_creak','shell_whistle','water_miss','ship_buy','paint_apply','autopilot_on','autopilot_off','resume_target','fleet_order','escort_join','escort_lost','salvage_grab'],
  sounds:{
    lightning:[[115,.42,.2,'sawtooth',.46],[980,.32,.34,'noise',.31]],
    enrage:[[74,.8,.22,'sawtooth',.7],[110,.55,.14,'triangle',.58,.19]],
    cannon:[[42,.38,.36,'sine',.42],[260,.28,.43,'noise',.44]],
    hit:[[790,.16,.3,'noise',.41],[133,.095,.12,'triangle',.63]],
    splash:[[890,.26,.17,'noise',.52]],
    collide:[[84,.16,.28,'triangle',.53],[310,.12,.15,'noise',.58]],
    coin:[[960,.12,.095,'sine'],[1440,.18,.075,'triangle',1,.05]],
    pickup:[[285,.12,.16,'sine',2]],
    unload:[[1020,.09,.064,'triangle'],[1530,.13,.05,'sine',1,.035]],
    rope:[[740,.32,.15,'noise',.43]],
    cheer:[[390,.24,.11,'square',1.52],[520,.28,.08,'triangle',1.35,.07]],
    sink:[[108,.42,.18,'sine',.41],[460,.39,.19,'noise',.48],[76,.28,.13,'sine',1.45,.18]],
    upgrade:[[392,.17,.11,'triangle'],[494,.18,.11,'triangle',1,.085],[587,.25,.1,'triangle',1,.17]],
    quest:[[523,.18,.1,'triangle'],[659,.2,.09,'triangle',1,.08],[784,.24,.09,'triangle',1,.16],[1047,.37,.08,'triangle',1,.27]],
    full:[[118,.23,.14,'square',.8]], click:[[460,.07,.1,'triangle',.72]]
  }
};
export const EVENTS = {
  unlockQuest:16, unlockRank:84, rotation:360, cooldown:300, start:60, leave:120, repeat:.5,
  siteRange:[380,420], clearance:55, formation:22, notice:4, marker:10, warningY:.48,
  escort:{keep:19, throttle:.47, speed:9, turn:1.6, cooldown:2.6, band:4, turnBand:12, correction:.58, leash:36.3, edgeGap:7},
  ghost:{color:0x59ffc0, opacity:.68, glow:.32, fireStep:.26},
  maelstrom:{
    name:'末日漩渦風暴', boss:'風暴之眼', forming:'末日漩渦正在成形', x:0,z:388,
    hp:9000, armor:45, size:4.5, gold:30000, gems:15, trophy:'蒼藍風暴船飾',
    trim:0xc2ddf5, hullColor:0x285e9c, pullRadius:70, pull:[1.6,6],
    lightning:{recast:2.6, warning:1, damage:120, radius:5, spread:3, height:24, flash:.22},
    pirates:{count:3, level:18, hp:1800, armor:30, guns:2, damage:22},
    kraken:{count:1,level:16}
  },
  armada:{
    name:'幽靈艦隊圍城', boss:'幽靈旗艦', forming:'幽靈艦隊正在集結', x:-388,z:0,
    hp:10000, armor:50, size:1.55, gold:45000, gems:25, trophy:'幽靈綠焰旗',
    flag:true, guns:3, damage:15, cooldown:3, shield:.25, regenDelay:5, regen:.015,
    curseRadius:18, speedFactor:.7, escorts:{count:3,hp:1500,armor:35,guns:2,damage:14}
  },
  whale:{
    name:'鐵甲巨鯨來襲', boss:'鐵甲巨鯨', forming:'鐵甲巨鯨正在靠近', x:310,z:245,
    hp:10000,armor:50,size:2.3,length:15,gold:90000,gems:50,trophy:'鯨骨船首像',
    phase:.5,interval:3,rageInterval:.8,orbit:15,speed:7,margin:9,foamHeight:.72,rest:6.5,vulnerable:1.6,
    plate:{hp:900,armor:20,size:1.1,breakTime:.75},multipliers:[1,.7,.45,.25,.1],
    breach:{radius:9,track:1.2,lock:.9,lead:.65,damage:230,get warning(){return this.track+this.lock;}},
    tail:{radius:18,angle:130,warning:1.1,damage:150},
    spout:{radius:3.5,count:12,warning:1.3,damage:75,cap:2,spread:10,lead:.9}
  },
  sovereign:{
    name:'深淵海神覺醒', boss:'深淵海神', forming:'深淵海神正在甦醒', x:150,z:-365,
    hp:16000, armor:50, size:6, gold:70000, gems:40, trophy:'海神金帆', sailColor:0xd5a02b,
    phase:.5, arms:{count:6,hp:2000,armor:30,damage:150,radius:7,recast:2.6,warning:1,reach:24},
    wave:{recast:14, radius:55, damage:130, speed:21, width:1.8},
    lava:{recast:7,count:16,damage:95,radius:4,warning:1.2,reach:50,minReach:12,apex:11},
    charge:{recast:12,damage:230,warning:1.2,length:33,width:6,speed:31},
    returnSpeed:9
  }
};
export const ORIGINAL_EVENTS = ['maelstrom','armada','sovereign'];
export const EVENT_KEYS = [...ORIGINAL_EVENTS,'whale'];

export const HUD_TEXT_LIMIT = { regular:1.15, compact:1.08 };
export const TEXT_SCALES = [1, 1.15, 1.3];
export const SETTINGS = { textScale:TEXT_SCALES[0], colorBlind:false, quality:'auto', controlMode:'wheel', drawerOpen:false, guideOpen:false, sensitivity:1, minSensitivity:.5, maxSensitivity:2, sensitivityStep:.05, shake:true, haptics:true, showFps:false };
export const TUTORIAL_GUIDE = {
  pulse:3.5, ring:2.6, height:5, edgeInset:.68, completeTime:1.1,
  sailHints:{wheel:'左下調帆、旋轉右下舵輪',joystick:'左下調帆、拖曳海面轉向'},
  earnUpgrade:'先撈取物資並回港卸貨，存夠金幣再升級',
  lines:[
    '循金色標記撈取物資',
    '讓側舷朝向商船，開砲使它癱瘓',
    '駛入金色圓圈並停留，完成登船掠奪',
    '駛入卸貨圈，下錨卸貨',
    '點亮起的「升級」，強化任一項船艦屬性'
  ]
};

export const ACHIEVEMENTS = [
  ['sunk10','擊沉 10 艘敵船','sunk',10,'cannon',2],
  ['sunk100','擊沉 100 艘敵船','sunk',100,'cannon',4],
  ['sunk500','擊沉 500 艘敵船','sunk',500,'cannon',8],
  ['board50','登船掠奪 50 次','boarded',50,'anchor',4],
  ['pickup20','撈取 20 個物資','pickup',20,'cargo',2],
  ['pickup200','撈取 200 個物資','pickup',200,'cargo',5],
  ['unload100','卸貨 100 箱','unloadCrates',100,'cargo',3],
  ['gold100k','累計獲得 10 萬金幣','earned',100000,'cargo',4],
  ['gold1m','累計獲得 100 萬金幣','earned',1000000,'cargo',8],
  ['kraken','打倒深海觸手怪','kraken',1,'skull',2],
  ['serpent','打倒狂暴海蛇','serpent',1,'skull',2],
  ['behemoth','打倒熔岩礁石龜','behemoth',1,'skull',3],
  ['monster25','討伐 25 隻海怪','monsters',25,'skull',5],
  ['events','完成三種特殊事件','events',3,'flag',6],
  ['flawless','無傷通過一次特殊事件','flawless',1,'hull',6],
  ['maxed','傳說旗艦四項裝備全升滿 Lv.5','maxed',4,'hammer',8],
  ['king','成為傳說海盜王','king',1,'flag',8],
  ['bounty','完成黑潮女王號懸賞','bounty',1,'skull',5],
  ['wave5','通過無盡海域第 5 波','bestWave',5,'sail',4],
  ['wave10','通過無盡海域第 10 波','bestWave',10,'sail',8]
].map(([id,title,stat,goal,icon,gems])=>({id,title,stat,goal,icon,gems}));

export const TROPHIES = [...EVENT_KEYS.map((id,i)=>({id,title:EVENTS[id].trophy,icon:['hull','flag','sail','whale'][i]})),
  {id:'bounty',title:'黑潮女王號懸賞',icon:'skull'}];

export const DAILY = {
  count:3, levelScale:.008,
  pool:[
    ['pickup','撈取 {n} 個物資',6,150,1],
    ['merchant','擊沉或掠奪 {n} 艘商船',3,180,1],
    ['unloadCrates','卸貨 {n} 箱',10,170,1],
    ['monsters','打倒 {n} 隻海怪',1,320,2,0],
    ['dailyGold','獲得 {n} 金幣',250,180,1],
    ['sloop','擊沉或掠奪 {n} 艘海盜船',2,270,2,0],
    ['galleon','擊沉或掠奪 {n} 艘皇家戰艦',2,400,2,1]
  ].map(([id,title,goal,gold,gems,gate])=>({id,title,goal,gold,gems,gate})),
  bonus:{gold:450,gems:4},
  login:[[80,1],[110,1],[140,2],[170,2],[210,3],[260,4],[350,12]].map(([gold,gems])=>({gold,gems}))
};

export const ENDLESS_SEA = {
  center:[-105,-365], radius:46, ringWidth:.42, ringHeight:.65, enemyMargin:6,
  spawnRadius:22, rest:6, hpGrowth:.18, damageGrowth:.12,
  minShips:2, maxShips:6, shipStep:3, galleonWave:3, monsterStep:3,
  monsters:[['serpent',15],['kraken',16],['behemoth',15]],
  gold:500, goldStep:180
};

export const FEEL = {
  recoil:.20, recoilTime:.13, hullFlashTime:.08, hullFlashPower:1.6,
  hurtTime:.24, hurtOpacity:.78, hurtShakeMin:.12, hurtShakeMax:.85, hurtShakePerDamage:.008,
  hitstop:.05, hitstopWindow:1, hitstopBudget:.12, sinkTime:.35, sinkScale:.35,
  sinkBurst:2.5, zoomTime:.24, zoomAmount:.10,
  damagePopTime:.22, damagePopStart:.62, damagePopOvershoot:1.7, critScale:1.55,
  muzzleSmoke:1.4, muzzleFlash:1.35,
};

// Vibration patterns in milliseconds; higher priority interrupts lower.
export const HAPTICS = {
  gap:70, heavyDamage:.18,
  events:{
    tap:{pattern:[8],priority:0},
    fire:{pattern:[14],priority:1},
    hurt:{pattern:[28],priority:2},
    reward:{pattern:[18,45,28],priority:3},
    heavy:{pattern:[65],priority:4},
    boarded:{pattern:[25,40,25,40,60],priority:5},
    crippled:{pattern:[120,60,180],priority:6}
  }
};

export const WEATHER = {
  daySeconds:480, transition:7, duration:[40,95],
  // Phase, sky, fog, sunlight color, sun power multiplier, ambient multiplier, water tint, lantern glow.
  cycle:[
    [0,0xe5ac99,0xc6b8b0,0xffbc8c,.70,.89,0xc0bbcc,.35],
    [.19,VIEW.sky,VIEW.sky,0xffe4b9,1,1,0xffffff,0],
    [.60,VIEW.sky,VIEW.sky,0xffe4b9,1,1,0xffffff,0],
    [.76,0xeaa780,0xc9a4a7,0xffa86a,.74,.87,0xbab0bc,.25],
    [.88,0x667d9a,0x7188a8,0xb6ceff,.40,.81,0xa0bae5,1],
    [.95,0x667d9a,0x7188a8,0xb6ceff,.40,.81,0xa0bae5,1],
  ],
  // Weight, cloud tint, fog range multiplier, rain density, wind, extra surface swell.
  states:{
    clear:[.72,0xffffff,1,0,0,0],
    rain:[.15,0xb0bfd0,.84,.55,2,0],
    fog:[.10,0xc6d2da,.55,0,0,0],
    storm:[.03,0x879db3,.71,1,7,.24],
  },
  rainCount:420, rainLowCount:120, rainRadius:31, rainHeight:24,
  rainSpeed:24, rainLength:.75, rainOpacity:.48, rainColor:0xc9e3ff,
  lightningInterval:[8,19], lightningTime:.16, lightningPower:.68,
  lanternColor:0xffb963, lanternPower:2.4, harborPadding:8,
};

export const WEEKLY = {
  waves:5, waveOffset:1,
  first:{gold:15000,gems:20}, repeat:{gold:2000,gems:0},
  rules:[
    {name:'半帆令',description:'最高只能使用半帆。',sailLimit:1},
    {name:'雙倍艦隊',description:'敵船加倍，最多 8 艘，耐久降至 60%。',ships:2,maxShips:8,hp:.6},
    {name:'單舷作戰',description:'只有右舷火砲能開火。',side:-1},
    {name:'海怪狂潮',description:'每波只有 2 隻海怪。',ships:0,monsters:2},
    {name:'玻璃大砲',description:'敵我造成的傷害都加倍。',damage:2},
    {name:'限時掃蕩',description:'240 秒內清完五波，休息不計時。',seconds:240}
  ],
  flags:[
    {id:'anchor',name:'紅錨',weeks:1,color:0x901e28},
    {id:'skull',name:'金骷髏',weeks:3,color:0x382437},
    {id:'trident',name:'海藍三叉戟',weeks:6,color:0x064d85},
    {id:'crown',name:'黑金皇冠',weeks:10,color:0x121215}
  ]
};

export const SHARE_CARD={
  width:1200,height:630,noticeSeconds:12,revokeDelay:1500,
  address:'boomboomkai.github.io/sea-plunder',filename:'怒海掠奪者-戰績.png',raceFilename:'怒海掠奪者-賽道成績.png'
};
export const LABEL_LAYOUT={
  maxRise:36,gap:2,hysteresis:4,anticipate:10,ease:15,snap:.1,frame:1/60,
  priority:{escort:1,tentacle:2,ship:3,monster:4}
};

// 同一組 sRGB 色碼供 Three.js、Canvas 和 HUD 共用。
export const COLOR_ASSIST = Object.freeze({
  ally:0x6ecbff, enemy:0xff932e, monster:0xffed51, unlocked:0x79ddff, locked:0xff922f,
  aim:0xffed51, idle:0x62baff, warning:0xff851b, shield:0x85daff,
  ready:0xffed51, cooldown:0x175695, paperBlue:0xd5efff, paperOrange:0xffdfb8,
  deepBlue:0x064978, deepOrange:0x893400, outline:0xffffff, ink:0x112338
});
export const ASSIST_EFFECTS = {
  pulseRate:7, warningMin:.62, warningMax:.99, pathMin:.38, pathMax:.71,
  aimMin:.28, aimMax:.55, idleMin:.14, idleMax:.23, iconRadius:3.6, iconStroke:1
};

// Active skills. `quest` is the number of finished main quests that unlocks the skill.
export const SKILLS = {
  visuals:true, hudStep:.1, botHp:.75,
  scatter:[5,9],
  list:{
    turn:{name:'急轉舵',cooldown:14,duration:2.5,quest:0,turn:2,speed:1.3,thrust:2},
    volley:{name:'重砲齊射',cooldown:20,duration:6,quest:6,damage:2,ballScale:1.9},
    smoke:{name:'煙霧彈',cooldown:28,duration:4,quest:12,damage:.5}
  }
};
export const CREW = {
  portraits:true, maxLevel:10, cost:450, costGrowth:1.55, lastGems:10, cooldownStep:.01, healDelay:8,
  members:{
    gunner:{role:'砲手',name:'紅鬍子',effect:'火砲與衝撞傷害',step:.015,skill:'volley',icon:'cannon'},
    helmsman:{role:'舵手',name:'藍珊',effect:'轉向速度',step:.02,skill:'turn',icon:'sail'},
    surgeon:{role:'船醫',name:'白帆',effect:'脫離戰鬥 8 秒後回復耐久',step:.001,skill:'smoke',icon:'hull',heal:true},
    trader:{role:'商人',name:'金算盤',effect:'卸貨金幣',step:.02,icon:'cargo'}
  }
};
export const CODEX = {
  gems:2, complete:60,
  entries:[
    ['merchant','商船','stat','船艙塞滿香料與布匹，船長卻老把錢省在護衛上。看見黑旗就掉頭狂奔，跑得比貨款還快。老水手都說，追商船不必比誰快，只要先想好它會往哪座島後面躲。'],
    ['sloop','海盜船','stat','同樣掛骷髏旗，搶起同行卻從不手軟。他們喝醉了敢衝，清醒時更敢衝。別被小小的船身騙了，成群圍上來的時候，連鯊魚都會識相地游開。'],
    ['galleon','皇家戰艦','stat','國王的顏面就漂在這四層甲板上。火砲擦得發亮，軍樂隊比廚師還多。轉身慢得像在行禮，但只要讓它把側舷對準你，那場歡迎式保證終身難忘。'],
    ['boss','黑潮女王號','boss','傳說女王從不靠港，因為沒有港口敢收她的停泊費。船首的黑帆飄過之處，海水會暗上一整天。能從她手上搶走王冠的人，酒館這輩子都不會跟你收酒錢。'],
    ['kraken','深海觸手怪','stat','漁夫說牠有八隻手，酒保說有十六隻，活著回來的人只說「太多了」。牠喜歡從船底慢慢往上摸，先砍斷觸手再對付本體，是老船長用三艘船換來的教訓。'],
    ['serpent','狂暴海蛇','stat','有人把牠的背脊當成一排小島，差點上岸野餐。牠生氣時會筆直衝過來，海面先亮起一條線。看到那條線就別再討論方向了，轉舵，現在就轉。'],
    ['behemoth','熔岩礁石龜','stat','地圖上那座會移動的火山，其實是牠在散步。龜殼裡滾著岩漿，打個噴嚏就下一場火雨。據說牠活了三千年，唯一討厭的事就是被砲彈叫醒。'],
    ['maelstrom','末日漩渦風暴','event','海中央忽然少了一塊，連月光都被捲進去。漩渦深處有東西在划水，每劃一下，浪就高一層。穩住船舵的人說，最可怕的是風停那一瞬間，因為牠正在看你。'],
    ['armada','幽靈艦隊圍城','event','百年前沉沒的艦隊，至今沒收到撤退命令。他們每逢濃霧就列隊出航，砲聲整齊得讓人發毛。擊沉旗艦時，甲板上的人影會向你敬禮，像是終於可以下班了。'],
    ['sovereign','深淵海神覺醒','event','祂睡在比黑暗更深的地方，潮汐只是祂翻身的聲音。喚醒祂的人有兩種結局，一種成為傳說，一種成為海底的裝飾。你帶回了三叉戟的碎片，看來還沒輪到當裝飾。'],
    ['whale','鐵甲巨鯨來襲','event','不知哪位瘋狂工匠替牠釘上了鐵甲，也不知道牠為什麼肯。牠躍出海面時，整片天空會暗下來。先敲掉甲板再談勝負，最重要的是，別待在牠落下來的地方。']
  ].map(([id,name,source,story])=>({id,name,source,story}))
};
export const SKILL_FX = {
  puffs:160, stars:48, rings:5, puffOpacity:.86, foamStep:.05, smokeStep:.045, emberStep:.07, turnArc:1.1, pulse:.8,
  foam:0xf4ffff, spray:0x9fe9f5, gold:0xffdf6b, ember:0xff8a2e, smoke:0xf1f4f4, smokeDark:0xb9c3c8
};

export const RACE={
  minTime:20000,maxTime:1800000,floeDrift:2.4,floeRate:.28,beamRate:.38,
  // Sky, fog, light colour, sun power, ambient, water tint, lantern glow, own sea colours (deep, mid, shallow). Every race uses its own fixed light.
  looks:{
    day:[VIEW.sky,VIEW.sky,0xffe4b9,1,1,0xffffff,0],
    storm:[0x8fa8b5,0x8fa8b5,0xdfe8ee,.72,.9,0xb4c4cc,.35],
    night:[0x2f4a72,0x34507a,0xb4ccff,.42,.74,0x7c98d0,1,[0x0d5f8f,0x1c86b4,0x3fb0c4]],
    ice:[0xd5eef7,0xd5eef7,0xeaf4ff,1,1.05,0xffffff,0,[0x3f93b5,0x86c6da,0xc4ecf2]],
    lagoon:[0xa8f0ea,0xa8f0ea,0xfff0c8,1.05,1.02,0xffffff,0,[0x0a9aa8,0x2ccabf,0x9ff5dc]]
  },
  // Weekly race: one new course every Monday (Taiwan). Changing anything here changes the running week for everybody.
  weekly:{
    width:11,step:70,gates:12,bend:[20,36],reach:76,turn:.62,radius:[86,21],attempts:60,
    gold:800,prizes:[[1,10],[3,6],[10,3]],grace:3600000,
    themes:[
      {name:'晴空競速',armed:true,danger:'礁岩、漂流桶、水雷、洋流'},
      {name:'月夜競速',look:'night',landmark:'lighthouse',armed:true,currentEvery:3,danger:'礁岩、漂流桶、水雷、洋流'},
      {name:'碎冰競速',look:'ice',landmark:'iceberg',grip:.42,danger:'漂移浮冰、礁岩、打滑海面'},
      {name:'環礁競速',look:'lagoon',laps:2,island:66,danger:'中央環礁、礁岩、漂流桶、水雷'},
      {name:'風暴競速',look:'storm',armed:true,storm:true,danger:'水雷、洋流、漩渦、移動旗門'},
    ],
  },
  track:{every:2,rows:1500,reach:2600,scale:50},ghosts:{off:'關閉',own:'自己',top:'第一名'},ghostRank:10,ghostTries:3,ghostCache:300000,
  turnView:1.4,landmark:22,beam:36,flakes:46,
  ship:{tier:0,length:SHIP.tiers[0][0],width:SHIP.tiers[0][1],speed:11,turn:2,hp:100,guns:1},
  start:{x:2000,z:0}, view:{height:38,ahead:8}, chevrons:7, chevronSpeed:.9, countdown:3, warning:60, rescue:3, delta:2, sample:100, maxSamples:18000,
  contactDelay:.6, pole:.48, slide:2.5, slideRate:.72, drift:2, driftRate:.8, barrelSpeed:.75, mineSpeed:.4,
  mineReset:6, barrelReset:4, push:4, current:5, pull:3, spin:4, burst:.65,
  rewards:[[500,1],[1000,2],[2000,3]],
  courses:[
    {id:'shallows-1',online:true,danger:'礁岩、漂流桶',name:'翡翠淺海',level:'初級',width:13,scale:1,step:75,
      path:[0,32,62,19,-18,-45,-6,26],times:[76000,65600,59000]},
    {id:'strait-1',online:true,armed:true,danger:'礁岩、漂流桶、水雷、洋流',name:'骷髏海峽',level:'中級',width:11,scale:1.5,step:70,
      path:[0,-42,-12,40,66,22,-26,-60,-8,24,-22,26],times:[111300,96200,86400]},
    {id:'storm-1',online:true,armed:true,storm:true,danger:'礁岩、漂流桶、水雷、洋流、漩渦、移動旗門',name:'風暴外海',level:'高級',width:10,scale:2,step:65,
      path:[0,52,12,-48,-16,44,6,-52,-8,46,80,22,-28,12,74,26],times:[152800,132000,118600]},
    {id:'moonlit-1',name:'月夜燈塔',level:'中級',online:true,width:11,scale:1.5,step:70,
      look:'night',landmark:'lighthouse',armed:true,currentEvery:3,danger:'礁岩、漂流桶、水雷、洋流',
      path:[0,34,65,57,8,48,0,-46,-68,-18,-57],times:[100000,86400,77600]},
    {id:'icefloe-1',name:'碎冰海峽',level:'高級',online:true,width:11,scale:2,step:76,
      look:'ice',landmark:'iceberg',grip:.42,danger:'漂移浮冰、礁岩、打滑海面',
      path:[0,-32,-58,-24,19,51,35,-10,-47,-30,13,48,14],times:[125900,108800,97700]},
    {id:'atoll-1',name:'環礁繞圈賽',level:'高級',online:true,width:11,scale:2,
      look:'lagoon',laps:2,radii:[92,104,90,106,92,100,86,96],island:66,danger:'中央環礁、礁岩、漂流桶、水雷',times:[142600,123200,110600]}
  ]
};

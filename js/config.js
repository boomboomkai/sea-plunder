export const TAU = Math.PI * 2;
export const VIEW = { dpr: 2, fov: 43, near: .1, far: 420, height: 44, portraitHeight: 49, follow: 4.8, fog: [92, 235], sky: 0xa0e8ed, shadow: 1024, shadowSpan: 43, sun: [-29, 48, 23], sunPower: 2.1, ambient: 1.65, shadowBias: -.00028, maxDelta: .04, visibleDistance: 115 };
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
export const PLAYER = { hp:100, hpGrowth:1.18, damage:10, damageGrowth:1.15, speed:9, speedStep:.6, turn:1.6, turnStep:.06, guns:1, gunLevels:[1,4,8,12], cargo:20, cargoStep:6, costGrowth:1.45, baseCosts:[50,60,40,45], maxLevel:15, tierLevels:[5,10,15], cooldown:1.6, respawn:2.5, regenDelay:6, regenRate:.03, cargoLoss:.5, gold:0, gems:0 };
export const SHIP = { thrust:13, coast:1.18, turnLean:.23, pitch:.12, poseEase:6, bounce:.38, separation:.035, collisionPasses:3, recoil:.26, recoilDecay:4, sink:2.4, sinkDepth:5, hitFlash:.12, hitFlashGap:.06, hitTint:0xff9b69, hitTintMax:.22, steerDead:.04, sway:.055, tiers:[[4.1,1.66,1,1],[5,1.95,1,2],[6.14,2.32,2,3],[7.55,2.78,3,4]], hull:0x835034, upper:0xba7846, deck:0xdca76b, trim:0x483235, gold:0xf4bb56, iron:0x292b35, canvas:0xffecd0, red:0xc84c42, black:0x422d3c, sailGrid:[9,7], flagGrid:[9,5], sailBend:.24, sailMotion:.075, flagMotion:.14 };
export const COMBAT = { range:26, halfAngle:35*Math.PI/180, gunDelay:.08, arcSegments:34, fanHeight:.13, fanOpacity:.15, activeOpacity:.32, neutral:0xe5fff7, active:0xff6457, flightSpeed:30, minFlight:.24, minApex:1, apexRatio:.15, overshoot:1.2, ballRadius:.15, hitHeight:2.15, muzzleHeight:.86, smokeStep:.065, warningTime:.45, warningColor:0xff4848, warningOpacity:.21, warningDim:.55, warningPulses:2, portGlow:.23, glowOpacity:.66, impactSmokeGuns:4, balanceHitChance:.75 };
export const ENEMIES = {
  cripple:.2, respawn:25, patrol:16, waypointRadius:3, distanceBand:2, broadsideSpeed:.40, avoidance:9, avoidanceStrength:2.6, stopTurn:.095, labelRange:49, healthSegments:8, modeTick:.65, spawnTries:160, clearance:9, fireInterval:.16, sloopGunLevel:7,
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
    smoke:{count:8,color:0xc2c7c9,size:.26,life:.38,speed:2.2,rise:.75,spread:.32,grow:.38,opacity:.19},
    trail:{count:1,color:0x9ca8a4,size:.13,life:.28,speed:.2,rise:.42,spread:.05,grow:.35,opacity:.16},
    fire:{count:6,color:0xff792c,size:.39,life:.54,speed:2.6,rise:3,spread:.42,grow:.4,shape:'spark'},
    wood:{count:9,color:0x985333,size:.21,life:.72,speed:5,rise:4,spread:.5,grow:0,shape:'wood',fall:true},
    splash:{count:8,color:0xd7f2ee,size:.20,life:.39,speed:1.6,rise:3.8,spread:.28,grow:.12,opacity:.34,fall:true},
    burn:{count:2,color:0xff8a27,size:.37,life:.55,speed:.65,rise:1.7,spread:.65,grow:.35,shape:'spark'},
    evolution:{count:36,color:0xffd768,size:.42,life:1.2,speed:6.4,rise:4.6,spread:1.1,grow:.55,shape:'spark'},
    glint:{count:1,color:0xffe995,size:.13,life:.45,speed:.05,rise:.35,spread:.1,grow:.08,shape:'spark'},
    bubble:{count:5,color:0xb9fff0,size:.24,life:.62,speed:1.5,rise:2.1,spread:1.15,grow:.42},
    soot:{count:2,color:0x303144,size:.36,life:1.35,speed:.55,rise:2.45,spread:.6,grow:2}
  }, damageLife:.89, damageRise:2.4
};
export const UI = { stick:55, deadzone:.11, upgradeHintTime:25, fullPriceLimit:10000, coinBounce:.32, coinScale:1.16, formatDigits:1, moneyUnits:[[1e9,'B'],[1e6,'M'],[1e3,'K']], fpsEase:2.5 };

export const PORT = {
  unload:[-1,8], yard:[-23,6], warehouse:[-15,2.9,-7], radius:5.5,
  speed:1.4, repair:.2, unloadStep:.07, flight:.63, arc:8,
  pickup:2.05, crateRespawn:40, chestRespawn:90, barrelValue:6,
  chestValue:15, chestUnits:3, chestGems:1, caution:.7, fullRepeat:3,
  crateLife:180, crateScatter:3.7, sparkleStep:.7, evolution:1.6,
  tutorialSail:1.3
};
export const BOARD = {
  time:1.5, slowTime:.35, slowScale:.4, zoomTime:.42, zoom:.12, drain:2, timeout:30, salvage:.4, margin:4.25,
  segments:48, ribbon:.31, height:.2, ropes:3, ropeSegments:16, sag:.8,
  pirates:5, jump:.92, apex:2.5, coinCount:18, coinFlight:.78,
  coinArc:5.5, sinkBeat:.19
};
export const GATES = {
  angles:[[0,Math.PI*2/3,Math.PI*4/3],[0,Math.PI*2/3,Math.PI*4/3]],
  approach:15, gap:7, buoySpacing:19, bounce:2.6, braking:3, opening:1.5, messageRepeat:2.4,
  boss:{x:405,z:85,level:15,hpScale:1.15,scale:1.26,sailColor:0x231b26,sailAccent:0xd1a452,trim:0xe8ac42}
};
export const NAV = { hostiles:3, range:160, tick:.12, offset:19, labelHeight:1.2 };
export const QUALITY = { width:700, fps:40, duration:3, shadow:512, segments:80, dpr:1.25 };
export const TUTORIAL = { sail:0, combat:1, board:2, unload:3, upgrade:4, done:5 };
export const SAVE = { key:'seaPlunder.v1', version:1, interval:5 };
export const FLOW = { hudStep:.08, coinEase:7, toast:2.8, orbit:.21, orbitRadius:40, hurt:.36, debugScale:20, introHint:8, rewardFlight:.62, steps:20, zoom:.19, thudMin:1.6, thudMax:8 };
export const QUESTS = [
  ['撈起 3 個漂流木桶','barrel',3,36,0],
  ['登船掠奪 2 艘商船','merchant',2,72,0],
  ['回港卸貨，累計 60 金幣','unload',60,90,0],
  ['將火砲升到 2 級','cannon',2,100,0],
  ['再登船掠奪 5 艘商船','merchant',5,165,2],
  ['船艦總等級達 5','total',5,220,2],
  ['解鎖骷髏海峽','gate',1,220,2],
  ['登船掠奪 3 艘海盜船','sloop',3,420,3],
  ['開啟 2 個寶箱','chest',2,240,2],
  ['單次卸貨賺取 400 金幣','batch',400,500,3],
  ['解鎖王冠深海','gate',2,450,2],
  ['登船掠奪 1 艘皇家戰艦','galleon',1,850,4],
  ['船艦總等級達 15','total',15,1000,5],
  ['擊敗「黑潮女王號」','boss',1,2600,12]
];
export const ENDLESS = [
  ['登船掠奪 3 艘海盜船','sloop',3,450,2],
  ['開啟 2 個寶箱','chest',2,240,3],
  ['回港卸貨，累計 800 金幣','unload',800,550,3],
  ['登船掠奪 2 艘皇家戰艦','galleon',2,1600,7]
];
export const AUDIO = {
  master:.75, sfx:.78, music:.32, voices:24, headroom:.72,
  noiseSeconds:2, oceanFrequency:410, oceanGain:.12, swell:.13,
  pitchJitter:.065, floor:.001, beat:.185, lookahead:.19, interval:65,
  melody:[62,66,69,69,71,69,66,64,62,57,62,64,66,69,74,73,71,69,66,64,62,64,62,57],
  bass:[38,43,45,38], lowpass:1650, distance:45,
  sampleMax:4, sampleGap:.045, sampleGain:{default:.8,cannon:.7,coin:.6,click:.5,cheer:.7},
  sounds:{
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
    evolution:[[262,.6,.12,'sawtooth'],[330,.55,.09,'sawtooth',1,.11],[392,.65,.1,'sawtooth',1,.22],[523,.65,.105,'triangle',1,.38]],
    quest:[[523,.18,.1,'triangle'],[659,.2,.09,'triangle',1,.08],[784,.24,.09,'triangle',1,.16],[1047,.37,.08,'triangle',1,.27]],
    full:[[118,.23,.14,'square',.8]], click:[[460,.07,.1,'triangle',.72]]
  }
};

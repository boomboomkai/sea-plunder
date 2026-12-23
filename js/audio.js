import { AUDIO as A } from './config.js';

const AMBIENCE=['sea','harbor','storm'];

export function createAudio(settings,{studioSplash=false}={}) {
  let ctx,master,sfx,music,noise,voices=0,beat=0,next=0,timer,hidden=document.hidden;
  const samples={},playing={},lastAt={};
  const limit=Math.round(A.voices*.75);
  const studioClips=studioSplash?{fuse:fetchSample('fuse'),boom:fetchSample('boom')}:{};
  const studioSamples={};
  let resumed,ambience,surfFallback,wantedBed='sea';
  // Decoded audio is big (about 20 MB a minute), so only the bed and track in use stay in memory.
  // beds[name]: undefined = not loaded, {source,level} = playing, false = file unavailable.
  const beds={},loadingBeds=new Set();
  function applyAmbience(){
    if(!ctx) return;
    const at=ctx.currentTime,fade=A.ambienceFade/3;
    if(beds[wantedBed]===undefined) loadAmbience(wantedBed);
    for(const [key,bed] of Object.entries(beds)){
      if(!bed) continue;
      bed.level.gain.setTargetAtTime(key===wantedBed?A.ambienceLevel:0,at,fade);
      clearTimeout(bed.unload);
      if(key!==wantedBed&&beds[wantedBed]!==undefined) bed.unload=setTimeout(()=>{
        try{bed.source.stop();}catch{}
        bed.source.disconnect();
        bed.level.disconnect();
        delete beds[key];
      },A.ambienceFade*1000+400);
    }
    surfFallback.gain.setTargetAtTime(beds[wantedBed]===false?1:0,at,fade);
  }
  function setAmbience(name){
    if(!AMBIENCE.includes(name)||name===wantedBed) return;
    wantedBed=name;
    applyAmbience();
  }
  async function loadAmbience(name){
    if(loadingBeds.has(name)) return;
    loadingBeds.add(name);
    try {
      const response=await fetch('assets/ambience/amb_'+name+'.mp3');
      if(!response.ok) throw new Error('Ambience file unavailable');
      const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
      if(name===wantedBed){
        const source=ctx.createBufferSource(),level=ctx.createGain();
        source.buffer=buffer;
        source.loop=true;
        level.gain.value=0;
        source.connect(level).connect(ambience);
        source.start();
        beds[name]={source,level};
      }
    } catch {
      beds[name]=false;
    }
    loadingBeds.delete(name);
    applyAmbience();
  }
  // Background music: looping recorded tracks in assets/music/bgm_<name>.mp3, crossfaded.
  // A track whose file is missing falls back to the next name in its list, then to the synth shanty.
  const TRACKS={title:['title','sail'],sail:['sail'],boss:['boss'],event:['event','boss']};
  const missing=new Set();
  let want=null,current=null,loading=null; // current={key,source,gain}
  const wantedTrack=()=>(TRACKS[want]??[]).find(key=>!missing.has(key));
  function fadeOut({source,gain}){
    gain.gain.setTargetAtTime(0,ctx.currentTime,A.musicFade/3);
    setTimeout(()=>{try{source.stop();}catch{} source.disconnect();gain.disconnect();},A.musicFade*1000+400);
  }
  function startTrack(key,buffer){
    const at=ctx.currentTime;
    if(current) fadeOut(current);
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;source.loop=true;
    gain.gain.value=0;
    gain.gain.setTargetAtTime(A.musicLevel,at,A.musicFade/3);
    source.connect(gain).connect(music);
    source.start(at);
    current={key,source,gain};
  }
  function applyTrack(){
    if(!ctx||!want||studioSplash||!settings.musicOn) return;
    const key=wantedTrack();
    if(!key){
      if(current) fadeOut(current);
      current=loading=null;
      return;
    }
    if(current?.key===key){loading=null;return;}
    if(loading===key) return;
    loading=key; // The old track keeps playing until the new one is ready.
    fetch(`assets/music/bgm_${key}.mp3`).then(r=>r.ok&&loading===key?r.arrayBuffer():null)
      .then(data=>data&&loading===key?ctx.decodeAudioData(data):null).catch(()=>null).then(buffer=>{
        if(loading!==key) return;
        loading=null;
        if(buffer) startTrack(key,buffer);
        else {missing.add(key);applyTrack();}
      });
  }
  // One-shot victory fanfare on the music bus; the looping track ducks under it, then returns.
  let victoryBytes;
  const loadVictory=()=>fetch('assets/music/jingle_victory.mp3').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null);
  async function jingle(){
    if(!ctx||hidden||ctx.state!=='running') return;
    const bytes=await (victoryBytes??=loadVictory());
    const buffer=bytes&&await ctx.decodeAudioData(bytes.slice(0)).catch(()=>null);
    if(!buffer||hidden||ctx.state!=='running') return;
    const at=ctx.currentTime,source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;
    gain.gain.value=A.musicLevel*1.3;
    source.connect(gain).connect(music);
    source.start(at);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    if(current){
      current.gain.gain.setTargetAtTime(A.musicLevel*.12,at,.15);
      current.gain.gain.setTargetAtTime(A.musicLevel,at+buffer.duration-1,.8);
    }
  }
  function setMusic(name){
    if(want===name) return;
    want=name;
    missing.clear(); // Give a track that failed on a bad connection another try.
    applyTrack();
  }

  function sync(){
    if(!ctx) return;
    const at=ctx.currentTime;
    master.gain.setTargetAtTime(settings.muted?0:settings.master**2*A.headroom,at,.035);
    sfx.gain.setTargetAtTime(settings.sfxOn?settings.sfx**2:0,at,.035);
    music.gain.setTargetAtTime(settings.musicOn?settings.music**2:0,at,.035);
    applyTrack();
  }

  function voice(frequency,duration,level,type,slide,at,bus){
    if(voices>=A.voices||(bus===sfx&&voices>=limit)) return;
    const burst=type==='noise';
    const source=burst?ctx.createBufferSource():ctx.createOscillator();
    const gain=ctx.createGain();
    const filter=ctx.createBiquadFilter();
    filter.type=burst?'bandpass':'lowpass';
    filter.frequency.setValueAtTime(burst?frequency:A.lowpass,at);
    if(burst){
      source.buffer=noise;
      filter.frequency.exponentialRampToValueAtTime(frequency*slide,at+duration);
    } else {
      source.type=type;
      source.frequency.setValueAtTime(frequency,at);
      source.frequency.exponentialRampToValueAtTime(frequency*slide,at+duration);
    }
    gain.gain.setValueAtTime(A.floor,at);
    gain.gain.linearRampToValueAtTime(Math.max(A.floor,level),at+duration*.11);
    gain.gain.exponentialRampToValueAtTime(A.floor,at+duration);
    source.connect(filter).connect(gain).connect(bus);
    voices++;
    source.onended=()=>{
      voices--;
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    source.start(at,burst?Math.random()*A.noiseSeconds*.5:0);
    source.stop(at+duration);
  }

  const pitch=midi=>440*2**((midi-69)/12);
  function shanty(){
    if(studioSplash||hidden||ctx.state!=='running'||current||loading) return;
    if(next<ctx.currentTime) next=ctx.currentTime+.02;
    while(next<ctx.currentTime+A.lookahead){
      if(settings.musicOn&&!settings.muted){
        const note=pitch(A.melody[beat]);
        const strong=beat%3===0;
        voice(note,A.beat*(strong?1.33:.86),strong?.17:.10,'triangle',1,next,music);
        voice(note,A.beat*.77,.052,'square',1,next,music);
        if(strong) voice(pitch(A.bass[Math.floor(beat/6)]),A.beat*2,.16,'triangle',1,next,music);
      }
      beat=(beat+1)%A.melody.length;
      next+=A.beat;
    }
  }

  function setHidden(value){
    hidden=value;
    if(!ctx) return;
    if(hidden) ctx.suspend().catch(()=>{});
    else ctx.resume().catch(()=>{});
  }

  function unlock(){
    if(hidden) return;
    if(ctx){ctx.resume().catch(()=>{});return;}
    const Audio=window.AudioContext??window.webkitAudioContext;
    if(!Audio) return;
    try {ctx=new Audio();} catch {return;}
    master=ctx.createGain();
    sfx=ctx.createGain();
    music=ctx.createGain();
    const compressor=ctx.createDynamicsCompressor();
    compressor.threshold.value=-16;
    compressor.ratio.value=7;
    master.connect(compressor).connect(ctx.destination);
    sfx.connect(master);
    music.connect(master);
    noise=ctx.createBuffer(1,ctx.sampleRate*A.noiseSeconds,ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
    const ocean=ctx.createBufferSource(),low=ctx.createBiquadFilter(),surf=ctx.createGain();
    ambience=ctx.createGain();
    ambience.gain.value=studioSplash?0:1;
    surfFallback=ctx.createGain();
    surfFallback.gain.value=0;
    ocean.buffer=noise;
    ocean.loop=true;
    low.type='lowpass';
    low.frequency.value=A.oceanFrequency;
    surf.gain.value=A.oceanGain;
    const lfo=ctx.createOscillator(),depth=ctx.createGain();
    lfo.frequency.value=A.swell;
    depth.gain.value=A.oceanGain*.48;
    lfo.connect(depth).connect(surf.gain);
    ocean.connect(low).connect(surf).connect(surfFallback).connect(ambience).connect(sfx);
    ocean.start();
    lfo.start();
    applyAmbience();
    for(const name of Object.keys(A.sounds)) if(name!=='lightning'&&name!=='enrage') loadSample(name);
    for(const name of A.optionalSamples) loadSample(name);
    victoryBytes=loadVictory();
    for(const [name,bytes] of Object.entries(studioClips)) studioSamples[name]=loadSample(name,bytes);
    sync();
    resumed=ctx.resume().catch(()=>{});
    timer=setInterval(shanty,A.interval);
    window.addEventListener('pagehide',event=>{if(!event.persisted) clearInterval(timer);});
  }

  // Recorded clips in assets/sfx/<name>.mp3; any that fail to load keep the synth version.
  function fetchSample(name){
    return fetch(`assets/sfx/${name}.mp3`).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null);
  }

  function loadSample(name,bytes=fetchSample(name)){
    return bytes.then(data=>data&&ctx.decodeAudioData(data))
      .then(buffer=>{if(buffer) samples[name]=buffer;}).catch(()=>{});
  }

  function sample(name,level,variation){
    const at=ctx.currentTime;
    if((playing[name]??0)>=A.sampleMax||at-(lastAt[name]??-1)<A.sampleGap) return;
    if(voices>=limit) return;
    lastAt[name]=at;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=samples[name];
    source.playbackRate.value=variation;
    gain.gain.value=level*(A.sampleGain[name]??A.sampleGain.default);
    source.connect(gain).connect(sfx);
    voices++;playing[name]=(playing[name]??0)+1;
    source.onended=()=>{voices--;playing[name]--;source.disconnect();gain.disconnect();};
    source.start(at);
    return source;
  }

  function playStudio(name,level=1){
    let cancelled=false,source;
    Promise.all([resumed,studioSamples[name]]).then(()=>{
      if(!cancelled&&samples[name]&&ctx.state==='running'&&!hidden&&settings.sfxOn&&!settings.muted){
        source=sample(name,level,1);
      }
    });
    return ()=>{
      if(cancelled) return;
      cancelled=true;
      source?.stop();
    };
  }

  function finishStudio(){
    studioSplash=false;
    applyTrack();
    ambience?.gain.setTargetAtTime(1,ctx.currentTime,.035);
  }

  function play(name,distance=0,impact=1){
    if(hidden||!ctx||ctx.state!=='running'||!settings.sfxOn||settings.muted) return;
    const level=impact/(1+(distance/A.distance)**2);
    const variation=1+(Math.random()*2-1)*A.pitchJitter;
    if(samples[name]) return sample(name,level,variation);
    for(const [hz,duration,volume,type,slide=1,offset=0] of A.sounds[name]??[]){
      voice(hz*variation,duration,volume*level,type,slide,ctx.currentTime+offset,sfx);
    }
  }
  return {unlock,sync,play,playStudio,finishStudio,setHidden,setMusic,setAmbience,jingle};
}


import { AUDIO as A } from './config.js';

export function createAudio(settings,{studioSplash=false}={}) {
  let ctx,master,sfx,music,noise,voices=0,beat=0,next=0,timer,hidden=document.hidden;
  const samples={},playing={},lastAt={};
  const limit=Math.round(A.voices*.75);
  const studioClips=studioSplash?{fuse:fetchSample('fuse'),boom:fetchSample('boom')}:{};
  const studioSamples={};
  let resumed,ambience,surfFallback,wantedBed='sea';
  const beds={sea:null,harbor:null,storm:null};
  function applyAmbience(){
    if(!ctx) return;
    const at=ctx.currentTime,fade=A.ambienceFade/3;
    for(const [key,bed] of Object.entries(beds)){
      bed?.gain?.setTargetAtTime(key===wantedBed?A.ambienceLevel:0,at,fade);
    }
    surfFallback.gain.setTargetAtTime(beds[wantedBed]===false?1:0,at,fade);
  }
  function setAmbience(name){
    if(!Object.hasOwn(beds,name)||name===wantedBed) return;
    wantedBed=name;
    applyAmbience();
  }
  async function loadAmbience(name){
    try {
      const response=await fetch('assets/ambience/amb_'+name+'.mp3');
      if(!response.ok) throw new Error('Ambience file unavailable');
      const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
      const source=ctx.createBufferSource(),level=ctx.createGain();
      source.buffer=buffer;
      source.loop=true;
      level.gain.value=0;
      source.connect(level).connect(ambience);
      source.start();
      beds[name]=level;
    } catch {
      beds[name]=false;
    }
    applyAmbience();
  }
  // Background music: looping recorded tracks in assets/music/bgm_<name>.mp3, crossfaded.
  // A track whose file is missing falls back to the next name in its list, then to the synth shanty.
  const TRACKS={title:['title','sail'],sail:['sail'],boss:['boss'],event:['event','boss']};
  const tracks={};
  let want=null,current=null; // current={key,source,gain}
  function trackBuffer(name){
    for(const key of TRACKS[name]??[]) if(tracks[key]) return [key,tracks[key]];
    return [];
  }
  function applyTrack(){
    if(!ctx||!want||studioSplash) return;
    const [key,buffer]=trackBuffer(want);
    if(current?.key===key) return;
    const at=ctx.currentTime;
    if(current){
      const old=current;
      old.gain.gain.setTargetAtTime(0,at,A.musicFade/3);
      setTimeout(()=>{try{old.source.stop();}catch{} old.source.disconnect();old.gain.disconnect();},A.musicFade*1000+400);
      current=null;
    }
    if(!buffer) return;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;source.loop=true;
    gain.gain.value=0;
    gain.gain.setTargetAtTime(A.musicLevel,at,A.musicFade/3);
    source.connect(gain).connect(music);
    source.start(at);
    current={key,source,gain};
  }
  // One-shot victory fanfare on the music bus; the looping track ducks under it, then returns.
  function jingle(){
    const buffer=tracks.victory;
    if(!ctx||!buffer||hidden||ctx.state!=='running') return;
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
    applyTrack();
  }

  function sync(){
    if(!ctx) return;
    const at=ctx.currentTime;
    master.gain.setTargetAtTime(settings.muted?0:settings.master**2*A.headroom,at,.035);
    sfx.gain.setTargetAtTime(settings.sfxOn?settings.sfx**2:0,at,.035);
    music.gain.setTargetAtTime(settings.musicOn?settings.music**2:0,at,.035);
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
    if(studioSplash||hidden||ctx.state!=='running'||current) return;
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
    for(const name of Object.keys(beds)) loadAmbience(name);
    for(const name of Object.keys(A.sounds)) if(name!=='lightning'&&name!=='enrage') loadSample(name);
    for(const name of A.optionalSamples) loadSample(name);
    for(const key of ['title','sail','boss','event','victory']){
      fetch(`assets/music/${key==='victory'?'jingle_victory':'bgm_'+key}.mp3`).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
        .then(data=>data&&ctx.decodeAudioData(data)).then(buffer=>{if(buffer){tracks[key]=buffer;if(key!=='victory') applyTrack();}}).catch(()=>{});
    }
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


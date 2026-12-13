import { AUDIO as A } from './config.js';

export function createAudio(settings) {
  let ctx,master,sfx,music,noise,voices=0,beat=0,next=0,timer,hidden=document.hidden;
  const samples={},playing={},lastAt={};
  const limit=Math.round(A.voices*.75);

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
    if(hidden||ctx.state!=='running') return;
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
    ocean.buffer=noise;
    ocean.loop=true;
    low.type='lowpass';
    low.frequency.value=A.oceanFrequency;
    surf.gain.value=A.oceanGain;
    const lfo=ctx.createOscillator(),depth=ctx.createGain();
    lfo.frequency.value=A.swell;
    depth.gain.value=A.oceanGain*.48;
    lfo.connect(depth).connect(surf.gain);
    ocean.connect(low).connect(surf).connect(sfx);
    ocean.start();
    lfo.start();
    for(const name of Object.keys(A.sounds)) loadSample(name);
    sync();
    ctx.resume().catch(()=>{});
    timer=setInterval(shanty,A.interval);
    window.addEventListener('pagehide',event=>{if(!event.persisted) clearInterval(timer);});
  }

  // Recorded clips in assets/sfx/<name>.mp3; any that fail to load keep the synth version.
  function loadSample(name){
    fetch(`assets/sfx/${name}.mp3`).then(r=>r.ok?r.arrayBuffer():Promise.reject())
      .then(data=>ctx.decodeAudioData(data)).then(buffer=>{samples[name]=buffer;}).catch(()=>{});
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
  return {unlock,sync,play,setHidden};
}


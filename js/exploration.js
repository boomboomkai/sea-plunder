import { WORLD } from './config.js';

export const GRID_SIZE=64;
const bytes=GRID_SIZE**2/8;
const cell=2*WORLD.edge/GRID_SIZE;
const radius=45;
const cellCenter=index=>(index+.5)*cell-WORLD.edge;
const seaCells=Uint8Array.from({length:GRID_SIZE**2},(_,i)=>
  Number(Math.hypot(cellCenter(i%GRID_SIZE),cellCenter(Math.floor(i/GRID_SIZE)))<=WORLD.edge));
const seaTotal=seaCells.reduce((sum,value)=>sum+value,0);
const indexOf=value=>Math.floor((value+WORLD.edge)/cell);
const has=(mask,index)=>Boolean(mask[index>>3]&(1<<(index&7)));

export function decodeExploration(encoded){
  if(typeof encoded==='string'&&encoded.length===4*Math.ceil(bytes/3)){
    try{
      const decoded=atob(encoded);
      if(decoded.length===bytes) return Uint8Array.from(decoded,c=>c.charCodeAt(0));
    }catch{ /* Invalid or missing data starts at the harbor. */ }
  }
  const mask=new Uint8Array(bytes);
  reveal(mask,...WORLD.start);
  return mask;
}

export const encodeExploration=mask=>btoa(String.fromCharCode(...mask));

export function reveal(mask,x,z){
  let added=0;
  for(let row=Math.max(0,indexOf(z-radius));row<=Math.min(GRID_SIZE-1,indexOf(z+radius));row++){
    const dz=cellCenter(row)-z;
    for(let col=Math.max(0,indexOf(x-radius));col<=Math.min(GRID_SIZE-1,indexOf(x+radius));col++){
      const dx=cellCenter(col)-x,index=row*GRID_SIZE+col;
      if(!seaCells[index]||dx*dx+dz*dz>radius**2||has(mask,index)) continue;
      mask[index>>3]|=1<<(index&7);
      added++;
    }
  }
  return added;
}

export function createExploration(data){
  const mask=decodeExploration(data.exploration);
  const fog=document.createElement('canvas');
  fog.width=fog.height=GRID_SIZE;
  const ctx=fog.getContext('2d'),image=ctx.createImageData(GRID_SIZE,GRID_SIZE);
  let dirty=true,count=0,next=0,revision=0;
  for(let i=0;i<GRID_SIZE**2;i++) if(seaCells[i]&&has(mask,i)) count++;
  return {
    get percent(){return Math.floor(100*count/seaTotal);},
    get revision(){return revision;},
    get fog(){
      if(dirty){
        for(let i=0;i<GRID_SIZE**2;i++){
          image.data.set([101,97,89,seaCells[i]&&has(mask,i)?0:255],i*4);
        }
        ctx.putImageData(image,0,0);
        dirty=false;
      }
      return fog;
    },
    update(x,z,time){
      if(time<next) return;
      next=time+.25;
      const added=reveal(mask,x,z);
      if(!added) return;
      count+=added;
      revision++;
      dirty=true;
      data.exploration=encodeExploration(mask);
    }
  };
}

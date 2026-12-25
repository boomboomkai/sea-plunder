import { RACE as R, TAU } from './config.js';

// A sailed route as short text: x and z take three letters each, the heading two, five rows a second.
const LETTERS='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const {every,rows,reach,scale}=R.track;
const turn=4096;
function write(value,size){
  let text='';
  for(let i=0;i<size;i++){text=LETTERS[value&63]+text;value>>=6;}
  return text;
}
export function encodeTrack(frames){
  const kept=frames.filter((row,i)=>i%every===0);
  if(!kept.length||kept.length>rows) return '';
  let text='';
  for(const [x,z,heading] of kept){
    const a=Math.round((x-R.start.x+reach)*scale),b=Math.round((z-R.start.z+reach)*scale);
    if(!(a>=0&&b>=0&&a<=2*reach*scale&&b<=2*reach*scale)) return '';
    const angle=((heading%TAU)+TAU)%TAU;
    text+=write(a,3)+write(b,3)+write(Math.round(angle/TAU*turn)%turn,2);
  }
  return text;
}
// Null for anything that is not a complete route of this length. The heading is unwrapped so it can be interpolated.
export function decodeTrack(text,ms){
  if(typeof text!=='string'||!text||text.length%8||!/^[\w-]+$/.test(text)) return null;
  const count=text.length/8,step=every*R.sample;
  if(count>rows||Math.abs(count-1-ms/step)>1) return null;
  const read=(at,size)=>{
    let value=0;
    for(let i=0;i<size;i++) value=value*64+LETTERS.indexOf(text[at+i]);
    return value;
  };
  const frames=[];
  let last=0;
  for(let i=0;i<text.length;i+=8){
    const x=read(i,3)/scale-reach,z=read(i+3,3)/scale-reach;
    if(x>reach||z>reach) return null;
    let heading=read(i+6,2)/turn*TAU;
    if(frames.length) heading+=Math.round((last-heading)/TAU)*TAU;
    last=heading;
    frames.push([x+R.start.x,z+R.start.z,heading]);
  }
  return frames;
}

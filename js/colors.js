import { COLOR_ASSIST, ASSIST_EFFECTS as E } from './config.js';

// 使用模組的即時繫結，讓既有材質和物件池在下次繪製時直接切換。
export { COLOR_ASSIST as palette };
export let assisted=false;
export const cssColors=Object.freeze(Object.fromEntries(Object.entries(COLOR_ASSIST)
  .map(([key,value])=>[key,'#'+value.toString(16).padStart(6,'0')])));

export function applyColors(enabled){
  assisted=enabled===true;
  const root=globalThis.document?.documentElement;
  if(!root) return;
  if(assisted) for(const key in cssColors) root.style.setProperty('--assist-'+key,cssColors[key]);
  root.toggleAttribute('data-color-assist',assisted);
}

export function pulse(t,min=E.warningMin,max=E.warningMax){
  return min+(max-min)*(.5+.5*Math.sin(t*E.pulseRate));
}

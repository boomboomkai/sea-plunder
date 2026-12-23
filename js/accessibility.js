import { HUD_TEXT_LIMIT, TEXT_SCALES } from './config.js';
import { applyColors } from './colors.js';

export function bindAccessibility(settings,change){
  const root=document.documentElement;
  const size=document.getElementById('text-scale');
  const color=document.getElementById('color-mode');
  root.style.setProperty('--hud-text-limit',HUD_TEXT_LIMIT.regular);
  root.style.setProperty('--compact-text-limit',HUD_TEXT_LIMIT.compact);
  function scale(value){
    root.style.setProperty('--text-scale',value);
    root.toggleAttribute('data-large-text',value>TEXT_SCALES[0]);
  }
  size.selectedIndex=TEXT_SCALES.indexOf(settings.textScale);
  color.selectedIndex=Number(settings.colorBlind);
  scale(settings.textScale);
  applyColors(settings.colorBlind);
  size.addEventListener('change',()=>{
    const value=TEXT_SCALES[size.selectedIndex];
    if(value===undefined) return;
    scale(value);
    change('textScale',value);
  });
  color.addEventListener('change',()=>{
    const enabled=color.selectedIndex===1;
    applyColors(enabled);
    change('colorBlind',enabled);
  });
}

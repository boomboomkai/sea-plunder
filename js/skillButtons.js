import { SKILLS } from './config.js';
import { skillIds, skillUnlocked, skillCooldown } from './skills.js';

const keys={KeyQ:'turn',KeyE:'volley',KeyC:'smoke'};

// `usable` covers what the skill itself cannot see: menus, harbour and autopilot.
export function createSkillButtons(root,data,skills,{use,usable,visible}){
  const items=skillIds.map(id=>({id,node:root.querySelector(`[data-skill="${id}"]`),shown:'',left:'',on:null,off:null,hidden:null}));
  let next=0;
  for(const {id,node} of items){
    // Mobile browsers do not send click during multi-touch, so act on pointerdown.
    node.addEventListener('pointerdown',event=>{
      event.preventDefault();
      if(event.pointerType==='mouse'&&event.button!==0) return;
      use(id);
    });
    node.addEventListener('click',event=>{if(event.detail===0) use(id);});
  }
  window.addEventListener('keydown',event=>{
    const id=keys[event.code];
    if(!id||event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.target.matches?.('select,input,textarea,[contenteditable]')) return;
    if(use(id)) event.preventDefault();
  });
  return {
    refresh(){next=0;},
    update(t){
      if(t<next&&next-t<=SKILLS.hudStep) return;
      next=t+SKILLS.hudStep;
      const show=visible()&&items.some(({id})=>skillUnlocked(data,id));
      if(root.hidden===show) root.hidden=!show;
      if(!show) return;
      const blocked=!usable();
      for(const item of items){
        const {id,node}=item,hidden=!skillUnlocked(data,id);
        if(item.hidden!==hidden) node.hidden=item.hidden=hidden;
        if(hidden) continue;
        const left=skills.left(id,t),text=left>0?String(Math.ceil(left)):'';
        const turn=Math.round(360*left/skillCooldown(data,id))+'deg';
        if(item.left!==turn){item.left=turn;node.style.setProperty('--cooldown',turn);}
        if(item.shown!==text){item.shown=text;node.querySelector('em').textContent=text;}
        const on=skills.active(id,t),off=blocked||left>0;
        if(item.on!==on){item.on=on;node.toggleAttribute('data-active',on);}
        if(item.off!==off){item.off=off;node.setAttribute('aria-disabled',String(off));}
        if(item.blocked!==blocked){item.blocked=blocked;node.toggleAttribute('data-blocked',blocked);}
      }
    }
  };
}

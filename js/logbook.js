import { CREW, CODEX, SKILLS } from './config.js';
import { crewIds, crewBonus, crewCost } from './crew.js';
import { codexCount, codexFound, codexIds, codexReady } from './codex.js';
import { portrait } from './crewPortraits.js';

const get=id=>document.getElementById(id);
const number=new Intl.NumberFormat('zh-TW');
const percent=value=>'+'+Number((value*100).toFixed(1))+'%';
const picture=({id},found)=>`<img src="./assets/codex/${id}.webp" alt="" class="${found?'':'codex-shadow'}">`;

// Crew roster and collection book, both shown inside the shared menu dialog.
export function createLogbook(data,actions){
  const crew=get('crew-content'),codex=get('codex-content');
  let selected=null;
  function drawCrew(){
    crew.innerHTML=`<p class="crew-gold">金幣 <b>${number.format(data.gold)}</b>　寶石 <b>${number.format(data.gems)}</b></p>`+crewIds.map(id=>{
      const member=CREW.members[id],level=data.crew[id],cost=crewCost(level);
      const text=at=>member.heal?`每秒 ${percent(crewBonus(data,id,at))}`:percent(crewBonus(data,id,at));
      const poor=cost&&(data.gold<cost.gold||data.gems<cost.gems);
      const skill=member.skill?`<small>${SKILLS.list[member.skill].name}冷卻 −${level}%${cost?` <u>→ −${level+1}%</u>`:''}</small>`:'';
      return `<article class="crew-card${level?'':' crew-away'}"><span class="crew-face">${portrait(id)}</span>
        <div><strong>${member.role} ${member.name}　<em>${level?`Lv.${level}`:'未招募'}</em></strong>
        <small>${member.effect} ${level?text(level):''}${cost?` <u>${level?'→ ':''}${text(level+1)}</u>`:''}</small>${skill}</div>
        <button class="primary-button" type="button" data-crew="${id}" ${!cost||poor?'disabled':''} aria-label="${cost?(level?'升級':'招募')+member.role+'，'+cost.gold+' 金幣'+(cost.gems?'、'+cost.gems+' 寶石':''):member.role+'已滿級'}">
        ${cost?`<span>${level?'升級':'招募'}</span><span>${number.format(cost.gold)}${cost.gems?`＋${cost.gems} 寶石`:''}</span>`:'已滿級'}</button></article>`;
    }).join('');
  }
  function drawCodex(){
    const found=codexFound(data),item=CODEX.entries.find(({id})=>id===selected);
    if(item){
      const count=codexCount(data,item),ready=codexReady(data,item.id);
      codex.innerHTML=`<article class="codex-page"><span class="codex-art">${picture(item,true)}</span><div><h3>${item.name}</h3>
        <small>${item.source==='stat'?`累計擊敗 ${number.format(count)} 次`:'已擊敗'}</small><p>${item.story}</p>
        ${ready?`<button class="primary-button" type="button" data-claim="${item.id}">領取 ${CODEX.gems} 寶石</button>`:''}</div></article>
        <button type="button" data-list>返回圖鑑</button>`;
      return;
    }
    codex.innerHTML=`<div class="codex-top"><span><b>已收集 ${found} / ${codexIds.length}</b>　集滿可得 ${CODEX.complete} 寶石</span>
      ${data.codex.complete?'<small>已領取集滿獎勵</small>':codexReady(data,'complete')?'<button class="primary-button" type="button" data-claim="complete">領取集滿獎勵</button>':''}</div>
      <div class="codex-grid">${CODEX.entries.map(entry=>{
        const count=codexCount(data,entry),ready=codexReady(data,entry.id);
        return `<button type="button" class="codex-card" data-entry="${entry.id}" ${count?'':'disabled'}><span class="codex-art">${picture(entry,count)}</span>
          <strong>${count?entry.name:'？？？'}</strong><small>${ready?`領取 ${CODEX.gems} 寶石`:count?'已收錄':'尚未擊敗'}</small>${ready?'<i class="notification-dot"></i>':''}</button>`;
      }).join('')}</div>`;
  }
  crew.addEventListener('click',event=>{
    const id=event.target.closest('button[data-crew]')?.dataset.crew;
    if(!id||!actions.train(id)) return;
    drawCrew();
    const button=crew.querySelector(`[data-crew="${id}"]`);
    if(!button.disabled) button.focus({preventScroll:true});
  });
  codex.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    if(button.dataset.claim) actions.claim(button.dataset.claim);
    else if(button.dataset.entry) selected=button.dataset.entry;
    else selected=null;
    drawCodex();
    codex.scrollTop=0;
  });
  return {
    crew(){drawCrew();crew.scrollTop=0;},
    codex(){selected=null;drawCodex();codex.scrollTop=0;},
    // Escape or the close button leaves an open page before leaving the book.
    back(){if(!selected) return false;selected=null;drawCodex();return true;}
  };
}

import { SKILLS, TUTORIAL } from './config.js';
import { crewCooldown } from './crew.js';

export const skillIds=Object.keys(SKILLS.list);
export const skillUnlocked=(data,id)=>data.tutorial>=TUTORIAL.done&&data.quest.index>=SKILLS.list[id].quest;
export const skillCooldown=(data,id)=>SKILLS.list[id].cooldown*crewCooldown(data,id);

// While the smoke lasts, bosses and sea monsters deal reduced damage to the player.
export const smokeFactor=(player,t)=>player.effects&&t<player.effects.smoke?SKILLS.list.smoke.damage:1;

// Every time value is game time, so pausing freezes effects and cooldowns together.
export function createSkills(data,player,hooks={}){
  const effects=player.effects={turn:-Infinity,volley:-Infinity,smoke:-Infinity};
  const ready=Object.fromEntries(skillIds.map(id=>[id,-Infinity]));
  const known=new Set(skillIds.filter(id=>skillUnlocked(data,id)));
  return {
    effects,
    left:(id,t)=>Math.max(0,ready[id]-t),
    active:(id,t)=>t<effects[id],
    use(id,t){
      if(!Object.hasOwn(SKILLS.list,id)||!skillUnlocked(data,id)||t<ready[id]||player.deadAt!==null||player.critical) return false;
      effects[id]=t+SKILLS.list[id].duration;
      ready[id]=t+skillCooldown(data,id);
      if(id==='volley') for(const side of player.broadsides) side.ready=Math.min(side.ready,t);
      hooks.used?.(id,t);
      return true;
    },
    // One broadside takes the bonus; the rest of the window is then spent.
    spendVolley(t){
      if(t>=effects.volley) return 1;
      effects.volley=-Infinity;
      return SKILLS.list.volley.damage;
    },
    step(t){
      const {turn,speed,thrust}=SKILLS.list.turn,on=t<effects.turn;
      player.turnFactor=on?turn:1;
      player.boostFactor=on?speed:1;
      player.thrustFactor=on?thrust:1;
      if(known.size<skillIds.length) for(const id of skillIds){
        if(known.has(id)||!skillUnlocked(data,id)) continue;
        known.add(id);
        hooks.unlocked?.(id);
      }
    }
  };
}

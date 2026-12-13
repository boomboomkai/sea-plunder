// Finds text that spills outside its own box (or outside the painted frame of a border-image box).
export function scan(){
  const out=[];
  const seen=new Set();
  for(const el of document.querySelectorAll('body *')){
    if(el.closest('[hidden],dialog:not([open])')||el.closest('svg')) continue;
    const cs=getComputedStyle(el);
    if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0) continue;
    const hasText=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
    if(!hasText) continue;
    const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue;
    const range=document.createRange(); range.selectNodeContents(el);
    const t=range.getBoundingClientRect();
    // walk up to the nearest framed ancestor (border-image or background-image) and compare against its inner box
    let frame=el;
    while(frame&&frame!==document.body){const s=getComputedStyle(frame); if(s.borderImageSource!=='none'||s.backgroundImage!=='none') break; frame=frame.parentElement;}
    const fr=(frame&&frame!==document.body?frame:el).getBoundingClientRect();
    const fs=getComputedStyle(frame&&frame!==document.body?frame:el);
    const inset={l:parseFloat(fs.borderLeftWidth)||0,r:parseFloat(fs.borderRightWidth)||0,t:parseFloat(fs.borderTopWidth)||0,b:parseFloat(fs.borderBottomWidth)||0};
    const box={l:fr.left+inset.l,r:fr.right-inset.r,t:fr.top+inset.t*.5,b:fr.bottom-inset.b*.5};
    const over=Math.max(box.l-t.left,t.right-box.r,box.t-t.top,t.bottom-box.b);
    const clip=el.scrollWidth>el.clientWidth+1&&cs.overflow!=='visible';
    if(over>2||clip){
      const key=(el.id||el.className||el.tagName)+'|'+el.textContent.trim().slice(0,20);
      if(seen.has(key)) continue; seen.add(key);
      out.push({el:(el.id?'#'+el.id:el.tagName.toLowerCase()+(el.className&&typeof el.className==='string'?'.'+el.className.split(' ')[0]:'')),frame:frame?.id||frame?.className||'',text:el.textContent.trim().slice(0,24),over:Math.round(over),clip});
    }
  }
  return out;
}

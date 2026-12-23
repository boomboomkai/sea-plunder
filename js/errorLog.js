const LOG='seaPlunder.errors', BEAT='seaPlunder.heartbeat';

export function appendError(rows,message,time){
  const detail=message.slice(0,500-25);
  if(rows.some(row=>row.slice(25)===detail&&time-Date.parse(row.slice(0,24))<60000)) return rows;
  return [...rows.slice(-19),new Date(time).toISOString()+' '+detail];
}
export function interrupted(last){
  return last?.normal===false&&Number.isFinite(last.time);
}
export function storeLocal(storage,key,value){
  try{storage.setItem(key,JSON.stringify(value));}catch{}
}

// Only engine messages are kept; SyntaxError and custom errors can quote user input or JSON.
function trace(error){
  const kind=['TypeError','RangeError','SyntaxError','ReferenceError','Error','DOMException'].includes(error?.name)?error.name:'錯誤';
  const frames=typeof error?.stack==='string'?error.stack.split('\n').slice(1).flatMap(
    line=>line.match(/[\w.-]+\.m?js:\d+:\d+/g)??[]):[];
  const message=['TypeError','RangeError','ReferenceError'].includes(kind)?' '+String(error.message).slice(0,160):'';
  return [kind+message,...frames].join(' ← ');
}
export function createErrorLog(canvas,version,snapshot){
  let storage;
  try{storage=window.localStorage;}catch{}
  function read(key){
    try{return JSON.parse(storage.getItem(key));}catch{return null;}
  }
  const saved=read(LOG);
  let rows=Array.isArray(saved)?saved.filter(row=>typeof row==='string'&&row.length<=500).slice(-20):[];
  function record(message){
    const next=appendError(rows,message,Date.now());
    if(next===rows) return;
    rows=next;
    storeLocal(storage,LOG,rows);
  }
  window.addEventListener('error',e=>record('程式錯誤 '+trace(e.error)+' 行 '+e.lineno+' 欄 '+e.colno));
  window.addEventListener('unhandledrejection',e=>{
    try{record('未處理的非同步錯誤 '+trace(e.reason));}catch{record('未處理的非同步錯誤');}
  });
  canvas?.addEventListener('webglcontextlost',()=>record('WebGL 繪圖環境遺失'));
  canvas?.addEventListener('webglcontextrestored',()=>record('WebGL 繪圖環境恢復'));

  const last=read(BEAT);
  if(interrupted(last)) record('上次可能異常中斷 '+last.detail);
  let away=false;
  function beat(){
    try{
      const state=!away&&!document.hidden&&snapshot();
      if(!state){
        storeLocal(storage,BEAT,{normal:true});
        return;
      }
      const {zone,quality,event,fps}=state,time=Date.now(),bytes=performance.memory?.usedJSHeapSize;
      const detail=new Date(time).toISOString()+' 海域 '+zone+' 畫質 '+quality+' 事件 '+event+
        ' 約 '+Math.round(fps)+' FPS'+(bytes?' 記憶體 '+Math.round(bytes/1048576)+' MiB':'');
      storeLocal(storage,BEAT,{normal:false,time,detail});
    }catch{}
  }
  window.addEventListener('pagehide',()=>{away=true;beat();});
  window.addEventListener('pageshow',()=>{away=false;beat();});
  document.addEventListener('visibilitychange',beat);
  setInterval(beat,10000);
  storeLocal(storage,BEAT,{normal:true});
  return {
    count:()=>rows.length,
    clear(){rows=[];storeLocal(storage,LOG,rows);},
    text:()=>['怒海掠奪者 '+version,'瀏覽器 '+navigator.userAgent,'螢幕 '+screen.width+' × '+screen.height,
      '錯誤紀錄（世界標準時間） '+rows.length+' 筆',...rows].join('\n')
  };
}

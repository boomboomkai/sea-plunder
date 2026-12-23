// Registers the service worker and swaps to a new release as a whole, never file by file.
const CHECK_INTERVAL=30*60*1000, RELOAD_GUARD=60*1000, GUARD_KEY='seaPlunder.updateReload';

export function shouldAutoApply({onTitle,lastReload,now}){
  return onTitle&&!(now-lastReload<RELOAD_GUARD);
}

export function createUpdater({onTitle,beforeReload,notify}){
  const {serviceWorker}=navigator;
  let waiting=null,applying=false,lastCheck=0;
  const lastReload=()=>{try{return Number(sessionStorage.getItem(GUARD_KEY))||0;}catch{return 0;}};

  serviceWorker.addEventListener('controllerchange',()=>{
    if(!applying) return; // First install, or another tab asked for the update.
    applying=false;
    location.reload();
  });
  function apply(){
    if(!waiting||applying) return;
    applying=true;
    try{sessionStorage.setItem(GUARD_KEY,String(Date.now()));}catch{}
    beforeReload();
    waiting.postMessage({type:'SKIP_WAITING'});
  }
  function ready(worker){
    if(!worker||!serviceWorker.controller) return;
    waiting=worker;
    if(shouldAutoApply({onTitle:onTitle(),lastReload:lastReload(),now:Date.now()})) apply();
    else notify(apply);
  }
  serviceWorker.register(new URL('../sw.js',import.meta.url),{updateViaCache:'none'}).then(registration=>{
    const watch=worker=>worker?.addEventListener('statechange',()=>{
      if(worker.state==='installed') ready(registration.waiting);
    });
    ready(registration.waiting);
    watch(registration.installing);
    registration.addEventListener('updatefound',()=>watch(registration.installing));
    function check(){
      if(document.hidden||Date.now()-lastCheck<CHECK_INTERVAL) return;
      lastCheck=Date.now();
      registration.update().catch(()=>{});
    }
    check();
    document.addEventListener('visibilitychange',check);
    // Fetch the audio for offline play once the game itself has settled.
    setTimeout(()=>serviceWorker.ready.then(({active})=>active.postMessage({type:'CACHE_MEDIA'})),15000);
  }).catch(error=>console.warn('離線快取註冊失敗',error));
}

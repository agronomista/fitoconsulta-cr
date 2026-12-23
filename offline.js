(function(){
  'use strict';
  const status=document.getElementById('offline-status');
  const readyToast=document.getElementById('offline-ready-toast');
  const closeButton=document.getElementById('offline-ready-close');
  const notifiedKey='fitoconsulta-offline-ready-notified';
  const reloadKey='fitoconsulta-release-reload';
  const state={registered:false,offlineReady:false,originAvailable:true,scope:null,error:null};
  window.__FITOCONSULTA_OFFLINE__=state;
  const sourceDate=()=>{const dates=(window.SFE_DATA?.meta?.sources||[]).map(source=>source.censusDate).filter(Boolean).sort();if(!dates.length)return 'fecha no disponible';return new Intl.DateTimeFormat('es-CR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Costa_Rica'}).format(new Date(dates.at(-1)));};
  function render(){if(!status)return;if(state.originAvailable){status.hidden=true;status.textContent='';return;}status.hidden=false;status.textContent=state.offlineReady?`Sin conexión · Consultando datos guardados del ${sourceDate()}`:'Sin conexión · Se necesita conexión para completar la primera descarga';}
  function message(worker,type){return new Promise((resolve,reject)=>{const channel=new MessageChannel();const timer=setTimeout(()=>reject(new Error('Tiempo de espera agotado')),30000);channel.port1.onmessage=event=>{clearTimeout(timer);resolve(event.data);};worker.postMessage({type},[channel.port2]);});}
  function waitForActive(registration){if(registration.active)return Promise.resolve(registration);return new Promise((resolve,reject)=>{let watched=null;const timer=setTimeout(()=>reject(new Error('La descarga local no terminó a tiempo')),60000);const finish=(callback,value)=>{clearTimeout(timer);callback(value);};const watch=worker=>{if(!worker||worker===watched)return;watched=worker;const check=()=>{if(worker.state==='activated')finish(resolve,registration);if(worker.state==='redundant')finish(reject,new Error('La descarga local quedó incompleta'));};worker.addEventListener('statechange',check);check();};registration.addEventListener('updatefound',()=>watch(registration.installing));watch(registration.installing||registration.waiting);});}
  function showReadyOnce(){if(!state.offlineReady||localStorage.getItem(notifiedKey)==='1'||!readyToast)return;localStorage.setItem(notifiedKey,'1');readyToast.hidden=false;window.setTimeout(()=>{readyToast.hidden=true;},5000);}
  async function probeOrigin(){try{const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);const response=await fetch(`./data_manifest.json?origin-probe=${Date.now()}`,{cache:'no-store',credentials:'same-origin',signal:controller.signal,headers:{'X-FitoConsulta-Origin-Probe':'1'}});clearTimeout(timer);state.originAvailable=response.ok&&response.headers.get('X-FitoConsulta-Origin')==='network';}catch(_error){state.originAvailable=false;}render();}
  async function synchronizeRelease(registration,worker){
    if(!navigator.onLine||!worker)return;
    const response=await fetch(`./channel_release.json?origin-probe=${Date.now()}`,{cache:'no-store',credentials:'same-origin',headers:{'X-FitoConsulta-Origin-Probe':'1'}});
    if(!response.ok||response.headers.get('X-FitoConsulta-Origin')!=='network')return;
    const remote=await response.json(),local=window.FITO_CHANNEL_RELEASE;
    if(!remote?.releaseId||remote.releaseId===local?.releaseId)return;
    status.hidden=false;status.textContent='Actualizando información…';
    await registration.update();
    const next=registration.installing||registration.waiting;
    if(next&&next.state!=='activated')await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('La actualización no terminó a tiempo')),60000);next.addEventListener('statechange',()=>{if(next.state==='activated'){clearTimeout(timer);resolve();}if(next.state==='redundant'){clearTimeout(timer);reject(new Error('Actualización incompleta'));}});});
    if(sessionStorage.getItem(reloadKey)!==remote.releaseId){sessionStorage.setItem(reloadKey,remote.releaseId);location.reload();}
  }
  async function register(){if(!('serviceWorker'in navigator))return;try{const registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});state.registered=true;state.scope=registration.scope;const ready=await waitForActive(registration);const worker=ready.active||navigator.serviceWorker.controller;if(worker){const result=await message(worker,'GET_STATUS');state.offlineReady=Boolean(result?.ok);state.error=result?.ok?null:(result?.errors||['verificación incompleta']).join('; ');await synchronizeRelease(registration,worker);}showReadyOnce();}catch(error){state.error=error.message;}await probeOrigin();}
  closeButton?.addEventListener('click',()=>{readyToast.hidden=true;});window.addEventListener('online',probeOrigin);window.addEventListener('offline',probeOrigin);document.addEventListener('visibilitychange',()=>{if(!document.hidden)probeOrigin();});register();window.setInterval(probeOrigin,30000);
})();

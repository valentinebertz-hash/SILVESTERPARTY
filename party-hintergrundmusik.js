(()=>{'use strict';
if(document.getElementById('party-bg-music-button'))return;
const tracks=['schneemann-bauen.mp3','im-sommer.mp3'];
const audio=new Audio(); audio.preload='metadata'; audio.volume=.25; audio.loop=false;
let index=0, pending=false, wanted=true;
try{wanted=localStorage.getItem('party-bg-music-enabled')!=='off';}catch(e){}
const button=document.createElement('button');button.id='party-bg-music-button';button.type='button';
button.style.cssText='position:fixed;bottom:76px;right:14px;z-index:9999;border:1px solid rgba(255,255,255,.5);border-radius:999px;background:#183b58;color:white;padding:11px 15px;font:600 14px system-ui,sans-serif;box-shadow:0 3px 14px #0005;cursor:pointer;touch-action:manipulation';
function label(){const on=!audio.paused||pending;button.textContent=on?'🔊 Musik aus':'🎶 Musik an';button.setAttribute('aria-label',on?'Hintergrundmusik ausschalten':'Hintergrundmusik einschalten');button.setAttribute('aria-pressed',String(on));}
function save(){try{localStorage.setItem('party-bg-music-enabled',wanted?'on':'off');}catch(e){}}
function load(){audio.src=new URL(tracks[index],document.baseURI).href;}
async function start(){if(!wanted||pending||!audio.paused)return;pending=true;label();try{await audio.play();if(!wanted)audio.pause();}catch(e){console.warn('Musikstart nicht möglich',e);}finally{pending=false;label();}}
audio.addEventListener('ended',()=>{index=(index+1)%tracks.length;load();start();});
for(const event of ['play','pause','error'])audio.addEventListener(event,label);
button.addEventListener('click',()=>{if(pending||!audio.paused){wanted=false;audio.pause();}else{wanted=true;start();}save();label();});
function gesture(e){if(button.contains(e.target)||!wanted)return;start();}
document.addEventListener('click',gesture);document.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')gesture(e);});
document.body.appendChild(button);load();label();if(wanted)start();
})();

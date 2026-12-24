/* Collapsible side panels: hide the search column or the property column to give the map the full width. */
(() => {
  'use strict';
  const KEY='radar_panels_v1',body=document.body,sides=['left','right'];
  function mount(){
    const column=document.querySelector('.workspace-map-slot .map-column');
    if(!column||column.querySelector('.v34-panel-handle'))return false;
    let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{}
    const names={left:'search panel',right:'property panel'},handles={};
    const apply=()=>{for(const side of sides){const closed=body.classList.contains('v34-'+side+'-collapsed'),h=handles[side],label=(closed?'Show ':'Hide ')+names[side];h.setAttribute('aria-expanded',String(!closed));h.setAttribute('aria-label',label);h.title=label;h.firstChild.textContent=(side==='left')===closed?'›':'‹';}};
    const set=(side,closed)=>{if(body.classList.contains('v34-'+side+'-collapsed')===closed)return;body.classList.toggle('v34-'+side+'-collapsed',closed);saved[side]=closed;try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{}apply();/* The map re-measures itself after the columns move. */for(const delay of [0,60,260,500,900])setTimeout(()=>{window.dispatchEvent(new Event('resize'));const map=window.PublicRadarBridge?.getMap?.();if(!map)return;map.invalidateSize({pan:false,animate:false});/* Redraw tiles for the strip the panel uncovered, without waiting for a pan. */if(delay>=260)map.eachLayer(layer=>{if(layer._update&&layer._tiles)try{layer._update();}catch{}});},delay);};
    for(const side of sides){const h=document.createElement('button'),mark=document.createElement('span');h.type='button';h.className='v34-panel-handle v34-panel-handle-'+side;mark.setAttribute('aria-hidden','true');h.append(mark);h.addEventListener('click',()=>set(side,!body.classList.contains('v34-'+side+'-collapsed')));handles[side]=h;column.append(h);if(saved[side])body.classList.add('v34-'+side+'-collapsed');}
    apply();
    /* A panel someone hid stays hidden. The bar's “Show property panel” button lights up when a property is waiting behind it. */
    document.addEventListener('radar:parcel-selected',()=>body.classList.toggle('v34-property-waiting',body.classList.contains('v34-right-collapsed')));
    document.querySelector('.v34-nav')?.addEventListener('click',event=>{if(event.target.closest('button[data-view]'))set('left',false);});
    window.RadarPanels={set,isCollapsed:side=>body.classList.contains('v34-'+side+'-collapsed')};
    return true;
  }
  function wait(tries){if(body.classList.contains('radar-v34')&&mount())return;if(tries>0)setTimeout(()=>wait(tries-1),150);}
  if(document.readyState==='loading')window.addEventListener('DOMContentLoaded',()=>wait(60));else wait(60);
})();

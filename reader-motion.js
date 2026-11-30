/* Documents are local layers. The source page never navigates or becomes a backdrop. */
window.DemoDocumentMotion=(()=>{
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone=(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||navigator.userAgentData?.mobile===true)&&innerWidth<=900;
  if(phone)document.documentElement.classList.add('reader-phone');
  const embedded=window.parent!==window&&new URLSearchParams(location.search).get('readerLayer')==='1';
  if(embedded)document.documentElement.classList.add('reader-embedded');
  const directReader=document.body?.dataset.page==='library'||/library\.html$/.test(location.pathname);
  if(directReader&&new URLSearchParams(location.search).has('preview')){document.documentElement.classList.add('reader-entry');if(phone)document.documentElement.classList.add('reader-preparing');}
  const restoredReader=history.state?.documentLayer&&history.state.documentLayerURL;
  if(restoredReader)document.documentElement.classList.add('reader-restoring');
  let localBusy=false,localLeaving=false,layer,announced=false;
  function send(type,extra={}){if(embedded)parent.postMessage({source:'demo-document-layer',type,...extra},location.origin);}
  async function slide(element,mode){
    const open=mode==='open',animation=element.animate([{transform:open?'translateY(100%)':'translateY(0)'},{transform:open?'translateY(0)':'translateY(100%)'}],{duration:reduced()?1:open?280:220,easing:open?'cubic-bezier(.22,1,.36,1)':'cubic-bezier(.4,0,1,1)',fill:'both'});
    try{await animation.finished}catch{}return animation;
  }
  function remember(key){if(!embedded)return;const url=new URL(location.href);url.searchParams.set('preview',key);send('reading',{href:url.href});}
  function restore(){if(!restoredReader||layer)return;open(restoredReader,false,true);}
  function ready(){if(embedded&&!announced&&document.querySelector('.materials-file-page[open] .materials-preview-body>:first-child')){announced=true;send('ready');}}
  async function run(mode,update){
    if(localBusy)return;localBusy=true;
    if(phone&&mode==='open')document.documentElement.classList.add('reader-preparing');
    try{
      const reader=document.querySelector('.materials-file-page');
      if(embedded){await update();ready();return;}
      if(mode==='open'){
        await update();const surface=document.querySelector('.materials-file-page');
        if(surface?.open){
          // Let the full-page layout and its ResizeObserver settle before its first visible frame.
          if(phone)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          surface.getBoundingClientRect();
          const entering=slide(surface,'open');
          document.documentElement.classList.remove('reader-preparing');
          const a=await entering;a.cancel();
        }
      }
      else{const a=reader?.open?await slide(reader,'close'):null;localLeaving=phone&&directReader&&new URLSearchParams(location.search).get('from')==='chat';await update();if(!localLeaving)a?.cancel();}
    }finally{document.documentElement.classList.remove('reader-preparing');localBusy=false;}
  }
  function fitLayer(){
    if(!layer)return;
    const mobile=document.documentElement.classList.contains('mobile-layout')&&matchMedia('(max-width:900px)').matches;
    const viewport=window.visualViewport;
    const shellBox=layer.shell.getBoundingClientRect(),status=layer.shell.querySelector('.system-status-bar');
    const top=mobile?(viewport?.offsetTop||0):shellBox.top+(status?.getBoundingClientRect().height||0);
    const left=mobile?(viewport?.offsetLeft||0):shellBox.left;
    const width=mobile?(viewport?.width||innerWidth):shellBox.width;
    const height=mobile?(viewport?.height||innerHeight):Math.max(0,shellBox.bottom-top);
    Object.assign(layer.host.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
    // Explicit iframe dimensions avoid an intrinsic/replaced-element height exposing the chat footer.
    Object.assign(layer.frame.style,{width:width+'px',height:height+'px'});
  }
  async function dismiss(nextURL){
    const current=layer;if(!current||current.closing)return;current.closing=true;
    clearTimeout(current.timer);
    if(current.visible)await slide(current.frame,'close');
    if(layer!==current)return;
    document.documentElement.classList.remove('reader-restoring');current.observer.disconnect();current.host.remove();current.shell.inert=current.wasInert;layer=undefined;
    current.trigger?.focus({preventScroll:true});
    if(nextURL)location.assign(nextURL);
  }
  function open(href,recordHistory=true,restoring=false){
    // A phone reader owns its page so the source conversation cannot remain underneath it.
    if(phone){location.assign(href);return;}
    if(layer)return;const shell=document.querySelector('body>.screen-shell');if(!shell){location.assign(href);return;}
    const url=new URL(href,location.href);if(url.origin!==location.origin)return;
    url.searchParams.set('readerLayer','1');
    const host=document.createElement('div'),frame=document.createElement('iframe');host.className='document-layer';host.setAttribute('role','region');host.setAttribute('aria-label','文档阅读');frame.className='document-layer-frame';frame.title='文档阅读';frame.setAttribute('allow','clipboard-write');frame.src=url.href;host.append(frame);
    const current=layer={host,frame,shell,trigger:document.activeElement,wasInert:shell.inert,visible:false,closing:false,restoring};
    current.observer=new ResizeObserver(fitLayer);current.observer.observe(shell);document.body.append(host);fitLayer();shell.inert=true;
    if(recordHistory)history.pushState({...history.state,documentLayer:true,documentLayerURL:href},'',location.href);else history.replaceState({...history.state,documentLayer:true,documentLayerURL:href},'',location.href);
    current.timer=setTimeout(()=>{if(layer!==current||current.visible)return;dismiss();const status=document.createElement('p');status.className='document-layer-error';status.setAttribute('role','status');status.textContent='文档未能打开，请重试';document.body.append(status);setTimeout(()=>status.remove(),2500);if(history.state?.documentLayer)history.back();},12000);
  }
  window.addEventListener('message',async event=>{
    const current=layer,data=event.data;if(!current||event.origin!==location.origin||event.source!==current.frame.contentWindow||data?.source!=='demo-document-layer')return;
    if(data.type==='ready'&&!current.visible&&!current.closing){clearTimeout(current.timer);current.visible=true;current.frame.style.visibility='visible';current.frame.style.transform='translateY(0)';if(!current.restoring){const a=await slide(current.frame,'open');if(layer===current&&!current.closing)a.cancel();}document.documentElement.classList.remove('reader-restoring');}
    if(data.type==='reading'){const url=new URL(data.href,location.href);if(url.origin===location.origin&&/library\.html$/.test(url.pathname))history.replaceState({...history.state,documentLayerURL:url.href},'',location.href);}
    if(data.type==='close'&&!current.closing){if(history.state?.documentLayer)history.back();else dismiss();}
    if(data.type==='navigate'&&!current.closing){const url=new URL(data.href,location.href);if(url.origin!==location.origin)return;current.nextURL=url.href;if(history.state?.documentLayer)history.back();else dismiss(url.href);}
  });
  window.addEventListener('popstate',event=>{if(layer&&!history.state?.documentLayer){event.stopImmediatePropagation();dismiss(layer.nextURL);}else if(!layer&&history.state?.documentLayer&&history.state.documentLayerURL){event.stopImmediatePropagation();open(history.state.documentLayerURL,false);}},{capture:true});
  window.addEventListener('resize',fitLayer);window.addEventListener('scroll',fitLayer,{passive:true});
  window.visualViewport?.addEventListener('resize',fitLayer);window.visualViewport?.addEventListener('scroll',fitLayer);
  window.addEventListener('keydown',event=>{if(event.key==='Escape'&&layer&&!layer.closing){if(history.state?.documentLayer)history.back();else dismiss();}});
  window.addEventListener('pageshow',event=>{if(phone&&event.persisted){localLeaving=false;document.querySelector('.materials-file-page')?.getAnimations().forEach(a=>a.cancel());const close=document.querySelector('.materials-close');if(close)close.disabled=false;}});
  return{open,ready,remember,restore,run,embedded,phone,closeEmbedded:()=>send('close'),navigate:href=>embedded?send('navigate',{href}):location.assign(href),busy:()=>localBusy,leaving:()=>localLeaving};
})();

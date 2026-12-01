// Image-only sharing: choose conversation messages, preview a PNG, then save it.
window.DemoReplyShare=(()=>{
  let active;
  const node=(tag,className,text)=>{const element=document.createElement(tag);element.className=className;if(text!==undefined)element.textContent=text;return element};
  function retire(current){if(current.imageURL)setTimeout(()=>URL.revokeObjectURL(current.imageURL),current.downloaded?30000:0)}
  function dismiss(){
    if(!active)return;const current=active;active=null;current.run++;retire(current);current.view.remove();current.scene.inert=current.wasInert;
    current.trigger?.focus({preventScroll:true});
  }
  function close(){dismiss()}
  function cleanArticle(chat,message,exporting){
    const wrapper=node('div','');wrapper.innerHTML=chat.renderReply(message);const article=wrapper.firstElementChild;
    article.removeAttribute('tabindex');article.querySelectorAll('.chat-answer-actions,.chat-table-toolbar button,.chat-lead-window-help').forEach(element=>element.remove());
    article.querySelectorAll('[id]').forEach(element=>element.removeAttribute('id'));
    article.querySelectorAll('button,a,input,summary').forEach(element=>element.tabIndex=-1);
    article.querySelectorAll('details').forEach(details=>{
      if(!exporting){details.open=false;return;}
      const section=node('section',details.className);for(const child of [...details.childNodes])if(child.nodeType!==1||child.tagName!=='SUMMARY')section.append(child);details.replaceWith(section);
    });
    article.querySelectorAll('.chat-source-content').forEach(content=>{content.hidden=!exporting;content.style.height='';content.style.opacity='';content.style.overflow=''});
    article.querySelectorAll('[data-chat-action="sources"]').forEach(button=>{button.setAttribute('aria-expanded',String(exporting));const label=button.querySelector('.source-toggle-label');if(label)label.textContent=exporting?'收起':'展开'});
    if(exporting){
      article.querySelectorAll('.chat-sales-section:not(.chat-sales-section-note)>h3').forEach((heading,index)=>heading.prepend(document.createTextNode((['一','二','三','四','五','六'][index]||index+1)+'、')));
      article.querySelectorAll('.chat-sales-section .chat-answer-list').forEach(list=>[...list.children].forEach((item,index)=>item.prepend(document.createTextNode((index+1)+'. '))));
    }
    return article;
  }
  function userContent(message){const user=node('div','chat-user'),paragraph=node('p','',message.text||'附件提问');user.append(paragraph);if(message.attachments?.length)paragraph.append(document.createTextNode('\n'+message.attachments.map(file=>file.name||'附件').join('、')));return user}
  function header(current,title,selection){
    const header=node('header','reply-share-header'),cancel=node('button','reply-share-close',selection?'取消':'');cancel.type='button';cancel.setAttribute('aria-label','关闭分享');
    if(!selection){const image=node('img','');image.src='assets/document-close.svg';image.alt='';cancel.append(image)}
    cancel.onclick=close;header.append(cancel,node('h2','',title),node('span','reply-share-header-space'));return header;
  }
  function selection(current){
    current.stage='selection';current.busy=false;current.view.replaceChildren(header(current,'选择对话',true));
    const list=node('div','reply-share-selection chat-thread'),footer=node('footer','reply-share-footer'),status=node('p','reply-share-status');status.setAttribute('role','status');
    const generate=node('button','reply-share-primary','生成图片');generate.type='button';
    const update=()=>{generate.disabled=current.busy||current.selected.size===0;generate.textContent=current.busy?'正在生成图片…':`生成图片（${current.selected.size}）`;list.querySelectorAll('input').forEach(input=>input.disabled=current.busy)};
    for(const message of current.messages){
      const row=node('div','reply-share-choice'),label=node('label','reply-share-checkbox'),input=node('input','');input.type='checkbox';input.checked=current.selected.has(message.id);input.setAttribute('aria-label',`选择${message.role==='user'?'问题':'回答'}：${message.text||message.reply?.title||''}`);
      const content=node('div','reply-share-choice-content');content.append(message.role==='user'?userContent(message):cleanArticle(current.chat,message,false));label.append(input);row.append(label,content);list.append(row);
      input.onchange=()=>{if(input.checked)current.selected.add(message.id);else current.selected.delete(message.id);update()};
      content.onclick=()=>{if(!current.busy){input.checked=!input.checked;input.dispatchEvent(new Event('change',{bubbles:true}))}};
    }
    generate.onclick=()=>generateImage(current,status,update);footer.append(status,generate);current.view.append(list,footer);update();
  }
  function paperFor(current){
    const paper=node('div','reply-share-paper'),heading=node('header','reply-share-paper-heading'),logo=node('img','');logo.src='assets/apple-touch-icon.png';logo.alt='迪客牛仔';
    heading.append(logo,node('h1','',current.chat.session.title||'迪客牛仔对话'));paper.append(heading);
    const thread=node('div','chat-thread');for(const message of current.messages)if(current.selected.has(message.id))thread.append(message.role==='user'?userContent(message):cleanArticle(current.chat,message,true));paper.append(thread,node('p','reply-share-signature','来自迪客牛仔'));return paper;
  }
  async function generateImage(current,status,update){
    if(current.busy||!current.selected.size)return;current.busy=true;status.textContent='';update();const run=++current.run;let capture;
    try{
      const render=window.DemoReplyImage.render;if(active!==current||current.run!==run)return;
      capture=paperFor(current);capture.classList.add('reply-share-capture');capture.setAttribute('aria-hidden','true');document.body.append(capture);
      await document.fonts.ready;
      await Promise.all([...capture.querySelectorAll('img')].map(async image=>{try{await image.decode()}catch{throw Error('部分图片尚未加载，请稍后重试')}}));
      if(active!==current||current.run!==run)return;
      const width=750,height=Math.ceil(capture.scrollHeight),scale=Math.min(1,8192/height,Math.sqrt(3000000/(width*height)));
      const canvas=await render(capture,{width,height,scale});
      if(active!==current||current.run!==run)return;
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('图片生成失败，请重试')),'image/png'));
      canvas.width=canvas.height=1;if(active!==current||current.run!==run)return;
      retire(current);current.downloaded=false;current.imageURL=URL.createObjectURL(blob);current.imageBlob=blob;
      current.filename=(current.chat.session.title||'迪客牛仔对话').replace(/[\\/:*?"<>|\n\r]/g,'_').slice(0,60)+'_分享长图.png';preview(current);
    }catch(error){if(active===current&&current.run===run)status.textContent=error.message==='部分图片尚未加载，请稍后重试'?error.message:'图片生成失败，请重试'}
    finally{capture?.remove();if(active===current){current.busy=false;if(current.stage==='selection')update()}}
  }
  function preview(current){
    current.stage='preview';current.view.replaceChildren(header(current,'分享长图',false));
    const body=node('div','reply-share-preview'),image=node('img','reply-share-preview-image');image.src=current.imageURL;image.alt='所选对话的分享长图';body.append(image);
    const footer=node('footer','reply-share-footer'),hint=node('p','reply-share-save-hint','也可长按图片保存'),save=node('a','reply-share-primary','保存图片'),again=node('button','reply-share-again','重新选择');save.href=current.imageURL;save.download=current.filename;save.onclick=()=>current.downloaded=true;again.type='button';again.onclick=()=>selection(current);footer.append(hint,save,again);current.view.append(body,footer);
  }
  function open(chat,message){
    if(active)return;
    const screen=chat.host.closest('.design-screen'),scene=screen?.firstElementChild;if(!screen||!scene)return;
    const messages=chat.session.messages.filter(item=>item.role==='user'||item.role==='assistant'&&item.state==='complete'&&item.reply?.kind==='answer'&&!item.reply.unavailable);
    if(!messages.some(item=>item.id===message.id))return;
    const index=messages.findIndex(item=>item.id===message.id),question=message.role==='assistant'?messages.slice(0,index).findLast(item=>item.role==='user'):null,view=node('section','reply-share-view');view.setAttribute('role','dialog');view.setAttribute('aria-modal','true');view.setAttribute('aria-label','图片分享');
    const current=active={view,scene,wasInert:scene.inert,trigger:document.activeElement,chat,messages,selected:new Set([message.id,...(question?[question.id]:[])]),run:0};scene.inert=true;screen.append(view);selection(current);
    view.querySelector('button').focus({preventScroll:true});
  }
  document.addEventListener('demo-back',event=>{if(active){event.preventDefault();dismiss()}});
  document.addEventListener('keydown',event=>{
    if(!active)return;if(event.key==='Escape'){event.preventDefault();close()}
    if(event.key==='Tab'){const elements=[...active.view.querySelectorAll('button:not([disabled]),input:not([disabled]),a[href]')],first=elements[0],last=elements.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}}
  });
  return{open};
})();

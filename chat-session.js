window.ChatConversations = (() => {
  const defaultScope = encodeURIComponent(JSON.stringify(['general_manager', ['hometown', 'joinedAt'], ['*']]));
  const key = window.DemoAccess?.storageScope === defaultScope ? 'dick-cowboy-conversations-v1' : `dick-cowboy-conversations-v1:${window.DemoAccess?.storageScope || 'guest'}`;
  const id = () => crypto.randomUUID();
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Presentation only: wrap exact ranges without rewriting or trusting HTML in a reply.
  function emphasisMarkup(value, reply = {}, action = false) {
    const text = String(value ?? ''), ranges = [];
    const add = (start, end) => { if (end > start) ranges.push([start, end]); };
    // One short emphasis per paragraph; avoid highlighting every name, model and number.
    const name=reply.profile?.name,personAt=name?text.indexOf(name):-1;
    if(personAt>=0)add(personAt,personAt+name.length);
    else{
      const metric=text.match(/[+-]?\d+(?:,\d{3})*(?:\.\d+)?(?:%|辆|台|万元|元|条)/);
      if(metric)add(metric.index,metric.index+metric[0].length);
    }
    ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const merged = [];
    for (const range of ranges) {
      const previous = merged.at(-1);
      if (previous && range[0] <= previous[1]) previous[1] = Math.max(previous[1], range[1]);
      else merged.push([...range]);
    }
    let offset = 0, markup = '';
    for (const [start, end] of merged) { markup += escape(text.slice(offset, start)) + '<strong>' + escape(text.slice(start, end)) + '</strong>'; offset = end; }
    return markup + escape(text.slice(offset));
  }
  function chatFileIcon(file){
    const extension=(file.name||'').split('.').pop().toLowerCase();
    if(extension==='pdf'||file.type==='application/pdf')return 'assets/file-format-pdf.svg';
    if(['doc','docx'].includes(extension)||/word/.test(file.type||''))return 'assets/file-format-doc.svg';
    if(['md','markdown'].includes(extension)||file.type==='text/markdown')return 'assets/file-format-markdown.svg';
    return 'assets/library-document.svg';
  }
  function paragraphMarkup(paragraphs, reply) {
    const markup = [];
    let items = [];
    const flush = () => {
      if (items.length) { markup.push(`<ul class="chat-answer-list" role="list">${items.join('')}</ul>`); items = []; }
    };
    for (const paragraph of paragraphs) {
      const match = String(paragraph).match(/^\s*(?:\d+[.、．)]|[•●-])\s+([\s\S]+)$/);
      if (!match) { flush(); markup.push(`<p class="chat-paragraph">${emphasisMarkup(paragraph, reply)}</p>`); continue; }
      const text = match[1], split = text.search(/[：:]/);
      const boundary = split > 0 && split <= 12 ? split + 1 : 0;
      const body = boundary ? `<strong>${escape(text.slice(0, boundary))}</strong>${escape(text.slice(boundary))}` : emphasisMarkup(text, reply);
      items.push(`<li class="chat-paragraph">${body}</li>`);
    }
    flush(); return markup.join('');
  }
  // Keep explanatory metadata separate from analysis, without repeating the same range.
  function salesNotes(analysis) {
    const seen=new Set(),key=text=>String(text).replace(/^(?:统计范围|时间范围|指标口径|统一口径|口径说明)[：:]\s*/,'').replace(/[\s，,。；;：:]/g,'');
    const unique=lines=>lines.map(text=>String(text).trim()).filter(text=>{const value=key(text);if(!value||seen.has(value))return false;seen.add(value);return true});
    const scope=unique((analysis.scope||[]).map(text=>String(text).replace(/^统计范围[：:]/,'时间范围：').replace(/^环比增速=/,'指标口径：环比增速=')));
    const hasRange=scope.some(text=>/^时间范围[：:]/.test(text));
    const explanatory=(analysis.sections||[]).filter(section=>section.title==='统计口径与注意事项');
    const notes=unique(explanatory.flatMap(section=>[...(section.paragraphs||[]),...(section.items||[])]).map(text=>{
      let line=String(text).trim();
      if(hasRange&&/^(?:时间|统计)范围[：:]/.test(line)){
        line=line.replace(/^(?:时间|统计)范围[：:]\s*(?:(?:本次)?(?:仅)?包含)?[^，。；;]+[，。；;]?\s*/,'');
        return line?'数据说明：'+line:'';
      }
      return line.replace(/^统一口径[：:]/,'口径说明：');
    }));
    return {scope,notes,sections:(analysis.sections||[]).filter(section=>section.title!=='统计口径与注意事项')};
  }
  const salesScopeMarkup=lines=>lines.length?`<blockquote class="chat-sales-scope">${lines.map(text=>`<p>${escape(text)}</p>`).join('')}</blockquote>`:'';
  const headingMarkup=(title,level='h2')=>`<div class="chat-reply-heading"><${level}>${escape(title)}</${level}></div>`;
  function salesMetadata(explanation){
    const range=explanation.scope.find(line=>/^时间范围[：:]/.test(line))||'';
    const parts=range.replace(/^时间范围[：:]\s*/,'').split(/[；;]/);
    return{period:parts[0]?.replace(/[。]$/,'')||'',notes:[...parts.slice(1),...explanation.scope.filter(line=>line!==range),...explanation.notes].filter(Boolean)};
  }
  function targetProgressMarkup(reply) {
    const card=reply.progressCard,delta=card.value-card.target;
    const scope=card.scope||reply.sources.map(source=>source.description.match(/范围[：:]\s*([^。；]+)/)?.[1]).find(Boolean);
    const updated=card.updated||reply.sources.find(source=>source.updated)?.updated;
    const unit=card.unit||(/订单/.test(card.label)?'单':'辆');
    const notes=[scope?`统计范围：${scope}；单位：${unit}。`:'',updated?`更新时间：${updated}`:''].filter(Boolean);
    const period=card.period||reply.paragraphs?.join(' ').match(/\d{4}年\d{1,2}月(?:截至\d{1,2}日)?/)?.[0]||(updated&&/^\d{4}-\d\d-\d\d/.test(updated)?`${updated.slice(0,4)}年${Number(updated.slice(5,7))}月截至${Number(updated.slice(8,10))}日`:'');
    return `<section class="chat-target-progress" aria-label="${escape(card.label)}">${headingMarkup(card.label,'h3')}<strong class="chat-target-percentage">${escape((card.value/card.target*100).toFixed(1))}%</strong><div class="chat-metrics"><div><span>目标</span><strong>${escape(card.target)}</strong></div><div><span>已完成</span><strong>${escape(card.value)}</strong></div><div data-metric-kind="${delta>0?'change':'value'}"><span>${delta>=0?'超额完成':'待完成'}</span><strong>${escape(Math.abs(delta))}</strong></div></div></section>${salesScopeMarkup(period?['统计周期：'+period]:[])}`;
  }
  function leadSummaryMarkup(summary){
    const info='<img src="assets/settings-about-outline.svg" alt="">',chevron='<img class="chat-lead-chevron" src="assets/289e6.svg" alt="">';
    return `<p class="chat-paragraph chat-lead-summary">${escape(summary.summary)}</p>
      <section class="chat-lead-primary">${headingMarkup(summary.heading,'h3')}<strong class="chat-lead-rate">${escape(summary.rate)}</strong>
      <blockquote class="chat-lead-scope"><p>统计周期：${escape(summary.period)}</p></blockquote></section>
      ${summary.recent.length?`<section class="chat-lead-recent"><h3>近期线索转订率</h3><div class="chat-lead-windows">${summary.recent.map(window=>`<div class="chat-lead-window"><div class="chat-lead-window-label"><span>${escape(window.label)}</span><details class="chat-lead-window-help"><summary aria-label="${escape(window.label)}统计说明">${info}</summary><p>${escape(window.dates)}，有效线索${escape(window.leads.toLocaleString('zh-CN'))}条，大订订单${escape(window.orders.toLocaleString('zh-CN'))}笔。</p></details></div><strong>${metricMarkup(window.rate)}</strong><p class="chat-lead-window-dates">${escape(window.dates)}</p></div>`).join('')}</div></section>`:''}
      <div class="chat-lead-disclosures"><details class="chat-lead-disclosure"><summary><img src="assets/cff1a.svg" alt=""><span>数据来源</span>${chevron}</summary><dl><dt>数据来源：</dt><dd>${escape(summary.source)}</dd></dl></details></div>`;
  }
  const metricLabelMarkup = value => String(value).split(/(\d+日)/).map(part => /^\d+日$/.test(part) ? `<span class="metric-label-token">${escape(part)}</span>` : escape(part)).join('');
  const metricMarkup = value => {
    const percent = String(value).match(/^([+-]?)(\d+(?:\.\d+)?)(%)$/);
    if (!percent) return escape(value);
    return `${percent[1] ? `<span class="metric-symbol">${escape(percent[1])}</span>` : ''}<span class="metric-digits">${escape(percent[2])}</span><span class="metric-symbol">%</span>`;
  };
  function quoteAnswer(text,reference,context){
    if(reference&&/哪个.*(?:多|高)|哪种.*(?:多|高)|谁.*更多/.test(text)){
      const reply=reference.reply,chart=reply.chart;
      const pairs=chart&&chart.labels.length>1?chart.labels.map((label,i)=>[label,chart.values[i]]):(reply.metrics||[]).filter(([value,label])=>/^\d+$/.test(value)&&/交付.*辆/.test(label)).map(([value,label])=>[label.replace(/交付.*$/,''),Number(value)]);
      if(pairs.length>1&&pairs.every(pair=>Number.isFinite(pair[1]))){const sorted=[...pairs].sort((a,b)=>b[1]-a[1]);return{kind:'answer',homeReply:true,homeReplyVersion:2,title:'根据引用内容进行对比',paragraphs:[`${sorted[0][0]}更多，为${sorted[0][1]}辆，比${sorted[1][0]}多${sorted[0][1]-sorted[1][1]}辆。`],context:structuredClone(context),sources:reply.sources||[],followups:[]}}
    }
    return DemoChat.reply(text,context);
  }
  function initializeHistory(data){
    if(data.historyCleared)return window.DemoHistory?.prepare(data)||data;
    if(!window.ConversationMaterials?.initialSessions)return data;
    const comparable=text=>String(text||'').replace(/[\s？?，,。！!]/g,'');
    const candidates=data.initialHistoryVersion===1?[]:ConversationMaterials.initialSessions();
    if(!data.storeDemoHistoryVersion&&ConversationMaterials.storeDemoSession)candidates.push(ConversationMaterials.storeDemoSession());
    const entries=candidates.filter(entry=>!(data.deletedIds||[]).includes(entry.id)&&!data.sessions.some(session=>session.id===entry.id||comparable(session.messages.find(message=>message.role==='user')?.text)===comparable(entry.title)||entry.storeDemoVersion&&(comparable(session.title)===comparable(entry.title)||session.messages.some(message=>message.reply?.context?.homeScenario?.key==='store'&&message.reply.title==='当前门店的区域归属'))));
    let next={...data,sessions:[...data.sessions,...entries],initialHistoryVersion:1,storeDemoHistoryVersion:1},changed=data.initialHistoryVersion!==1||data.storeDemoHistoryVersion!==1||entries.length>0;
    if(window.ArtifactVersions){const recovery=ArtifactVersions.recoverHistory(next);next={...recovery.data,artifactHistoryVersion:1};changed||=recovery.changed||data.artifactHistoryVersion!==1}
    if(!data.historyDateDemoVersion){
      const recent=new Date();recent.setHours(-12,0,0,0);
      const examples=new Map([['initial-history-trend-v1','近6个月销量趋势'],['initial-history-price-v1','客户说有点贵，怎么接？']]);
      next={...next,historyDateDemoVersion:1,sessions:next.sessions.map(session=>{
        const title=examples.get(session.id),[question,answer]=session.messages;
        // Migrate only untouched examples; real follow-ups and regenerations keep their dates.
        if(!title||!session.initialHistoryEntry||session.customTitle||session.messages.length!==2||question?.text!==title||answer?.state!=='complete'||answer.taskStatus||answer.regeneration)return session;
        return{...session,updated:recent.getTime()-(session.id==='initial-history-price-v1'?4:3)*60000};
      })};changed=true;
    }
    if(window.DemoHistory){const prepared=DemoHistory.prepare(next);changed||=prepared!==next;next=prepared}
    if(!changed)return data;
    try{localStorage.setItem(key,JSON.stringify(next));return next}catch{return data}
  }
  function read() {
    try {
      let data = JSON.parse(localStorage.getItem(key));
      if (data?.version === 1 && Array.isArray(data.sessions)) {
        data.sessions = data.sessions.filter(s => typeof s.id === 'string' && Array.isArray(s.messages) && s.context && typeof s.context === 'object');
        if(!data.materialsFlowRepairVersion&&window.ConversationMaterials){
          const repair=ConversationMaterials.repairGeneratedSessions(data);
          if(repair.changed){try{
            const backupKey=key+'-before-materials-flow-repair-v1';
            if(!localStorage.getItem(backupKey))localStorage.setItem(backupKey,JSON.stringify(data));
            repair.data.materialsFlowRepairVersion=1;localStorage.setItem(key,JSON.stringify(repair.data));data=repair.data;
          }catch{/* Keep all history if a backup cannot be saved. */}}
        }
        data=initializeHistory(data);
        data.sessions.forEach(session => {
          session.title=DemoAccess.titleText(session.title)||'新对话';if(session.customTitle)session.customTitle=DemoAccess.titleText(session.customTitle)||'新对话';
          session.messages.forEach(message => {
            if (message.reply) message.reply = DemoChat.normalizeReply(message.reply);
            const feedback = message.feedbackDraft || message.feedback;
            message.disliked = !message.liked && Boolean(feedback?.reasons?.length || feedback?.comment?.trim());
          });
          window.ArtifactVersions?.stamp(session);
          // Follow-ups must use the displayed identity and snapshot after a reply migration.
          const last = session.messages.at(-1);
          if (last?.state === 'complete' && (last.reply?.context?.lastIntent === 'rank'||last.reply?.leadConversionReply)) session.context = { ...last.reply.context };
        });
        if(window.DemoTaskStatus?.reconcile(data))write(data);
        return data;
      }
    } catch { /* A missing or damaged cache starts a fresh session. */ }
    return initializeHistory({ version: 1, activeId: null, sessions: [] });
  }
  function write(data) {
    try { localStorage.setItem(key, JSON.stringify(data)); return true; }
    catch { return false; }
  }
  function create(context = {}, requireSave = false) {
    const data = read(), session = { id: id(), title: '新对话', updated: Date.now(), messages: [], context };
    data.sessions.push(session); data.activeId = session.id; const saved = write(data); if (!saved && requireSave) throw new Error('conversation-storage'); return session;
  }
  function current() {
    const data = read(); return data.sessions.find(s => s.id === data.activeId) || create();
  }
  function save(session) {
    window.ArtifactVersions?.stamp(session);
    const data = read();
    if (data.deletedIds?.includes(session.id)) return true;
    const index = data.sessions.findIndex(s => s.id === session.id);
    if (index >= 0) {
      const stored = data.sessions[index];
      session.pinned = Boolean(stored.pinned);
      if([1,2,3,4].includes(stored.historyTag))session.historyTag=stored.historyTag;
      if (stored.customTitle) { session.customTitle = stored.customTitle; session.title = stored.customTitle; }
      data.sessions[index] = session;
    } else data.sessions.push(session);
    data.activeId ||= session.id; return write(data);
  }
  class Conversation {
    static save(session) { return save(session); }
    static get storageKey() { return key; }
    static list() { return read().sessions.filter(s => s.messages.length).sort((a, b) => b.updated - a.updated); }
    static create(context, options = {}) { return create(context, options.requireSave); }
    static openMain() {
      const data=read();
      let session=data.sessions.find(item=>item.isMainChat===true);
      if(!session){
        const turns=[
          ['帮我写一句试驾预约提醒。','试驾预约提醒','您好，已为您预约今天15:00的试驾，请携带驾驶证，提前10分钟到店。期待见面！'],
          ['再简短一点。','简短提醒','您好，今天15:00试驾，请带驾驶证，提前10分钟到店。']
        ];
        const context={lastIntent:'main-smalltalk'};
        session={id:'main-chat-v1',isMainChat:true,title:'主对话',updated:Date.now(),context,messages:data.historyCleared?[]:turns.flatMap(([text,title,answer],index)=>[
          {id:'main-chat-u'+(index+1),role:'user',text},
          {id:'main-chat-a'+(index+1),role:'assistant',state:'complete',reply:{kind:'answer',title,paragraphs:[answer],sources:[],followups:[],context:{...context}}}
        ])};
        data.sessions.push(session);
      }
      data.activeId=session.id;
      if(!write(data))throw new Error('main-storage');
      return session;
    }
    static activate(sessionId) { const data = read(); if (data.sessions.some(s => s.id === sessionId)) { data.activeId = sessionId; write(data); } }
    static update(sessionId, patch) {
      const data = read(), session = data.sessions.find(item => item.id === sessionId);
      if (!session) return false;
      if (typeof patch.pinned === 'boolean') session.pinned = patch.pinned;
      if (typeof patch.title === 'string' && patch.title.trim()) session.title = session.customTitle = patch.title.trim().slice(0, 60);
      return write(data);
    }
    static remove(sessionId) {
      const data = read();
      data.sessions = data.sessions.filter(session => session.id !== sessionId);
      data.deletedIds = [...new Set([...(data.deletedIds || []), sessionId])];
      if (data.activeId === sessionId) data.activeId = data.sessions.filter(s => s.messages.length).sort((a, b) => b.updated - a.updated)[0]?.id || null;
      return write(data);
    }
    static branch(sessionId,messageId){
      const data=read(),source=data.sessions.find(session=>session.id===sessionId);
      const index=source?.messages.findIndex(message=>message.id===messageId)??-1;
      if(index<0||source.messages[index].role!=='assistant'||source.messages[index].state!=='complete')throw Error('branch-message');
      const rootSessionId=source.branch?.rootSessionId||source.id,baseTitle=source.branch?.baseTitle||source.title;
      const number=(data.branchCounts?.[rootSessionId]||data.sessions.filter(session=>session.branch?.rootSessionId===rootSessionId).length)+1;
      const messages=source.messages.slice(0,index+1).map(message=>{
        const copied={id:id(),role:message.role,origin:structuredClone(message.origin||{sessionId:source.id,messageId:message.id})};
        for(const key of ['text','reply','attachments','inputSource','resolved','reference'])if(message[key]!==undefined)copied[key]=structuredClone(message[key]);
        if(message.role==='assistant'){copied.state=message.state==='interrupted'?'interrupted':'complete';if(copied.state==='interrupted')copied.progress=message.progress||0}
        return copied;
      });
      const branchId=id(),mapping=new Map(source.messages.slice(0,index+1).map((message,i)=>[message.id,messages[i].id]));
      for(const message of messages)if(message.reference?.sessionId===source.id&&mapping.has(message.reference.messageId)){message.reference.sessionId=branchId;message.reference.messageId=mapping.get(message.reference.messageId)}
      const session={id:branchId,title:baseTitle+'（分支'+(number===1?'':number)+'）',updated:Date.now(),messages,context:structuredClone(messages.at(-1).reply.context||{}),branch:{sourceSessionId:source.id,sourceMessageId:messageId,sourceTitle:source.title,rootSessionId,baseTitle,cutMessageId:messages.at(-1).id}};
      data.sessions.push(session);data.activeId=session.id;data.branchCounts={...data.branchCounts,[rootSessionId]:number};
      if(!write(data))throw Error('branch-storage');
      return session;
    }
    static activeId() { return read().activeId; }
    constructor({ host, onBusy, onSources, onError, onFeedback, session }) {
      Object.assign(this, { host, onBusy, onSources, onError, onFeedback });
      this.session = session || current();
      this.queue = [];
      this.expandedSources = new Set();
      this.stickToBottom = true;
      this.scroller = host.closest('[data-name="Body"]');
      this.scroller?.addEventListener('wheel', event => { if (event.deltaY < 0) this.stickToBottom = false; }, { passive: true });
      this.scroller?.addEventListener('touchstart', event => { this.touchY = event.touches[0].clientY; }, { passive: true });
      this.scroller?.addEventListener('touchmove', event => { if (event.touches[0].clientY > this.touchY) this.stickToBottom = false; this.touchY = event.touches[0].clientY; }, { passive: true });
      this.scroller?.addEventListener('scroll', () => {
        this.stickToBottom = this.scroller.scrollHeight - this.scroller.scrollTop - this.scroller.clientHeight < 100;
      });
      window.DemoTaskStatus?.attach(this);
      this.render();
      host.addEventListener('click', event => this.action(event));
      this.setupReplyTools();
      const updateDocumentNames=()=>{for(const button of this.host.querySelectorAll('[data-chat-action="material-preview"][data-material-key]')){
        const message=this.session.messages.find(item=>item.id===button.closest('[data-message-id]')?.dataset.messageId),file=message?.reply?.libraryFiles?.find(item=>item.key===button.dataset.materialKey);if(!file)continue;
        const shown=ArtifactVersions.displayFile(file),label=button.querySelector('.chat-file-title');if(label)label.textContent=shown.title||shown.name;button.setAttribute('aria-label',`查看文件：${shown.title||shown.name} V${shown.version||1}`);
      }};
      window.addEventListener('storage',event=>{if(event.key===ArtifactVersions.namesKey)updateDocumentNames()});
      window.addEventListener('demo-document-name-changed',updateDocumentNames);
      this.setupLeadWindowHelp();
      this.setupTurnNavigation();
      this.setupMessageMenu();
      this.restoreArtifactEdit();
      this.resumeGeneration();
      window.addEventListener('pageshow',event=>{if(event.persisted){this.render();this.restoreArtifactEdit()}});
      window.addEventListener('pagehide', () => { this.suspended = true; clearInterval(this.taskTimer); clearTimeout(this.timer); this.modelRun?.controller.abort(); if (this.busy) this.persist(); });
      window.addEventListener('pageshow', event => {
        if (event.persisted && this.suspended) { this.session = read().sessions.find(s=>s.id===this.session.id)||this.session; this.suspended = false; this.render(); this.resumeGeneration(); }
      });
    }
    setupLeadWindowHelp(){
      const close=()=>this.host.querySelectorAll('.chat-lead-window-help[open]').forEach(help=>help.open=false);
      const fit=help=>{
        if(!help.open||!help.isConnected)return;
        const panel=help.querySelector('p'),anchor=help.querySelector('summary'),card=help.closest('.chat-lead-window'),recent=help.closest('.chat-lead-recent');
        const box=card.getBoundingClientRect(),bounds=recent.getBoundingClientRect(),trigger=anchor.getBoundingClientRect(),scale=box.width/card.offsetWidth;
        const margin=24*scale,width=Math.min(520*scale,bounds.width-margin*2),left=Math.max(bounds.left+margin,Math.min(trigger.left,bounds.right-margin-width));
        panel.style.width=width/scale+'px';panel.style.left=(left-box.left)/scale+'px';
        const screen=this.host.closest('.design-screen'),article=help.closest('.chat-answer').getBoundingClientRect(),header=screen?.querySelector('[data-name="Header"]')?.getBoundingClientRect(),composer=screen?.querySelector('.s149')?.getBoundingClientRect();
        const viewport=window.visualViewport,topLimit=Math.max(article.top+8*scale,header?.bottom||0,viewport?.offsetTop||0)+8*scale;
        const bottomLimit=Math.min(article.bottom-8*scale,composer?.top||innerHeight,viewport?viewport.offsetTop+viewport.height:innerHeight)-8*scale;
        panel.style.maxHeight=Math.max(44*scale,bottomLimit-topLimit)/scale+'px';
        const height=panel.getBoundingClientRect().height;
        let top=trigger.bottom+12*scale;
        if(top+height>bottomLimit)top=trigger.top-12*scale-height;
        top=Math.max(topLimit,Math.min(top,bottomLimit-height));panel.style.top=(top-box.top)/scale+'px';
      };
      document.addEventListener('click',event=>{
        const help=event.target.closest?.('.chat-lead-window-help');
        this.host.querySelectorAll('.chat-lead-window-help[open]').forEach(open=>{if(open!==help)open.open=false});
        if(help&&this.host.contains(help)&&event.target.closest('summary'))requestAnimationFrame(()=>fit(help));
      });
      document.addEventListener('keydown',event=>{if(event.key==='Escape')close()});
      this.scroller?.addEventListener('scroll',close,{passive:true});window.addEventListener('resize',close);
    }
    restoreArtifactEdit(){
      let selected;try{selected=JSON.parse(sessionStorage.getItem('demo-artifact-edit'));if(!selected||selected.sessionId!==this.session.id)return;sessionStorage.removeItem('demo-artifact-edit')}catch{return}
      const message=this.session.messages.find(m=>m.id===selected.messageId),file=message?.reply?.libraryFiles?.find(f=>f.key===selected.key);
      if(!file||ArtifactVersions.isDeleted(file)){this.onError('这个版本已不可用，请重新选择');return}
      this.setQuote({artifactEdit:true,sessionId:this.session.id,messageId:message.id,title:file.title+' · V'+file.version,text:file.title+' · V'+file.version,context:{...message.reply.context,artifact:{id:file.artifactId,key:file.key,version:file.version}},reply:structuredClone(message.reply)});
      this.stickToBottom=true;this.scrollToLatest();
      if(typeof selected.request==='string'&&selected.request.trim()){
        this.artifactRequestHandled=true;
        if(!this.submit(selected.request)){
          const input=document.querySelector('.message-input');if(input){input.value=selected.request;input.dispatchEvent(new Event('input',{bubbles:true}))}
          this.onError(this.busy?'当前回答仍在生成，修改要求已保留，请稍后发送':'修改要求未发送，已保留输入内容，请重试');
        }
      }
    }
    resumeGeneration() {
      clearTimeout(this.timer);
      const pending = this.session.messages.find(m => ['pending', 'streaming'].includes(m.state));
      if (!pending) { this.onBusy(false); return; }
      if (pending.state === 'streaming') { this.onBusy(true); this.stream(pending); }
      else this.finish(pending, 450);
    }
    get busy() { return this.session.messages.some(m => ['pending', 'streaming'].includes(m.state)); }
    openEvidence(message, trigger, full = false) {
      const reply = DemoChat.normalizeReply(message.reply);
      const citation = reply.citations?.find(item => item.id === trigger.dataset.evidenceId && item.docKey === trigger.dataset.documentKey);
      if (!citation) return this.onError('当前权限下无法查看这项依据');
      const document = window.SalesDialogue?.getEvidence(citation.id, full, citation.docKey);
      if (!document) return this.onError('当前权限下无法查看这项依据');
      if (!this.evidenceOverlay) {
        const overlay = window.document.createElement('div');
        overlay.className = 'ui-overlay knowledge-overlay'; overlay.hidden = true;
        overlay.innerHTML = '<button class="overlay-backdrop" data-evidence-action="close" aria-label="关闭原文依据遮罩"></button><aside class="source-sheet knowledge-sheet" role="dialog" aria-modal="true" aria-labelledby="knowledge-evidence-title" tabindex="-1"><i class="source-handle" aria-hidden="true"></i><header class="source-header"><h2 id="knowledge-evidence-title">原文依据</h2><button class="source-close" data-evidence-action="close" aria-label="关闭原文依据">×</button></header><div class="source-scroll knowledge-document"></div></aside>';
        this.host.closest('.design-screen').append(overlay);
        overlay.addEventListener('click', event => {
          const action = event.target.closest('[data-evidence-action]')?.dataset.evidenceAction;
          if (action === 'close') this.closeEvidence();
          if (action === 'full') this.openEvidence(this.evidenceMessage, this.evidenceTrigger, true);
        });
        window.document.addEventListener('keydown', event => {
          if (overlay.hidden) return;
          if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); this.closeEvidence(); }
          if (event.key === 'Tab') {
            const controls = [...overlay.querySelectorAll('button')].filter(node => node.getClientRects().length);
            const first = controls[1], last = controls.at(-1), focused = window.document.activeElement;
            if (event.shiftKey && (focused === first || focused === overlay.querySelector('aside'))) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && focused === last) { event.preventDefault(); first?.focus(); }
          }
        }, true);
        window.document.addEventListener('demo-back', event => {
          if (!overlay.hidden) { event.preventDefault(); this.closeEvidence(); }
        });
        this.evidenceOverlay = overlay;
      }
      const overlay = this.evidenceOverlay;
      this.evidenceMessage = message; this.evidenceTrigger = trigger;
      this.evidenceScrollTop ??= this.scroller?.scrollTop;
      if (overlay.hidden) {
        this.evidenceInert = [...new Set([...overlay.parentElement.children, ...window.document.querySelectorAll('.demo-nav,.nav-toggle')])].filter(node => node !== overlay).map(node => [node, node.inert]);
        this.evidenceInert.forEach(([node]) => { node.inert = true; });
      }
      overlay.querySelector('#knowledge-evidence-title').textContent = full ? '完整知识资料' : '原文依据';
      const body = overlay.querySelector('.knowledge-document');
      body.innerHTML = `<h3>${escape(document.title)}</h3><p class="knowledge-tag">${escape(document.id)}</p><dl class="knowledge-metadata">${[['版本', document.version], ['审核状态', document.status], ['有效期', `${document.starts}—${document.ends}`], ['适用范围', document.scope], ['资料来源', document.origin]].map(([key,value]) => `<div><dt>${escape(key)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>${document.parts.map(part => `<section class="knowledge-part${part.id === document.selected ? ' knowledge-part-selected' : ''}" data-section="${escape(part.id)}"><h4>${escape(part.title)}</h4><blockquote>${escape(part.text)}</blockquote></section>`).join('')}${full ? '' : '<button class="knowledge-full" data-evidence-action="full">查看完整资料</button>'}`;
      overlay.hidden = false;
      const selected = body.querySelector('.knowledge-part-selected');
      body.scrollTop = full && selected ? Math.max(0, selected.offsetTop - body.offsetTop - 16) : 0;
      if (!full) overlay.querySelector('aside').focus({ preventScroll: true });
      this.stickToBottom = false;
    }
    closeEvidence() {
      if (!this.evidenceOverlay || this.evidenceOverlay.hidden) return;
      this.evidenceOverlay.hidden = true;
      this.evidenceInert?.forEach(([node, inert]) => { node.inert = inert; });
      if (this.scroller && this.evidenceScrollTop !== undefined) this.scroller.scrollTop = this.evidenceScrollTop;
      this.evidenceScrollTop = undefined;
      if (this.evidenceTrigger?.isConnected) this.evidenceTrigger.focus({ preventScroll: true });
    }
    persist() { const saved = save(this.session); if (!saved) this.onError('浏览器存储不可用或空间不足，内容未能保存'); return saved; }
    enqueue(text) { if (this.busy) this.queue.push(text); else this.submit(text); }
    submit(text, attachments = [], options = {}) {
      text = text.trim();
      if ((!text && !attachments.length) || this.busy) return false;
      const previous = structuredClone(this.session);
      const voice = options.source === 'voice' ? window.VoiceUnderstanding?.understand(text, this.quoteDraft?.context||this.session.context) : null;
      const reference=this.quoteDraft?structuredClone(this.quoteDraft):null;
      const responseContext=reference?.context||this.session.context;
      const response = attachments.length ? {
        kind: 'answer', title: '附件已收到', paragraphs: [`已添加${attachments.length}个附件。`, '当前暂不支持自动解读附件内容；你可以把需要处理的文字粘贴到输入框中继续提问。'],
        context: { ...this.session.context, pending: null, journey: null, lastIntent: 'attachment' }, sources: [], followups: [],
      } : window.ArtifactVersions?.resolve(voice?.query||text,responseContext,this.session,reference)||quoteAnswer(voice?.query || text,reference,responseContext);
      this.session.messages.forEach(message => { if (message.reply?.kind === 'clarify') message.resolved = true; });
      this.session.messages.push({ id: id(), role: 'user', text, ...(reference?{reference}:{}), ...(voice ? { inputSource: 'voice', voice } : {}), ...(attachments.length ? { attachments } : {}) });
      const directVoice = window.VoiceUnderstanding?.canAnswerDirectly(voice, response);
      const message = { id: id(), role: 'assistant', reply: response, state: 'pending', ...(voice ? { voiceReply: true } : {}),
        ...(!attachments.length && !response.homeReply && !response.leadConversionReply && !directVoice && window.DemoUnderstanding?.enabled ? { modelRequest: { text, context: responseContext, ...(reference?{reference}:{} ) } } : {}) };
      this.session.messages.push(message);
      window.DemoTaskStatus?.ensure(message,this);
      window.DemoTaskStatus?.configure(message,this);
      this.session.context = message.reply.context;
      if (this.session.title === '新对话') this.session.title = (DemoAccess.titleText(text || attachments[0]?.name)||'附件消息').slice(0, 26);
      this.session.updated = Date.now();
      this.stickToBottom = true;
      if (!this.persist()) { this.session = previous; return false; }
      this.setQuote(null);this.render(); this.finish(message); return true;
    }
    finish(message, delay = message.voiceReply ? 0 : 550 + Math.random() * 300) {
      this.onBusy(true);
      if(navigator.onLine===false){window.DemoTaskStatus.fail(this,message,'offline');return;}
      window.DemoTaskStatus?.start(this,message);
      if(window.DemoTaskStatus)delay=DemoTaskStatus.delay(message,this);
      this.persist();
      clearTimeout(this.timer);
      this.timer = setTimeout(async () => {
        if(this.suspended||message.state!=='pending')return;
        if(navigator.onLine===false){DemoTaskStatus.fail(this,message,'offline');return;}
        if(window.DemoTaskStatus?.intercept(this,message))return;
        if (message.modelRequest && window.DemoUnderstanding?.enabled) {
          const run = { controller: new AbortController(), message };
          this.modelRun = run;
          const timeout = setTimeout(() => { run.timedOut = true; run.controller.abort(); }, 20000);
          try {
            const request = message.modelRequest;
            const result = await DemoUnderstanding.resolve(request.text, request.context, run.controller.signal);
            if (this.modelRun !== run || this.suspended || message.state !== 'pending') return;
            const interpreted = DemoUnderstanding.reply(result, request.context);
            if (message.regeneration) message.regeneration.nextReply = interpreted; else message.reply = interpreted;
            const index = this.session.messages.indexOf(message);
            const question = this.session.messages.slice(0, index).findLast(item => item.role === 'user');
            if (question) question.dialogueUnderstanding = result;
            this.session.context = interpreted.context;
            delete message.modelRequest;
          } catch {
            if (this.modelRun !== run || this.suspended || message.state !== 'pending' || run.controller.signal.aborted && !run.timedOut) return;
            delete message.modelRequest;
            this.onError('本地模型暂未响应，已使用原有演示规则处理');
          } finally {
            clearTimeout(timeout);
            if (this.modelRun === run) this.modelRun = null;
          }
        }
        if (message.regeneration) message.reply = message.regeneration.nextReply;
        clearInterval(this.taskTimer);
        message.state = 'streaming'; message.progress = 0;
        this.persist(); this.render(); this.stream(message);
      }, delay);
    }
    scrollToLatest() {
      if (!this.stickToBottom || !this.scroller) return;
      requestAnimationFrame(() => {
        if (this.stickToBottom) this.scroller.scrollTop = this.scroller.scrollHeight;
      });
    }
    prepare(message) {
      const node = this.host.querySelector(`[data-message-id="${message.id}"]`);
      const content = node?.querySelector('article, fieldset');
      if (!content) return [];
      const elements = [...content.children].flatMap(element => element.matches('.chat-answer-list') ? [...element.children] : [element]);
      const blocks = elements.map(element => {
        const text = /^(H2|P|LEGEND|LI)$/.test(element.tagName) ? element.textContent : null;
        const parts = [];
        if (text !== null) {
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode, characters = Array.from(node.data);
            parts.push({ node, characters }); node.data = '';
          }
        }
        element.hidden = true;
        return { element, text, parts, units: text === null ? 1 : Math.max(1, Array.from(text).length) };
      });
      node.querySelectorAll('button:not([data-task-retry])').forEach(button => { button.disabled = true; });
      this.applyProgress(blocks, message.progress || 0, message.state === 'streaming');
      if (message.state === 'interrupted') {
        const stopped = document.createElement('p');
        stopped.className = 'generation-stopped'; stopped.textContent = '已停止生成';
        node.append(stopped);
        if (!message.progress) node.querySelector('article, form').hidden = true;
      }
      return blocks;
    }
    applyProgress(blocks, progress, cursor) {
      this.cursor?.remove();
      let remaining = progress, lastText;
      for (const block of blocks) {
        const visible = Math.min(block.units, Math.max(0, remaining));
        const wasHidden = block.element.hidden;
        block.element.hidden = visible === 0;
        if (block.text !== null) {
          let characters = visible;
          for (const part of block.parts) {
            part.node.data = part.characters.slice(0, Math.max(0, characters)).join('');
            characters -= part.characters.length;
          }
          if (visible > 0) lastText = block.element;
        } else if (visible && wasHidden && cursor) block.element.classList.add('stream-reveal');
        if(block.element.matches('.chat-answer-actions'))block.element.hidden=true;
        remaining -= block.units;
      }
      const lists = new Set(blocks.map(block => block.element.closest('.chat-answer-list')).filter(Boolean));
      lists.forEach(list => { list.hidden = [...list.children].every(item => item.hidden); });
      if (cursor && lastText) {
        this.cursor = document.createElement('span');
        this.cursor.className = 'streaming-cursor'; this.cursor.setAttribute('aria-hidden', 'true');
        lastText.append(this.cursor);
      }
    }
    stream(message) {
      const blocks = this.plans.get(message.id) || this.prepare(message);
      const total = blocks.reduce((sum, block) => sum + block.units, 0);
      const tick = () => {
        if (message.state !== 'streaming') return;
        let offset = 0;
        const currentBlock = blocks.find(block => { offset += block.units; return offset > (message.progress || 0); });
        if (!currentBlock) {
          message.state = 'complete'; delete message.progress;
          window.DemoTaskStatus?.complete(this,message);
          if (message.regeneration) {
            delete message.regeneration;
            delete message.liked; delete message.disliked; delete message.feedback; delete message.feedbackDraft;
            if (this.session.messages.at(-1) === message) this.session.context = message.reply.context;
          }
          this.persist(); this.render(); this.onBusy(false);
          if (this.queue.length) this.submit(this.queue.shift());
          return;
        }
        const blockRemaining = offset - (message.progress || 0);
        let chunk = currentBlock.text === null ? 1 : Math.min((message.voiceReply ? 8 : 3) + Math.floor(Math.random() * 3), blockRemaining);
        if (currentBlock.text !== null) {
          const upcoming = Array.from(currentBlock.text).slice(currentBlock.units - blockRemaining, currentBlock.units - blockRemaining + chunk);
          const punctuation = upcoming.findIndex(char => /[。！？；，、：]/.test(char));
          if (punctuation >= 0) chunk = punctuation + 1;
        }
        message.progress = Math.min(total, (message.progress || 0) + chunk);
        this.applyProgress(blocks, message.progress, true);
        this.scrollToLatest();
        if (!this.lastSavedAt || performance.now() - this.lastSavedAt > 250) { this.persist(); this.lastSavedAt = performance.now(); }
        const shown = currentBlock.text === null ? '' : Array.from(currentBlock.text).slice(0, currentBlock.units - (offset - message.progress)).join('');
        const boundary = message.progress === offset;
        const pause = currentBlock.text === null ? 220 + Math.random() * 110
          : boundary ? 280 + Math.random() * 150
          : /[。！？；]$/.test(shown) ? 160 + Math.random() * 90
          : /[，、：]$/.test(shown) ? 110 + Math.random() * 50 : (message.voiceReply ? 40 : 80) + Math.random() * 35;
        this.timer = setTimeout(tick, pause);
      };
      tick();
    }
    stop() {
      clearInterval(this.taskTimer);
      const message = this.session.messages.find(m => ['pending', 'streaming'].includes(m.state));
      if (!message) return;
      clearTimeout(this.timer);
      this.modelRun?.controller.abort(); this.modelRun = null;
      if (message.modelRequest && !message.regeneration) {
        delete message.modelRequest;
        const previousContext = this.session.messages.slice(0, this.session.messages.indexOf(message)).findLast(item => item.role === 'assistant')?.reply.context || {};
        message.reply = { kind: 'answer', title: '已停止处理', paragraphs: [], context: { ...previousContext, lastIntent: 'interrupted' }, sources: [], followups: [] };
        this.session.context = previousContext;
      }
      if (message.regeneration) {
        const original = message.regeneration.original;
        delete message.regeneration; Object.assign(message, original);
        if (original.progress === undefined) delete message.progress;
      } else { message.state = 'interrupted'; message.progress ||= 0; }
      this.persist(); this.render(); this.onBusy(false);
    }
    renderHeading() {
      const heading=document.querySelector('.s52'),title=this.session.isMainChat?'主对话':this.session.customTitle||this.session.title||'新对话';if(heading){heading.textContent=title;heading.title=title}document.title=title+' · 迪客牛仔';
    }
    render() {
      const anchor = !this.stickToBottom && this.scroller ? [...this.host.querySelectorAll('[data-message-id]')].find(node => node.getBoundingClientRect().bottom > this.scroller.getBoundingClientRect().top) : null;
      const anchorId = anchor?.dataset.messageId, anchorTop = anchor?.getBoundingClientRect().top;
      const last = this.session.messages.at(-1);
      this.host.innerHTML = this.session.messages.length ? this.session.messages.map(message => {
        if (message.role === 'user') return `<div class="chat-user" data-input-source="${message.inputSource === 'voice' ? 'voice' : 'text'}" data-message-id="${escape(message.id)}">${message.attachments?.length ? `<div class="chat-user-attachments">${message.attachments.map(file => `<button type="button" data-chat-action="attachment" data-attachment-id="${escape(file.id)}" aria-label="下载附件：${escape(file.name)}">${file.type?.startsWith('image/') ? `<img data-attachment-id="${escape(file.id)}" alt="${escape(file.name)}">` : '<img src="assets/attachment-file.svg" alt="">'}<span>${escape(file.name)}</span></button>`).join('')}</div>` : ''}${message.reference?`<button type="button" class="chat-message-reference" data-chat-action="quote-source" aria-label="查看引用的回复"><span>${escape(message.reference.context?.artifact?DemoAccess.titleText(message.reference.title):message.reference.title)}</span>${message.reference.text?.trim()&&message.reference.text.replace(/\s/g,'')!==String(message.reference.title||'').replace(/\s/g,'')?`<small>${escape(message.reference.text)}</small>`:''}</button>`:''}${message.text ? `<p>${escape(message.text)}</p>` : ''}</div>`;
        if(message.state==='failed')return window.DemoTaskStatus.renderFailure(message,this);
        if (message.state === 'pending') return `${message.regeneration ? `<div class="chat-response" data-message-id="${escape(message.id)}">${this.renderReply(message)}</div>` : ''}${window.DemoTaskStatus.render(message,this)}`;
        return `<div class="chat-response" data-message-id="${escape(message.id)}" data-generation-state="${escape(message.state)}">${this.renderReply(message)}${last === message && message.state === 'complete' && !message.reply.unavailable && message.reply.followups?.length ? `<section class="followup-section"><h2>推荐追问</h2><div class="followup-options">${message.reply.followups.map(text => `<button data-chat-action="followup">${escape(text)}</button>`).join('')}</div></section>` : ''}</div>`;
      }).join('') : '<p class="chat-empty">开始一段新对话。你可以查询销量、对比车型，或整理客户跟进。</p>';
      if(this.session.branch){
        const target=this.host.querySelector(`[data-message-id="${this.session.branch.cutMessageId}"]`);
        if(target){
          const branch=this.session.branch,source=Conversation.list().find(session=>session.id===branch.sourceSessionId),title=source?.title||branch.sourceTitle||branch.baseTitle||'原对话';
          const href='conversation.html?session='+encodeURIComponent(branch.sourceSessionId)+'#message-'+encodeURIComponent(branch.sourceMessageId);
          const notice=document.createElement('div');notice.className='chat-branch-notice';notice.innerHTML=`<div class="chat-branch-divider"><span class="chat-branch-label"><span>分支来自：</span><a data-chat-action="branch-source" href="${escape(href)}" title="${escape(title)}">${escape(title)}</a></span></div>`;target.after(notice);
        }
      }
      this.renderHeading();
      window.AttachmentStorage?.hydrate(this.host);
      this.host.setAttribute('aria-busy', String(this.busy));
      this.plans = new Map();
      this.session.messages.filter(message => ['streaming', 'interrupted'].includes(message.state)||message.state==='failed'&&message.progress>0).forEach(message => {
        this.plans.set(message.id, this.prepare(message));
      });
      if (anchorId) {
        const replacement = this.host.querySelector(`[data-message-id="${anchorId}"]`);
        if (replacement) this.scroller.scrollTop += (replacement.getBoundingClientRect().top - anchorTop) / (parseFloat(getComputedStyle(document.querySelector('.design-screen')).zoom) || 1);
      }
      this.scrollToLatest();
      this.turnEntries=null;
      this.syncTurnNavigation?.();
    }
    renderChart(message) {
      const { chart } = message.reply;
      const label = escape(chart.labels.map((text, i) => text + ' ' + chart.values[i] + '辆').join('，'));
      if (chart.type === 'horizontal' || !chart.labels.every(text => /^\d+月$/.test(text))) {
        const horizontal = chart.type === 'horizontal';
        const max = Math.max(1, ...chart.values);
        return `<section class="chat-chart chat-horizontal${horizontal ? '' : ' chat-bar'}">${horizontal ? `<h3>${escape(chart.title || '车型交付分布')}</h3>` : ''}<div class="${horizontal ? 'chat-horizontal-rows' : 'chat-bars'}" role="img" aria-label="${label}">${chart.values.map((value, i) => `<div class="chat-horizontal-row${horizontal ? '' : ' chat-chart-column'}${i === chart.highlight ? ' is-highlight' : ''}"><span>${escape(chart.labels[i])}</span><div class="chat-horizontal-track"><i style="width:${value / max * 70}%"></i></div><strong>${escape(value)}辆${horizontal && chart.total ? `<small>${(value / chart.total * 100).toFixed(1)}%</small>` : ''}</strong></div>`).join('')}</div></section>`;
      }
      const max = Math.max(1, ...chart.values), rawStep = max / 4;
      const magnitude = 10 ** Math.floor(Math.log10(rawStep));
      const step = [1, 2, 5, 10].find(value => value >= rawStep / magnitude) * magnitude, ceiling = step * 4;
      const plotTop = 33.61, plotBottom = 525.61;
      const points = chart.values.map((value, i) => [43 + i * 595 / Math.max(1, chart.values.length - 1), plotBottom - value / ceiling * 492]);
      const curve = points.map(([x, y], i) => {
        if (!i) return `M ${x} ${y}`;
        const [previousX, previousY] = points[i - 1], middleX = (previousX + x) / 2;
        return `C ${middleX} ${previousY} ${middleX} ${y} ${x} ${y}`;
      }).join(' ');
      const last = points.at(-1);
      // Reserve only the extra axis space needed by large values; keep their full numbers.
      const tickLabels = Array.from({ length: 5 }, (_, i) => (ceiling - step * i).toFixed(0));
      const axisInset = Math.max(0, Math.max(...tickLabels.map(text => text.length)) * 12 - 36);
      return `<section class="chat-chart chat-trend"><h3>${escape(chart.title || `近${chart.labels.length}个月销量趋势`)}</h3><svg viewBox="${-axisInset} 0 ${651 + axisInset} 600" role="img" aria-label="${label}">
        <image class="trend-grid" href="assets/reply-trend-grid.svg" x="43" y="32.91" width="595" height="493.4"/>
        ${Array.from({ length: 5 }, (_, i) => `<text class="trend-y-label" x="36" y="${plotTop + i * 123}" text-anchor="end" dominant-baseline="middle">${tickLabels[i]}</text>`).join('')}
        <path class="trend-curve" d="${curve}" fill="none" stroke="#07b1c7" stroke-width="2.4"/>
        <circle cx="${last[0]}" cy="${last[1]}" r="8" fill="#07b1c7"/>
        ${chart.labels.map((text, i) => `<text class="trend-x-label" x="${43 + i * 595 / Math.max(1, chart.labels.length - 1)}" y="547.61" text-anchor="${i === 0 ? 'start' : i === chart.labels.length - 1 ? 'end' : 'middle'}" dominant-baseline="middle">${escape(text)}</text>`).join('')}
      </svg></section>`;
    }
    renderReply(message) {
      const r = DemoChat.normalizeReply(message.reply);
      if(r.storeOutcome)return window.DemoTaskStatus.renderOutcome(r);
      if (r.kind === 'clarify') return `<form class="clarification-card" data-clarification="${escape(message.id)}">
        <fieldset ${message.resolved ? 'disabled' : ''}><legend>${escape(r.question)}</legend><p class="clarification-hint">${escape(r.multiple ? '请选择两款车型，选满后自动发送；也可以直接输入需要对比的车型。' : r.hint)}</p>
        <div class="clarification-options">${r.options.map(text => `<button type="button" data-chat-action="select" aria-pressed="false">${escape(text)}</button>`).join('')}</div>
        ${message.resolved ? '<p class="clarification-resolved">已补充 / 已继续对话</p>' : ''}</fieldset></form>`;
      const actionsMarkup = `<div class="chat-answer-actions" data-name="AnswerActions" data-current="${message === this.session.messages.findLast(item=>item.role==='assistant')}" ${message.state==='complete'&&message===this.session.messages.findLast(item=>item.role==='assistant')?'':'hidden'}>
          <button data-chat-action="copy" aria-label="复制回答"><img src="assets/conversation-1dd93.svg" alt=""></button>
          <button data-chat-action="like" aria-label="赞同回答" aria-pressed="${Boolean(message.liked)}"><img src="assets/${message.liked ? 'feedback-selected.svg' : 'conversation-47792.svg'}" alt=""></button>
          <button data-chat-action="dislike" aria-label="不满意" aria-pressed="${Boolean(message.disliked)}"><img src="assets/${message.disliked ? 'feedback-selected.svg' : 'conversation-47792.svg'}" alt=""></button>
          <button data-chat-action="share" aria-label="分享回答"><img src="assets/conversation-f917c.svg" alt=""></button>
          <button data-chat-action="more" aria-label="更多操作" aria-haspopup="dialog" aria-expanded="false"><img src="assets/reply-more.svg" alt=""></button>
          <button data-chat-action="regenerate" aria-label="重新生成回答" ${this.busy ? 'disabled' : ''}><img src="assets/conversation-0a9d0.svg" alt=""></button>
        </div>`;
      if(r.leadSummary)return `<article tabindex="0" class="chat-answer chat-answer-lead" data-name="Article" aria-label="${escape(r.title)}">${leadSummaryMarkup(r.leadSummary)}${actionsMarkup}</article>`;
      const rawTableMarkup = r.rows && !r.profile ? `<div class="chat-table-wrap${r.artifactReply&&r.headers.length>3?' artifact-table-wide':''}"><table><thead><tr>${r.headers.map(text => `<th>${escape(text)}</th>`).join('')}</tr></thead><tbody>${r.rows.map(row => `<tr>${row.map(text => `<td>${/^[-+]?\d+(?:[,.]\d+)*%?$/.test(String(text)) ? `<strong>${escape(text)}</strong>` : emphasisMarkup(text, r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
      const explanation=r.salesAnalysis?salesNotes(r.salesAnalysis):null;
      const metadata=explanation?salesMetadata(explanation):null;
      const artifactNotice=r.context?.artifact&&['这些内容已经在文档中','当前文档未产生新版本'].includes(r.title);
      const tableMarkup=r.salesAnalysis&&rawTableMarkup?`<section class="chat-table-card" aria-label="月度零售销量表格"><div class="chat-table-toolbar"><span>表格</span><div><button type="button" data-chat-action="table-copy" aria-label="复制表格"><img src="assets/96cd7.svg" alt=""></button><button type="button" data-chat-action="table-expand" aria-label="展开表格"><img src="assets/table-expand.svg" alt=""></button></div></div>${rawTableMarkup}</section>`:rawTableMarkup;
      return `<article tabindex="0" class="chat-answer${r.leadConversionReply?' chat-answer-lead':''}${r.progressCard?' chat-answer-target':''}${r.salesAnalysis?' chat-answer-sales':''}${r.artifactReply?' chat-answer-artifact':''}${r.context?.homeScenario?.key==='hanChampion'?' chat-answer-han':''}${r.unavailable ? ' chat-answer-unavailable' : ''}${r.profile ? ' chat-answer-champion' : ''}${r.chart?.labels.every(text => /^\d+月$/.test(text)) ? ' chat-answer-trend' : ''}" data-name="Article"${r.progressCard?` aria-label="${escape(r.title)}"`:''}>
        ${r.profile ? `<header class="chat-champion-profile">${r.profile.avatar ? `<img class="chat-champion-avatar" src="${escape(r.profile.avatar)}" alt="${escape(r.profile.name)}头像">` : `<span class="chat-champion-avatar chat-avatar-initial avatar-tone-${Number.isInteger(r.profile.avatarTone) && r.profile.avatarTone >= 0 && r.profile.avatarTone < 6 ? r.profile.avatarTone : 0}" aria-hidden="true">${escape((r.profile.name || '访').slice(0, 1))}</span>`}<div class="chat-profile-info"><div class="chat-profile-heading"><h2>${escape(r.profile.name)}</h2><span class="chat-profile-badge"><img src="assets/conversation-d3bb4.svg" alt="">${escape(r.profile.badge)}</span></div><p class="chat-profile-store">${escape(r.profile.store)}</p>${r.profile.role && r.profile.role !== '销售顾问' ? `<p class="chat-person-role">${escape(r.profile.role)}${r.profile.tenure ? ` · 入职约${escape(r.profile.tenure)}` : ''}</p>` : ''}</div></header>` : r.progressCard ? '' : metadata ? headingMarkup(r.title) : artifactNotice ? `<h3 class="chat-notice-heading">${escape(r.title)}</h3>` : `<h2>${escape(r.title)}</h2>`}
        ${paragraphMarkup(r.paragraphs, r)}

        ${r.outcomeActions?.length ? `<div class="followup-options unavailable-options" aria-label="可用操作">${r.outcomeActions.map(text=>`<button data-chat-action="followup">${escape(text)}</button>`).join('')}</div>` : ''}
        ${r.unavailable && message === this.session.messages.at(-1) ? `<div class="followup-options unavailable-options" aria-label="可以尝试的问题">${r.followups.map(text => `<button data-chat-action="followup">${escape(text)}</button>`).join('')}</div>` : ''}
        ${r.contextLabel ? `<p class="chat-answer-note">${escape(r.contextLabel)}</p>` : ''}
        ${r.rationale ? `<p class="chat-answer-note">${escape(r.rationale)}</p>` : ''}
        ${r.quote ? `<section class="chat-script">${r.quoteLabel ? `<h3>${escape(r.quoteLabel)}</h3>` : ''}<blockquote>${emphasisMarkup(r.quote, r, true)}</blockquote><button class="chat-copy-script" data-chat-action="copy-script"><img src="assets/96cd7.svg" alt="">复制话术</button></section>` : ''}
        ${r.citations?.length ? `<div class="chat-citations">${r.citations.map(citation => `<button class="chat-citation" data-chat-action="citation" data-evidence-id="${escape(citation.id)}" data-document-key="${escape(citation.docKey)}"><img src="assets/cff1a.svg" alt=""><span>[${escape(citation.number)}] ${escape(citation.label)}</span><span aria-hidden="true">›</span></button>`).join('')}</div>` : ''}
        ${r.afterCitation ? `<p class="chat-paragraph">${emphasisMarkup(r.afterCitation, r)}</p>` : ''}
        ${r.quoteNote ? `<p class="chat-answer-note">${escape(r.quoteNote)}</p>` : ''}
        ${r.nextStep ? `<section class="chat-next-step"><h3>下一步</h3><p class="chat-paragraph">${emphasisMarkup(r.nextStep, r, true)}</p></section>` : ''}
        ${r.notice ? `<p class="chat-answer-note">${escape(r.notice)}</p>` : ''}
        ${r.profile?.fields?.length ? `<dl class="chat-person-facts">${r.profile.fields.map(field => `<div><dt>${escape(field.label)}</dt><dd>${escape(field.value)}</dd></div>`).join('')}</dl>` : ''}
        ${r.progressCard ? targetProgressMarkup(r) : ''}
        ${r.metrics?.length ? `<div class="chat-metrics">${r.metrics.map(([value, label]) => `<div data-metric-kind="${/环比|增长|差值/.test(label) ? 'change' : 'value'}"><strong${/^[+-]?\d+(?:\.\d+)?%$/.test(String(value)) ? ' class="metric-percentage"' : ''}>${metricMarkup(value)}</strong><span>${metricLabelMarkup(r.chart?.labels.every(text => /^\d+月$/.test(text)) ? label.replace('6个月累计（辆）', '累计销量').replace('月均销量（辆）', '月均销量').replace(/（辆）$/, '') : label)}</span></div>`).join('')}</div>` : ''}
        ${r.chart ? this.renderChart(message) : ''}
        ${r.chart?.note ? `<p class="chat-paragraph">${emphasisMarkup(r.chart.note, r)}</p>` : ''}
        ${r.libraryImage && /^assets\/(?:conversation-materials\/zhou-champion\.svg|library-materials\/material-\d{2}\.webp|album-samples\/IMG_\d+\.PNG|library-samples\/(?:champion-current|champion-previous|model-deliveries|test-drive|followup-checklist)\.webp)$/.test(r.libraryImage.src) ? `<figure class="chat-library-image"><button type="button" data-chat-action="material-preview" data-material-key="${escape(r.libraryImage.key||r.libraryImage.src.split('/').pop().replace(/\.\w+$/,''))}" aria-label="查看图片：${escape(r.libraryImage.name)}"><img width="${Number.isFinite(r.libraryImage.width)&&r.libraryImage.width>0?r.libraryImage.width:720}" height="${Number.isFinite(r.libraryImage.height)&&r.libraryImage.height>0?r.libraryImage.height:720}" src="${escape(r.libraryImage.src)}" alt="${escape(r.libraryImage.name)}" loading="eager" decoding="async"></button><figcaption>${escape(r.libraryImage.name)}<small class="chat-image-version">V${r.libraryImage.version||1} · ${escape(ArtifactVersions.formatTime(r.libraryImage.createdAt||message.createdAt))}</small></figcaption></figure>` : ''}
        ${explanation ? `<div class="chat-sales-analysis">${salesScopeMarkup(metadata.period?['统计周期：'+metadata.period]:[])}${tableMarkup}${explanation.sections.map(section=>`<section class="chat-sales-section"><h3>${escape(section.title)}</h3>${paragraphMarkup(section.paragraphs,r)}${paragraphMarkup(section.items.map(text=>'• '+text),r)}</section>`).join('')}<p class="chat-paragraph">${emphasisMarkup(r.salesAnalysis.closing,r)}</p></div>` : ''}
        ${r.libraryFiles?.length&&message.state==='complete' ? `<div class="chat-reply-files">${r.libraryFiles.filter(file=>file.document&&file.artifactId||/^assets\/conversation-materials\/[a-z0-9-]+\.(pdf|csv)$/.test(file.url)).map(file=>{file=ArtifactVersions.displayFile(file);const deleted=window.ArtifactVersions?.isDeleted(file);return `<div class="chat-artifact-file"><button type="button" data-chat-action="material-preview" data-material-key="${escape(file.key)}" ${deleted?'disabled':''} aria-label="查看文件：${escape(file.title||file.name)} V${file.version||1}"><img src="${chatFileIcon(file)}" alt=""><span><strong><span class="chat-file-title">${escape(file.title||file.name)}</span></strong><small class="chat-file-meta">${ArtifactVersions.versionBadgeHTML(file.version)}<span class="chat-file-details">${deleted?'该版本已删除':`${escape(file.name.split('.').pop().toUpperCase())} · ${file.size?Math.max(1,Math.round(file.size/1024))+'KB · ':''}${escape(ArtifactVersions.formatTime(file.createdAt||message.createdAt))}`}</span></small></span></button></div>`}).join('')}</div>` : ''}
        ${!r.salesAnalysis ? tableMarkup : ''}
        ${r.sources.length ? `<section class="chat-source-disclosure"><button type="button" class="chat-sources" data-chat-action="sources" aria-controls="sources-${escape(message.id)}" aria-expanded="${this.expandedSources.has(message.id)}"><span><img src="assets/cff1a.svg" alt="">数据来源${r.progressCard?'':'·'+r.sources.length+'项'}</span><span><span class="source-toggle-label">${this.expandedSources.has(message.id) ? '收起' : '展开'}</span><img src="assets/289e6.svg" alt=""></span></button><ol class="chat-source-content" id="sources-${escape(message.id)}" ${this.expandedSources.has(message.id) ? '' : 'hidden'}>${r.sources.map((source, i) => `<li><h3>${String(i + 1).padStart(2, '0')} · ${escape(source.title)}</h3>${source.description.split('。').filter(Boolean).map(line => `<p>${escape(line)}</p>`).join('')}${source.updated?`<p>数据更新时间：${escape(source.updated)}</p>`:''}${source.url ? `<a href="${escape(source.url)}" target="_blank" rel="noopener noreferrer">查看公开来源 ↗</a>` : ''}</li>`).join('')}</ol></section>` : ''}
        ${actionsMarkup}
      </article>`;
    }
    updateFeedbackIcons(message, animate) {
      const article = this.host.querySelector(`[data-message-id="${message.id}"] article`);
      for (const kind of ['like', 'dislike']) {
        const control = article?.querySelector(`[data-chat-action="${kind}"]`);
        if (!control) continue;
        const selected = Boolean(message[kind === 'like' ? 'liked' : 'disliked']);
        control.setAttribute('aria-pressed', String(selected));
        control.querySelector('img').src = `assets/${selected ? 'feedback-selected.svg' : 'conversation-47792.svg'}`;
        control.classList.remove('feedback-pop');
        if (selected && animate === kind) {
          void control.offsetWidth; control.classList.add('feedback-pop');
          control.addEventListener('animationend', () => control.classList.remove('feedback-pop'), { once: true });
        }
      }
    }
    setFeedbackDraft(message, draft, restoreLike = false) {
      const selected = Boolean(draft.reasons.length || draft.comment.trim());
      const wasSelected = Boolean(message.disliked);
      message.disliked = selected;
      message.liked = selected ? false : restoreLike;
      if (selected) message.feedbackDraft = draft;
      else { delete message.feedbackDraft; delete message.feedback; }
      this.updateFeedbackIcons(message, selected && !wasSelected ? 'dislike' : null);
      this.persist();
    }
    setupMessageMenu(){
      this.messageMenu=document.createElement('dialog');this.messageMenu.className='message-action-menu reply-more-menu';this.messageMenu.setAttribute('aria-label','消息操作');this.messageMenu.innerHTML='<div class="message-menu-content"><div class="history-context-actions"></div></div>';document.body.append(this.messageMenu);
      const close=()=>{if(this.messageMenu.open)this.messageMenu.close();this.messageMenuId=null};
      this.messageMenu.addEventListener('pointerdown',()=>{this.messageMenuOpeningGesture=false});
      this.messageMenu.addEventListener('click',async event=>{
        if(this.messageMenuOpeningGesture){this.messageMenuOpeningGesture=false;event.preventDefault();return}
        const button=event.target.closest('[data-message-action]');if(!button){if(event.target===this.messageMenu)close();return}if(button.disabled)return;
        const message=this.session.messages.find(m=>m.id===this.messageMenuId),action=button.dataset.messageAction;if(!message)return;close();
        if(message.role==='assistant'){
          const source=this.host.querySelector(`[data-message-id="${message.id}"] [data-chat-action="${action}"]`);
          if(source){await this.action({target:source,preventDefault(){}});return}
          this.moreMessageId=message.id;await this.action({target:button,event,preventDefault(){}});this.moreMessageId=null;return;
        }
        if(action==='copy'||action==='share'){
          try{if(action==='share'&&navigator.share&&(!navigator.canShare||navigator.canShare({text:message.text})))await navigator.share({text:message.text});else{await navigator.clipboard.writeText(message.text||'');this.onError(action==='copy'?'已复制问题':'问题已复制，可粘贴分享')}}catch(error){if(error.name!=='AbortError')this.onError('操作未完成，请重试')}return;
        }
        if(action==='followup'){
          document.dispatchEvent(new CustomEvent('demo-quote-select'));const index=this.session.messages.indexOf(message),context=structuredClone(this.session.messages[index+1]?.reply?.context||this.session.context||{}),reply={title:'用户问题',paragraphs:[message.text||'附件提问'],context};
          this.setQuote({sessionId:this.session.id,messageId:message.id,title:'用户问题',text:message.text||'附件提问',context,reply});document.querySelector('.message-input').focus({preventScroll:true});this.stickToBottom=true;this.scrollToLatest();return;
        }
        if(action==='delete'){
          if(this.busy)return;const previous=this.session.messages,index=previous.indexOf(message);this.session.messages=previous.filter(m=>m.id!==message.id).map(m=>m===previous[index+1]&&m.role==='assistant'?{...m,questionDeleted:true}:m);
          if(!this.persist()){this.session.messages=previous;return}this.render();this.onError('已删除该条消息');
        }
      });
      this.messageMenu.addEventListener('cancel',()=>{this.messageMenuId=null});
      let press,suppress;
      const cancel=()=>{if(press)clearTimeout(press.timer);press=null};
      const target=event=>{if(event.target.closest('button,a,input,textarea,.followup-section'))return null;const node=event.target.closest('.chat-user,.chat-response');if(!node)return null;const message=this.session.messages.find(m=>m.id===node.dataset.messageId);return message&&(message.role==='user'||message.state==='complete')?{node,message}:null};
      this.host.addEventListener('pointerdown',event=>{cancel();if(!event.isPrimary||event.button!==0)return;const selected=target(event);if(!selected)return;press={x:event.clientX,y:event.clientY,id:event.pointerId,timer:setTimeout(()=>{suppress={id:selected.message.id,until:performance.now()+900};window.getSelection()?.removeAllRanges();this.openMessageMenu(selected.message,selected.node,event.clientX,event.clientY);this.messageMenuOpeningGesture=true;cancel()},450)}});
      this.host.addEventListener('pointermove',event=>{if(press&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>10)cancel()},{passive:true});
      for(const name of ['pointerup','pointercancel'])document.addEventListener(name,cancel,{passive:true});
      this.scroller?.addEventListener('scroll',cancel,{passive:true});
      this.host.addEventListener('contextmenu',event=>{const selected=target(event);if(!selected)return;event.preventDefault();cancel();if(!this.messageMenu.open)this.openMessageMenu(selected.message,selected.node,event.clientX,event.clientY)});
      this.host.addEventListener('click',event=>{if(suppress&&performance.now()<suppress.until&&event.target.closest('[data-message-id]')?.dataset.messageId===suppress.id){event.preventDefault();event.stopImmediatePropagation()}suppress=null},true);
      window.addEventListener('resize',()=>{cancel();close()});window.addEventListener('pagehide',()=>{cancel();close()});document.addEventListener('visibilitychange',()=>{if(document.hidden){cancel();close()}});
    }
    openMessageMenu(message,node,x,y){
      this.closeReplyMenu();this.closeTurnPreview?.();this.messageMenuId=message.id;
      const assistant=message.role==='assistant',items=assistant?[['copy','复制','conversation-1dd93.svg'],['like','点赞','conversation-47792.svg'],['dislike','不满意','conversation-47792.svg'],['reference','引用','reply-reference.svg'],['branch','创建分支','reply-create-branch-v2.svg'],['share','转发','conversation-f917c.svg'],['regenerate','重新生成','conversation-0a9d0.svg'],...(message.reply?.unavailable?[['delete','删除','history-menu-trash.svg']]:[])]:[['copy','复制','conversation-1dd93.svg'],['followup','追问','reply-reference.svg'],['share','分享','conversation-f917c.svg'],['delete','删除','history-menu-trash.svg']];
      const list=this.messageMenu.querySelector('.history-context-actions');list.innerHTML=items.map(([action,label,icon])=>`<button type="button" data-message-action="${action}" ${assistant?`data-chat-action="${action}"`:''} ${this.busy&&['regenerate','delete'].includes(action)?'disabled':''} ${['like','dislike'].includes(action)?`aria-pressed="${Boolean(message[action==='like'?'liked':'disliked'])}"`:''}><img src="assets/${icon}" alt=""><span>${label}</span></button>`).join('');
      const canvas=this.host.closest('.design-screen').getBoundingClientRect(),zoom=canvas.width/750,content=this.messageMenu.firstElementChild;content.style.zoom=zoom;content.style.width='520px';content.style.maxHeight=(innerHeight-32)/zoom+'px';content.style.setProperty('--context-target',44/zoom+'px');this.messageMenu.style.width=520*zoom+'px';this.messageMenu.showModal();
      const bounds=this.messageMenu.getBoundingClientRect();this.messageMenu.style.left=Math.max(canvas.left+24*zoom,Math.min(x,canvas.right-bounds.width-24*zoom))+'px';this.messageMenu.style.top=Math.max(16,Math.min(y,innerHeight-bounds.height-16))+'px';
    }
    setupTurnNavigation(){
      const screen=this.host.closest('.design-screen');
      this.turnRail=document.createElement('button');this.turnRail.type='button';this.turnRail.className='turn-navigation';this.turnRail.hidden=true;
      this.turnRail.setAttribute('aria-label','浏览当前对话');this.turnRail.setAttribute('aria-expanded','false');screen.append(this.turnRail);
      this.bottomButton=document.createElement('button');this.bottomButton.type='button';this.bottomButton.className='chat-jump-bottom';this.bottomButton.hidden=true;this.bottomButton.setAttribute('aria-label','回到底部');this.bottomButton.innerHTML='<img src="assets/chat-jump-bottom.svg" alt="">';screen.append(this.bottomButton);
      this.bottomButton.onclick=()=>{this.closeTurnPreview();this.stickToBottom=true;this.scroller.scrollTop=this.scroller.scrollHeight;this.syncTurnNavigation()};
      this.turnPreview=document.createElement('button');this.turnPreview.type='button';this.turnPreview.className='turn-preview';this.turnPreview.hidden=true;this.turnPreview.setAttribute('aria-label','定位到预览对话');this.turnPreview.innerHTML='<strong></strong><span></span>';screen.append(this.turnPreview);
      const close=()=>{this.turnGesture=null;this.turnPreview.hidden=true;this.turnRail.classList.remove('is-scrubbing');this.turnRail.setAttribute('aria-expanded','false');this.paintTurnMarks(this.turnActive||0)};
      this.closeTurnPreview=close;
      const select=y=>{
        const marks=[...this.turnRail.children];if(!marks.length)return;
        const closest=marks.reduce((best,n)=>Math.abs(n.getBoundingClientRect().top+n.getBoundingClientRect().height/2-y)<Math.abs(best.getBoundingClientRect().top+best.getBoundingClientRect().height/2-y)?n:best);
        const entries=this.turnEntries||[],count=entries.length,first=marks[0].getBoundingClientRect(),last=marks.at(-1).getBoundingClientRect(),index=count===marks.length?Number(closest.dataset.turnIndex):Math.max(0,Math.min(count-1,Math.round((y-first.top-first.height/2)/Math.max(1,last.top+last.height/2-first.top-first.height/2)*(count-1))));
        this.previewTurn(index);
      };
      this.turnRail.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0||this.turnRail.hidden)return;e.preventDefault();this.turnGesture={id:e.pointerId,y:e.clientY,moved:false};this.turnRail.setPointerCapture(e.pointerId)});
      this.turnRail.addEventListener('pointermove',e=>{const g=this.turnGesture;if(!g||g.id!==e.pointerId)return;if(Math.abs(e.clientY-g.y)>6)g.moved=true;if(g.moved)select(e.clientY)});
      this.turnRail.addEventListener('pointerup',e=>{const g=this.turnGesture;if(!g||g.id!==e.pointerId)return;const id=this.turnPreview.dataset.turnId;this.turnGesture=null;close();if(g.moved&&id)this.locateTurn(id)});
      this.turnRail.addEventListener('pointercancel',close);this.turnRail.addEventListener('lostpointercapture',()=>{if(this.turnGesture)close()});
      this.turnRail.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','Enter',' '].includes(e.key)){e.preventDefault();if(e.key==='Enter'&&!this.turnPreview.hidden){const id=this.turnPreview.dataset.turnId;close();this.locateTurn(id)}else this.previewTurn(Math.max(0,Math.min((this.turnEntries?.length||1)-1,(this.turnPreview.hidden?this.turnActive:this.turnPreviewIndex)+(e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0))))}else if(e.key==='Escape')close()});
      this.turnPreview.onclick=()=>{const id=this.turnPreview.dataset.turnId;close();this.locateTurn(id)};
      document.addEventListener('pointerdown',e=>{if(!this.turnRail.contains(e.target)&&!this.turnPreview.contains(e.target))close()},{capture:true});
      let frame;const update=()=>{if(frame)return;frame=requestAnimationFrame(()=>{frame=0;this.syncTurnNavigation()})};
      const readingKey='demo-turn-reading-'+this.session.id;let savedReading;try{savedReading=JSON.parse(sessionStorage.getItem(readingKey))}catch{}
      this.scroller?.addEventListener('scroll',()=>{try{sessionStorage.setItem(readingKey,JSON.stringify({scroll:this.scroller.scrollTop}))}catch{}update()},{passive:true});
      if(savedReading&&Number.isFinite(savedReading.scroll)&&!location.hash)requestAnimationFrame(()=>requestAnimationFrame(()=>{this.stickToBottom=false;this.scroller.scrollTop=savedReading.scroll;update()}));
      this.scroller?.addEventListener('wheel',close,{passive:true});
      window.addEventListener('resize',()=>{close();update()});window.addEventListener('pagehide',close);
      document.addEventListener('focusin',update);document.addEventListener('focusout',update);document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
      new ResizeObserver(update).observe(this.host);
      new MutationObserver(update).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','hidden','open']});this.syncTurnNavigation();
    }
    paintTurnMarks(index){
      const marks=[...this.turnRail.children];if(!marks.length)return;
      const nearest=marks.reduce((best,n)=>Math.abs(Number(n.dataset.turnIndex)-index)<Math.abs(Number(best.dataset.turnIndex)-index)?n:best);
      for(const mark of marks){const selected=mark===nearest,neighbor=Math.abs(marks.indexOf(mark)-marks.indexOf(nearest))===1;if(mark.classList.contains('is-current')!==selected)mark.classList.toggle('is-current',selected);if(mark.classList.contains('is-neighbor')!==neighbor)mark.classList.toggle('is-neighbor',neighbor)}
    }
    previewTurn(index){
      const entry=this.turnEntries?.[index];if(!entry)return;
      this.turnRail.classList.add('is-scrubbing');
      this.turnPreviewIndex=index;this.turnPreview.dataset.turnId=entry.id;
      this.turnPreview.querySelector('strong').textContent=entry.title;this.turnPreview.querySelector('span').textContent=entry.summary||'点击查看这一轮对话';
      this.turnPreview.hidden=false;this.turnRail.setAttribute('aria-expanded','true');this.paintTurnMarks(index);
      const screen=this.host.closest('.design-screen'),rect=screen.getBoundingClientRect(),zoom=rect.width/750,marks=[...this.turnRail.children],mark=marks.reduce((best,n)=>Math.abs(Number(n.dataset.turnIndex)-index)<Math.abs(Number(best.dataset.turnIndex)-index)?n:best),r=mark.getBoundingClientRect();
      const heading=screen.querySelector('.s51')?.getBoundingClientRect(),composer=document.querySelector('.s36')?.getBoundingClientRect(),height=this.turnPreview.getBoundingClientRect().height;
      const min=(heading?.bottom||rect.top)+16*zoom,max=(composer?.top||rect.bottom)-height-20*zoom;
      this.turnPreview.style.top=(Math.max(min,Math.min(r.top+r.height/2-height/2,max))-rect.top)/zoom+'px';
    }
    syncTurnNavigation(){
      if(!this.turnRail)return;
      const screen=this.host.closest('.design-screen'),messages=this.session.messages,turns=messages.filter(m=>m.role==='user');
      const blocked=screen.matches('.home-keyboard,.voice-review')||Boolean(screen.querySelector('.ui-overlay:not([hidden]),.voice-panel:not([hidden]),.voice-compact:not([hidden]),.attachment-panel:not([hidden])'))||Boolean(document.querySelector('dialog[open]'))||Boolean(document.activeElement?.matches('input,textarea'));
      const hidden=turns.length<4||blocked;if(this.turnRail.hidden!==hidden)this.turnRail.hidden=hidden;if(hidden&&!this.turnPreview.hidden)this.closeTurnPreview();
      const zoom=screen.getBoundingClientRect().width/750,heading=screen.querySelector('.s51')?.getBoundingClientRect(),top=(heading?.bottom||screen.getBoundingClientRect().top)+32*zoom;
      let active=0;turns.forEach((m,i)=>{const n=this.host.querySelector(`[data-message-id="${m.id}"]`);if(n?.getBoundingClientRect().top<=top)active=i});if(this.scroller&&this.scroller.scrollHeight-this.scroller.scrollTop-this.scroller.clientHeight<20)active=turns.length-1;this.turnActive=active;
      this.turnEntries=this.turnEntries||turns.map(m=>{const index=messages.indexOf(m),next=messages.slice(index+1).find(n=>n.role==='user'),end=next?messages.indexOf(next):messages.length,reply=messages.slice(index+1,end).find(n=>n.role==='assistant'&&n.state==='complete')?.reply;return{id:m.id,title:m.text||'附件提问',summary:reply?[...(reply.paragraphs||[]),reply.quote||reply.question||''].filter(Boolean).join('')||reply.title||'': '回复生成中…'}});
      const canvas=screen.getBoundingClientRect(),composer=document.querySelector('.s36')?.getBoundingClientRect(),quote=document.querySelector('.composer-quote:not([hidden])')?.getBoundingClientRect(),bottom=Math.min(composer?.top||canvas.bottom,quote?.top||canvas.bottom),regionTop=(heading?.bottom||canvas.top)+32*zoom,regionBottom=bottom-32*zoom;
      const available=Math.max(0,(regionBottom-regionTop)/zoom),height=Math.min(1000,available,Math.max(19,(turns.length-1)*34+19));
      this.turnRail.style.height=height+'px';this.turnRail.style.top=((regionTop-canvas.top)/zoom+height/2+Math.max(0,available-height)/2)+'px';
      const distance=this.scroller?this.scroller.scrollHeight-this.scroller.scrollTop-this.scroller.clientHeight:0,hideBottom=blocked||distance<=8||(this.bottomButton.hidden&&distance<80)||bottom-canvas.top<200*zoom;
      if(this.bottomButton.hidden!==hideBottom)this.bottomButton.hidden=hideBottom;
      this.bottomButton.style.top=((bottom-canvas.top)/zoom-104)+'px';this.bottomButton.style.setProperty('--bottom-hit',44/zoom+'px');
      const count=Math.min(turns.length,24,Math.max(1,Math.floor((height-19)/34)+1)),indices=Array.from({length:count},(_,i)=>Math.round(i*(turns.length-1)/Math.max(1,count-1))),signature=indices.join(',');
      if(this.turnRail.dataset.turns!==signature){this.turnRail.dataset.turns=signature;this.turnRail.innerHTML=indices.map(i=>`<i data-turn-index="${i}"></i>`).join('')}
      if(this.turnPreview.hidden)this.paintTurnMarks(active);
    }
    locateTurn(id){
      const question=this.host.querySelector(`[data-message-id="${id}"]`);if(!question)return;
      this.stickToBottom=false;const screen=this.host.closest('.design-screen'),zoom=screen.getBoundingClientRect().width/750,header=screen.querySelector('.s51')?.getBoundingClientRect();
      this.scroller.scrollTop+=(question.getBoundingClientRect().top-(header?.bottom||screen.getBoundingClientRect().top)-24*zoom)/zoom;
      this.syncTurnNavigation();
    }
    setupReplyTools(){
      this.moreMenu=document.createElement('dialog');this.moreMenu.className='reply-more-menu';this.moreMenu.setAttribute('aria-label','回复更多操作');
      this.moreMenu.innerHTML='<div class="reply-more-content"><div class="history-context-actions reply-more-actions"><button type="button" data-chat-action="branch"><span>创建分支</span><img src="assets/reply-create-branch-v2.svg" alt=""></button><button type="button" data-chat-action="reference"><span>引用</span><img src="assets/reply-reference.svg" alt=""></button><button type="button" data-chat-action="delete" hidden><span>删除</span><img src="assets/history-menu-trash.svg" alt=""></button></div></div>';
      document.body.append(this.moreMenu);this.moreMenu.addEventListener('click',event=>{if(event.target.closest('[data-chat-action]'))this.action(event);else if(event.target===this.moreMenu)this.closeReplyMenu()});
      this.moreMenu.addEventListener('close',()=>{this.moreTrigger?.setAttribute('aria-expanded','false');this.moreMessageId=null});
      this.quoteCard=document.createElement('div');this.quoteCard.className='composer-quote';this.quoteCard.hidden=true;
      this.quoteCard.innerHTML='<span class="composer-quote-line"></span><button type="button" class="composer-quote-text" aria-label="查看引用的回复"></button><button type="button" class="composer-quote-remove" aria-label="取消引用"><img src="assets/quote-close.svg" alt=""></button>';
      const composer=document.querySelector('.s36');composer.parentElement.append(this.quoteCard);
      this.quoteCard.querySelector('.composer-quote-remove').onclick=()=>this.setQuote(null);this.quoteCard.querySelector('.composer-quote-text').onclick=()=>this.locateQuote(this.quoteDraft);
      window.addEventListener('resize',()=>this.closeReplyMenu());window.addEventListener('pagehide',()=>this.closeReplyMenu());
    }
    closeReplyMenu(){if(this.moreMenu?.open)this.moreMenu.close();this.moreTrigger?.setAttribute('aria-expanded','false')}
    openReplyMenu(message,button){
      const deleteButton=this.moreMenu.querySelector('[data-chat-action="delete"]');deleteButton.hidden=!message.reply?.unavailable;deleteButton.disabled=this.busy;
      this.closeReplyMenu();this.moreMessageId=message.id;this.moreTrigger=button;button.setAttribute('aria-expanded','true');this.moreMenu.showModal();
      const screen=this.host.closest('.design-screen'),canvas=screen.getBoundingClientRect(),zoom=canvas.width/750,rect=button.getBoundingClientRect();
      const content=this.moreMenu.querySelector('.reply-more-content');content.style.zoom=zoom;content.style.width='360px';content.style.setProperty('--context-target',44/zoom+'px');this.moreMenu.style.width=360*zoom+'px';
      const bounds=this.moreMenu.getBoundingClientRect(),gap=12*zoom;
      const left=Math.max(canvas.left+24*zoom,Math.min(rect.left,canvas.right-bounds.width-24*zoom)-32*zoom);
      const top=Math.max(12,rect.top-bounds.height-gap);
      content.style.transformOrigin='bottom left';
      this.moreMenu.style.left=left+'px';this.moreMenu.style.top=top+'px';
      DemoMotion.animate(content,[{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'scale(1)'}],150);
    }
    setQuote(reference){
      this.quoteDraft=reference;this.quoteCard.hidden=!reference;document.querySelector('.design-screen').classList.toggle('has-quote',Boolean(reference));
      const text=this.quoteCard.querySelector('.composer-quote-text');text.textContent=reference?.text||'';text.title=reference?.text||'';
    }
    locateQuote(reference){
      const target=reference&&this.host.querySelector(`[data-message-id="${reference.messageId}"] article,.chat-user[data-message-id="${reference.messageId}"]`);
      if(!target){this.onError('引用的回复暂时无法定位，已保留引用内容');return}this.host.querySelectorAll('.material-located').forEach(node=>node.classList.remove('material-located'));target.scrollIntoView({block:'center',behavior:'instant'});target.classList.add('material-located');setTimeout(()=>target.classList.remove('material-located'),1600);
    }
    async action(event) {
      const button = event.target.closest('[data-chat-action]');
      if (!button || button.matches(':disabled')) return;
      const message = this.session.messages.find(m => m.id === (button.closest('[data-message-id]')?.dataset.messageId||this.moreMessageId));
      const action = button.dataset.chatAction;
      const article=button.closest('article')||this.host.querySelector(`[data-message-id="${message?.id}"] article,[data-message-id="${message?.id}"] form`);
      if(action?.startsWith('table-')&&message?.reply?.rows){
        const {headers,rows}=message.reply;
        if(action==='table-copy'){try{await navigator.clipboard.writeText([headers,...rows].map(row=>row.join('\t')).join('\n'));this.onError('已复制表格')}catch{this.onError('复制未完成，请重试')}return}
        if(action==='table-expand'){
          const dialog=document.createElement('dialog');dialog.className='chat-table-preview';dialog.setAttribute('aria-label','表格预览');dialog.innerHTML='<header><h2>表格</h2><button type="button" aria-label="关闭表格预览"><img src="assets/preview-close.svg" alt=""></button></header><div class="chat-table-preview-scroll"></div>';
          const table=article.querySelector('.chat-table-wrap').cloneNode(true);dialog.querySelector('.chat-table-preview-scroll').append(table);document.body.append(dialog);
          const fit=()=>{const bounds=document.querySelector('.screen-shell').getBoundingClientRect();Object.assign(dialog.style,{left:bounds.left+'px',top:Math.max(0,bounds.top)+'px',width:bounds.width+'px',height:Math.min(bounds.height,innerHeight-Math.max(0,bounds.top))+'px'});table.style.zoom=bounds.width/750;table.style.width='750px'};fit();window.addEventListener('resize',fit);dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{window.removeEventListener('resize',fit);dialog.remove();button.focus({preventScroll:true})},{once:true});dialog.showModal();return;
        }
      }
      if(action==='delete'){
        if(!message?.reply?.unavailable||this.busy)return;
        const previousMessages=this.session.messages,previousContext=this.session.context;
        this.session.messages=previousMessages.filter(item=>item.id!==message.id);
        this.session.context=this.session.messages.findLast(item=>item.role==='assistant'&&item.reply)?.reply.context||{};
        if(!this.persist()){this.session.messages=previousMessages;this.session.context=previousContext;return}
        this.closeReplyMenu();if(this.quoteDraft?.messageId===message.id)this.setQuote(null);this.turnEntries=null;this.render();this.onError('已删除该条回复');return;
      }
      if(action==='more'){if(message?.state==='complete')this.openReplyMenu(message,button);return}
      if(action==='reference'){
        if(message?.state!=='complete')return;this.closeReplyMenu();document.dispatchEvent(new CustomEvent('demo-quote-select'));
        const reply=structuredClone(message.reply);this.setQuote({sessionId:this.session.id,messageId:message.id,title:reply.title||'历史回复',text:(reply.paragraphs||[]).join('\n')||reply.title,context:structuredClone(reply.context||{}),reply});
        const input=document.querySelector('.message-input');input.focus({preventScroll:true});this.stickToBottom=true;this.scrollToLatest();return;
      }
      if(action==='quote-source'){this.locateQuote(message?.reference);return}
      if(action==='branch'){
        if(this.branchCreating||message?.state!=='complete')return;
        this.branchCreating=true;button.disabled=true;this.closeReplyMenu();
        try{const branch=Conversation.branch(this.session.id,message.id);for(const key of ['demo-pending-message','demo-pending-attachments','demo-pending-input-source'])sessionStorage.removeItem(key);await DemoMotion.navigate('conversation.html?branch='+encodeURIComponent(branch.id)+'#message-'+branch.branch.cutMessageId)}
        catch{this.branchCreating=false;button.disabled=false;this.onError('分支创建失败，请重试')}
        return;
      }
      if(action==='branch-source'){
        event.preventDefault();const source=this.session.branch;
        if(!source||!Conversation.list().some(session=>session.id===source.sourceSessionId)){this.onError('来源对话已删除，当前分支仍可继续聊天');return}
        Conversation.activate(source.sourceSessionId);await DemoMotion.navigate(button.href);return;
      }
      if(action==='artifact-history'){location.assign('library.html?conversation='+encodeURIComponent(this.session.id)+'&versions='+encodeURIComponent(button.dataset.materialKey)+'#files');return}
      if(action==='material-preview'){
        const file=Boolean(button.closest('.chat-reply-files')),returnTo=location.pathname+location.search+location.hash;
        if(file&&message?.reply?.libraryFiles?.some(item=>item.key===button.dataset.materialKey&&ArtifactVersions.isDeleted(item))){this.onError('这个版本已删除，请查看其他版本');return;}
        if(file&&this.scroller){try{sessionStorage.setItem('demo-turn-reading-'+this.session.id,JSON.stringify({scroll:this.scroller.scrollTop}))}catch{}}
        const destination='library.html?conversation='+encodeURIComponent(this.session.id)+'&preview='+encodeURIComponent(button.dataset.materialKey)+(file?'&from=chat&returnTo='+encodeURIComponent(returnTo)+'#files':'#images');
        if(file&&window.DemoDocumentMotion){DemoDocumentMotion.open(destination);return;}location.assign(destination);return;
      }
      if (action === 'attachment') {
        try { await AttachmentStorage.download(button.dataset.attachmentId); } catch { this.onError('附件暂时无法打开，请重新添加'); }
      } else if (action === 'followup') this.submit(button.textContent);
      else if (action === 'citation') this.openEvidence(message, button);
      else if (action === 'copy-script') {
        const reply = DemoChat.normalizeReply(message.reply);
        if (!reply.quote) return this.onError('当前权限下无法复制这段话术');
        try { await navigator.clipboard.writeText(reply.quote); this.onError('已复制话术'); }
        catch { this.onError('当前浏览器未开放剪贴板权限'); }
      }
      else if (action === 'select') {
        if (this.busy) return;
        const form = button.closest('form'), multiple = message.reply.multiple;
        if (!multiple) { this.submit(button.textContent); return; }
        button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
        const selected = [...form.querySelectorAll('[aria-pressed="true"]')].map(b => b.textContent);
        if (selected.length === 2) this.submit(selected.join('、'));
      }
      else if (action === 'sources') {
        const expanded = button.getAttribute('aria-expanded') !== 'true';
        if (expanded) this.expandedSources.add(message.id); else this.expandedSources.delete(message.id);
        button.setAttribute('aria-expanded', String(expanded));
        button.querySelector('.source-toggle-label').textContent = expanded ? '收起' : '展开';
        const list = button.nextElementSibling;
        const currentStyle = getComputedStyle(list);
        const current = list.hidden ? { height: '0px', marginTop: '0px', paddingTop: '0px', opacity: 0 } : {
          height: currentStyle.height, marginTop: currentStyle.marginTop,
          paddingTop: currentStyle.paddingTop, opacity: currentStyle.opacity,
        };
        // Capture the visible frame before cancelling, so repeated taps reverse smoothly.
        list.getAnimations().forEach(animation => { animation.onfinish = null; animation.cancel(); });
        list.hidden = false;
        const style = getComputedStyle(list);
        const target = expanded ? { height: `${list.offsetHeight}px`, marginTop: style.marginTop, paddingTop: style.paddingTop, opacity: 1 }
          : { height: '0px', marginTop: '0px', paddingTop: '0px', opacity: 0 };
        this.stickToBottom = false;
        const buttonTop = button.getBoundingClientRect().top;
        const viewportTop = this.scroller?.getBoundingClientRect().top;
        if (!expanded && buttonTop < viewportTop) {
          const zoom = parseFloat(getComputedStyle(document.querySelector('.design-screen')).zoom) || 1;
          this.scroller.scrollTop += (buttonTop - viewportTop) / zoom;
        }
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
          list.hidden = !expanded; list.style.overflow = ''; list.sourceAnimation = null;
        } else {
          list.style.overflow = 'hidden';
          const animation = list.animate([current, target], { duration: 200, easing: 'ease-out' });
          list.sourceAnimation = animation;
          animation.onfinish = () => {
            if (list.sourceAnimation !== animation) return;
            list.hidden = button.getAttribute('aria-expanded') !== 'true';
            list.style.overflow = ''; list.sourceAnimation = null;
          };
        }
      }
      else if (action === 'copy') {
        try { await navigator.clipboard.writeText(article?.innerText||[message.reply?.title,...(message.reply?.paragraphs||[])].filter(Boolean).join('\n')); this.onError('已复制回答'); }
        catch { this.onError('当前浏览器未开放剪贴板权限'); }
      } else if (action === 'like') {
        message.liked = !message.liked;
        if (message.liked) {
          message.disliked = false;
          delete message.feedback; delete message.feedbackDraft;
        }
        this.updateFeedbackIcons(message, message.liked ? 'like' : null);
        this.persist();
        if (!button.closest('.chat-answer-actions')||button.closest('.chat-answer-actions').hidden) this.onError(message.liked ? '已赞同这条回答' : '已取消赞同');
      } else if (action === 'dislike') {
        // Opening the form alone is not negative feedback.
        this.onFeedback?.(message, !button.closest('.chat-answer-actions')||button.closest('.chat-answer-actions').hidden ? article : button);
      } else if (action === 'share') {
        const data = { title: message.reply.title, text: article?.innerText||[message.reply?.title,...(message.reply?.paragraphs||[])].filter(Boolean).join('\n') };
        try {
          if (navigator.share && (!navigator.canShare || navigator.canShare(data))) await navigator.share(data);
          else { await navigator.clipboard.writeText(data.text); this.onError('回答内容已复制，可粘贴分享'); }
        } catch (error) {
          if (error.name !== 'AbortError') this.onError('分享未完成，请使用复制按钮分享回答');
        }
      } else if (action === 'regenerate') {
        if (this.busy) return;
        if(message.questionDeleted){this.onError('原提问已删除，无法重新生成这条回答');return}
        if(message.reply.artifactReply){const file=message.reply.libraryFiles?.[0];if(!file||ArtifactVersions.isDeleted(file)){this.onError('这个版本已删除，无法重新生成');return}this.setQuote({sessionId:this.session.id,messageId:message.id,title:file.title+' · V'+file.version,text:file.title+' · V'+file.version,context:structuredClone(message.reply.context),reply:structuredClone(message.reply)});this.submit('重新生成这份文档');return}
        const index = this.session.messages.indexOf(message);
        const preceding = this.session.messages.slice(0, index);
        const question = preceding.findLast(item => item.role === 'user');
        if (!question) return;
        const context = question.reference?.context||preceding.findLast(item => item.role === 'assistant')?.reply.context || {};
        message.regeneration = { original: { reply: message.reply, state: message.state, ...(message.progress !== undefined ? { progress: message.progress } : {}) }, nextReply: question.attachments?.length ? { ...message.reply, context: { ...context, pending: null, journey: null, lastIntent: 'attachment' } } : question.dialogueUnderstanding && window.DemoUnderstanding ? DemoUnderstanding.reply(question.dialogueUnderstanding, context) : quoteAnswer(question.inputSource === 'voice' ? question.voice?.query || question.text : question.text,question.reference,context) };
        if (!question.attachments?.length && !message.regeneration.nextReply.homeReply && !message.regeneration.nextReply.leadConversionReply && !question.dialogueUnderstanding && window.DemoUnderstanding?.enabled) message.modelRequest = { text: question.text, context };
        message.state = 'pending'; delete message.progress; delete message.taskStatus;
        this.session.updated = Date.now();
        this.persist(); this.render(); this.finish(message);
      }
    }
  }
  read();
  return Conversation;
})();

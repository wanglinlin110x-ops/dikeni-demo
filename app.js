(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const nav = $('.demo-nav');
  const page = document.body.dataset.page;
  const isChatFlow = ['index', 'input', 'conversation'].includes(page);
  const fromRecent = page === 'conversation' && ['recent','main'].includes(new URLSearchParams(location.search).get('from'));
  let chat;
  let draftReady=false,draftKey;
  let attachments;
  let thinking = false;
  let activeOverlay;
  let overlayTrigger;
  let navigatingToChat = false;
  let feedbackMessage;
  let feedbackPreviousLike = false;
  let historyContext;
  const voiceInput = $('[data-name^="Text Input"]') ? new VoiceInput({
    root: $('.design-screen'), onSubmit: text => submitMessage(text, { source: 'voice' }), onError: toast, onStateChange: updateSend,
    onRecover: text => {
      const input = $('.message-input');
      if (input) { input.value = [input.value.trim(), text].filter(Boolean).join(' '); if (text.trim()) input.dataset.voiceDraft = input.value; else delete input.dataset.voiceDraft; updateSend(); if (voiceInput?.mode !== 'compact' || voiceInput.restoreKeyboard) input.focus(); }
    },
    onBeforeStart: () => { attachments?.close(false); if (chat?.busy) chat.stop(); },
  }) : null;
  if (isChatFlow) {
    setupOverlays();
    const accountName=$('.history-user>span');if(accountName)accountName.textContent=DemoAccess.displayName;
  }
  const activeLink = $(`a[href="${page}.html"]`, nav);
  activeLink?.setAttribute('aria-current', 'page');
  let toastTimer;
  function toast(message) {
    $('.toast').textContent = message;
    $('.toast').classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('.toast').classList.remove('visible'), 2400);
  }
  function interactive(element, action, label) {
    element.setAttribute('role', 'button');
    element.tabIndex = 0;
    if (label) element.setAttribute('aria-label', label);
    element.addEventListener('click', action);
    element.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); action(event); }
    });
  }
  $('.nav-toggle').onclick = () => nav.classList.toggle('open');
  if (page === 'conversation') {
    const button = $('[data-name="Button - 返回助手首页"]');
    if (button) { button.dataset.name = 'Button - 打开菜单'; button.querySelector('img').src = 'assets/home-menu-v2.svg'; }
  }
  $$('[data-name^="Button -"]').forEach(button => {
    const name = button.dataset.name;
    if (name.endsWith(':align')) return;
    interactive(button, async () => {
      if (/菜单/.test(name) && isChatFlow) openOverlay('history', button);
      else if (/更多|回答选项/.test(name)) nav.classList.toggle('open');
      else if (/返回/.test(name)) DemoMotion.back();
      else if (/发送/.test(name)) send();
      else if (/滚动/.test(name)) window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      else if (/复制/.test(name)) {
        try { await navigator.clipboard.writeText(button.closest('[data-name="Article"]')?.innerText || $('.design-screen').innerText); toast('已复制回答'); }
        catch { toast('当前浏览器未开放剪贴板权限'); }
      } else if (/不赞同|赞同/.test(name)) {
        const selected = button.classList.toggle('feedback-active');
        button.setAttribute('aria-pressed', String(selected));
        const icon = button.querySelector('img');
        if (icon) { icon.dataset.defaultSrc ||= icon.getAttribute('src'); icon.src = selected ? 'assets/5eff6.svg' : icon.dataset.defaultSrc; }
        toast(selected ? '已记录反馈' : '已取消反馈');
      }
      else if (/语音/.test(name)) {
        if (voiceInput) voiceInput.toggle();
        else toast('当前页面没有消息输入框');
      }
      else if (/附件/.test(name)) toast('附件功能将在后续版本接入');
      else if (/重新生成/.test(name)) toast('当前为预置回答，暂不支持重新生成');
      else if (/分享/.test(name)) toast('分享功能将在后续版本接入');
    }, name.replace('Button - ', ''));
  });
  if (voiceInput) {
    const microphone = $('[data-name="Button - 语音输入"]');
    microphone?.addEventListener('pointerdown', event => {
      voiceInput.restoreKeyboard = document.activeElement?.classList.contains('message-input');
      if (voiceInput.mode === 'compact') event.preventDefault();
    });
    voiceInput.bindPressGesture(microphone);
    voiceInput.bindModeSwitch($('[data-name="Button - 发送消息"], [data-name="Button - 发送"]'),
      () => !thinking && !chat?.busy && !activeOverlay && !navigatingToChat,
      mode => { syncVoiceComposer(); toast(mode === 'compact' ? '已切换为备选语音样式' : '已恢复当前语音样式'); });
  }
  document.addEventListener('demo-back', event => {
    if (voiceInput?.active) { event.preventDefault(); voiceInput.cancel(false); }
    else if (attachments && !attachments.panel.hidden) { event.preventDefault(); attachments.close(); }
    else if (activeOverlay) { event.preventDefault(); if (historyContext) closeHistoryContext(); else closeOverlay(); }
    else if (fromRecent) { event.preventDefault(); openOverlay('history', $('[data-name="Button - 打开菜单"]')); }
  });
  if (isChatFlow) {
    const screen = $('.design-screen');
    let swipe;
    screen.addEventListener('touchstart', event => {
      swipe = undefined;
      if (event.touches.length !== 1 || activeOverlay || voiceInput?.active || event.target.closest('input,textarea,button,a,[role="button"],.chat-table-card,.chat-table-wrap,table')) return;
      const touch = event.touches[0];
      swipe = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });
    screen.addEventListener('touchmove', event => {
      if (!swipe || event.touches.length !== 1) { swipe = undefined; return; }
      const dx = event.touches[0].clientX - swipe.x;
      const dy = event.touches[0].clientY - swipe.y;
      if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) { swipe = undefined; return; }
      if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.5 && (dx < 0 || page === 'index' || dx > 0 && swipe.x < 32)) event.preventDefault();
    }, { passive: false });
    screen.addEventListener('touchend', event => {
      const start = swipe; swipe = undefined;
      if (!start || !event.changedTouches.length || activeOverlay || voiceInput?.active) return;
      const dx = event.changedTouches[0].clientX - start.x;
      const dy = event.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) openOverlay('history', $('[data-name="Button - 打开菜单"]'));
      else if (dx > 0 && start.x < 32) DemoMotion.back();
    }, { passive: true });
    screen.addEventListener('touchcancel', () => { swipe = undefined; }, { passive: true });
  }
  $$('[data-name^="Text Input"]').forEach(wrapper => {
    const existing = wrapper.querySelector('.message-input');
    if (existing) { bindMessageInput(existing); return; }
    const original = wrapper.textContent.trim();
    const input = document.createElement(voiceInput?.mode === 'compact' ? 'textarea' : 'input');
    input.className = 'message-input';
    input.setAttribute('aria-label', '发送消息');
    input.setAttribute('inputmode', 'text');
    input.setAttribute('enterkeyhint', 'send');
    input.autocomplete = 'off';
    input.placeholder = original === '本月' ? '发消息或按住说话...' : original;
    input.value = original === '本月' ? original : '';
    wrapper.replaceChildren(input);
    bindMessageInput(input);
  });
  if (isChatFlow) attachments = new ComposerAttachments({ root: $('.design-screen'), onChange: updateSend, onError: toast, onOpen: () => voiceInput?.cancel(false) });
  function bindMessageInput(input) {
    if (input.tagName === 'TEXTAREA') input.rows = 1;
    voiceInput?.bindComposerHold(input);
    input.addEventListener('input', () => { delete input.dataset.voiceDraft; updateSend(); });
    input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing && !event.shiftKey) { event.preventDefault(); if (!chat?.busy) send(); } });
  }
  function syncVoiceComposer() {
    const input = $('.message-input');
    if (!input) return;
    const tag = voiceInput.mode === 'compact' ? 'TEXTAREA' : 'INPUT';
    if (input.tagName !== tag) {
      const replacement = document.createElement(tag.toLowerCase());
      for (const attr of input.attributes) replacement.setAttribute(attr.name, attr.value);
      replacement.value = input.value;
      input.replaceWith(replacement);
      bindMessageInput(replacement);
    }
    updateSend();
  }
  function saveComposerDraft(){
    if(!draftReady||!draftKey)return;
    const input=$('.message-input');if(!input)return;
    try{if(!input.value&&!attachments?.items.length)sessionStorage.removeItem(draftKey);else sessionStorage.setItem(draftKey,JSON.stringify({text:input.value,files:attachments?.items||[]}));}catch{/* Keep the live draft even when storage is unavailable. */}
  }
  function restoreComposerDraft(){
    if(!isChatFlow)return;
    draftKey='demo-composer-draft:'+DemoAccess.storageScope+':'+(chat?.session.id||'new');
    const input=$('.message-input');
    try{const saved=JSON.parse(sessionStorage.getItem(draftKey)||'null');if(saved&&input&&!input.value&&!attachments?.items.length){input.value=typeof saved.text==='string'?saved.text:'';if(Array.isArray(saved.files)&&attachments){attachments.items=saved.files.filter(file=>file&&typeof file.id==='string');attachments.render();}}}catch{}
    draftReady=true;updateSend();
  }
  window.addEventListener('pagehide',saveComposerDraft);
  function updateSend() {
    const input = $('.message-input');
    const button = $('[data-name="Button - 发送消息"], [data-name="Button - 发送"]');
    $('.design-screen')?.classList.toggle('voice-review', voiceInput?.mode === 'compact' && Boolean(input?.value.trim()));
    const enabled = Boolean(input?.value.trim() || attachments?.items.length) && !thinking && !voiceInput?.active && !attachments?.pending;
    if (button) {
      button.classList.toggle('is-stop', thinking);
      button.setAttribute('aria-label', thinking ? '停止生成' : '发送消息');
      button.classList.toggle('is-send-ready', enabled);
      button.style.backgroundColor = thinking ? '#07B1C7' : button.closest('.composer-attachments') ? 'transparent' : enabled ? '#07B1C7' : '#ddd';
      button.style.setProperty('--send-color', enabled ? '#07B1C7' : '#ddd');
      const icon = $('.s43 img', button);
      const asset = enabled ? 'assets/composer-send-enabled.svg' : 'assets/composer-send-disabled.svg';
      if (icon && icon.getAttribute('src') !== asset) icon.src = asset;
      button.setAttribute('aria-disabled', String(!enabled && !thinking));
    }
    saveComposerDraft();
  }
  function send() {
    const input = $('.message-input');
    if (chat?.busy) { chat.stop(); return; }
    if (voiceInput?.active) return;
    submitMessage(input?.value || '', input?.dataset.voiceDraft !== undefined && input.dataset.voiceDraft === input.value ? { source: 'voice' } : {});
  }
  async function submitMessage(text, options = {}) {
    const message = text.trim();
    if ((!message && !attachments?.items.length) || thinking || navigatingToChat || attachments?.pending) return;
    const files = attachments?.items.map(item => ({ ...item })) || [];
    voiceInput?.cancel(false);
    const input = $('.message-input');
    input?.blur();
    let staged = false;
    const pendingKeys = ['demo-pending-message', 'demo-pending-input-source', 'demo-pending-attachments'];
    let previousPending;
    try {
      if (page === 'conversation') {
        if (chat.submit(message, files, options)) { input.value = ''; delete input.dataset.voiceDraft; attachments?.clear(); }
        else {
          input.value = message;
          if (options.source === 'voice') input.dataset.voiceDraft = message;
          toast('消息未发送，已保留输入和附件，请检查浏览器存储后重试');
        }
      } else {
        navigatingToChat = true;
        previousPending = pendingKeys.map(key => sessionStorage.getItem(key));
        staged = true;
        sessionStorage.setItem(pendingKeys[0], message);
        sessionStorage.setItem(pendingKeys[1], options.source === 'voice' ? 'voice' : 'text');
        sessionStorage.setItem(pendingKeys[2], JSON.stringify(files));
        if (['index', 'input'].includes(page)) ChatConversations.create({}, { requireSave: true });
        else if (['answer', 'trend', 'analysis'].includes(page)) ChatConversations.create({ network: 'wangchao', personId: 'dynasty-li', period: '2026年10月', scope: '全国门店', lastIntent: 'rank' }, { requireSave: true });
        await DemoMotion.navigate('conversation.html');
        if(input)input.value='';
        attachments?.clear();
      }
    } catch {
      navigatingToChat = false;
      if (staged) pendingKeys.forEach((key, index) => {
        try { if (previousPending[index] === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, previousPending[index]); } catch { /* Preserve input even if browser storage is entirely unavailable. */ }
      });
      if (input) { input.value = message; if (options.source === 'voice') input.dataset.voiceDraft = message; }
      toast('消息未发送，已保留输入。请检查浏览器存储空间或权限后重试');
    }
    updateSend();
  }
  document.addEventListener('demo-quote-select',()=>{attachments?.close(false);voiceInput?.cancel(false)});
  updateSend();
  function updateSuggestionIcon(button) {
    const icon = $('.s29', button);
    if (!icon) return;
    const text = button.dataset.question || button.textContent.trim();
    const curatedIcon = window.HomeReplies?.pages.flat().includes(text) ? HomeReplies.iconFor(text) : null;
    if (curatedIcon) { icon.className = 's29 suggestion-icon home-figma-icon'; icon.setAttribute('aria-hidden', 'true'); const image = document.createElement('img'); image.alt = ''; image.src = `assets/${curatedIcon}`; icon.replaceChildren(image); return; }
    // Icon names refer to the supplied Figma 41:13116 minimal outlined library.
    // Specific intents precede generic sales/customer terms.
    const iconFiles = {"User": "simple-a1133.svg", "LineChart": "simple-2983b.svg", "Car": "simple-b9004.svg", "Comment": "simple-a9335.svg", "Gift": "simple-e214c.svg", "BarChart": "simple-4fbb9.svg", "CheckList": "simple-3c9e5.svg", "Shop": "simple-b91a8.svg", "FileText": "simple-0a943.svg", "Layers": "simple-68f3a.svg", "Bulb": "simple-6f2be.svg", "Search": "simple-cd5bc.svg", "PieChart": "simple-b72aa.svg", "Sliders": "simple-faed8.svg"};
    const rules = [
      [/材料|跟进|记录|进展|示例/, 'FileText'],
      [/趋势|增长走势|近.*个月/, 'LineChart'],
      [/经验|方法|技巧/, 'Bulb'],
      [/冠军|销冠|最好|TOP\s*1|第一/i, 'User'],
      [/完成率|成交率|转化率/, 'CheckList'],
      [/占比|分布|结构/, 'PieChart'],
      [/配置|核心.*差异/, 'Sliders'],
      [/竞品|前脸/, 'Search'],
      [/库存|现车/, 'Layers'],
      [/门店|区域|战区/, 'Shop'],
      [/置换|补贴|权益|优惠|金融/, 'Gift'],
      [/车型|动力|Z9|N9|同价位/, 'Car'],
      [/销量|订单|交付|复盘/, 'BarChart'],
      [/客户|异议|有点贵|怎么接|话术/, 'Comment'],
    ];
    const name = rules.find(([pattern]) => pattern.test(text))?.[1] || 'Comment';
    icon.classList.remove('suggestion-emoji'); icon.classList.add('suggestion-icon');
    delete icon.dataset.emoji; icon.dataset.icon = name;
    icon.setAttribute('aria-hidden', 'true');
    const image = document.createElement('img'); image.alt = '';
    image.src = `assets/${iconFiles[name]}`;
    icon.replaceChildren(image);
  }
  $$('[data-name="Section - 推荐问题"] .s28').forEach(updateSuggestionIcon);
  const suggestionPages = window.HomeReplies?.pages || [[],[]];
  const homeQuestions = $$('[data-name="Section - 推荐问题"] .s28');
  const suggestionsKey = 'demo-home-recommendations-state';
  let suggestionPage = 0;
  try {
    const saved = JSON.parse(sessionStorage.getItem(suggestionsKey) || 'null');
    if (saved?.version === 2 && (saved.page === 0 || saved.page === 1)) suggestionPage = saved.page;
  } catch { /* Both pages still work without session storage. */ }
  function renderSuggestions() {
    homeQuestions.forEach((button, index) => {
      const text = suggestionPages[suggestionPage][index];
      const label = $('[data-name="Text"] p', button) || $('[data-name="Text"]', button);
      if (!label) return;
      button.dataset.question = text;
      label.textContent = window.DemoText?.format(text) || text;
      updateSuggestionIcon(button);
    });
    try { sessionStorage.setItem(suggestionsKey, JSON.stringify({ version: 2, page: suggestionPage })); } catch { /* Storage is optional. */ }
  }
  if (homeQuestions.length) renderSuggestions();
  const routes = text => /增长|原因|成交|经验/.test(text) ? 'analysis.html' : /趋势|6个月|6 个月/.test(text) ? 'trend.html' : 'conversation.html';
  $$('[data-name="Button"]').forEach(button => {
    const text = button.textContent.trim();
    if (text === '换一换') interactive(button, () => {
      suggestionPage = (suggestionPage + 1) % suggestionPages.length;
      renderSuggestions();
    });
    else if (text === '确定' || text === '跳过') interactive(button, () => toast(text === '确定' ? '已选择对比范围' : '已跳过范围选择'));
    else if (text === '重新生成') interactive(button, () => toast('当前为预置回答，暂不支持重新生成'));
    else if (!['图表', '表格'].includes(text)) interactive(button, () => {
      if (isChatFlow || ['answer', 'trend', 'analysis'].includes(page)) {
        submitMessage(button.textContent.trim());
      } else DemoMotion.navigate(routes(button.textContent.trim()));
    });
  });
  $$('[data-name="Field Set"]').forEach(field => {
    const options = $$('[data-name="Text"]', field).filter(element => ['全国门店', '粤桂琼战区', '腾势坪山4S店'].includes(element.textContent.trim()));
    options.forEach((option, index) => {
      option.setAttribute('aria-pressed', String(index === 0));
      interactive(option, () => options.forEach(item => { const selected = item === option; item.classList.toggle('selected-option', selected); item.setAttribute('aria-pressed', String(selected)); }));
    });
  });
  const chart = $('[data-node-id="1:117"]');
  if (chart) {
    const original = chart.innerHTML;
    const tabs = $$('[data-name="Button"]').filter(button => ['图表', '表格'].includes(button.textContent.trim()));
    tabs.forEach(tab => interactive(tab, () => {
      const isTable = tab.textContent.trim() === '表格';
      chart.innerHTML = isTable ? '<table class="inline-table"><thead><tr><th>车型</th><th>销量</th><th>占比</th></tr></thead><tbody><tr><td>汉 DM-i</td><td>19辆</td><td>50.0%</td></tr><tr><td>宋 PLUS DM-i</td><td>11辆</td><td>28.9%</td></tr><tr><td>秦 PLUS DM-i</td><td>6辆</td><td>15.8%</td></tr><tr><td>其他</td><td>2辆</td><td>5.3%</td></tr></tbody></table>' : original;
      DemoMotion.animate(chart, [{ opacity: .4 }, { opacity: 1 }], 180);
      tabs.forEach(item => { item.style.backgroundColor = item === tab ? '#efedf2' : 'transparent'; item.setAttribute('aria-pressed', String(item === tab)); });
    }));
  }
  $$('[data-name="Sources"]').forEach(source => {
    if (page === 'conversation') {
      source.setAttribute('aria-haspopup', 'dialog');
      source.setAttribute('aria-expanded', 'false');
      interactive(source, () => openOverlay('sources', source), '展开数据来源');
    } else interactive(source, () => toast('当前为设计示例，数据来源尚未接入'));
  });
  function setupOverlays() {
    const host = $('.design-screen');
    const history = document.createElement('div');
    history.className = 'ui-overlay history-overlay';
    history.dataset.overlay = 'history';
    history.hidden = true;
    history.innerHTML = `<button class="overlay-backdrop" aria-label="关闭侧边栏"></button>
      <aside class="history-panel" role="dialog" aria-modal="true" aria-labelledby="history-title" tabindex="-1">
        <div class="history-content">
          <header class="history-heading"><h2 id="history-title"><img class="history-wordmark" src="assets/history-wordmark.svg" alt="迪客牛仔"></h2><button class="history-search" type="button" aria-label="搜索对话"><img src="assets/history-search.svg" alt=""></button></header>
          <nav class="history-list" aria-label="对话列表">
            <div class="history-primary"><button class="history-main"><span class="history-mascot" aria-hidden="true"><span class="history-mascot-background"></span><span class="history-mascot-crop"><img class="history-mascot-image" src="assets/history-mascot.png" alt=""></span></span>主对话</button>
            <button class="history-library"><span class="history-library-icon"><img src="assets/history-library-rounded.svg" alt=""></span>资料库</button><button class="history-project" hidden><img src="assets/history-project-folder.svg" alt="">项目</button></div><img class="history-divider" src="assets/history-divider.svg" alt="">
            <div class="history-pinned-list"></div>

          </nav>
        </div>
        <div class="history-footer"><div class="history-new-row"><button class="history-new">新建对话</button></div><div class="history-account"><div class="history-user"><i class="history-avatar account-avatar" role="img" aria-label="用户头像"><img src="assets/account-avatar-person.svg" width="72" height="67" alt=""></i><span>仰望厂端超级管理员</span></div><button class="history-settings" type="button" aria-label="设置"><img src="assets/history-settings.svg" alt=""></button></div></div>
      </aside><div class="overlay-status" aria-hidden="true"></div><div class="overlay-home-indicator" aria-hidden="true"></div>`;
    const feedback = document.createElement('div');
    feedback.className = 'ui-overlay feedback-overlay';
    feedback.dataset.overlay = 'feedback';
    feedback.hidden = true;
    feedback.innerHTML = `<button class="overlay-backdrop" aria-label="关闭回答反馈遮罩"></button>
      <form class="feedback-sheet" role="dialog" aria-modal="true" aria-labelledby="feedback-title" tabindex="-1">
        <header class="feedback-header"><h2 id="feedback-title">回答反馈</h2><button class="feedback-close" type="button" aria-label="关闭回答反馈"><img src="assets/ab4c6.svg" alt=""></button></header>
        <p class="feedback-prompt">哪里需要改进？请选择原因或补充说明。</p>
        <div class="feedback-reasons" aria-label="反馈原因">${['没有解决问题', '回答不相关', '信息不准确', '格式有问题', '内容不当'].map(reason => `<button type="button" aria-pressed="false">${reason}</button>`).join('')}</div>
        <textarea class="feedback-comment" aria-label="其他原因或补充说明" placeholder="其他原因或补充说明" maxlength="1000"></textarea>
        <button class="feedback-submit" type="submit" disabled>提交反馈</button>
      </form>`;
    const context = document.createElement('section');
    context.className = 'history-context'; context.hidden = true;
    context.innerHTML = `<button class="history-context-veil" aria-label="关闭对话操作"></button>
      <div class="history-context-panel" role="dialog" aria-modal="true" aria-label="对话操作" tabindex="-1">
        <div class="history-context-preview"><img src="assets/f56ba.png" alt=""><span></span></div>
        <div class="history-context-actions">
          <button data-history-action="pin"><span>置顶</span><img src="assets/history-menu-top.svg" alt=""></button>
          <button data-history-action="rename"><span>编辑对话名称</span><img src="assets/history-menu-edit.svg" alt=""></button>
          <button data-history-action="share"><span>分享对话</span><img src="assets/history-menu-share.svg" alt=""></button>
          <button data-history-action="delete"><span>从对话列表删除</span><img src="assets/history-menu-trash.svg" alt=""></button>
        </div>
        <form class="history-rename" hidden><label for="history-title-input">编辑对话名称</label><input id="history-title-input" aria-label="对话名称" maxlength="60" autocomplete="off"><div><button type="button" data-history-action="cancel-rename">取消</button><button type="submit">保存</button></div></form>
      </div>`;
    history.append(context);
    host.append(history, feedback);
    $('.history-context-veil', context).addEventListener('click', closeHistoryContext);
    context.addEventListener('click', async event => {
      const action = event.target.closest('[data-history-action]')?.dataset.historyAction;
      if (!action || !historyContext) return;
      const session = ChatConversations.list().find(item => item.id === historyContext.id);
      if (!session) { closeHistoryContext(); refreshHistory(); return; }
      if (action === 'rename' || action === 'cancel-rename') {
        const editing = action === 'rename';
        $('.history-context-actions', context).hidden = editing;
        $('.history-rename', context).hidden = !editing;
        if (editing) { const input = $('input', context); input.value = session.title; input.dispatchEvent(new Event('input')); input.focus(); input.select(); }
        else $('[data-history-action="rename"]', context).focus();
        positionHistoryContext();
      } else if (action === 'share') {
        const text = session.messages.map(message => {
          if (message.role === 'user') return `用户：${message.text}`;
          if (message.state !== 'complete') return '迪客牛仔：（回答未完成）';
          const r = message.reply;
          if (!r) return '';
          if (r.kind === 'clarify') return `迪客牛仔：${r.question}\n${r.options.join('、')}`;
          return `迪客牛仔：${[r.title, ...(r.paragraphs || []), r.quote, r.nextStep, ...(r.metrics || []).map(([value, label]) => `${label}：${value}`), ...(r.rows || []).map(row => row.join(' · ')), ...(r.chart ? r.chart.labels.map((label, i) => `${label}：${r.chart.values[i]}`) : [])].filter(Boolean).join('\n')}`;
        }).filter(Boolean).join('\n\n');
        const data = { title: session.title, text };
        try {
          if (navigator.share && (!navigator.canShare || navigator.canShare(data))) { await navigator.share(data); closeHistoryContext(); }
          else { await navigator.clipboard.writeText(`${session.title}\n\n${text}`); closeHistoryContext(); toast('已复制对话内容，可粘贴分享'); }
        } catch (error) { if (error.name !== 'AbortError') toast('分享未完成，请重试'); }
      } else if (action === 'pin') {
        if (!ChatConversations.update(session.id, { pinned: !session.pinned })) { toast('保存未完成，请重试'); return; }
        closeHistoryContext(); refreshHistory();
      } else if (action === 'delete') {
        const deletingCurrent = chat?.session.id === session.id;
        if (deletingCurrent && chat.busy) chat.stop();
        if (!ChatConversations.remove(session.id)) { toast('删除未完成，请重试'); return; }
        closeHistoryContext();
        if (deletingCurrent) { DemoMotion.navigate('index.html'); return; }
        refreshHistory(); $('.history-recent', history)?.focus({ preventScroll: true });
      }
    });
    $('input', context).addEventListener('input', () => { $('.history-rename [type="submit"]', context).disabled = !$('input', context).value.trim(); });
    $('.history-rename', context).addEventListener('submit', event => {
      event.preventDefault(); if (!historyContext || !$('input', context).value.trim()) return;
      if (!ChatConversations.update(historyContext.id, { title: $('input', context).value })) { toast('保存未完成，请重试'); return; }
      if(chat?.session.id===historyContext.id){const updated=ChatConversations.list().find(item=>item.id===historyContext.id);chat.session.title=updated.title;chat.session.customTitle=updated.customTitle;chat.renderHeading()}
      closeHistoryContext(); refreshHistory();
    });
    $$('.overlay-backdrop, .feedback-close', host).forEach(button => button.addEventListener('click', closeOverlay));
    const updateFeedbackSubmit = () => {
      $('.feedback-submit', feedback).disabled = !$('.feedback-reasons [aria-pressed="true"]', feedback) && !$('.feedback-comment', feedback).value.trim();
      saveFeedbackDraft();
    };
    $$('.feedback-reasons button', feedback).forEach(button => button.addEventListener('click', () => {
      button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
      updateFeedbackSubmit();
    }));
    $('.feedback-comment', feedback).addEventListener('input', updateFeedbackSubmit);
    $('.feedback-sheet', feedback).addEventListener('submit', event => {
      event.preventDefault();
      if (!feedbackMessage || $('.feedback-submit', feedback).disabled) return;
      feedbackMessage.feedback = {
        reasons: $$('.feedback-reasons [aria-pressed="true"]', feedback).map(button => button.textContent),
        comment: $('.feedback-comment', feedback).value.trim(), submittedAt: Date.now(),
      };
      feedbackMessage.disliked = true; feedbackMessage.liked = false;
      chat.updateFeedbackIcons(feedbackMessage);
      delete feedbackMessage.feedbackDraft; feedbackMessage = undefined;
      chat.persist(); closeOverlay(); toast('反馈已保存在当前浏览器');
    });
    $('.history-settings', history).addEventListener('click', () => {
      rememberSidebar('settings');
      sessionStorage.setItem('demo-settings-return',location.pathname.split('/').pop()+location.search);
      DemoMotion.navigate('settings.html');
    });
    $('.history-search', history).addEventListener('click', () => toast('对话搜索功能暂未开放'));
    $('.history-project', history).addEventListener('click', () => {
      rememberSidebar('project');
      sessionStorage.setItem('demo-project-return', location.pathname.split('/').pop() || 'index.html');
      DemoMotion.navigate('projects.html');
    });
    $('.history-library', history).addEventListener('click', () => {
      rememberSidebar('library');
      sessionStorage.setItem('demo-library-return', location.pathname.split('/').pop() || 'index.html');
      DemoMotion.navigate('library.html');
    });
    $('.history-main', history).addEventListener('click', () => {
      try{
        ChatConversations.openMain();
        selectSidebar('main');
        DemoMotion.navigate('conversation.html?main=1&from=main');
      }catch{toast('主对话未能打开，请检查浏览器存储后重试')}
    });
    DemoFontSize.updateButtons();
    $$('[data-font-size-toggle]', history).forEach(button => button.addEventListener('click', () => {
      if ((button.dataset.fontSizeToggle === 'large') !== DemoFontSize.isLarge()) DemoFontSize.toggle();
    }));
    $('.history-new', history).addEventListener('click', () => {
      selectSidebar('main');
      ChatConversations.create();
      sessionStorage.removeItem('demo-current-message');
      sessionStorage.removeItem('demo-pending-message');
      DemoMotion.navigate('index.html');
    });
    const recentList = document.createElement('div');
    recentList.className = 'history-recent-list';
    $('.history-list', history).append(recentList);
    $('.history-list', history).addEventListener('click', event => {
      const button = event.target.closest('[data-session-id]');
      if (button) selectSidebar('recent');
      if (!button) return;
      if (button.dataset.longPressed === 'true') { delete button.dataset.longPressed; return; }
      sessionStorage.setItem('demo-recent-sidebar-scroll', String($('.history-content', history).scrollTop));
      ChatConversations.activate(button.dataset.sessionId);
      DemoMotion.navigate('conversation.html?session='+encodeURIComponent(button.dataset.sessionId)+'&from=recent');
    });
    document.addEventListener('keydown', event => {
      if (!activeOverlay) return;
      if (event.key === 'Escape') { event.preventDefault(); if (historyContext) closeHistoryContext(); else closeOverlay(); }
      if (event.key === 'Tab') {
        const scope = historyContext ? $('.history-context', activeOverlay) : activeOverlay;
        const buttons = $$('button:not(:disabled), textarea, input', scope).filter(node => node.getClientRects().length && !node.closest('[inert]'));
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === $('[role="dialog"]', scope))) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    });
  }
  function selectSidebar(section) {
    sessionStorage.setItem('demo-sidebar-selected', section);
    for (const name of ['main','library','project','settings']) {
      const button = $(`.history-${name}`);
      if (name === section) button?.setAttribute('aria-current','page');
      else button?.removeAttribute('aria-current');
    }
  }
  function rememberSidebar(section) {
    selectSidebar(section);
    sessionStorage.setItem('demo-sidebar-return', JSON.stringify({page:location.pathname.split('/').pop(),section,scroll:$('.history-content').scrollTop}));
  }
  function restoreSidebar(event) {
    if (!isChatFlow) return;
    const hash = location.hash.match(/^#sidebar-(library|project|settings)$/);
    let saved;try { saved=JSON.parse(sessionStorage.getItem('demo-sidebar-return')); } catch {}
    const back = event?.persisted || performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
    if (!hash && !(back && saved?.page === location.pathname.split('/').pop())) return;
    selectSidebar(hash?.[1] || saved.section);
    if (activeOverlay?.dataset.overlay !== 'history') openOverlay('history', $('[aria-label="打开菜单"]'), true);
    if (saved?.page === location.pathname.split('/').pop()) $('.history-content').scrollTop=saved.scroll || 0;
  }
  async function openOverlay(name, trigger, immediate = false) {
    voiceInput?.cancel(false);
    if (name === 'history') { refreshHistory(); selectSidebar(sessionStorage.getItem('demo-sidebar-selected') || 'main'); }
    if (activeOverlay) await closeOverlay();
    overlayTrigger = trigger;
    activeOverlay = $(`[data-overlay="${name}"]`);
    if (!activeOverlay) return;
    $('.message-input')?.blur();
    $('.design-screen').firstElementChild.inert = true;
    nav.inert = true;
    $('.nav-toggle').inert = true;
    activeOverlay.hidden = false;
    if (name === 'history' && fromRecent) $('.history-content', activeOverlay).scrollTop = Number(sessionStorage.getItem('demo-recent-sidebar-scroll')) || 0;
    DemoMotion.overlay(activeOverlay, true, immediate);
    trigger?.setAttribute('aria-expanded', 'true');
    $('[role="dialog"]', activeOverlay).focus({ preventScroll: true });
  }
  function saveFeedbackDraft() {
    if (activeOverlay?.dataset.overlay !== 'feedback' || !feedbackMessage) return;
    const draft = {
      reasons: $$('.feedback-reasons [aria-pressed="true"]', activeOverlay).map(button => button.textContent),
      comment: $('.feedback-comment', activeOverlay).value,
    };
    chat?.setFeedbackDraft(feedbackMessage, draft, feedbackPreviousLike);
  }
  window.addEventListener('pagehide', saveFeedbackDraft);
  function closeOverlay() {
    if (!activeOverlay) return Promise.resolve();
    if (activeOverlay.closing) return activeOverlay.closing;
    saveFeedbackDraft();
    if (activeOverlay.dataset.overlay === 'feedback') {
      if (feedbackMessage?.disliked) toast('已记录这条回答的不满意反馈');
      feedbackMessage = undefined;
    }
    closeHistoryContext();
    if (activeOverlay.dataset.overlay === 'history' && /^#sidebar-/.test(location.hash)) history.replaceState(null,'',location.pathname+location.search);
    const overlay = activeOverlay;
    // Keep the page inert until the exiting panel is fully off screen.
    overlay.style.pointerEvents = 'none';
    overlay.closing = DemoMotion.overlay(overlay, false).then(() => {
    overlay.hidden = true;
    overlay.style.pointerEvents = '';
    $('.design-screen').firstElementChild.inert = false;
    nav.inert = false;
    $('.nav-toggle').inert = false;
    overlayTrigger?.setAttribute('aria-expanded', 'false');
    overlayTrigger?.focus({ preventScroll: true });
    activeOverlay = undefined;
    overlay.closing = undefined;
    });
    return overlay.closing;
  }
  function positionHistoryContext() {
    if (!historyContext) return;
    const screen = $('.design-screen'), panel = $('.history-context-panel');
    const zoom = screen.getBoundingClientRect().width / screen.offsetWidth;
    panel.style.setProperty('--context-target', `${44 / zoom}px`);
    const mobile = document.documentElement.classList.contains('mobile-layout') && matchMedia('(max-width:900px)').matches;
    const margin = mobile ? 24 : 104, bottom = mobile ? 24 : 88;
    const available = screen.getBoundingClientRect().height / zoom;
    panel.style.maxHeight = `${Math.max(120, available - margin - bottom)}px`;
    const y = (historyContext.trigger.getBoundingClientRect().top - screen.getBoundingClientRect().top) / zoom;
    panel.style.top = `${Math.max(margin, Math.min(y, available - panel.offsetHeight - bottom))}px`;
  }
  function openHistoryContext(sessionId, trigger) {
    const session = ChatConversations.list().find(item => item.id === sessionId);
    if (!session) return;
    closeHistoryContext();
    historyContext = { id: sessionId, trigger };
    const context = $('.history-context');
    $('.history-context-preview span', context).textContent = session.title;
    $('[data-history-action="pin"] span', context).textContent = session.pinned ? '取消置顶' : '置顶';
    $('.history-context-actions', context).hidden = false; $('.history-rename', context).hidden = true;
    $('.history-panel').inert = true; $('.history-overlay > .overlay-backdrop').inert = true;
    context.hidden = false; trigger.setAttribute('aria-expanded', 'true'); positionHistoryContext();
    DemoMotion.animate($('.history-context-panel'), [{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'scale(1)' }], 150);
    $('.history-context-panel').focus({ preventScroll: true });
  }
  function closeHistoryContext() {
    if (!historyContext) return;
    const trigger = historyContext.trigger;
    $('.history-context').hidden = true;
    $('.history-panel').inert = false; $('.history-overlay > .overlay-backdrop').inert = false;
    trigger.setAttribute('aria-expanded', 'false');
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
    historyContext = undefined;
  }
  function bindHistoryLongPress(button) {
    let timer, start;
    const cancel = () => { clearTimeout(timer); start = undefined; };
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      delete button.dataset.longPressed;
      start = { x: event.clientX, y: event.clientY };
      timer = setTimeout(() => {
        if (activeOverlay?.dataset.overlay !== 'history' || activeOverlay.hidden || activeOverlay.closing || !button.isConnected) return;
        button.dataset.longPressed = 'true'; openHistoryContext(button.dataset.sessionId, button);
      }, 450);
    });
    button.addEventListener('pointermove', event => { if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancel(); });
    ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach(name => button.addEventListener(name, cancel));
    button.addEventListener('contextmenu', event => { event.preventDefault(); cancel(); button.dataset.longPressed = 'true'; if (historyContext?.id !== button.dataset.sessionId) openHistoryContext(button.dataset.sessionId, button); });
    button.addEventListener('keydown', event => {
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) { event.preventDefault(); openHistoryContext(button.dataset.sessionId, button); }
    });
  }
  function refreshHistory() {
    const list = $('.history-recent-list');
    if (!list) return;
    list.replaceChildren();
    const pinned = $('.history-pinned-list'); pinned.replaceChildren();
    const allSessions = ChatConversations.list();
    const mainSession = allSessions.find(session=>session.isMainChat);
    const mainButton = $('.history-main');
    if(mainSession && mainButton){mainButton.dataset.sessionId=mainSession.id;window.DemoTaskStatus?.decorate(mainSession,mainButton);}
    const sessions = allSessions.filter(session=>!session.isMainChat);
    let previousGroup;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    sessions.forEach(session => {
      const date = new Date(session.updated || 0);
      const group = date >= today ? '今天' : '最近';
      if (!session.pinned && group !== previousGroup) {
        const heading = document.createElement('h3'); heading.className = 'history-date-group'; heading.textContent = group; list.append(heading); previousGroup = group;
      }
      const button = document.createElement('button');
      button.className = 'history-recent';
      button.dataset.sessionId = session.id;
      button.setAttribute('aria-label', session.title);
      const title = document.createElement('span'); title.className = 'history-session-title'; title.textContent = session.title;
      button.append(title);
      window.DemoTaskStatus?.decorate(session,button);
      if (session.id === ChatConversations.activeId()) { button.classList.add('selected'); button.setAttribute('aria-current', 'page'); }
      button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false');
      (session.pinned ? pinned : list).append(button);
      bindHistoryLongPress(button);
    });
    if (!sessions.length) {
      const empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = '暂无历史对话';
      list.append(empty);
    }
  }
  if (page === 'conversation') {
    const params=new URLSearchParams(location.search),requestedId=params.get('branch')||params.get('session');
    let mainSession;
    if(params.get('main')==='1'){try{mainSession=ChatConversations.openMain()}catch{mainSession={id:'main-chat-v1',isMainChat:true,title:'主对话',messages:[],context:{}};toast('主对话未能保存，请检查浏览器存储')}}
    else if(requestedId&&ChatConversations.list().some(session=>session.id===requestedId))ChatConversations.activate(requestedId);
    // Explicit review link opens the revised scenario without rewriting old turns.
    if (new URLSearchParams(location.search).get('preview') === 'champion-september') {
      ChatConversations.create();
      sessionStorage.removeItem('demo-pending-attachments');
      sessionStorage.setItem('demo-pending-message', '上个月王朝的销冠是谁？');
      history.replaceState(history.state, '', location.pathname + location.hash);
    }
    chat = new ChatConversations({
      session:mainSession,
      host: $('[data-node-id="9:1388"]'),
      onBusy: value => { thinking = value; updateSend(); },
      onError: toast,
      onFeedback: (message, trigger) => {
        feedbackMessage = message;
        feedbackPreviousLike = Boolean(message.liked);
        const feedback = $('[data-overlay="feedback"]');
        const saved = message.feedbackDraft || message.feedback;
        $$('.feedback-reasons button', feedback).forEach(button => button.setAttribute('aria-pressed', String(Boolean(saved?.reasons.includes(button.textContent)))));
        $('.feedback-comment', feedback).value = saved?.comment || '';
        $('.feedback-submit', feedback).disabled = !saved?.reasons.length && !saved?.comment.trim();
        openOverlay('feedback', trigger);
      },
    });
    selectSidebar(chat.session.isMainChat?'main':'recent');
    if(chat.session.isMainChat){$('.s52').textContent='主对话';document.title='主对话 · 迪客牛仔'}
    try {
      const pending = chat.session.isMainChat||chat.artifactRequestHandled ? null : sessionStorage.getItem('demo-pending-message');
      let files = [];
      try { files = chat.session.isMainChat||chat.artifactRequestHandled ? [] : JSON.parse(sessionStorage.getItem('demo-pending-attachments') || '[]'); } catch {}
      const source = chat.session.isMainChat||chat.artifactRequestHandled ? null : sessionStorage.getItem('demo-pending-input-source');
      if(!chat.session.isMainChat&&!chat.artifactRequestHandled)['demo-pending-message', 'demo-pending-attachments', 'demo-pending-input-source'].forEach(key => sessionStorage.removeItem(key));
      if ((pending || files.length) && !chat.submit(pending || '', files, { source })) {
        const input = $('.message-input');
        input.value = pending || '';
        if (source === 'voice') input.dataset.voiceDraft = input.value;
        attachments.items = files; attachments.render();
        toast('消息未发送，已保留输入和附件，请检查浏览器存储后重试');
      }
    } catch {
      toast('浏览器存储不可用，请检查权限后重试');
    }
  }
  // Fill narrow viewports while retaining the 750px design canvas.
  function fitSmallScreen() {
    const mobile = document.documentElement.classList.contains('mobile-layout') && matchMedia('(max-width:900px)').matches;
    const shell = $('.screen-shell');
    const insets = getComputedStyle(shell);
    const horizontalInset = mobile ? parseFloat(insets.paddingLeft) + parseFloat(insets.paddingRight) : 0;
    
    const viewport = window.visualViewport;
    // CSS dvh covers the installed app, including the home-indicator background.
    // visualViewport can lag behind it; shrink only for a keyboard or viewport pan.
    const viewportHeight = viewport?.height || innerHeight;
    const fullHeight = mobile ? shell.clientHeight : innerHeight;
    const focusedInput = document.activeElement?.matches('input,textarea,[contenteditable="true"]');
    const keyboard = viewport && (viewport.offsetTop > 0 ||
      fullHeight - viewportHeight > 120 && (focusedInput || viewportHeight < fullHeight * .75));
    const homeKeyboard = mobile && ['index', 'input'].includes(page) && fullHeight - viewportHeight > 120 && Boolean(focusedInput || viewportHeight < fullHeight * .75);
    $('.design-screen').classList.toggle('home-keyboard', homeKeyboard);
    const mobileHeight = keyboard ? viewportHeight : Math.max(fullHeight, viewportHeight);
    const occlusion = mobile ? Math.max(0, fullHeight - mobileHeight - (viewport?.offsetTop || 0)) : 0;
    document.documentElement.style.setProperty('--viewport-occlusion', `${occlusion}px`);
    shell.style.position = mobile ? 'relative' : '';
    shell.style.top = mobile ? `${viewport?.offsetTop || 0}px` : '';
    const mobileWidth = document.documentElement.clientWidth;
    const width = mobile ? mobileWidth - horizontalInset : 375;
    $('.design-screen').style.zoom = String(width / 750);
    shell.style.width = (mobile ? mobileWidth : width) + 'px';
    const canvas = document.querySelector('.design-screen');
    canvas.style.setProperty('--version-display-scale',String(750 / width));
    canvas.style.setProperty('--home-keyboard-gap', `${56 * 750 / width}px`);
    canvas.style.setProperty('--home-keyboard-composer', `${50 * 750 / width}px`);
    canvas.style.setProperty('--voice-tap-target', `${44 * 750 / width}px`);
    canvas.style.setProperty('--safe-top', `calc(env(safe-area-inset-top, 0px) * ${750 / width})`);
    canvas.style.setProperty('--safe-bottom', `calc(var(--native-safe-bottom) * ${750 / width})`);
    if (isChatFlow) {
      const height = mobile ? Math.max(1, mobileHeight) : 812;
      $('.design-screen').style.setProperty('--canvas-height', `${height * 750 / width}px`);
    }
  }
  syncVoiceComposer();
  fitSmallScreen();
  if(page==='conversation'){
    const match=location.hash.match(/^#library-image-(champion-current|champion-previous|model-deliveries|test-drive|followup-checklist)$/);
    if(match)requestAnimationFrame(()=>requestAnimationFrame(()=>{const image=$(`.chat-library-image img[src="assets/library-samples/${match[1]}.webp"]`);image?.closest('.chat-response')?.scrollIntoView({block:'center',behavior:'instant'});}));
  }
  $('.conversation-materials')?.addEventListener('click',()=>{const id=ChatConversations.activeId();sessionStorage.setItem('demo-chat-reading-position',JSON.stringify({id,scroll:chat?.scroller?.scrollTop||0}));DemoMotion.navigate('library.html?conversation='+encodeURIComponent(id))});
  if(page==='conversation'){
    const message=location.hash.match(/^#message-([a-zA-Z0-9-]+)$/),resume=location.hash.match(/^#resume-chat-([a-zA-Z0-9-]+)$/);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(message){const target=$(`[data-message-id="${message[1]}"]`);target?.scrollIntoView({block:'center',behavior:'instant'});const notice=target?.nextElementSibling;if(notice?.classList.contains('chat-branch-notice')&&chat?.scroller){if(!notice.nextElementSibling)chat.scroller.scrollTop=chat.scroller.scrollHeight;else notice.scrollIntoView({block:'center',behavior:'instant'})}if(!new URLSearchParams(location.search).has('branch')){const highlight=target?.querySelector('article.chat-answer,form.clarification-card')||target;highlight?.classList.add('material-located');setTimeout(()=>highlight?.classList.remove('material-located'),1600)}}else if(resume){try{const saved=JSON.parse(sessionStorage.getItem('demo-chat-reading-position'));if(saved?.id===resume[1]&&chat?.scroller)chat.scroller.scrollTop=saved.scroll}catch{}}}));
  }
  restoreSidebar();
  restoreComposerDraft();
  window.DemoStartup?.ready();
  window.DemoDocumentMotion?.ready();
  window.DemoDocumentMotion?.restore();
  window.addEventListener('pageshow', event => { navigatingToChat = false; voiceInput?.cancel(false); updateSend(); fitSmallScreen(); restoreSidebar(event); });
  window.addEventListener('resize', fitSmallScreen);
  document.addEventListener('focusin', () => requestAnimationFrame(fitSmallScreen));
  document.addEventListener('focusout', () => requestAnimationFrame(fitSmallScreen));
  window.visualViewport?.addEventListener('resize', fitSmallScreen);
  window.visualViewport?.addEventListener('scroll', fitSmallScreen);
  window.addEventListener('resize', positionHistoryContext);
  window.visualViewport?.addEventListener('resize', positionHistoryContext);
  document.addEventListener('demo-font-change', positionHistoryContext);
})();

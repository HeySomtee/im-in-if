'use strict';
(() => {
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const action = key => $('[data-action="'+key+'"]');
  const film = $('#film'), video = $('video'), screen = $('.screen');
  const seek = $('#seek'), timeline = $('.timeline'), level = $('#level');
  const panel = $('#chapters'), list = $('.chapter-list'), peek = $('.peek');
  const chapters = all('.chapter'), marks = all('.marker'), transcript = all('.words a');
  const start = el => Number(el.dataset.start) / 30;
  const length = Number(seek.max);
  const clamp = t => Math.min(length, Math.max(0, t));
  const clock = t => [Math.floor(t / 60), Math.floor(t % 60)].map(n => String(n).padStart(2,'0')).join(':');
  const chapterAt = t => Math.max(0, chapters.findLastIndex(a => start(a) <= t + .004));
  const label = n => chapters[n].querySelector('.label').textContent;
  const icon = (b, id, name, key) => {
    b.querySelector('use').setAttribute('href', '#' + id);
    b.setAttribute('aria-label', name);
    b.title = name + (key ? ' (' + key + ')' : '');
  };
  let current = -1, activeCue = -1, menu, drag, gesture, qualityChange;
  let speed = 1, waitTimer, idleTimer, flashTimer;
  const feedback = $('.feedback'), waiting = $('.waiting');
  const full = () => document.fullscreenElement === film || film.classList.contains('immersive');

  function flash(message, symbol, reverse = false, sticky = false) {
    clearTimeout(flashTimer);
    feedback.querySelector('span').textContent = message;
    feedback.querySelector('use').setAttribute('href','#' + symbol);
    feedback.classList.toggle('reverse',reverse);
    feedback.hidden = false;
    if (!sticky) flashTimer = setTimeout(() => feedback.hidden = true, 730);
  }
  function play() {
    if (video.ended) setTime(0);
    video.play().catch(err => {
      if (err.name !== 'AbortError' && !video.error) flash('Press play to continue','play');
    });
  }
  function toggle() {
    if (video.paused) play();
    else video.pause();
  }
  function setTime(time) {
    const t = clamp(time);
    if (qualityChange) qualityChange.time = t;
    video.currentTime = t;
    update(t);
  }
  function jump(t) {
    setTime(t);
    play();

  }
  function skip(seconds) {
    setTime(video.currentTime + seconds);
    flash(Math.abs(seconds)+' s','double',seconds < 0);
  }
  function showChapter() {
    if (panel.hidden || list.scrollHeight <= list.clientHeight || list.querySelector(':focus-visible')) return;
    const block = chapters[current].getBoundingClientRect(), viewport = list.getBoundingClientRect();
    if (block.top < viewport.top || block.bottom > viewport.bottom) {
      list.scrollTop += block.top - viewport.top - (viewport.height - block.height) / 2;
    }
  }
  const chapterSheet = $('#chapter-sheet'), chapterButton = action('chapters');
  const stacked = matchMedia('(max-width:940px)');
  const short = matchMedia('(max-height:500px), (max-width:940px) and (max-height:calc(54vw + 405px))');
  let railHidden = false;
  let opener;
  function syncChapters() {
    const sheets = short.matches;
    const open = sheets ? chapterSheet.open : !railHidden;
    document.body.classList.toggle('wide', !open && !sheets);
    document.body.dataset.layout = sheets ? 'compact' : stacked.matches ? 'stack' : 'side';
    const folded = !open || sheets;
    const destination = folded ? $('.now') : panel.querySelector('.head');
    const focused = document.activeElement === chapterButton;
    if (destination !== chapterButton.parentNode) destination.append(chapterButton);
    panel.hidden = !open;
    chapterButton.querySelector('span').textContent = folded ? 'Chapters' : 'Hide';
    chapterButton.querySelector('use').setAttribute('href',folded?'#list':'#fold');
    chapterButton.setAttribute('aria-expanded',String(open));
    if (focused && !sheets) chapterButton.focus({preventScroll:true});
    chapterButton.setAttribute('aria-controls',sheets ? 'chapter-sheet' : 'chapters');
    chapterButton.title = open ? 'Hide chapters' : 'Show chapters';
    chapterButton.setAttribute('aria-label',chapterButton.title);
    if (sheets) chapterButton.setAttribute('aria-haspopup','dialog');
    else chapterButton.removeAttribute('aria-haspopup');
    if (open && current >= 0) showChapter();
  }
  function layout() {
    if (chapterSheet.open && !short.matches) chapterSheet.close();
    const parent = short.matches ? chapterSheet : $('.view');
    if (parent !== panel.parentNode) parent.append(panel);
    syncChapters();
    peek.hidden = true;
  }
  function showSheet(dialog, trigger) {
    cancelPointers();
    closePopup();
    peek.hidden = true;
    opener = trigger;
    if (dialog===chapterSheet) panel.hidden = false;
    dialog.showModal();
    dialog.querySelector('[data-close]').focus({preventScroll:true});
    if (dialog===chapterSheet) {
      syncChapters();
    } else {
      const scroll = dialog.querySelector('.sheet-content');
      const line = dialog.querySelector('[aria-current=time]');
      scroll.scrollTop = 0;
      if (line) {
        const y = line.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
        scroll.scrollTop = Math.max(0,y-(scroll.clientHeight-line.clientHeight)/2);
      }
    }
  }
  function toggleChapters() {
    if (short.matches) {
      if (chapterSheet.open) chapterSheet.close();
      else showSheet(chapterSheet,chapterButton);
    } else {
      if (panel.contains(document.activeElement)) chapterButton.focus({preventScroll:true});
      railHidden = !railHidden;
      syncChapters();
    }
    wake();
  }
  // Each record stays linkable on file:// and on the hosted player. Payment
  // hashes identify off-chain records. Only channel funding has an explorer URL.
  const proofs = $('#proofs-panel'), proofButton = $('[data-panel="proofs"]');
  const records = all('.proof-link');
  // A browser can ignore the download attribute on file:// links. Use the
  // bundled public record locally so saving a copy also works without a server.
  if(location.protocol==='file:'){
    const data=JSON.parse($('#offline-proof-records').textContent);
    const blob=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'});
    const download=proofs.querySelector('a[download]');
    download.href=URL.createObjectURL(blob);
    download.download='testnet-receipts.json';
  }
  let resumeFilm = false;
  const currentProof = () => records.find(link=>link.hash===location.hash);
  const setProof = hash => {
    // A hash-only change must never scroll the entire document.
    try { history.replaceState(history.state, '', hash||location.href.split('#')[0]); }
    catch { location.hash=hash; }
  };
  function selectProof(selected) {
    // Preserve individual links to the separate, earlier exchange.
    const earlier=proofs.querySelector('.earlier-run');
    if (selected) earlier.open=earlier.contains(selected);
    else if (location.hash!=='#payments') earlier.open=false;
    const area=proofs.querySelector('.proof-content');
    for (const link of records) {
      const active=link===selected;
      link.setAttribute('aria-expanded',String(active));
      const detail=link.nextElementSibling;
      detail.hidden=!active;
      detail.querySelector('[role=status]').textContent='';
    }
    if (selected) {
      const top=selected.getBoundingClientRect().top-area.getBoundingClientRect().top;
      const height=selected.offsetHeight+selected.nextElementSibling.offsetHeight;
      if (top<0 || top+height>area.clientHeight) area.scrollTop+=top-8;
    }
  }
  for(const link of records){
    const id = link.getAttribute('aria-controls');
    const detail = $('#proof-record').content.firstElementChild.cloneNode(true);
    const hash = link.hash.slice('#receipt-'.length);
    detail.hidden=true;
    detail.id=id;
    const code=detail.querySelector('code');
    code.textContent=hash;
    link.after(detail);
    link.onclick=e=>{
      if (e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button) return;
      e.preventDefault();
      const open=detail.hidden;
      setProof(open?link.hash:'#payments');
      selectProof(open?link:null);
    };
    for(const button of detail.querySelectorAll('[data-copy]')){
      const isHash=button.dataset.copy==='hash';
      // Avoid sharing a local Windows path or any URL parameters.
      if(!isHash && !/^https?:$/.test(location.protocol))button.hidden=true;
      button.onclick=async()=>{
        const value=isHash?hash:location.origin+location.pathname+link.hash;
        const status=detail.querySelector('[role=status]');
        try {
          await navigator.clipboard.writeText(value);
          status.textContent=isHash?'Payment hash copied.':'Receipt link copied.';
        } catch {
          if(isHash){
            const range=document.createRange();
            range.selectNodeContents(code);
            const selection=window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            status.textContent='Select Copy to save the highlighted hash.';
          } else status.textContent='Copy this receipt’s link from the address bar.';
        }
      };
    }
  }
  function openProofs() {
    if (!proofs.open) {
      resumeFilm=!video.paused;
      video.pause();
      if(qualityChange)qualityChange.paused=true;
      showSheet(proofs,proofButton);
    }
    selectProof(currentProof());
  }
  function followProofLink(){
    if (location.hash==='#payments'||currentProof()) {
      const other=$('dialog[open]');
      if(other&&other!==proofs)other.close();
      openProofs();
    } else if(proofs.open)proofs.close();
  }
  window.addEventListener('hashchange', followProofLink);
  proofs.addEventListener('close',()=>{
    if (location.hash==='#payments'||currentProof())setProof('');
    if (resumeFilm)play();
    resumeFilm=false;
  });
  for (const trigger of all('[data-panel]')) {
    const dialog = document.getElementById(trigger.getAttribute('aria-controls'));
    trigger.onclick = dialog===proofs?openProofs:()=>showSheet(dialog, trigger);
  }
  for (const dialog of all('dialog')) {
    dialog.querySelector('[data-close]')?.addEventListener('click',()=>dialog.close());
    let onBackdrop = false;
    const outside = e => {
      const box = dialog.getBoundingClientRect();
      return e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom;
    };
    dialog.onpointerdown = e => {onBackdrop = e.target===dialog && outside(e)};
    dialog.onclick = e => {if (onBackdrop && e.target===dialog && outside(e)) dialog.close()};
    dialog.onclose = () => {
      if (dialog===chapterSheet) syncChapters();
      if (!$('dialog[open]')) {
        opener?.focus({preventScroll:true});
        opener=undefined;
      }
    };
  }
  // This control moves with the chapter list on rotation.
  panel.querySelector('[data-close]').onclick=()=>chapterSheet.close();
  short.addEventListener('change',layout);
  stacked.addEventListener('change',layout);
  new ResizeObserver(()=>{ if (current>=0) showChapter() }).observe(list);
  function update(t = video.currentTime) {
    if (!Number.isFinite(t)) return;
    const n = chapterAt(t);
    if (n !== current) {
      current = n;
      chapters.forEach((a,i) => {
        if (i === n) a.setAttribute('aria-current','time');
        else a.removeAttribute('aria-current');
        marks[i].classList.toggle('active',i === n);
        marks[i].classList.toggle('past',i < n);
        if (!document.activeElement?.matches('.marker')) marks[i].tabIndex = i===n?0:-1;
      });
      $('#playing').textContent = label(n);
      $('#position').textContent = String(n+1).padStart(2,'0');
      action('previous').disabled = n === 0;
      action('next').disabled = n === chapters.length-1;
      showChapter();
    }
    const cue = transcript.findLastIndex(a => start(a) <= t);
    if (cue !== activeCue) {
      transcript[activeCue]?.removeAttribute('aria-current');
      transcript[cue]?.setAttribute('aria-current','time');
      activeCue = cue;
    }
    seek.value = t;
    seek.setAttribute('aria-valuetext', clock(t)+' of '+clock(length)+', '+label(n));
    $('#elapsed').textContent = clock(t);
    timeline.style.setProperty('--progress', (t/length*100)+'%');
  }
  function syncTransport() {
    const playing = !video.paused;
    document.body.classList.toggle('running',playing);
    icon(action('play'), playing?'pause':'play',playing?'Pause':video.ended?'Replay':'Play','Space');
    wake();
  }
  function syncVolume() {
    const muted = video.muted || !video.volume;
    icon(action('mute'),muted?'muted':'sound',muted?'Unmute':'Mute','M');
    level.value = muted?0:video.volume;
    level.style.setProperty('--volume',level.value*100+'%');
  }
  function mute() {
    if (!video.volume) { video.volume = .7; video.muted = false; }
    else video.muted = !video.muted;
  }
  function buffer() {
    if (!video.buffered) return;
    let end = 0;
    for (let i=0; i<video.buffered.length; i++) {
      if (video.buffered.start(i) <= video.currentTime+.1) end = video.buffered.end(i);
    }
    timeline.style.setProperty('--buffer', Math.min(100, end / length*100)+'%');
  }
  for (const a of [...chapters,...transcript]) {
    a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button) return;
      e.preventDefault();
      a.closest('dialog[open]')?.close();
      jump(start(a));
    });
  }
  action('previous').onclick = () => jump(start(chapters[current-1]));
  action('next').onclick = () => jump(start(chapters[current+1]));
  action('play').onclick = toggle;
  action('back').onclick = () => skip(-10);
  action('forward').onclick = () => skip(10);
  action('chapters').onclick = toggleChapters;
  action('mute').onclick = mute;
  level.oninput = () => {video.volume = Number(level.value);video.muted = !video.volume;};
  video.onvolumechange = syncVolume;
  video.ontimeupdate = () => {if (!drag && !qualityChange) update()};
  video.onprogress = buffer;
  video.onplay = video.onpause = video.onended = syncTransport;
  video.onwaiting = () => {
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => {if (!video.paused && video.readyState<3 && !qualityChange) waiting.hidden=false},550);
  };
  const loaded = () => {clearTimeout(waitTimer);waiting.hidden=true;buffer()};
  video.onplaying = video.oncanplay = loaded;
  video.addEventListener('pause',loaded);

  function preview(t, mark) {
    const tile = Math.min(99,Math.max(0,Math.floor(t/length*100)));
    peek.hidden = false;
    const half = peek.offsetWidth/2, w = timeline.clientWidth;
    peek.style.left = Math.min(w-half, Math.max(half, w*t/length))+'px';
    const tileStyle = peek.querySelector('.still').style;
    if (mark) {
      tileStyle.backgroundImage = 'url("'+chapters[marks.indexOf(mark)].querySelector('img').getAttribute('src')+'")';
      tileStyle.backgroundSize = 'cover';
      tileStyle.backgroundPosition = 'center';
    } else {
      tileStyle.backgroundImage = '';
      tileStyle.backgroundSize = '';
      tileStyle.backgroundPosition = (tile%10)*100/9+'% '+Math.floor(tile/10)*100/9+'%';
    }
    peek.querySelector('time').textContent = clock(t);
    peek.querySelector('span').textContent = label(chapterAt(t));
  }
  const timeAtPointer = e => {
    const rect = timeline.getBoundingClientRect();
    return clamp((e.clientX-rect.left)/rect.width*length);
  };
  // One pointer path lets a drag start over a chapter without triggering the chapter on release.
  timeline.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    e.preventDefault();
    const mark = e.target.closest('.marker');
    drag = {id:e.pointerId, x:e.clientX, moved:false, mark, paused:video.paused};
    timeline.setPointerCapture(e.pointerId);
    seek.focus({preventScroll:true});
    preview(mark?start(mark):timeAtPointer(e),mark);
    wake();
  };
  timeline.onpointermove = e => {
    if (!drag) {
      const mark=e.target.closest('.marker');
      if (e.pointerType === 'mouse') preview(mark ? start(mark) : timeAtPointer(e),mark);
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX-drag.x)<3) return;
    if (!drag.moved) {video.pause(); drag.moved = true;}
    const t = timeAtPointer(e);
    preview(t); update(t);
  };
  function endScrub(e, canceled=false) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const state = drag;
    drag = null; peek.hidden = true;
    if (!canceled && state.mark && !state.moved) jump(start(state.mark));
    else {
      if (canceled) update();
      else setTime(timeAtPointer(e));
      if (!state.paused && state.moved) play();
    }
    wake();
  }
  timeline.onpointerup = e => endScrub(e);
  timeline.onpointercancel = timeline.onlostpointercapture = e => endScrub(e,true);
  timeline.onpointerleave = () => {if (!drag) peek.hidden = true};
  for (const mark of marks) {
    mark.onkeydown = e => {
      const i=marks.indexOf(mark);
      const dest={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:marks.length-1};
      if (!Object.hasOwn(dest,e.key)) return;
      e.preventDefault();
      const next=marks[Math.min(marks.length-1,Math.max(0,dest[e.key]))];
      mark.tabIndex=-1;
      next.tabIndex=0;
      next.focus({preventScroll:true});
    };
    mark.onclick = e => {if (!e.detail) jump(start(mark))};
    mark.onfocus = () => {if (mark.matches(':focus-visible')) preview(start(mark),mark)};
    mark.onblur = () => peek.hidden = true;
  }
  seek.oninput = () => setTime(Number(seek.value));
  seek.onkeydown = e => {
    const keys = {ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5,PageDown:-10,PageUp:10};
    if (Object.hasOwn(keys,e.key)) {e.preventDefault();setTime(video.currentTime+keys[e.key]);}
  };

  // Momentary shuttle. Use a monotonic clock for reverse because frames can take
  // different times to decode. Only one seek is outstanding at a time.
  function shuttle() {
    const g = gesture;
    if (!g || g.cancelled || !g.direction || qualityChange) return;
    g.active = true; g.paused = video.paused; g.speed = video.playbackRate;
    flash(g.direction<0?'2× rewind':'2× forward','double',g.direction<0,true);
    if (g.direction > 0) {
      video.playbackRate = 2;
      if (g.paused) play();
    } else {
      g.from = video.currentTime; g.at = performance.now();
      video.pause();
      g.interval = setInterval(() => {
        const t = clamp(g.from - (performance.now()-g.at)/500);
        if (!video.seeking || !t) setTime(t);
        if (t === 0) clearInterval(g.interval);
      },70);
    }
  }
  function finishHold(e,canceled=false) {
    if (!gesture || (e && gesture.id !== e.pointerId)) return;
    const g = gesture;
    gesture = null;
    clearTimeout(g.timer);
    if (g.active) {
      clearInterval(g.interval);
      if (g.direction < 0) setTime(g.from-(performance.now()-g.at)/500);
      video.playbackRate = g.speed;
      feedback.hidden = true;
      if (g.paused || document.hidden) video.pause();
      else if (!video.ended) play();
    } else if (!g.wakeOnly && !g.cancelled && !canceled && performance.now()-g.started<400) {
      toggle();
    }
    wake();
  }
  screen.onpointerdown = e => {
    if (!e.isPrimary || gesture || e.button !== 0 || video.error) return;
    if (menu) {closePopup();return;}
    const wakeOnly=film.classList.contains('idle') && e.pointerType!=='mouse';
    const r=screen.getBoundingClientRect(), ratio=(e.clientX-r.left)/r.width;
    screen.setPointerCapture(e.pointerId);
    gesture={wakeOnly,id:e.pointerId,x:e.clientX,y:e.clientY,started:performance.now(),direction:ratio<.4?-1:ratio>.6?1:0};
    gesture.timer=setTimeout(shuttle,325);
    wake();
  };
  screen.onpointermove = e => {
    if (gesture && e.pointerId===gesture.id && !gesture.active && Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>10) gesture.cancelled = true;
    if (e.pointerType==='mouse') wake();
  };
  screen.onpointerup = e => finishHold(e);
  screen.onpointercancel = screen.onlostpointercapture = e => finishHold(e,true);
  screen.oncontextmenu = e => e.preventDefault();
  function cancelPointers() {finishHold(null,true);endScrub(null,true);}
  window.addEventListener('blur',cancelPointers);
  window.addEventListener('resize',()=>{closePopup();peek.hidden=true});
  document.addEventListener('visibilitychange',() => {if (document.hidden) cancelPointers()});

  function closePopup(returnFocus=false) {
    if (!menu) return;
    const {trigger,box} = menu;
    box.hidden=true; trigger.setAttribute('aria-expanded','false');
    menu=null;
    if (returnFocus) trigger.focus({preventScroll:true});
    wake();
  }
  for (const trigger of all('[data-menu]')) {
    const box = $('#'+trigger.dataset.menu);
    trigger.onclick = () => {
      const open = box.hidden;
      closePopup();
      if (!open) return;
      menu={trigger,box};
      trigger.setAttribute('aria-expanded','true');
      box.hidden=false;
      // Keep the bottom-anchored menu inside short landscape windows as well.
      box.style.maxHeight='max(96px, min(calc(100dvh - 90px), '+(box.getBoundingClientRect().bottom-6)+'px))';
      (box.querySelector('[aria-pressed=true]') || box.querySelector('button,a')).focus({preventScroll:true});
      wake();
    };
    box.onkeydown = e => {
      if (!['ArrowDown','ArrowUp','ArrowRight','ArrowLeft'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const items=[...box.querySelectorAll('button,a')];
      const dir=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1;
      items[(items.indexOf(document.activeElement)+dir+items.length)%items.length].focus();
    };
  }
  function outsidePopup(e) {
    if (menu && !menu.box.contains(e.target) && !menu.trigger.contains(e.target)) closePopup();
  }
  document.addEventListener('pointerdown',outsidePopup);
  document.addEventListener('focusin',outsidePopup);
  $('#downloads').onclick = e => {if(e.target.closest('a')) closePopup(true)};
  for (const button of all('[data-rate]')) {
    button.onclick = () => {
      speed=Number(button.dataset.rate);
      video.playbackRate=video.defaultPlaybackRate=speed;
      for (const choice of all('[data-rate]')) choice.setAttribute('aria-pressed',String(choice===button));
      $('[data-menu=rates]').textContent=button.textContent;
      $('[data-menu=rates]').setAttribute('aria-label','Playback speed, '+button.textContent);
      closePopup(true);
    };
  }
  function source(file, force=false) {
    closePopup(true);
    if (!force && video.getAttribute('src')===file) return;
    cancelPointers();
    qualityChange = qualityChange || {time:video.currentTime,paused:video.paused};
    $('#failure').hidden=true;
    video.src=file; video.load();
    for (const button of all('[data-source]')) button.setAttribute('aria-pressed',String(button.dataset.source===file));
    const choice=file.includes('4k')?'4K':'1080p';
    $('[data-menu=quality] span').textContent=choice;
    $('[data-menu=quality]').setAttribute('aria-label','Video quality, '+choice);
    if (!qualityChange.paused) play();
  }
  video.onloadedmetadata=()=>{
    if (qualityChange) {
      const restore=qualityChange;
      qualityChange=null;
      setTime(restore.time); video.playbackRate=speed;
      if (!restore.paused) play();
    }
    buffer();
  };
  for (const b of all('[data-source]')) b.onclick=()=>source(b.dataset.source);
  function failure() {
    if (video.getAttribute('src')==='im-in-if-4k.mp4') {
      source('im-in-if.mp4');
      flash('4K unavailable. Playing HD.','play');
    } else {
      $('#failure').hidden=false;
      loaded();
    }
  }
  action('retry').onclick=()=>source('im-in-if.mp4',true);
  video.onerror=failure;

  function wake() {
    clearTimeout(idleTimer);
    film.classList.remove('idle');
    if (full() && !video.paused) {
      idleTimer=setTimeout(()=>{
        if (!gesture && !drag && !menu && !video.paused && !film.querySelector('.controls :focus-visible') && !$('.controls').matches(':hover')) film.classList.add('idle');
      },2900);
    }
  }
  function syncFull() {
    cancelPointers();
    icon(action('fullscreen'),full()?'reduce':'expand',full()?'Exit fullscreen':'Enter fullscreen','F');
    wake();
  }
  async function fullscreen() {
    closePopup();
    if (document.fullscreenElement) await document.exitFullscreen().catch(()=>{});
    else if (film.classList.contains('immersive')) film.classList.remove('immersive');
    else {
      try {await film.requestFullscreen()}
      catch {
        if (typeof video.webkitEnterFullscreen==='function' && video.readyState>0) {
          try {video.webkitEnterFullscreen();return} catch {}
        }
        film.classList.add('immersive');
      }
    }
    syncFull();
  }
  action('fullscreen').onclick=fullscreen;
  document.addEventListener('fullscreenchange',syncFull);
  film.addEventListener('focusin',wake);
  $('.controls').addEventListener('pointerleave',wake);
  $('.controls').addEventListener('pointermove',wake);
  document.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if ($('dialog[open]')) {
      if (chapterSheet.open && !e.repeat && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        chapterSheet.close();
      }
      return;
    }
    if (e.key==='Escape') {
      if (menu) {e.preventDefault();closePopup(true)}
      else if (film.classList.contains('immersive')) fullscreen();
      else cancelPointers();
      return;
    }
    if (gesture || drag || menu || e.target.matches('textarea,select,[contenteditable]')) return;
    if (e.target.matches('input') && ['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End','PageUp','PageDown'].includes(e.key)) return;
    if (e.key===' ' && e.target.closest('button,summary,a')) return;
    const keys={' ':toggle,k:toggle,m:mute,j:()=>skip(-10),l:()=>skip(10),
      arrowleft:()=>skip(-5),arrowright:()=>skip(5),f:fullscreen,c:()=>{if(!full())toggleChapters()}};
    const command=keys[e.key.toLowerCase()];
    if (Object.hasOwn(keys,e.key.toLowerCase())) {e.preventDefault(); if (!e.repeat || ['j','l','ArrowLeft','ArrowRight'].includes(e.key)) command(); wake();}
  });
  // Keep native playback available if JavaScript fails before enhancement.
  layout(); update(); syncTransport(); syncVolume();
  video.controls=false;
  document.body.classList.add('ready');
  followProofLink();
  if (video.error) failure();
})();

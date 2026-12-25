'use strict';
(() => {
  const E = window.TicTacToe;
  const $ = id => document.getElementById(id);
  const cells = Array.from(document.querySelectorAll('[data-cell]'));
  const levels = { easy: 'A relaxed opponent that picks random legal moves.', medium: 'Blocks threats, takes winning moves and usually plays strategically.', hard: 'Full-search AI. Every mistake counts; perfect play ends in a draw.' };
  let selectedMode = 'system', selectedLevel = 'hard', selectedMark = 'X';
  let mode = 'system', level = 'hard', human = 'X', names = {X:'You', O:'AI'};
  let state = E.fresh(), scores = {X:0, O:0, draw:0}, round = 1, hinted = null;
  let aiTimer = null, generation = 0, replayView = false, room = null, peerLoader = null, toastTimer;
  const statsKey = 'xo-arena-ai-record-v1';
  function readStats() {
    try {
      const value = JSON.parse(localStorage.getItem(statsKey));
      return {win: validCount(value?.win), draw: validCount(value?.draw), loss: validCount(value?.loss)};
    } catch { return {win:0, draw:0, loss:0}; }
  }
  function validCount(n) { return Number.isSafeInteger(n) && n >= 0 ? n : 0; }
  let stats = readStats();
  function saveStats() { try { localStorage.setItem(statsKey, JSON.stringify(stats)); } catch {} }
  function showToast(text) {
    $('toast').textContent = text; $('toast').hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4200);
  }
  function cleanName(value, fallback) { return typeof value === 'string' ? value.trim().slice(0,24) || fallback : fallback; }
  function showScreen(id) {
    ['menu','nameEntry','game'].forEach(name => { $(name).hidden = name !== id; });
  }
  function returnToMenu() {
    stopAI(); closeRoom(); clearHash(); mode='system'; replayView=false; state=E.fresh(); hinted=null;
    showScreen('menu'); render();
  }
  function selectMode(next) {
    selectedMode = next;
    document.querySelectorAll('[data-mode]').forEach(b => {
      const active = b.dataset.mode === next; b.classList.toggle('active',active); b.setAttribute('aria-pressed',active);
    });
    $('systemSettings').hidden = next !== 'system';
    $('friendSettings').hidden = next !== 'friend';
    $('onlineSettings').hidden = next !== 'online';
    $('startGame').textContent = next === 'online' ? 'Create Online Room' : 'Start Game';
    $('setupTitle').textContent = next === 'online' ? 'Create or join a room' : 'Enter player names';
    showScreen('nameEntry');
  }
  function setLevel(next) {
    if (!Object.hasOwn(levels,next)) return;
    selectedLevel = next; $('levelInfo').textContent = levels[next];
    document.querySelectorAll('[data-level]').forEach(b => {
      const active = b.dataset.level === next; b.classList.toggle('active',active); b.setAttribute('aria-pressed',active);
    });
  }
  function setMark(next) {
    selectedMark = next;
    document.querySelectorAll('[data-mark]').forEach(b => {
      const active = b.dataset.mark === next; b.classList.toggle('active',active); b.setAttribute('aria-pressed',active);
    });
  }
  function stopAI() { generation++; clearTimeout(aiTimer); aiTimer = null; }
  function canMove() {
    if ($('game').hidden || state.result || replayView) return false;
    if (mode === 'system') return state.turn === human;
    if (mode === 'online') return !!room?.ready && !room.pending && state.turn === room.mark;
    return true;
  }
  function canUndo() {
    if (state.result || replayView || mode === 'online' || !state.moves.length) return false;
    if (mode === 'friend') return true;
    return state.moves.some((_, i) => (i % 2 ? 'O' : 'X') === human);
  }
  function renderStats() {
    $('totalWin').textContent = stats.win; $('totalDraw').textContent = stats.draw; $('totalLoss').textContent = stats.loss;
  }
  function render() {
    $('modeCaption').textContent = replayView ? 'SHARED BOARD · REPLAY' : mode === 'system' ? 'AI MATCH · ' + level.toUpperCase() : mode === 'friend' ? 'LOCAL MULTIPLAYER' : 'ONLINE MULTIPLAYER';
    $('matchTitle').textContent = names.X + ' vs ' + names.O;
    $('gamePill').lastChild.textContent = replayView ? ' Replay' : ' Round ' + round;
    $('xName').textContent = names.X; $('oName').textContent = names.O;
    $('xName').title = names.X; $('oName').title = names.O;
    $('xScore').textContent = scores.X; $('oScore').textContent = scores.O; $('drawScore').textContent = scores.draw;
    const locked = !canMove();
    const thinking = mode === 'system' && !replayView && !state.result && state.turn !== human;
    let status, waiting = false;
    if (state.result) {
      const winner = state.result.winner;
      if (winner === 'draw') status = 'Draw! Well played.';
      else if (replayView) status = names[winner] + ' won the shared match.';
      else if (mode === 'system') status = winner === human ? 'You win! Great move.' : 'AI wins. Try another round!';
      else if (mode === 'online') status = winner === room?.mark ? 'You win! Great move.' : names[winner] + ' wins!';
      else status = names[winner] + ' wins!';
    } else if (replayView) status = 'Shared position · ' + state.turn + ' to play';
    else if (thinking) { status = 'AI is thinking'; waiting = true; }
    else if (mode === 'online' && !room?.ready) { status = room?.message || 'Room not connected'; waiting = true; }
    else if (mode === 'online' && (room.pending || state.turn !== room.mark)) { status = room.pending ? 'Sending move…' : 'Waiting for ' + names[state.turn]; waiting = true; }
    else if (mode === 'system' || mode === 'online') status = 'Your turn · ' + state.turn;
    else status = names[state.turn] + '’s turn · ' + state.turn;
    $('statusText').textContent = status;
    $('status').classList.toggle('waiting',waiting);
    $('status').classList.toggle('ended',!!state.result);
    document.querySelector('.thinking').hidden = !thinking;
    cells.forEach((cell,i) => {
      const mark = state.board[i];
      cell.disabled = locked || !!mark;
      cell.className = ['cell', mark && 'occupied mark-' + mark.toLowerCase(), state.result?.line.includes(i) && 'winning', hinted === i && !mark && 'hinted', thinking && !mark && 'wait-cell'].filter(Boolean).join(' ');
      if (cell.dataset.rendered !== mark) {
        cell.replaceChildren();
        if (mark) cell.append(Object.assign(document.createElement('span'), {textContent:mark}));
        cell.dataset.rendered = mark;
      }
      cell.setAttribute('aria-label', 'Row ' + (Math.floor(i/3)+1) + ', column ' + (i%3+1) + (mark ? ', ' + mark : ', empty'));
    });
    $('board').setAttribute('aria-busy',thinking);
    $('undo').disabled = !canUndo();
    $('hint').disabled = !canMove() || mode !== 'system';
    $('newRound').disabled = mode === 'online' && !room?.ready;
    $('newRound').textContent = replayView ? '▷ Play challenge' : mode === 'online' && room?.role === 'guest' ? '⟳ Request round' : state.result ? '⟳ Play again' : '⟳ New round';
    $('boardNote').textContent = replayView ? 'This shared position is read-only.' : mode === 'online' ? 'Moves sync when both players are connected.' : 'Tip: use keys 1–9 to place your mark.';
    $('moveCount').textContent = state.moves.length + (state.moves.length === 1 ? ' MOVE' : ' MOVES');
    $('emptyMoves').hidden = !!state.moves.length;
    const history = $('moveList'); history.replaceChildren();
    state.moves.forEach((i,n) => {
      const mark = n%2 ? 'O' : 'X', li = document.createElement('li'), symbol = document.createElement('strong'), desc = document.createElement('span'), num = document.createElement('small');
      symbol.className = mark.toLowerCase() + '-color'; symbol.textContent = mark === 'X' ? '×' : '○';
      desc.textContent = 'Row ' + (Math.floor(i/3)+1) + ', col ' + (i%3+1);
      num.textContent = '#' + (n+1); li.append(symbol, desc, num); history.append(li);
    });
    $('roomPanel').hidden = mode !== 'online';
    if (mode === 'online') {
      $('roomCode').textContent = room?.code || '—';
      $('roomStatus').textContent = room?.message || 'Not connected. Create or join a room.';
      $('copyInvite').disabled = !room?.inviteReady;
    }
    $('shareMatch').disabled = mode === 'online' && !room?.ready && !state.moves.length;
    renderStats();
  }
  function apply(index, mark) {
    const next = E.play(state,index,mark);
    if (!next) return false;
    state = next; hinted = null;
    if (state.result) {
      scores[state.result.winner]++;
      if (mode === 'system') {
        stats[state.result.winner === 'draw' ? 'draw' : state.result.winner === human ? 'win' : 'loss']++;
        saveStats();
      }
    }
    render();
    return true;
  }
  function scheduleAI() {
    if (mode !== 'system' || replayView || state.result || state.turn === human || aiTimer !== null) return;
    const token = generation;
    render();
    aiTimer = setTimeout(() => {
      if (token !== generation) return;
      aiTimer = null;
      if (mode !== 'system' || replayView || state.result || state.turn === human) return;
      const mark = E.other(human), i = E.chooseMove(state.board,mark,level);
      if (i !== null) apply(i,mark);
    }, 430);
  }
  function clickCell(i) {
    if (!canMove() || !Number.isInteger(i) || i<0 || i>8 || state.board[i]) return;
    if (mode === 'online') {
      if (room.role === 'host') { if (apply(i,'X')) broadcast(); }
      else {
        room.pending = true; render();
        if (!send(room,{type:'move',round,ply:state.moves.length,index:i})) connectionLost(room,'Move could not be sent. Create a new room.');
        else beginTimeout(room);
      }
    } else {
      if (apply(i,state.turn)) scheduleAI();
    }
  }
  function configure(nextMode, nextNames, nextLevel = selectedLevel, nextHuman = selectedMark) {
    stopAI(); closeRoom(); mode = nextMode; names = nextNames; level = nextLevel; human = nextHuman;
    state = E.fresh(); scores = {X:0,O:0,draw:0}; round = 1; hinted = null; replayView = false;
    showScreen('game'); render(); scheduleAI();
  }
  function startLocal() {
    if (selectedMode === 'online') { createRoom(); return; }
    if (selectedMode === 'system') {
      const name = cleanName($('nameX').value,'You');
      configure('system', selectedMark === 'X' ? {X:name,O:'AI'} : {X:'AI',O:name});
    } else {
      configure('friend',{X:cleanName($('friendX').value,'Player 1'),O:cleanName($('friendO').value,'Player 2')});
    }
    clearHash();
  }
  function newRound() {
    if (replayView) { selectMode(mode === 'friend' ? 'friend' : 'system'); setMark(human); setLevel(level); startLocal(); return; }
    if (mode === 'online') {
      if (!room?.ready) return;
      if (room.role === 'guest') { if (send(room,{type:'rematch',round})) showToast('Round request sent to the host.'); return; }
    }
    stopAI(); state = E.fresh(); hinted = null; round++;
    render(); scheduleAI(); if (mode === 'online') broadcast();
  }
  function undo() {
    if (!canUndo()) return;
    stopAI();
    let end = state.moves.length - 1;
    if (mode === 'system') while (end >= 0 && (end % 2 ? 'O' : 'X') !== human) end--;
    state = E.replay(state.moves.slice(0,end)); hinted = null; render(); scheduleAI();
  }
  function hint() {
    if (!canMove() || mode !== 'system') return;
    hinted = E.optimalMove(state.board,state.turn); render();
    if (hinted !== null) showToast('Try row ' + (Math.floor(hinted/3)+1) + ', column ' + (hinted%3+1) + '.');
  }
  function publicURL(hash = '') { const u = new URL(location.href); u.search = ''; u.hash = hash; return u.href; }
  function clearHash() { if (location.hash) try { history.replaceState(null,'',publicURL()); } catch {} }
  async function shareLink(url, title, text, native = true) {
    if (native && navigator.share) {
      try { await navigator.share({title,text,url}); showToast('Shared!'); return; }
      catch (err) { if (err.name === 'AbortError') return; }
    }
    try {
      if (!navigator.clipboard?.writeText) throw Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url); showToast('Link copied to clipboard.');
    } catch {
      window.prompt('Copy this link:',url);
    }
  }
  function shareMatch() {
    // Share only mode, AI settings and moves; player names and room identifiers stay private.
    const payload = {v:1,m:mode === 'system' ? 'system' : 'friend',l:level,h:human,p:state.moves};
    const hash = 'board=' + encodeURIComponent(JSON.stringify(payload));
    shareLink(publicURL(hash),'Tic-Tac-Toe • Match replay','Check out this Tic Tac Toe board and play the same challenge.');
  }
  function shareInvite() {
    if (!room?.inviteReady) return;
    shareLink(publicURL('room='+room.code),'Tic-Tac-Toe • Join my game','Join my live Tic Tac Toe room: '+room.code,false);
  }
  // PeerJS public signaling for optional device-to-device play.
  // AI, local matches and replay links do not require it.
  function loadPeer() {
    if (window.Peer) return Promise.resolve(window.Peer);
    if (peerLoader) return peerLoader;
    peerLoader = new Promise((resolve,reject) => {
      const tag=document.createElement('script'); tag.src='https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js'; tag.async=true;
      const timer=setTimeout(() => { tag.remove(); peerLoader=null; reject(Error('Connection library timed out')); },12000);
      tag.onload=() => { clearTimeout(timer); if (window.Peer) resolve(window.Peer); else { peerLoader=null; reject(Error('Connection library unavailable')); } };
      tag.onerror=() => { clearTimeout(timer); tag.remove(); peerLoader=null; reject(Error('Connection library unavailable')); };
      document.head.append(tag);
    });
    return peerLoader;
  }
  const roomPrefix = 'xo-arena-v1-';
  const validCode = code => /^[A-HJ-NP-Z2-9]{8}$/.test(code);
  function randomCode() {
    const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes); return Array.from(bytes,b=>alphabet[b % alphabet.length]).join('');
  }
  function closeRoom() {
    if (!room) return;
    const old = room; room = null; clearTimeout(old.timeout);
    try { old.conn?.close(); } catch {}
    try { old.peer?.destroy(); } catch {}
  }
  function connectionLost(r,message) {
    if (room !== r || r.failed) return;
    r.failed = true; r.ready = false; r.pending = false; r.inviteReady = false; r.message = message;
    clearTimeout(r.timeout);
    const conn = r.conn; r.conn = null;
    try { conn?.close(); } catch {}
    try { r.peer?.destroy(); } catch {}
    render(); showToast(message);
  }
  function send(r,data) {
    if (room !== r || !r.conn?.open) return false;
    try { r.conn.send(data); return true; } catch { return false; }
  }
  function broadcast() {
    if (!room?.ready || room.role !== 'host') return;
    if (!send(room,{type:'state', round, moves:state.moves, names, scores})) connectionLost(room,'Connection lost. Create a new room to play again.');
  }
  function startOnline(role,code) {
    stopAI(); closeRoom(); mode='online'; replayView=false; hinted=null;
    state=E.fresh(); scores={X:0,O:0,draw:0}; round=1;
    const name=cleanName($('onlineName').value,role==='host'?'Player 1':'Player 2');
    names=role==='host'?{X:name,O:'Waiting…'}:{X:'Host',O:name};
    const r={role,code,mark:role==='host'?'X':'O',name,peer:null,conn:null,ready:false,inviteReady:false,pending:false,message:'Connecting to online service…',timeout:null};
    room=r; selectMode('online'); showScreen('game'); render(); return r;
  }
  function beginTimeout(r) {
    clearTimeout(r.timeout);
    r.timeout=setTimeout(()=>connectionLost(r,'Could not connect in time. Check the invite and network, then try again.'),22000);
  }
  function bindConnection(r,conn) {
    if (room !== r || r.failed || r.conn) { try { conn.close(); } catch {} return; }
    r.conn=conn; r.message='Connecting to your opponent…'; render(); beginTimeout(r);
    conn.on('open', () => {
      if (room !== r || r.conn !== conn) return;
      if (r.role==='guest' && !send(r,{type:'hello',name:r.name})) connectionLost(r,'Unable to join room.');
    });
    conn.on('data',data => {
      if (room !== r || r.conn !== conn || !data || typeof data !== 'object') return;
      if (r.role==='host') {
        if (data.type==='hello' && !r.ready) {
          clearTimeout(r.timeout); names.O=cleanName(data.name,'Player 2'); r.ready = true; r.message='Connected · You are X'; render(); broadcast(); showToast('Your friend joined the room!');
        } else if (r.ready && data.type==='move') {
          if (data.round===round && data.ply===state.moves.length && state.turn==='O') apply(data.index,'O');
          broadcast();
        } else if (r.ready && data.type==='rematch' && data.round===round) showToast(names.O+' requested a new round. Click New round when ready.');
      } else if (data.type==='state') {
        const next=E.replay(data.moves), nr=data.round, sc=data.scores;
        if (!next || !Number.isSafeInteger(nr) || nr<1 || nr<round || !sc || !['X','O','draw'].every(k=>Number.isSafeInteger(sc[k])&&sc[k]>=0)) return;
        if (r.ready && nr===round && (next.moves.length<state.moves.length || state.moves.some((v,i)=>v!==next.moves[i]))) return;
        clearTimeout(r.timeout); state=next; round=nr; scores={X:sc.X,O:sc.O,draw:sc.draw}; names={X:cleanName(data.names?.X,'Player 1'),O:r.name};
        r.ready=true; r.inviteReady=true; r.pending=false; r.message='Connected · You are O'; render();
      }
    });
    conn.on('close',()=>{ if (room===r && r.conn===conn) connectionLost(r,'Your opponent disconnected. Create or join a new room.'); });
    conn.on('error',()=>{ if (room===r && r.conn===conn) connectionLost(r,'Peer connection failed. Try a different network or a new room.'); });
  }
  function setupPeer(r, peer) {
    r.peer=peer; beginTimeout(r);
    peer.on('error',err=>{
      if (room!==r || r.failed) return;
      connectionLost(r,err?.type==='peer-unavailable'?'Room not found. Ask your friend to keep the invite open.':'Online connection failed. Check your network and try again.');
    });
    peer.on('disconnected',()=>{
      if (room===r && !r.ready && !r.failed) connectionLost(r,'Online service disconnected. Please try again.');
    });
  }
  async function createRoom() {
    const r=startOnline('host',randomCode());
    clearHash();
    try {
      const Peer=await loadPeer(); if (room!==r) return;
      const peer=new Peer(roomPrefix+r.code); setupPeer(r,peer);
      peer.on('open',()=>{
        if (room!==r || r.failed) return;
        if (!r.conn) { clearTimeout(r.timeout); r.inviteReady=true; r.message='Room ready. Copy the invite and send it to a friend.'; render(); }
      });
      peer.on('connection',conn=>bindConnection(r,conn));
    } catch { connectionLost(r,'Online service unavailable right now. Local and AI games still work.'); }
  }
  async function joinRoom(code) {
    code=String(code||'').trim().toUpperCase();
    if (!validCode(code)) { showToast('Enter the 8-character invite code.'); return; }
    const r=startOnline('guest',code); clearHash();
    try {
      const Peer=await loadPeer(); if(room!==r) return;
      const peer=new Peer(); setupPeer(r,peer);
      peer.on('open',()=>{ if(room===r) bindConnection(r,peer.connect(roomPrefix+code,{reliable:true})); });
    } catch { connectionLost(r,'Online service unavailable right now. Local and AI games still work.'); }
  }
  function openHash() {
    const params=new URLSearchParams(location.hash.slice(1));
    if (params.has('room')) {
      const code=(params.get('room')||'').toUpperCase();
      if (!validCode(code)) { showToast('Invalid room invite.'); return; }
      selectMode('online'); $('joinCode').value=code;
      showToast('Invite received. Enter a name and tap Join.');
      $('onlineName').focus();
      return;
    }
    if (!params.has('board')) return;
    try {
      const payload=JSON.parse(params.get('board')), next=E.replay(payload.p);
      if (payload.v!==1 || !next || !['system','friend'].includes(payload.m) || !Object.hasOwn(levels,payload.l) || !['X','O'].includes(payload.h)) throw Error('Invalid replay');
      stopAI(); closeRoom(); mode=payload.m; level=payload.l; human=payload.h; state=next; replayView=true; hinted=null;
      names=mode==='friend'?{X:'Player 1',O:'Player 2'}:human==='X'?{X:'Player',O:'AI'}:{X:'AI',O:'Player'};
      scores={X:0,O:0,draw:0}; round=1;
      selectMode(mode); setMark(human); setLevel(level); showScreen('game'); render(); showToast('Shared board loaded.');
    } catch { showToast('This shared board is invalid. Start a new game.'); }
  }
  document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>selectMode(b.dataset.mode)));
  document.querySelectorAll('[data-level]').forEach(b=>b.addEventListener('click',()=>setLevel(b.dataset.level)));
  document.querySelectorAll('[data-mark]').forEach(b=>b.addEventListener('click',()=>setMark(b.dataset.mark)));
  cells.forEach((cell,i)=>cell.addEventListener('click',()=>clickCell(i)));
  $('startGame').addEventListener('click',startLocal);
  $('backToMenu').addEventListener('click',returnToMenu);
  $('exitToMenu').addEventListener('click',returnToMenu);
  $('newRound').addEventListener('click',newRound); $('undo').addEventListener('click',undo); $('hint').addEventListener('click',hint);
  $('joinRoom').addEventListener('click',()=>joinRoom($('joinCode').value));
  $('joinCode').addEventListener('keydown',e=>{if(e.key==='Enter')joinRoom($('joinCode').value);});
  $('copyInvite').addEventListener('click',shareInvite);
  $('leaveRoom').addEventListener('click',()=>{ returnToMenu(); showToast('You left the room.'); });
  $('shareApp').addEventListener('click',()=>shareLink(publicURL(),'Tic-Tac-Toe','Play Tic Tac Toe with me!'));
  $('shareMatch').addEventListener('click',shareMatch);
  $('clearStats').addEventListener('click',()=>{if(confirm('Reset your saved AI record?')){stats={win:0,draw:0,loss:0};saveStats();renderStats();}});
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.matches('input,textarea,button,[contenteditable]'))return;
    if(/^[1-9]$/.test(e.key))clickCell(Number(e.key)-1);
  });
  window.addEventListener('hashchange',openHash);
  window.addEventListener('pagehide',()=>{stopAI();closeRoom();});
  window.addEventListener('pageshow',event=>{if(event.persisted){render();scheduleAI();}});
  render(); openHash();
})();

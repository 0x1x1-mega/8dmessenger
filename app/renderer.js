// FriendChat renderer — runs in the Electron window.
// Uses the browser's built-in WebSocket, no Node APIs needed here.

let ws = null;
let myUsername = null;
let currentView = { type: 'channel', name: 'general' }; // or { type: 'dm', name: 'alice' }
let knownUsers = [];
let knownChannels = ['general', 'random'];

// history[key] = array of message objects, key = "channel:general" or "dm:alice"
const history = {};

function keyFor(view) {
  return `${view.type}:${view.name}`;
}
function historyFor(view) {
  const k = keyFor(view);
  if (!history[k]) history[k] = [];
  return history[k];
}

// --- DOM refs ---
const loginScreen = document.getElementById('login-screen');
const appScreen = document.getElementById('app-screen');
const usernameInput = document.getElementById('username-input');
const serverInput = document.getElementById('server-input');
const joinBtn = document.getElementById('join-btn');
const loginError = document.getElementById('login-error');

const channelListEl = document.getElementById('channel-list');
const dmListEl = document.getElementById('dm-list');
const meLabel = document.getElementById('me-label');
const chatHeader = document.getElementById('chat-header');
const messagesEl = document.getElementById('messages');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');

joinBtn.addEventListener('click', connect);
usernameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });
sendBtn.addEventListener('click', sendCurrentMessage);
messageInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendCurrentMessage(); });

function connect() {
  const username = usernameInput.value.trim();
  const url = serverInput.value.trim();
  if (!username) {
    loginError.textContent = 'Enter a username.';
    return;
  }
  loginError.textContent = '';
  joinBtn.disabled = true;
  joinBtn.textContent = 'Connecting…';

  // Free Render web services spin down after inactivity and take up to
  // ~60s to wake back up on the next connection. Let the user know
  // instead of it looking frozen.
  const wakeupTimer = setTimeout(() => {
    loginError.textContent = 'Still connecting — the server may be waking up from sleep (can take ~1 min)…';
    loginError.classList.remove('error');
  }, 4000);

  try {
    ws = new WebSocket(url);
  } catch (e) {
    loginError.textContent = 'Invalid server address.';
    resetJoinButton();
    return;
  }

  ws.addEventListener('open', () => {
    clearTimeout(wakeupTimer);
    ws.send(JSON.stringify({ type: 'join', username }));
  });

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    handleServerMessage(msg);
  });

  ws.addEventListener('close', () => {
    clearTimeout(wakeupTimer);
    if (myUsername) {
      appendSystemMessage(currentView, 'Disconnected from server.');
    } else {
      loginError.textContent = 'Could not connect to server.';
      loginError.classList.add('error');
    }
    resetJoinButton();
  });

  ws.addEventListener('error', () => {
    if (!myUsername) {
      loginError.textContent = 'Could not connect to server.';
      loginError.classList.add('error');
    }
  });
}

function resetJoinButton() {
  joinBtn.disabled = false;
  joinBtn.textContent = 'Join';
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case 'error':
      if (!myUsername) {
        loginError.textContent = msg.text;
      } else {
        appendSystemMessage(currentView, msg.text, true);
      }
      break;

    case 'joined':
      myUsername = msg.username;
      knownChannels = msg.channels;
      resetJoinButton();
      enterApp();
      break;

    case 'user_list':
      knownUsers = msg.users.filter((u) => u !== myUsername);
      knownChannels = msg.channels || knownChannels;
      renderSidebar();
      break;

    case 'channel_message':
    case 'system': {
      const view = { type: 'channel', name: msg.channel };
      historyFor(view).push(msg);
      if (isCurrentView(view)) renderMessages();
      break;
    }

    case 'dm': {
      const other = msg.from === myUsername ? msg.to : msg.from;
      const view = { type: 'dm', name: other };
      historyFor(view).push(msg);
      if (isCurrentView(view)) renderMessages();
      break;
    }
  }
}

function isCurrentView(view) {
  return currentView.type === view.type && currentView.name === view.name;
}

function enterApp() {
  loginScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  meLabel.textContent = `Signed in as ${myUsername}`;
  switchView({ type: 'channel', name: 'general' });
  renderSidebar();
}

function renderSidebar() {
  channelListEl.innerHTML = '';
  knownChannels.forEach((ch) => {
    const div = document.createElement('div');
    div.textContent = `# ${ch}`;
    if (currentView.type === 'channel' && currentView.name === ch) div.classList.add('active');
    div.addEventListener('click', () => switchView({ type: 'channel', name: ch }));
    channelListEl.appendChild(div);
  });

  dmListEl.innerHTML = '';
  knownUsers.forEach((u) => {
    const div = document.createElement('div');
    div.textContent = u;
    if (currentView.type === 'dm' && currentView.name === u) div.classList.add('active');
    div.addEventListener('click', () => switchView({ type: 'dm', name: u }));
    dmListEl.appendChild(div);
  });
}

function switchView(view) {
  currentView = view;
  chatHeader.textContent = view.type === 'channel' ? `# ${view.name}` : `@ ${view.name}`;
  renderSidebar();
  renderMessages();
  messageInput.focus();
}

function renderMessages() {
  messagesEl.innerHTML = '';
  historyFor(currentView).forEach(renderOneMessage);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function renderOneMessage(msg) {
  const div = document.createElement('div');
  const time = new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (msg.type === 'system') {
    div.className = 'msg system';
    div.textContent = msg.text;
  } else if (msg.type === 'error') {
    div.className = 'msg error';
    div.textContent = msg.text;
  } else {
    div.className = 'msg';
    div.innerHTML = `<span class="author">${escapeHtml(msg.from)}</span><span class="time">${time}</span><div class="body">${escapeHtml(msg.text)}</div>`;
  }
  messagesEl.appendChild(div);
}

function appendSystemMessage(view, text, isError = false) {
  historyFor(view).push({ type: isError ? 'error' : 'system', text, timestamp: Date.now() });
  if (isCurrentView(view)) renderMessages();
}

function sendCurrentMessage() {
  const text = messageInput.value.trim();
  if (!text || !ws || ws.readyState !== WebSocket.OPEN) return;

  if (currentView.type === 'channel') {
    ws.send(JSON.stringify({ type: 'channel_message', channel: currentView.name, text }));
  } else {
    ws.send(JSON.stringify({ type: 'dm', to: currentView.name, text }));
  }
  messageInput.value = '';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

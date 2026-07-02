# FriendChat

A tiny Discord-like chat app: an Electron desktop client + a Node.js WebSocket server.

## How it works

- **`server/`** — a plain Node.js process that keeps track of who's online and relays messages. Run this on one machine (your PC, a Raspberry Pi, a cheap VPS — anything reachable by your friends).
- **`app/`** — the Electron desktop app your friends install and run. It connects to the server's address over WebSocket.

There's no database yet — messages only exist while the server is running (nothing is saved to disk). That's the first thing we can add next.

## 1. Run the server

```bash
cd server
npm install
npm start
```

You should see `FriendChat server listening on ws://localhost:8080`.

## 2. Run the app (on the same machine, for testing)

In a new terminal:

```bash
cd app
npm install
npm start
```

A window opens. Type a username and hit Join — for local testing, click "Advanced: change server address" and enter `ws://localhost:8080` (plain `ws://`, not `wss://`, since there's no TLS locally). Open a second copy of the app (run `npm start` again in another terminal) with a different username to test chatting with "yourself".

## 3. Deploying the server to Render (recommended)

`localhost` only works on your own machine — friends running the compiled app need a real, internet-reachable address. This repo includes a `render.yaml` blueprint so deployment is mostly one click:

1. Push this whole `friendchat/` folder to a GitHub repo.
2. On [render.com](https://render.com), click **New > Blueprint**, and point it at your repo. Render will read `render.yaml` and auto-configure a web service rooted at `server/`.
3. Deploy. Render gives you a URL like `friendchat-server-xxxx.onrender.com`.
4. Open `app/config.js` and set:
   ```js
   const DEFAULT_SERVER_URL = 'wss://friendchat-server-xxxx.onrender.com';
   ```
   Note it's `wss://` (secure WebSocket), not `ws://` — Render serves everything over TLS.
5. Rebuild/repackage the app (see step 4 below) and send it to your friends. They won't need to type a server address at all — it's baked in as the default. (There's still an "Advanced" link on the login screen in case you ever need to point someone at a different server.)

**Good to know about Render's free tier:** the server spins down after 15 minutes with no traffic and takes about a minute to wake back up on the next connection. The app shows a "waking up…" message during that wait, so it won't look frozen — whoever opens the app first after a quiet period just waits ~60 seconds. If that delay ever bothers you, Render's paid Starter tier ($7/mo) keeps it always-on.

## 4. Packaging the app so friends don't need to run `npm start`

Once you're happy with it, use [electron-builder](https://www.electron.build/) to produce a `.exe`/`.dmg`/`.AppImage` your friends can just double-click. I can help set that up when you're ready.

## What's next (roadmap ideas)

- Save messages to a database (SQLite is easiest) so history persists across restarts
- Real accounts with passwords instead of just claiming a username
- Voice chat (this is a much bigger lift — usually via WebRTC)
- Custom/multiple servers, roles, permissions
- Notifications, unread indicators, typing indicators

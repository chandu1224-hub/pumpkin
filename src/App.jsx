import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, ArrowUpRight, Check, ChevronRight, Copy, Headphones,
  MessageCircle, Mic2, Music2, Plus, Settings, Share2, Sparkles,
  Users, Video, X, Play, Send, LockKeyhole, Globe2
} from "lucide-react";

const AVATARS = ["🎃", "🦊", "🐼", "🐸", "🐻", "🐯", "🐨", "🐙"];
const makeCode = () => `PUMP-${Math.floor(1000 + Math.random() * 9000)}`;
const loadRooms = () => {
  try { return JSON.parse(localStorage.getItem("pumpkin_rooms") || "{}"); }
  catch { return {}; }
};

export default function App() {
  const [rooms, setRooms] = useState(loadRooms);
  const [screen, setScreen] = useState("home");
  const [modal, setModal] = useState("");
  const [roomName, setRoomName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [displayName, setDisplayName] = useState(localStorage.getItem("pumpkin_name") || "");
  const [avatar, setAvatar] = useState(localStorage.getItem("pumpkin_avatar") || "🎃");
  const [activeRoom, setActiveRoom] = useState(null);
  const [tab, setTab] = useState("music");
  const [message, setMessage] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => localStorage.setItem("pumpkin_rooms", JSON.stringify(rooms)), [rooms]);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const code = params.get("room");
    if (code) { setJoinCode(code.toUpperCase()); setModal("join"); }
  }, []);

  const notify = (text) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2300);
  };

  const saveProfile = () => {
    const name = displayName.trim() || "Guest";
    setDisplayName(name);
    localStorage.setItem("pumpkin_name", name);
    localStorage.setItem("pumpkin_avatar", avatar);
  };

  const createRoom = (e) => {
    e.preventDefault();
    saveProfile();
    const code = makeCode();
    const room = {
      code, name: roomName.trim() || "The Hangout",
      host: displayName.trim() || "Guest",
      visibility: "private",
      participants: [{ name: displayName.trim() || "Guest", avatar }],
      messages: [], createdAt: Date.now()
    };
    setRooms(prev => ({ ...prev, [code]: room }));
    enterRoom(room);
    setModal("");
    setRoomName("");
  };

  const joinRoom = (e) => {
    e.preventDefault();
    saveProfile();
    const code = joinCode.trim().toUpperCase().replace(/\s/g, "");
    const room = rooms[code];
    if (!room) return notify("Room not found in this browser demo.");
    const updated = {
      ...room,
      participants: room.participants.some(p => p.name === (displayName || "Guest"))
        ? room.participants
        : [...room.participants, { name: displayName || "Guest", avatar }]
    };
    setRooms(prev => ({ ...prev, [code]: updated }));
    enterRoom(updated);
    setModal("");
  };

  const enterRoom = (room) => {
    setActiveRoom(room);
    setScreen("room");
    setTab("music");
    history.replaceState({}, "", `?room=${room.code}`);
  };

  const refreshRoom = () => {
    if (activeRoom) setActiveRoom(rooms[activeRoom.code] || activeRoom);
  };

  useEffect(() => { refreshRoom(); }, [rooms]);

  const shareLink = `${location.origin}${location.pathname}?room=${activeRoom?.code || ""}`;
  const copy = async (value, label) => {
    try { await navigator.clipboard.writeText(value); notify(`${label} copied`); }
    catch { notify("Couldn't copy. Please copy it manually."); }
  };

  const sendMessage = (e) => {
    e.preventDefault();
    if (!message.trim() || !activeRoom) return;
    const next = {
      ...activeRoom,
      messages: [...(activeRoom.messages || []), {
        id: crypto.randomUUID(), name: displayName || "Guest", avatar,
        text: message.trim(), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      }]
    };
    setRooms(prev => ({ ...prev, [activeRoom.code]: next }));
    setActiveRoom(next);
    setMessage("");
  };

  const leaveRoom = () => {
    setActiveRoom(null);
    setScreen("home");
    history.replaceState({}, "", location.pathname);
  };

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <header className="topbar">
        <button className="brand" onClick={leaveRoom} aria-label="Pumpkin home">
          <span className="brand-mark">🎃</span><span>pumpkin<span className="brand-dot">.</span></span>
        </button>
        <div className="top-actions">
          <button className="icon-button" onClick={() => setModal("profile")} aria-label="Profile"><span>{avatar}</span></button>
          <button className="icon-button" onClick={() => notify("Settings are coming soon.")} aria-label="Settings"><Settings size={18}/></button>
        </div>
      </header>

      {screen === "home" ? (
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={14}/> YOUR ONLINE HANGOUT</div>
            <h1>Your friends.<br/><span>Your music.</span><br/>Your space.</h1>
            <p className="hero-sub">A little place on the internet to get together, share a song, and make a moment.</p>
            <div className="hero-actions">
              <button className="primary-button" onClick={() => setModal("create")}><Plus size={18}/> Create a room</button>
              <button className="secondary-button" onClick={() => setModal("join")}>Join a room <ArrowUpRight size={17}/></button>
            </div>
            <div className="social-proof"><div className="avatar-stack"><span>🦊</span><span>🐼</span><span>🐸</span><span>🐻</span></div><span>Good times are better together.</span></div>
          </div>
          <div className="hero-art">
            <div className="orbit orbit-a"/><div className="orbit orbit-b"/>
            <div className="float-card card-top"><span className="tiny-icon">♫</span><div><b>Now playing</b><small>Your kind of night</small></div><span className="equalizer"><i/><i/><i/><i/></span></div>
            <div className="pumpkin-illustration"><div className="pumpkin-leaf">✦</div><span>🎃</span></div>
            <div className="float-card card-bottom"><div className="mini-avatars"><span>🦊</span><span>🐼</span><span>🐸</span></div><div><b>Your people are here</b><small>Come hang out</small></div><span className="online-dot"/></div>
            <div className="spark spark-one">✳</div><div className="spark spark-two">✦</div>
          </div>
          <div className="feature-strip">
            <div><span className="feature-icon"><Music2/></span><section><b>Listen together</b><small>Shared music moments</small></section></div>
            <div><span className="feature-icon"><MessageCircle/></span><section><b>Keep the chat going</b><small>Little messages, big energy</small></section></div>
            <div><span className="feature-icon"><Video/></span><section><b>See your people</b><small>Face-to-face hangouts</small></section></div>
          </div>
        </section>
      ) : (
        <section className="room-screen">
          <div className="room-heading">
            <button className="back-button" onClick={leaveRoom}><ArrowLeft size={17}/> Home</button>
            <div className="room-title"><div className="eyebrow"><span className="live-dot"/> YOUR ROOM</div><h1>{activeRoom?.name}</h1><p>Make yourself at home.</p></div>
            <div className="room-share">
              <button className="code-pill" onClick={() => copy(activeRoom?.code, "Room code")}><span>{activeRoom?.code}</span><Copy size={14}/></button>
              <button className="share-button" onClick={() => copy(shareLink, "Invite link")}><Share2 size={16}/> Invite</button>
            </div>
          </div>
          <nav className="room-tabs">
            {[["music","Music",Music2],["chat","Chat",MessageCircle],["video","Video",Video],["people","People",Users]].map(([id,label,Icon]) =>
              <button key={id} className={tab === id ? "room-tab active" : "room-tab"} onClick={() => setTab(id)}><Icon size={17}/>{label}{id === "chat" && activeRoom?.messages?.length > 0 && <span className="tab-count">{activeRoom.messages.length}</span>}</button>
            )}
          </nav>

          <div className="room-content">
            {tab === "music" && <div className="music-panel panel">
              <div className="panel-heading"><div><div className="eyebrow">THE ROOM SOUNDTRACK</div><h2>Set the mood.</h2><p>Pick a song and let the room vibe.</p></div><span className="big-note">♫</span></div>
              <div className="music-placeholder"><div className="vinyl"><div/></div><div><span className="playing-label"><span className="live-dot"/> READY WHEN YOU ARE</span><h3>No song playing yet</h3><p>YouTube music search and shared playback will be connected next.</p></div></div>
              <button className="outline-wide" onClick={() => notify("YouTube music integration is the next milestone.")}><Music2 size={17}/> Add a song <ChevronRight size={17}/></button>
              <div className="notice"><LockKeyhole size={15}/> Music playback will use YouTube's official embedded player.</div>
            </div>}
            {tab === "chat" && <div className="chat-panel panel">
              <div className="panel-heading"><div><div className="eyebrow">ROOM CONVERSATION</div><h2>Say something.</h2><p>Keep the good energy going.</p></div><MessageCircle className="heading-art"/></div>
              <div className="messages">
                {(activeRoom?.messages || []).length === 0 ? <div className="empty-chat"><span>💬</span><b>It's quiet in here...</b><small>Break the ice with the first message.</small></div> :
                  activeRoom.messages.map(m => <div className={`message-row ${m.name === displayName ? "mine" : ""}`} key={m.id}><span className="message-avatar">{m.avatar}</span><div className="message-body"><div><b>{m.name}</b><time>{m.time}</time></div><p>{m.text}</p></div></div>)}
              </div>
              <form className="chat-compose" onSubmit={sendMessage}><input value={message} onChange={e => setMessage(e.target.value)} placeholder="Type a message..." aria-label="Message"/><button type="submit" disabled={!message.trim()}><Send size={17}/></button></form>
              <div className="notice">Demo chat is saved in this browser only. Real-time chat comes next.</div>
            </div>}
            {tab === "video" && <div className="panel feature-coming"><div className="coming-icon"><Video size={30}/></div><div className="eyebrow">FACE-TO-FACE TIME</div><h2>See you soon.</h2><p>Camera, microphone, and group video calling will be added with WebRTC.</p><button className="outline-wide" onClick={() => notify("Video calling is planned for a later milestone.")}>Coming in the next build</button></div>}
            {tab === "people" && <div className="panel people-panel"><div className="panel-heading"><div><div className="eyebrow">THE GUEST LIST</div><h2>Your people.</h2><p>{activeRoom?.participants?.length || 1} here in this browser demo.</p></div><Users className="heading-art"/></div>{(activeRoom?.participants || []).map((p,i) => <div className="person-row" key={`${p.name}-${i}`}><span className="person-avatar">{p.avatar}</span><div><b>{p.name}</b><small>{p.name === activeRoom?.host ? "Host" : "Guest"}</small></div>{p.name === activeRoom?.host && <span className="host-tag">HOST</span>}</div>)}<button className="outline-wide" onClick={() => copy(shareLink, "Invite link")}><Share2 size={17}/> Invite your friends</button></div>}
          </div>
          <div className="room-footnote"><span className="live-dot"/> Room is open <span>·</span> Invite friends to join the fun</div>
        </section>
      )}

      <footer className="footer"><span>🎃 pumpkin</span><span>Made for moments together.</span><span>EARLY ACCESS · 2026</span></footer>

      {modal && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setModal("")}>
        <div className="modal">
          <button className="modal-close" onClick={() => setModal("")}><X size={18}/></button>
          {modal === "create" && <><div className="modal-emoji">🎃</div><div className="eyebrow">START THE HANGOUT</div><h2>Create your room</h2><p>Give your space a name. Your friends can join with a code or invite link.</p><form onSubmit={createRoom}><label>Room name</label><input autoFocus value={roomName} onChange={e => setRoomName(e.target.value)} placeholder="Friday night hangout" maxLength={40}/><label>Your display name</label><input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="What should friends call you?" maxLength={24}/><button className="primary-button full-button" type="submit">Create my room <ArrowUpRight size={17}/></button></form></>}
          {modal === "join" && <><div className="modal-emoji">👋</div><div className="eyebrow">YOU'RE INVITED</div><h2>Join the room</h2><p>Enter the room code your friend shared with you.</p><form onSubmit={joinRoom}><label>Room code</label><input autoFocus value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="PUMP-8291" maxLength={9}/><label>Your display name</label><input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="What should friends call you?" maxLength={24}/><button className="primary-button full-button" type="submit">Let's go <ArrowUpRight size={17}/></button></form></>}
          {modal === "profile" && <><div className="modal-emoji">{avatar}</div><div className="eyebrow">YOUR LITTLE PROFILE</div><h2>Make it yours.</h2><p>Choose a name and an avatar for your hangouts.</p><form onSubmit={e => {e.preventDefault();saveProfile();setModal("");notify("Profile saved");}}><label>Display name</label><input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Your name" maxLength={24}/><label>Pick your avatar</label><div className="avatar-picker">{AVATARS.map(a => <button type="button" className={avatar === a ? "chosen" : ""} onClick={() => setAvatar(a)} key={a}>{a}</button>)}</div><button className="primary-button full-button" type="submit">Save profile <Check size={17}/></button></form></>}
        </div>
      </div>}
      {toast && <div className="toast"><Check size={16}/>{toast}</div>}
    </main>
  );
}

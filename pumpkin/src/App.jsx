import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Copy, MessageCircle, Music2, Plus, Settings, Share2, Sparkles, Users, Video, X, Send, LockKeyhole } from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

const AVATARS = ["🎃", "🦊", "🐼", "🐸", "🐻", "🐯", "🐨", "🐙"];
const YOUTUBE_API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY || "";


let youtubeApiLoader;
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeApiLoader) {
    youtubeApiLoader = new Promise((resolve) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previous === "function") previous();
        resolve(window.YT);
      };
      if (!document.querySelector('script[data-pumpkin-youtube-api]')) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.dataset.pumpkinYoutubeApi = "true";
        document.head.appendChild(script);
      }
    });
  }
  return youtubeApiLoader;
}

function SharedYouTubePlayer({ videoId, room, isHost, onSync }) {
  const mountRef = useRef(null);
  const playerRef = useRef(null);
  const latestRoomRef = useRef(room);
  const lastWriteRef = useRef(0);
  useEffect(() => { latestRoomRef.current = room; }, [room]);

  useEffect(() => {
    let cancelled = false;
    loadYouTubeApi().then((YT) => {
      if (cancelled || !mountRef.current) return;
      const player = new YT.Player(mountRef.current, {
        videoId,
        playerVars: { playsinline: 1, rel: 0, controls: isHost ? 1 : 0, disablekb: isHost ? 0 : 1, origin: window.location.origin },
        events: {
          onReady: () => {
            const currentRoom = latestRoomRef.current;
            const position = Number(currentRoom.music_position_seconds) || 0;
            if (position > 1) player.seekTo(position, true);
            if (currentRoom.music_is_playing) player.playVideo();
          },
          onStateChange: (event) => {
            if (!isHost) return;
            if ([YT.PlayerState.PLAYING, YT.PlayerState.PAUSED, YT.PlayerState.ENDED].includes(event.data)) {
              onSync({ music_video_id: videoId, music_is_playing: event.data === YT.PlayerState.PLAYING, music_position_seconds: Number(player.getCurrentTime?.() || 0) });
            }
          }
        }
      });
      playerRef.current = player;
    }).catch(() => {});
    return () => {
      cancelled = true;
      if (playerRef.current) {
        try { playerRef.current.destroy(); } catch {}
        playerRef.current = null;
      }
    };
  }, [videoId, isHost, onSync]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || isHost) return;
    const position = Number(room.music_position_seconds) || 0;
    const current = Number(player.getCurrentTime?.() || 0);
    if (Math.abs(current - position) > 3) player.seekTo(position, true);
    if (room.music_is_playing) player.playVideo();
    else player.pauseVideo();
  }, [room.music_is_playing, room.music_position_seconds, videoId, isHost]);

  useEffect(() => {
    if (!isHost) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || player.getPlayerState?.() !== 1) return;
      const now = Date.now();
      if (now - lastWriteRef.current < 4500) return;
      lastWriteRef.current = now;
      onSync({ music_video_id: videoId, music_is_playing: true, music_position_seconds: Number(player.getCurrentTime?.() || 0) }, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isHost, videoId, onSync]);

  return <div className={isHost ? "youtube-frame" : "youtube-frame locked"}><div ref={mountRef} /></div>;
}

export default function App() {
  const [screen, setScreen] = useState("home");
  const [modal, setModal] = useState("");
  const [roomName, setRoomName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [displayName, setDisplayName] = useState(localStorage.getItem("pumpkin_name") || "");
  const [avatar, setAvatar] = useState(localStorage.getItem("pumpkin_avatar") || "🎃");
  const [userId, setUserId] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [activeRoom, setActiveRoom] = useState(null);
  const [tab, setTab] = useState("music");
  const [message, setMessage] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [youtubeInput, setYoutubeInput] = useState("");
  const [youtubeResults, setYoutubeResults] = useState([]);
  const [youtubeSearching, setYoutubeSearching] = useState(false);
  const [youtubeSearchError, setYoutubeSearchError] = useState("");
  const notify = useCallback((value) => { setToast(value); window.setTimeout(() => setToast(""), 2600); }, []);
  const isHost = Boolean(activeRoom && activeRoom.created_by === userId);
  const saveProfile = () => {
    const name = displayName.trim() || "Guest";
    setDisplayName(name);
    localStorage.setItem("pumpkin_name", name);
    localStorage.setItem("pumpkin_avatar", avatar);
    return name;
  };

  useEffect(() => {
    let alive = true;
    if (!isSupabaseConfigured) {
      setAuthError("Add your Supabase URL and publishable key to the deployment environment.");
      setAuthReady(true);
      return;
    }
    (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      let session = data.session;
      if (!session) {
        const { data: guest, error: guestError } = await supabase.auth.signInAnonymously();
        if (guestError) throw guestError;
        session = guest.session;
      }
      if (alive) { setUserId(session.user.id); setAuthReady(true); }
    })().catch((error) => {
      if (alive) { setAuthError(error.message || "Guest sign-in failed."); setAuthReady(true); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) setUserId(session?.user?.id || null);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    const code = new URLSearchParams(location.search).get("room");
    if (code) { setJoinCode(code.toUpperCase()); setModal("join"); }
  }, []);

  const loadRoom = async (id) => {
    const [r, p, m] = await Promise.all([
      supabase.from("rooms").select("id,code,name,created_by,music_video_id,music_is_playing,music_position_seconds").eq("id", id).single(),
      supabase.from("room_participants").select("id,user_id,display_name,avatar,role,joined_at").eq("room_id", id).order("joined_at"),
      supabase.from("messages").select("id,sender_id,body,created_at").eq("room_id", id).order("created_at").limit(100)
    ]);
    if (r.error) throw r.error;
    if (p.error) throw p.error;
    if (m.error) throw m.error;
    const people = p.data || [];
    const peopleMap = Object.fromEntries(people.map(x => [x.user_id, x]));
    const room = {
      ...r.data,
      host: people.find(x => x.role === "host")?.display_name || "Host",
      participants: people.map(x => ({ id:x.id, user_id:x.user_id, name:x.display_name, avatar:x.avatar, role:x.role })),
      messages: (m.data || []).map(x => ({
        id:x.id, sender_id:x.sender_id,
        name:peopleMap[x.sender_id]?.display_name || "Guest",
        avatar:peopleMap[x.sender_id]?.avatar || "🎃",
        text:x.body, time:new Date(x.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})
      }))
    };
    setActiveRoom(room);
    return room;
  };

  const enterRoom = async (id) => {
    const room = await loadRoom(id);
    setScreen("room");
    setTab("music");
    history.replaceState({}, "", `?room=${room.code}`);
  };

  useEffect(() => {
    if (!activeRoom?.id) return;
    const refresh = () => loadRoom(activeRoom.id).catch(error => notify(error.message));
    const channel = supabase.channel(`pumpkin-room-${activeRoom.id}`)
      .on("postgres_changes", {event:"UPDATE",schema:"public",table:"rooms",filter:`id=eq.${activeRoom.id}`}, (payload) => {
        setActiveRoom(current => current?.id === activeRoom.id ? {...current, ...payload.new} : current);
      })
      .on("postgres_changes", {event:"*",schema:"public",table:"room_participants",filter:`room_id=eq.${activeRoom.id}`}, refresh)
      .on("postgres_changes", {event:"INSERT",schema:"public",table:"messages",filter:`room_id=eq.${activeRoom.id}`}, refresh)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeRoom?.id]);

  const shareLink = `${location.origin}${location.pathname}?room=${activeRoom?.code || ""}`;
  const copy = async (value, label) => {
    try { await navigator.clipboard.writeText(value); notify(`${label} copied`); }
    catch { notify("Copy failed. Please copy it manually."); }
  };

  const createRoom = async (e) => {
    e.preventDefault();
    if (!userId) return notify("Guest session is not ready yet.");
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("create_room", {p_name:roomName.trim() || "The Hangout",p_display_name:saveProfile(),p_avatar:avatar});
      if (error) throw error;
      await enterRoom(Array.isArray(data) ? data[0].room_id : data.room_id);
      setModal(""); setRoomName("");
    } catch (error) { notify(error.message || "Room creation failed."); }
    finally { setBusy(false); }
  };

  const joinRoom = async (e) => {
    e.preventDefault();
    if (!userId) return notify("Guest session is not ready yet.");
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("join_room", {p_code:joinCode.trim().toUpperCase().replace(/\s/g,""),p_display_name:saveProfile(),p_avatar:avatar});
      if (error) throw error;
      await enterRoom(Array.isArray(data) ? data[0].room_id : data.room_id);
      setModal("");
    } catch (error) { notify(error.message || "Room not found."); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    const query = youtubeInput.trim();
    if (!isHost || !query || /^https?:\\/\\//i.test(query) || /^[a-zA-Z0-9_-]{11}$/.test(query)) {
      setYoutubeResults([]);
      setYoutubeSearchError("");
      setYoutubeSearching(false);
      return;
    }
    if (!YOUTUBE_API_KEY) {
      setYoutubeResults([]);
      setYoutubeSearchError("YouTube search needs an API key. You can still paste a video link.");
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setYoutubeSearching(true);
      setYoutubeSearchError("");
      try {
        const params = new URLSearchParams({
          part: "snippet", type: "video", maxResults: "8",
          q: query, key: YOUTUBE_API_KEY, videoEmbeddable: "true", safeSearch: "moderate"
        });
        const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || "YouTube search failed.");
        setYoutubeResults((data.items || []).filter(item => item.id?.videoId).map(item => ({
          id: item.id.videoId,
          title: item.snippet?.title || "YouTube video",
          channel: item.snippet?.channelTitle || "YouTube",
          thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || ""
        })));
      } catch (error) {
        if (error.name !== "AbortError") setYoutubeSearchError(error.message || "YouTube search failed.");
      } finally {
        if (!controller.signal.aborted) setYoutubeSearching(false);
      }
    }, 450);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [youtubeInput, isHost]);

  const chooseYoutubeVideo = async (videoId) => {
    if (!activeRoom?.id || !isHost) return;
    const { error } = await supabase.from("rooms").update({
      music_video_id: videoId, music_is_playing: false, music_position_seconds: 0
    }).eq("id", activeRoom.id);
    if (error) return notify(error.message || "Could not share this song.");
    setYoutubeInput("");
    setYoutubeResults([]);
    notify("Song shared with the room.");
  };

  const syncMusic = useCallback(async (patch, silent = false) => {
    if (!activeRoom?.id || !isHost) return;
    const { error } = await supabase.from("rooms").update(patch).eq("id", activeRoom.id);
    if (error && !silent) notify(error.message || "Music sync failed.");
  }, [activeRoom?.id, isHost, notify]);

  const addYoutubeVideo = async (e) => {
    e.preventDefault();
    if (!activeRoom?.id || !isHost) return notify("Only the room host can change the soundtrack.");
    const raw = youtubeInput.trim();
    let id = raw;
    try {
      if (/^https?:\/\//i.test(raw)) {
        const url = new URL(raw);
        if (url.hostname === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
        else if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(url.hostname)) {
          id = url.searchParams.get("v") || url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || "";
        } else id = "";
      }
    } catch { id = ""; }
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return notify("Enter a valid YouTube video link or 11-character video ID.");
    const { error } = await supabase.from("rooms").update({ music_video_id: id, music_is_playing: false, music_position_seconds: 0 }).eq("id", activeRoom.id);
    if (error) return notify(error.message || "Could not set the room soundtrack.");
    setYoutubeInput("");
    setYoutubeResults([]);
    notify("Shared soundtrack updated.");
  };

  const clearYoutubeVideo = async () => {
    if (!activeRoom?.id || !isHost) return;
    const { error } = await supabase.from("rooms").update({ music_video_id: null, music_is_playing: false, music_position_seconds: 0 }).eq("id", activeRoom.id);
    if (error) notify(error.message || "Could not clear the soundtrack.");
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!message.trim() || !activeRoom || !userId) return;
    const body = message.trim();
    setMessage("");
    const { error } = await supabase.from("messages").insert({room_id:activeRoom.id,sender_id:userId,body});
    if (error) { setMessage(body); notify(error.message || "Message failed to send."); }
  };

  const leaveRoom = () => { setActiveRoom(null); setScreen("home"); history.replaceState({}, "", location.pathname); };
  const backendNotice = authError.toLowerCase().includes("anonymous")
    ? "Enable Anonymous Sign-Ins in Supabase Authentication settings, then reload."
    : authError;

  return <main className="app-shell">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <header className="topbar">
      <button className="brand" onClick={leaveRoom}><span className="brand-mark">🎃</span><span>pumpkin<span className="brand-dot">.</span></span></button>
      <div className="top-actions">
        <button className="icon-button" onClick={()=>setModal("profile")} aria-label="Profile">{avatar}</button>
        <button className="icon-button" onClick={()=>notify("Settings are coming soon.")} aria-label="Settings"><Settings size={18}/></button>
      </div>
    </header>

    {screen === "home" ? <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><Sparkles size={14}/> YOUR ONLINE HANGOUT</div>
        <h1>Your friends.<br/><span>Your music.</span><br/>Your space.</h1>
        <p className="hero-sub">A little place on the internet to get together, share a song, and make a moment.</p>
        {backendNotice && <div className="notice"><LockKeyhole size={15}/>{backendNotice}</div>}
        {!authReady && <div className="notice"><span className="live-dot"/> Connecting your guest session…</div>}
        <div className="hero-actions">
          <button className="primary-button" disabled={!userId} onClick={()=>setModal("create")}><Plus size={18}/> Create a room</button>
          <button className="secondary-button" disabled={!userId} onClick={()=>setModal("join")}>Join a room <ArrowUpRight size={17}/></button>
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
    </section> : <section className="room-screen">
      <div className="room-heading">
        <button className="back-button" onClick={leaveRoom}><ArrowLeft size={17}/> Home</button>
        <div className="room-title"><div className="eyebrow"><span className="live-dot"/> YOUR ROOM</div><h1>{activeRoom?.name}</h1><p>Make yourself at home.</p></div>
        <div className="room-share"><button className="code-pill" onClick={()=>copy(activeRoom?.code,"Room code")}>{activeRoom?.code} <Copy size={14}/></button><button className="share-button" onClick={()=>copy(shareLink,"Invite link")}><Share2 size={16}/> Invite</button></div>
      </div>
      <nav className="room-tabs">{[["music","Music",Music2],["chat","Chat",MessageCircle],["video","Video",Video],["people","People",Users]].map(([id,label,Icon])=><button key={id} className={tab===id?"room-tab active":"room-tab"} onClick={()=>setTab(id)}><Icon size={17}/>{label}{id==="chat" && activeRoom?.messages?.length>0 && <span className="tab-count">{activeRoom.messages.length}</span>}</button>)}</nav>
      <div className="room-content">
        {tab==="music" && <div className="music-panel panel"><div className="panel-heading"><div><div className="eyebrow">THE ROOM SOUNDTRACK</div><h2>Set the mood.</h2><p>Pick a song and let the room vibe.</p></div><span className="big-note">♫</span></div><div className="music-placeholder">{activeRoom?.music_video_id ? <SharedYouTubePlayer videoId={activeRoom.music_video_id} room={activeRoom} isHost={isHost} onSync={syncMusic}/> : <><div className="vinyl"><div/></div><div><span className="playing-label"><span className="live-dot"/> READY WHEN YOU ARE</span><h3>No song playing yet</h3><p>{isHost ? "Add a YouTube link and everyone in the room will see it." : "The host has not added a soundtrack yet."}</p></div></>}</div>{isHost && <><form className="youtube-add" onSubmit={addYoutubeVideo}><input value={youtubeInput} onChange={e=>setYoutubeInput(e.target.value)} placeholder="Search songs or paste a YouTube link..." aria-label="Search songs or paste a YouTube link"/><button type="submit" disabled={!youtubeInput.trim()}><Plus size={17}/> Add link</button></form>{youtubeSearching && <div className="youtube-search-status">Searching YouTube…</div>}{youtubeSearchError && <div className="youtube-search-status">{youtubeSearchError}</div>}{youtubeResults.length>0 && <div className="youtube-results" aria-label="YouTube search results">{youtubeResults.map(result=><button type="button" className="youtube-result" key={result.id} onClick={()=>chooseYoutubeVideo(result.id)}><img src={result.thumbnail} alt="" loading="lazy"/><span><b>{result.title}</b><small>{result.channel}</small></span><Plus size={17}/></button>)}</div>}{activeRoom?.music_video_id && <button className="outline-wide clear-video" onClick={clearYoutubeVideo}>Clear current video</button>}</>}<div className="notice"><LockKeyhole size={15}/> Official YouTube player. The host controls playback and the room follows along.</div></div>}
        {tab==="chat" && <div className="chat-panel panel"><div className="panel-heading"><div><div className="eyebrow">ROOM CONVERSATION</div><h2>Say something.</h2><p>Keep the good energy going.</p></div><MessageCircle className="heading-art"/></div><div className="messages">{(activeRoom?.messages||[]).length===0?<div className="empty-chat"><span>💬</span><b>It's quiet in here...</b><small>Break the ice with the first message.</small></div>:activeRoom.messages.map(m=><div className={`message-row ${m.sender_id===userId?"mine":""}`} key={m.id}><span className="message-avatar">{m.avatar}</span><div className="message-body"><div><b>{m.name}</b><time>{m.time}</time></div><p>{m.text}</p></div></div>)}</div><form className="chat-compose" onSubmit={sendMessage}><input value={message} onChange={e=>setMessage(e.target.value)} placeholder="Type a message..." aria-label="Message"/><button type="submit" disabled={!message.trim()}><Send size={17}/></button></form><div className="notice">Messages are shared with members of this room.</div></div>}
        {tab==="video" && <div className="panel feature-coming"><div className="coming-icon"><Video size={30}/></div><div className="eyebrow">FACE-TO-FACE TIME</div><h2>See you soon.</h2><p>Camera, microphone, and group video calling will be added with WebRTC.</p><button className="outline-wide" onClick={()=>notify("Video calling is planned for a later milestone.")}>Coming in a later build</button></div>}
        {tab==="people" && <div className="panel people-panel"><div className="panel-heading"><div><div className="eyebrow">THE GUEST LIST</div><h2>Your people.</h2><p>{activeRoom?.participants?.length||0} in this room.</p></div><Users className="heading-art"/></div>{(activeRoom?.participants||[]).map(p=><div className="person-row" key={p.id}><span className="person-avatar">{p.avatar}</span><div><b>{p.name}</b><small>{p.role==="host"?"Host":"Guest"}</small></div>{p.role==="host"&&<span className="host-tag">HOST</span>}</div>)}<button className="outline-wide" onClick={()=>copy(shareLink,"Invite link")}><Share2 size={17}/> Invite your friends</button></div>}
      </div>
      <div className="room-footnote"><span className="live-dot"/> Room is open <span>·</span> Invite friends to join the fun</div>
    </section>}

    <footer className="footer"><span>🎃 pumpkin</span><span>Made for moments together.</span><span>EARLY ACCESS · 2026</span></footer>

    {modal && <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setModal("")}><div className="modal">
      <button className="modal-close" onClick={()=>setModal("")}><X size={18}/></button>
      {modal==="create" && <><div className="modal-emoji">🎃</div><div className="eyebrow">START THE HANGOUT</div><h2>Create your room</h2><p>Give your space a name. Your friends can join with a code or invite link.</p><form onSubmit={createRoom}><label>Room name</label><input autoFocus value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="Friday night hangout" maxLength={60}/><label>Your display name</label><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="What should friends call you?" maxLength={32}/><button className="primary-button full-button" disabled={busy||!authReady} type="submit">{busy?"Creating…":"Create my room"} <ArrowUpRight size={17}/></button></form></>}
      {modal==="join" && <><div className="modal-emoji">👋</div><div className="eyebrow">YOU'RE INVITED</div><h2>Join the room</h2><p>Enter the room code your friend shared with you.</p><form onSubmit={joinRoom}><label>Room code</label><input autoFocus value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="A1B2C3D4" maxLength={8}/><label>Your display name</label><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="What should friends call you?" maxLength={32}/><button className="primary-button full-button" disabled={busy||!authReady} type="submit">{busy?"Joining…":"Let's go"} <ArrowUpRight size={17}/></button></form></>}
      {modal==="profile" && <><div className="modal-emoji">{avatar}</div><div className="eyebrow">YOUR LITTLE PROFILE</div><h2>Make it yours.</h2><p>Choose a name and avatar for your hangouts.</p><form onSubmit={e=>{e.preventDefault();saveProfile();setModal("");notify("Profile saved");}}><label>Display name</label><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Your name" maxLength={32}/><label>Pick your avatar</label><div className="avatar-picker">{AVATARS.map(a=><button type="button" className={avatar===a?"chosen":""} onClick={()=>setAvatar(a)} key={a}>{a}</button>)}</div><button className="primary-button full-button" type="submit">Save profile <Check size={17}/></button></form></>}
    </div></div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </main>;
}

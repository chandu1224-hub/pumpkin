import React, { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import RoomVideoCall from "./components/RoomVideoCall";
import ExplorePage from "./components/ExplorePage";
import { ArrowLeft, ArrowUpRight, Check, Copy, MessageCircle, Music2, Plus, Settings, Share2, Sparkles, Users, Video, X, Send, LockKeyhole, Search } from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

const AVATARS = ["🎃", "🦊", "🐼", "🐸", "🐻", "🐯", "🐨", "🐙"];

function formatDuration(value) { const seconds=Math.max(0,Number(value)||0); const hours=Math.floor(seconds/3600); const minutes=Math.floor((seconds%3600)/60); return hours ? `${hours}h ${minutes}m` : `${minutes}m`; }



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

function SharedYouTubePlayer({ videoId, room, isHost, onSync, onEnded }) {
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
        playerVars: { playsinline: 1, rel: 0, controls: 1, disablekb: 0, origin: window.location.origin },
        events: {
          onReady: () => {
            const currentRoom = latestRoomRef.current;
            const position = Number(currentRoom.music_position_seconds) || 0;
            if (position > 1) player.seekTo(position, true);
            if (currentRoom.music_is_playing) player.playVideo();
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) onEnded?.();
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
    if (!player) return;
    const position = Number(room.music_position_seconds) || 0;
    const current = Number(player.getCurrentTime?.() || 0);
    if (Math.abs(current - position) > 3) player.seekTo(position, true);
    if (room.music_is_playing) player.playVideo();
    else player.pauseVideo();
  }, [room.music_is_playing, room.music_position_seconds, videoId]);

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

  return <div className="youtube-frame"><div ref={mountRef} /></div>;
}

export default function App() {
  const [screen, setScreen] = useState("home");
  const [modal, setModal] = useState("");
  const [roomName, setRoomName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [displayName, setDisplayName] = useState(localStorage.getItem("pumpkin_name") || "");
  const [avatar, setAvatar] = useState(localStorage.getItem("pumpkin_avatar") || "🎃");
  const [profileImageUrl, setProfileImageUrl] = useState("");
  const [chatWallpaperUrl, setChatWallpaperUrl] = useState("");
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
  const [chatMediaBusy, setChatMediaBusy] = useState(false);
  const profileImageInputRef = useRef(null);
  const wallpaperInputRef = useRef(null);
  const [userId, setUserId] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authMode, setAuthMode] = useState("login");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [isPublicRoom, setIsPublicRoom] = useState(false);
  const [exploreCountryCode, setExploreCountryCode] = useState("");
  const [showSplash, setShowSplash] = useState(true);
  const [publicRooms, setPublicRooms] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminStats, setAdminStats] = useState(null);
  const [adminAccounts, setAdminAccounts] = useState(null);
  const [adminAccountsLoading, setAdminAccountsLoading] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const sessionIdRef = useRef(null);
  const [activeRoom, setActiveRoom] = useState(null);
  const [tab, setTab] = useState("music");
  const [message, setMessage] = useState("");
  const messagesRef = useRef(null);
  const messageInputRef = useRef(null);
  const pendingMessagesRef = useRef([]);
  const shouldStickToBottomRef = useRef(true);
  const [showNewMessages, setShowNewMessages] = useState(false);
  const chatStatusChannelRef = useRef(null);
  const typingTimerRef = useRef(null);
  const [remoteTyping, setRemoteTyping] = useState(false);
  const [messageStatuses, setMessageStatuses] = useState({});
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [youtubeInput, setYoutubeInput] = useState("");
  const [youtubeResults, setYoutubeResults] = useState([]);
  const [roomQueue, setRoomQueue] = useState([]);
  const [dedications, setDedications] = useState([]);
  const [dedicationSong, setDedicationSong] = useState(null);
  const [dedicationRecipient, setDedicationRecipient] = useState("room");
  const [dedicationMessage, setDedicationMessage] = useState("");
  const [dedicationBusy, setDedicationBusy] = useState(false);
  const autoAdvanceRef = useRef(false);
  const [youtubeSearching, setYoutubeSearching] = useState(false);
  const [youtubeSearchError, setYoutubeSearchError] = useState("");
  const [youtubeQuotaResetAt, setYoutubeQuotaResetAt] = useState(() => {
    const saved = Number(localStorage.getItem("pumpkin_youtube_quota_reset") || 0);
    return saved > Date.now() ? saved : 0;
  });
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
    const viewport = window.visualViewport;
    const updateViewportHeight = () => document.documentElement.style.setProperty("--pumpkin-viewport-height", `${viewport?.height || window.innerHeight}px`);
    updateViewportHeight();
    viewport?.addEventListener("resize", updateViewportHeight);
    viewport?.addEventListener("scroll", updateViewportHeight);
    window.addEventListener("resize", updateViewportHeight);
    return () => {
      viewport?.removeEventListener("resize", updateViewportHeight);
      viewport?.removeEventListener("scroll", updateViewportHeight);
      window.removeEventListener("resize", updateViewportHeight);
      document.documentElement.style.removeProperty("--pumpkin-viewport-height");
    };
  }, []);

  useEffect(() => {
    const splashTimer = window.setTimeout(() => setShowSplash(false), 2100);
    return () => window.clearTimeout(splashTimer);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let listener;
    CapacitorApp.addListener("appUrlOpen", async ({ url }) => {
      if (!url?.startsWith("com.pumpkin.social://login-callback")) return;
      try {
        const callback = new URL(url);
        const code = callback.searchParams.get("code");
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          const { data, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          if (!data.session?.user) throw new Error("Google sign-in returned without an active session.");
          setUserId(data.session.user.is_anonymous ? null : data.session.user.id);
          setAuthUser(data.session.user.is_anonymous ? null : data.session.user);
          setModal("");
          notify("Signed in successfully.");
        } else {
          const message = callback.searchParams.get("error_description") || callback.searchParams.get("error");
          if (message) throw new Error(message);
          throw new Error("Google sign-in did not return an authorization code.");
        }
        await Browser.close();
      } catch (error) {
        notify(error.message || "Google sign-in could not be completed.");
      }
    }).then(value => { listener = value; });
    return () => { listener?.remove(); };
  }, []);

  useEffect(() => {
    let alive = true;
    if (!isSupabaseConfigured) {
      setAuthError("Add your Supabase URL and publishable key to the deployment environment.");
      setAuthReady(true);
      return;
    }
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) throw error;
      if (data.session?.user?.is_anonymous) await supabase.auth.signOut();
      if (alive) { const signedInUser = data.session?.user && !data.session.user.is_anonymous ? data.session.user : null; setUserId(signedInUser?.id || null); setAuthUser(signedInUser); setAuthReady(true); }
    }).catch(error => {
      if (alive) { setAuthError(error.message || "Could not load your session."); setAuthReady(true); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) {
        const signedInUser = session?.user && !session.user.is_anonymous ? session.user.id : null;
        setUserId(signedInUser);
        setAuthUser(session?.user && !session.user.is_anonymous ? session.user : null);
        if (signedInUser) setModal("");
      }
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (userId) {
      const pending = localStorage.getItem("pumpkin_pending_action");
      if (pending === "create" || pending === "join") {
        localStorage.removeItem("pumpkin_pending_action");
        setModal(pending);
      }
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) { setProfileImageUrl(""); return; }
    let alive = true;
    supabase.from("pumpkin_user_profiles").select("avatar_url").eq("user_id", userId).maybeSingle().then(({data,error}) => { if (alive && !error) setProfileImageUrl(data?.avatar_url || ""); });
    return () => { alive = false; };
  }, [userId]);

  useEffect(() => {
    if (!userId || !activeRoom?.id) { setChatWallpaperUrl(""); return; }
    let alive = true;
    supabase.from("pumpkin_room_preferences").select("wallpaper_url").eq("user_id", userId).eq("room_id", activeRoom.id).maybeSingle().then(({data,error}) => { if (alive && !error) setChatWallpaperUrl(data?.wallpaper_url || ""); });
    return () => { alive = false; };
  }, [userId, activeRoom?.id]);

  useEffect(() => {
    if (!userId) { setIsAdmin(false); setAdminStats(null); return; }
    let alive = true;
    supabase.rpc("is_pumpkin_admin").then(({ data, error }) => {
      if (alive && !error) setIsAdmin(Boolean(data));
    });
    let sessionId;
    let heartbeat;
    supabase.rpc("start_app_session").then(({ data, error }) => {
      if (error || !alive || !data) return;
      sessionId = data;
      sessionIdRef.current = data;
      heartbeat = window.setInterval(() => {
        if (document.visibilityState === "visible") supabase.rpc("heartbeat_app_session", { p_session_id: sessionId });
      }, 30000);
    });
    const finish = () => { if (sessionId) supabase.rpc("end_app_session", { p_session_id: sessionId }); };
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && sessionId) supabase.rpc("heartbeat_app_session", { p_session_id: sessionId });
    };
    window.addEventListener("pagehide", finish);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive = false;
      if (heartbeat) window.clearInterval(heartbeat);
      finish();
      window.removeEventListener("pagehide", finish);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userId]);

  const loadAdminAccounts = async () => {
    setAdminAccountsLoading(true);
    const { data, error } = await supabase.rpc("get_pumpkin_admin_accounts");
    if (error) notify(error.message || "Could not load registered accounts.");
    else setAdminAccounts(data || []);
    setAdminAccountsLoading(false);
  };

  const loadAdminStats = async () => {
    setAdminLoading(true);
    const { data, error } = await supabase.rpc("get_pumpkin_admin_stats");
    if (error) notify(error.message || "Could not load admin analytics.");
    else setAdminStats(data);
    setAdminLoading(false);
  };

  useEffect(() => {
    if (modal === "admin" && isAdmin) loadAdminStats();
  }, [modal, isAdmin]);

  useEffect(() => {
    const code = new URLSearchParams(location.search).get("room");
    if (code) { setJoinCode(code.toUpperCase()); setModal("join"); }
  }, []);

  useEffect(() => {
    if (!userId || screen !== "home") { setPublicRooms([]); return; }
    let alive = true;
    supabase.from("rooms").select("id,code,name,created_at").eq("is_public", true).eq("is_active", true).order("created_at", { ascending: false }).limit(20)
      .then(({ data, error }) => { if (alive && !error) setPublicRooms(data || []); });
    return () => { alive = false; };
  }, [userId, screen]);

  const joinPublicRoom = async (room) => {
    if (!userId) { setModal("auth"); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("join_room", { p_code: room.code, p_display_name: saveProfile(), p_avatar: avatar });
      if (error) throw error;
      await enterRoom(Array.isArray(data) ? data[0].room_id : data.room_id);
    } catch (error) { notify(error.message || "Could not join this public room."); }
    finally { setBusy(false); }
  };

  const navigateTab = (nextTab) => { history.pushState({ pumpkinTab: nextTab }, "", location.href); setTab(nextTab); };

  const loadRoom = async (id) => {
    const [r, p, m] = await Promise.all([
      supabase.from("rooms").select("id,code,name,created_by,music_video_id,music_is_playing,music_position_seconds,music_title,music_artist,music_started_at,music_track_token").eq("id", id).single(),
      supabase.from("room_participants").select("id,user_id,display_name,avatar,role,joined_at").eq("room_id", id).order("joined_at"),
      supabase.from("messages").select("id,sender_id,body,created_at").eq("room_id", id).order("created_at").limit(100)
    ]);
    if (r.error) throw r.error;
    if (p.error) throw p.error;
    if (m.error) throw m.error;
    const people = p.data || [];
    const profileResult = people.length ? await supabase.from("pumpkin_user_profiles").select("user_id,avatar_url").in("user_id", people.map(person => person.user_id)) : {data:[],error:null};
    const profileMap = Object.fromEntries((profileResult.data || []).map(profile => [profile.user_id, profile.avatar_url]));
    const peopleMap = Object.fromEntries(people.map(x => [x.user_id, {...x, avatar_image_url:profileMap[x.user_id] || ""}]));
    if (profileMap[userId]) setProfileImageUrl(profileMap[userId]);
    const room = {
      ...r.data,
      host: people.find(x => x.role === "host")?.display_name || "Host",
      participants: people.map(x => ({ id:x.id, user_id:x.user_id, name:x.display_name, avatar:x.avatar, avatar_image_url:profileMap[x.user_id] || "", role:x.role })),
      messages: [
        ...(m.data || []).map(x => ({
          id:x.id, sender_id:x.sender_id,
          name:peopleMap[x.sender_id]?.display_name || "Guest",
          avatar:peopleMap[x.sender_id]?.avatar || "🎃",
          avatar_image_url:peopleMap[x.sender_id]?.avatar_image_url || "",
          text:x.body, created_at:x.created_at,
          time:new Date(x.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}),
          status:"sent"
        })),
        ...pendingMessagesRef.current.filter(x => x.room_id === id && !((m.data || []).some(row => row.id === x.id)))
      ].sort((a,b) => new Date(a.created_at || a.client_created_at).getTime() - new Date(b.created_at || b.client_created_at).getTime())
    };
    setActiveRoom(room);
    return room;
  };

  const enterRoom = async (id) => {
    const room = await loadRoom(id);
    setScreen("room");
    setTab("music");
    history.pushState({ pumpkinRoom: true }, "", `?room=${room.code}`);
  };

  useEffect(() => {
    if (!activeRoom?.id) return;
    const refresh = () => loadRoom(activeRoom.id).catch(error => notify(error.message));
    const channel = supabase.channel(`pumpkin-room-${activeRoom.id}`)
      .on("postgres_changes", {event:"UPDATE",schema:"public",table:"rooms",filter:`id=eq.${activeRoom.id}`}, (payload) => {
        setActiveRoom(current => current?.id === activeRoom.id ? {...current, ...payload.new} : current);
      })
      .on("postgres_changes", {event:"*",schema:"public",table:"room_participants",filter:`room_id=eq.${activeRoom.id}`}, async () => {
        try {
          const updated = await loadRoom(activeRoom.id);
          if (userId && !updated.participants.some(person => person.user_id === userId)) {
            setActiveRoom(null);
            setScreen("home");
            history.replaceState({}, "", location.pathname);
            notify("The host removed you from this room.");
          }
        } catch (error) { notify(error.message || "Room refresh failed."); }
      })
      .on("postgres_changes", {event:"INSERT",schema:"public",table:"messages",filter:`room_id=eq.${activeRoom.id}`}, payload => {
        if (payload.new?.sender_id !== userId && payload.new?.id) chatStatusChannelRef.current?.send({ type: "broadcast", event: "receipt", payload: { userId, messageId: payload.new.id, status: "delivered" } });
        const incoming = payload.new;
        const pending = pendingMessagesRef.current.find(item =>
          item.room_id === activeRoom.id &&
          item.sender_id === incoming.sender_id &&
          item.text === incoming.body
        );
        if (pending) {
          pendingMessagesRef.current = pendingMessagesRef.current.filter(item => item.client_id !== pending.client_id);
          setActiveRoom(current => current?.id === activeRoom.id ? {
            ...current,
            messages: current.messages.map(item => item.client_id === pending.client_id ? {
              ...item, id:incoming.id, created_at:incoming.created_at,
              time:new Date(incoming.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}),
              status:"sent", client_id:undefined
            } : item)
          } : current);
        } else {
          refresh();
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeRoom?.id, userId]);

  const shareLink = `${location.origin}${location.pathname}?room=${activeRoom?.code || ""}`;
  const copy = async (value, label) => {
    try { await navigator.clipboard.writeText(value); notify(`${label} copied`); }
    catch { notify("Copy failed. Please copy it manually."); }
  };

  const openRoomAction = (action) => {
    setSettingsOpen(false);
    if (!userId) {
      localStorage.setItem("pumpkin_pending_action", action);
      setAuthMode("login");
      setModal("auth");
      return;
    }
    setModal(action);
  };

  const signOut = async () => {
    setSettingsOpen(false);
    const { error } = await supabase.auth.signOut();
    if (error) return notify(error.message || "Could not log out.");
    setUserId(null);
    setAuthUser(null);
    setActiveRoom(null);
    setScreen("home");
    setModal("");
    localStorage.removeItem("pumpkin_pending_action");
    notify("You have been logged out.");
  };

  const authenticate = async (e) => {
    e.preventDefault();
    if (!authEmail.trim() || !authPassword) return notify("Enter your email and password.");
    setBusy(true);
    try {
      const result = authMode === "signup"
        ? await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword })
        : await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
      if (result.error) throw result.error;
      if (authMode === "signup" && !result.data.session) notify("Check your email to confirm your account, then log in.");
      else { setModal(""); notify("You are signed in."); }
    } catch (error) { notify(error.message || "Authentication failed."); }
    finally { setBusy(false); }
  };

  const signInWithGoogle = async () => {
    setBusy(true);
    try {
      const native = Capacitor.isNativePlatform();
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: native
          ? { redirectTo: "com.pumpkin.social://login-callback", skipBrowserRedirect: true }
          : { redirectTo: window.location.origin }
      });
      if (error) throw error;
      if (native && data?.url) await Browser.open({ url: data.url });
      else if (native) throw new Error("Google sign-in URL was not returned.");
    } catch (error) {
      notify(error.message || "Google sign-in could not start.");
    } finally { setBusy(false); }
  };

  const createRoom = async (e) => {
    e.preventDefault();
    if (!userId) return notify("Guest session is not ready yet.");
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("create_room", {p_name:roomName.trim() || "The Hangout",p_display_name:saveProfile(),p_avatar:avatar,p_is_public:isPublicRoom});
      if (error) throw error;
      const createdRoomId = Array.isArray(data) ? data[0].room_id : data.room_id;
      if (isPublicRoom && exploreCountryCode) {
        const { error: locationError } = await supabase.from("rooms").update({ explore_country_code: exploreCountryCode, explore_region_name: null }).eq("id", createdRoomId);
        if (locationError) throw locationError;
      }
      await enterRoom(createdRoomId);
      setModal(""); setRoomName(""); setIsPublicRoom(false); setExploreCountryCode("");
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
    if (!activeRoom?.id || !query || /^https?:\/\//i.test(query) || /^[a-zA-Z0-9_-]{11}$/.test(query)) {
      setYoutubeResults([]); setYoutubeSearchError(""); setYoutubeSearching(false); return;
    }

    const savedResetAt = Number(localStorage.getItem("pumpkin_youtube_quota_reset") || 0);
    if (savedResetAt > Date.now()) {
      setYoutubeQuotaResetAt(savedResetAt);
      setYoutubeSearchError("Sorry for the inconvenience! Today's free YouTube search limit has been reached. Song search is paused until the daily reset.");
      setYoutubeResults([]);
      setYoutubeSearching(false);
      return;
    }
    if (savedResetAt) localStorage.removeItem("pumpkin_youtube_quota_reset");
    setYoutubeQuotaResetAt(0);

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setYoutubeSearching(true); setYoutubeSearchError("");
      try {
        const apiBase = Capacitor.isNativePlatform() ? "https://pumpkin-ruby.vercel.app" : "";
        const response = await fetch(apiBase + "/api/youtube-search?q=" + encodeURIComponent(query), { signal: controller.signal });
        const data = await response.json();
        if (data.quotaExceeded && data.resetAt) {
          const resetAt = Number(data.resetAt);
          localStorage.setItem("pumpkin_youtube_quota_reset", String(resetAt));
          setYoutubeQuotaResetAt(resetAt);
          setYoutubeResults([]);
          setYoutubeSearchError(data.error || "Sorry for the inconvenience! Song search is paused until YouTube's daily quota resets.");
          return;
        }
        if (!response.ok) throw new Error(data.error || "Song search is temporarily unavailable.");
        setYoutubeResults(data.items || []);
      } catch (error) {
        if (error.name !== "AbortError") setYoutubeSearchError(error.message || "Song search is temporarily unavailable.");
      } finally { if (!controller.signal.aborted) setYoutubeSearching(false); }
    }, 550);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [youtubeInput, activeRoom?.id]);

  const chooseYoutubeVideo = async (videoId, result = null) => {
    if (!activeRoom?.id) return;
    const { error } = await supabase.from("rooms").update({
      music_video_id: videoId, music_is_playing: false, music_position_seconds: 0,
      music_title: result?.title || null, music_artist: result?.channel || null, music_started_at: new Date().toISOString(), music_track_token: crypto.randomUUID()
    }).eq("id", activeRoom.id);
    if (error) return notify(error.message || "Could not share this song.");
    setYoutubeInput("");
    setYoutubeResults([]);
    notify("Song shared with the room.");
  };

  const syncMusic = useCallback(async (patch, silent = false) => {
    if (!activeRoom?.id) return;
    const { error } = await supabase.from("rooms").update(patch).eq("id", activeRoom.id);
    if (error && !silent) notify(error.message || "Music sync failed.");
  }, [activeRoom?.id, notify]);

  const addSongToQueue = async (song) => {
    if (!activeRoom?.id || !userId) return;
    const {data,error}=await supabase.from("pumpkin_room_music_queue").insert({room_id:activeRoom.id,added_by:userId,video_id:song.id,title:song.title,artist:song.channel || "",channel:song.channel || "",thumbnail:song.thumbnail || ""}).select("id,room_id,added_by,video_id,title,artist,channel,thumbnail,created_at").single();
    if(error) return notify(error.message || "Could not add song to queue.");
    setRoomQueue(current=>[...current,data].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)));
    notify("Added to the room queue.");
  };
  const openDedication = (song) => { setDedicationSong(song); setDedicationRecipient("room"); setDedicationMessage(""); };
  const sendDedication = async (event) => {
    event.preventDefault();
    if(!dedicationSong || !activeRoom?.id || !userId || dedicationBusy) return;
    const recipientId=dedicationRecipient==="room"?null:dedicationRecipient;
    setDedicationBusy(true);
    const {data,error}=await supabase.from("pumpkin_dedications").insert({room_id:activeRoom.id,sender_id:userId,recipient_id:recipientId,song_video_id:dedicationSong.id,song_title:dedicationSong.title,song_artist:dedicationSong.channel||"",song_channel:dedicationSong.channel||"",song_thumbnail:dedicationSong.thumbnail||"",message:dedicationMessage.trim()}).select("id,room_id,sender_id,recipient_id,song_video_id,song_title,song_artist,song_channel,song_thumbnail,message,created_at").single();
    setDedicationBusy(false);
    if(error) return notify(error.message || "Could not send dedication.");
    setDedications(current=>[data,...current]);setDedicationSong(null);setTab("chat");notify("Song dedication sent.");
  };
  const autoAdvanceMusic = async () => {
    if(!isHost || !activeRoom?.id || autoAdvanceRef.current) return;
    autoAdvanceRef.current=true;
    try {
      const {data:queued,error:queueError}=await supabase.from("pumpkin_room_music_queue").select("id,video_id,title,artist,channel,thumbnail").eq("room_id",activeRoom.id).order("created_at",{ascending:true}).limit(1);
      if(queueError) throw queueError;
      if(queued?.length){
        const next=queued[0];
        const {error:playError}=await supabase.from("rooms").update({music_video_id:next.video_id,music_title:next.title,music_artist:next.artist||next.channel,music_is_playing:true,music_position_seconds:0,music_started_at:new Date().toISOString(),music_track_token:crypto.randomUUID()}).eq("id",activeRoom.id).eq("music_video_id",activeRoom.music_video_id);
        if(playError) throw playError;
        await supabase.from("pumpkin_room_music_queue").delete().eq("id",next.id);setRoomQueue(current=>current.filter(item=>item.id!==next.id));return;
      }
      const seed=[activeRoom.music_artist,activeRoom.music_title].filter(Boolean).join(" ");if(!seed)return;
      const apiBase=Capacitor.isNativePlatform()?"https://pumpkin-ruby.vercel.app":"";
      const response=await fetch(apiBase+"/api/youtube-search?q="+encodeURIComponent(seed+" similar songs"),{cache:"no-store"});const data=await response.json();
      const candidate=(data.items||[]).find(item=>item.id && item.id!==activeRoom.music_video_id);if(!candidate)return;
      const {error}=await supabase.from("rooms").update({music_video_id:candidate.id,music_title:candidate.title,music_artist:candidate.channel||"",music_is_playing:true,music_position_seconds:0,music_started_at:new Date().toISOString(),music_track_token:crypto.randomUUID()}).eq("id",activeRoom.id).eq("music_video_id",activeRoom.music_video_id);
      if(error)throw error;
    }catch(error){notify(error.message||"Could not continue the room soundtrack.");}
    finally{window.setTimeout(()=>{autoAdvanceRef.current=false;},1800);}
  };
  useEffect(()=>{
    if(!activeRoom?.id||!userId){setRoomQueue([]);setDedications([]);return;}
    let alive=true;
    const loadExtras=async()=>{const [q,d]=await Promise.all([supabase.from("pumpkin_room_music_queue").select("id,room_id,added_by,video_id,title,artist,channel,thumbnail,created_at").eq("room_id",activeRoom.id).order("created_at"),supabase.from("pumpkin_dedications").select("id,room_id,sender_id,recipient_id,song_video_id,song_title,song_artist,song_channel,song_thumbnail,message,created_at").eq("room_id",activeRoom.id).order("created_at",{ascending:false}).limit(50)]);if(alive){if(!q.error)setRoomQueue(q.data||[]);if(!d.error)setDedications(d.data||[]);}};
    void loadExtras();const channel=supabase.channel("pumpkin-room-extras:"+activeRoom.id).on("postgres_changes",{event:"*",schema:"public",table:"pumpkin_room_music_queue",filter:"room_id=eq."+activeRoom.id},()=>void loadExtras()).on("postgres_changes",{event:"INSERT",schema:"public",table:"pumpkin_dedications",filter:"room_id=eq."+activeRoom.id},()=>void loadExtras()).subscribe();
    return()=>{alive=false;supabase.removeChannel(channel);};
  },[activeRoom?.id,userId]);

  const playDedication = async (item) => {
    if(!activeRoom?.id || !item?.song_video_id) return;
    const {error}=await supabase.from("rooms").update({music_video_id:item.song_video_id,music_title:item.song_title,music_artist:item.song_artist || item.song_channel || "",music_is_playing:true,music_position_seconds:0,music_started_at:new Date().toISOString(),music_track_token:crypto.randomUUID()}).eq("id",activeRoom.id);
    if(error) notify(error.message || "Could not play this dedication."); else {setTab("music");notify("Playing the dedication.");}
  };

  const clearYoutubeVideo = async () => {
    if (!activeRoom?.id) return;
    const { error } = await supabase.from("rooms").update({ music_video_id: null, music_is_playing: false, music_position_seconds: 0 }).eq("id", activeRoom.id);
    if (error) notify(error.message || "Could not clear the soundtrack.");
  };

  useEffect(() => {
    if (!activeRoom?.id || !userId) return;
    const channel = supabase.channel(`pumpkin-chat-status:${activeRoom.id}`);
    chatStatusChannelRef.current = channel;
    channel
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload?.userId !== userId) {
          setRemoteTyping(Boolean(payload?.typing));
          if (payload?.typing) {
            window.clearTimeout(typingTimerRef.current);
            typingTimerRef.current = window.setTimeout(() => setRemoteTyping(false), 2200);
          }
        }
      })
      .on("broadcast", { event: "receipt" }, ({ payload }) => {
        if (payload?.userId !== userId && payload?.messageId) {
          setMessageStatuses(current => ({ ...current, [payload.messageId]: payload.status }));
        }
      })
      .subscribe();
    return () => {
      window.clearTimeout(typingTimerRef.current);
      setRemoteTyping(false);
      supabase.removeChannel(channel);
      chatStatusChannelRef.current = null;
    };
  }, [activeRoom?.id, userId]);

  useEffect(() => {
    if (tab !== "chat" || !activeRoom?.messages?.length) return;
    const lastIncoming = [...activeRoom.messages].reverse().find(item => item.sender_id !== userId);
    if (lastIncoming) chatStatusChannelRef.current?.send({
      type: "broadcast", event: "receipt",
      payload: { userId, messageId: lastIncoming.id, status: "seen" }
    });
  }, [tab, activeRoom?.messages, userId]);

  const scrollChatToBottom = useCallback((behavior = "smooth") => {
    const list = messagesRef.current;
    if (!list) return;
    list.scrollTo({ top: list.scrollHeight, behavior });
    shouldStickToBottomRef.current = true;
    setShowNewMessages(false);
  }, []);

  const handleChatScroll = () => {
    const list = messagesRef.current;
    if (!list) return;
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
    shouldStickToBottomRef.current = atBottom;
    if (atBottom) setShowNewMessages(false);
  };

  useEffect(() => {
    if (tab !== "chat" || !messagesRef.current) return;
    const frame = requestAnimationFrame(() => {
      if (shouldStickToBottomRef.current) scrollChatToBottom("smooth");
      else setShowNewMessages(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [tab, activeRoom?.messages?.length, activeRoom?.messages?.[activeRoom?.messages?.length - 1]?.id, scrollChatToBottom]);

  const handleChatTyping = (value) => {
    setMessage(value);
    chatStatusChannelRef.current?.send({
      type: "broadcast", event: "typing",
      payload: { userId, typing: Boolean(value.trim()) }
    });
    window.clearTimeout(typingTimerRef.current);
    if (value.trim()) typingTimerRef.current = window.setTimeout(() => {
      chatStatusChannelRef.current?.send({ type: "broadcast", event: "typing", payload: { userId, typing: false } });
    }, 1800);
  };

  const persistChatMessage = async (pending) => {
    const { data, error } = await supabase.from("messages")
      .insert({room_id:pending.room_id,sender_id:pending.sender_id,body:pending.text})
      .select("id,sender_id,body,created_at").single();
    if (error) {
      pendingMessagesRef.current = pendingMessagesRef.current.map(item => item.client_id === pending.client_id ? {...item,status:"failed",error:error.message} : item);
      setActiveRoom(current => current?.id === pending.room_id ? {...current,messages:current.messages.map(item=>item.client_id===pending.client_id?{...item,status:"failed",error:error.message}:item)} : current);
      return;
    }
    pendingMessagesRef.current = pendingMessagesRef.current.filter(item => item.client_id !== pending.client_id);
    setActiveRoom(current => current?.id === pending.room_id ? {...current,messages:current.messages.map(item=>item.client_id===pending.client_id?{...item,id:data.id,created_at:data.created_at,time:new Date(data.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}),status:"sent",client_id:undefined}:item)} : current);
    setMessageStatuses(current => ({...current,[data.id]:"sent"}));
  };

  const uploadChatImage = async (file, kind) => {
    if (!file || !userId || !activeRoom?.id) return;
    if (!file.type?.startsWith("image/")) return notify("Please choose an image file.");
    if (file.size > 12 * 1024 * 1024) return notify("Choose an image smaller than 12 MB.");
    setChatMediaBusy(true);
    try {
      const extension = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = kind === "avatar" ? `${userId}/avatar-${crypto.randomUUID()}.${extension}` : `${userId}/rooms/${activeRoom.id}/wallpaper-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("pumpkin-chat-media").upload(path, file, {contentType:file.type,cacheControl:"3600",upsert:false});
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("pumpkin-chat-media").getPublicUrl(path);
      const imageUrl = data.publicUrl;
      if (kind === "avatar") {
        const { error } = await supabase.from("pumpkin_user_profiles").upsert({user_id:userId,avatar_url:imageUrl,updated_at:new Date().toISOString()},{onConflict:"user_id"});
        if (error) throw error;
        setProfileImageUrl(imageUrl);
        setActiveRoom(current => current ? {...current,participants:(current.participants||[]).map(person=>person.user_id===userId?{...person,avatar_image_url:imageUrl}:person),messages:(current.messages||[]).map(item=>item.sender_id===userId?{...item,avatar_image_url:imageUrl}:item)} : current);
        notify("Profile picture updated.");
      } else {
        const { error } = await supabase.from("pumpkin_room_preferences").upsert({user_id:userId,room_id:activeRoom.id,wallpaper_url:imageUrl,updated_at:new Date().toISOString()},{onConflict:"user_id,room_id"});
        if (error) throw error;
        setChatWallpaperUrl(imageUrl);
        notify("Chat wallpaper updated.");
      }
    } catch (error) { notify(error.message || "Could not upload the image."); }
    finally { setChatMediaBusy(false); }
  };

  const handleChatProfileImageChange = (event) => { const file=event.target.files?.[0]; event.target.value=""; if(file) void uploadChatImage(file,"avatar"); };
  const handleChatWallpaperChange = (event) => { const file=event.target.files?.[0]; event.target.value=""; if(file) void uploadChatImage(file,"wallpaper"); };

  const sendMessage = (e) => {
    e.preventDefault();
    const body = message.trim();
    if (!body || !activeRoom || !userId) return;
    const clientId = crypto.randomUUID();
    const pending = {
      id:clientId, client_id:clientId, room_id:activeRoom.id,
      sender_id:userId, name:displayName || "You", avatar, avatar_image_url:profileImageUrl, text:body,
      client_created_at:new Date().toISOString(), time:new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}),
      status:"sending"
    };
    pendingMessagesRef.current = [...pendingMessagesRef.current,pending];
    setActiveRoom(current => current?.id === pending.room_id ? {...current,messages:[...(current.messages||[]),pending]} : current);
    setMessage("");
    shouldStickToBottomRef.current = true;
    requestAnimationFrame(() => { scrollChatToBottom("smooth"); messageInputRef.current?.focus({preventScroll:true}); });
    chatStatusChannelRef.current?.send({ type:"broadcast",event:"typing",payload:{userId,typing:false} });
    void persistChatMessage(pending);
  };

  const retryChatMessage = (clientId) => {
    const pending = pendingMessagesRef.current.find(item=>item.client_id===clientId);
    if (!pending) return;
    pendingMessagesRef.current = pendingMessagesRef.current.map(item=>item.client_id===clientId?{...item,status:"sending",error:undefined}:item);
    setActiveRoom(current=>current?.id===pending.room_id?{...current,messages:current.messages.map(item=>item.client_id===clientId?{...item,status:"sending",error:undefined}:item)}:current);
    void persistChatMessage({...pending,status:"sending"});
  };

  const removeParticipant = async (participant) => {
    if (!isHost || !activeRoom?.id || !participant?.user_id) return;
    if (!window.confirm(`Remove ${participant.name} from this room?`)) return;
    const { error } = await supabase.rpc("remove_room_participant", {
      p_room_id: activeRoom.id,
      p_user_id: participant.user_id
    });
    if (error) return notify(error.message || "Could not remove participant.");
    notify(`${participant.name} was removed from the room.`);
    await loadRoom(activeRoom.id);
  };

  const leaveRoom = () => { setActiveRoom(null); setScreen("home"); setTab("music"); setModal(""); history.replaceState({}, "", location.pathname); };

  useEffect(() => {
    const onPopState = () => {
      if (modal) { setModal(""); return; }
      if (screen === "room" && tab !== "music") { setTab("music"); history.replaceState({ pumpkinRoom: true }, "", location.href); return; }
      if (screen === "room") { leaveRoom(); return; }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [modal, screen, tab]);
  const backendNotice = authError.toLowerCase().includes("anonymous")
    ? "Enable Anonymous Sign-Ins in Supabase Authentication settings, then reload."
    : authError;

  return <main className="app-shell">
    {showSplash && <div className="pumpkin-splash"><div className="splash-logo">🎃</div><div className="splash-name">pumpkin<span>.</span></div><div className="splash-byline">Pumpkin by Chandru</div><div className="splash-loader"/></div>}
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    {!(screen === "room" && tab === "chat") && <header className="topbar">
      <button className="brand" onClick={leaveRoom}><span className="brand-mark">🎃</span><span>pumpkin<span className="brand-dot">.</span></span></button>
      <div className="top-actions">
        {isAdmin && <button className="icon-button admin-entry" onClick={()=>setModal("admin")} aria-label="Admin dashboard">ADMIN</button>}
        <button className="icon-button explore-nav-button" onClick={()=>setScreen("explore")} aria-label="Explore Pumpkin">⌖ Explore</button><button className="icon-button" onClick={()=>setModal("profile")} aria-label="Profile">{avatar}</button>
        <button className="icon-button" onClick={()=>setModal("settings")} aria-label="Settings"><Settings size={18}/></button>
      </div>
    </header>}

    {screen === "explore" ? <ExplorePage onBack={()=>setScreen("home")} onJoinRoom={joinPublicRoom} notify={notify}/> : screen === "home" ? <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><Sparkles size={14}/> YOUR ONLINE HANGOUT</div>
        <h1>Your friends.<br/><span>Your music.</span><br/>Your space.</h1>
        <p className="hero-sub">A little place on the internet to get together, share a song, and make a moment.</p>
        {backendNotice && <div className="notice"><LockKeyhole size={15}/>{backendNotice}</div>}
        {!authReady && <div className="notice"><span className="live-dot"/> Checking your account…</div>}
        <div className="hero-actions">
          <button className="primary-button" onClick={()=>openRoomAction("create")}><Plus size={18}/> Create a room</button>
          <button className="secondary-button" onClick={()=>openRoomAction("join")}>Join a room <ArrowUpRight size={17}/></button>
          {!Capacitor.isNativePlatform() && <a className="secondary-button download-app-button" href="https://czknlvmntxffterzwemj.supabase.co/storage/v1/object/public/app-downloads/pumpkin.apk" download="Pumpkin.apk"><ArrowUpRight size={17}/> Download Android App</a>}
          {!userId && <button className="secondary-button" onClick={()=>{setAuthMode("login");setModal("auth");}}>Log in / Sign up</button>}
        </div>
        <div className="social-proof"><div className="avatar-stack"><span>🦊</span><span>🐼</span><span>🐸</span><span>🐻</span></div><span>Good times are better together.</span></div>
        {userId && <section className="public-rooms"><div className="eyebrow"><span className="live-dot"/> PUBLIC HANGOUTS</div><h2>Join a live public room</h2>{publicRooms.length===0?<p>No public rooms are live right now. Create one and make it public.</p>:<div className="public-room-list">{publicRooms.map(room=><div className="public-room-card" key={room.id}><div><b>{room.name}</b><small>Open to everyone · Live room</small></div><button disabled={busy} onClick={()=>joinPublicRoom(room)}>Join</button></div>)}</div>}</section>}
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
    </section> : <section className={tab === "chat" ? "room-screen chat-mode" : "room-screen"}>
      {tab === "chat" ? <div className="chat-topbar">
        <button className="chat-back-button" onClick={()=>navigateTab("music")} aria-label="Back to room"><ArrowLeft size={21}/></button>
        <div className="chat-room-avatar">{profileImageUrl ? <img src={profileImageUrl} alt="Your profile"/> : "🎃"}</div>
        <div className="chat-room-meta"><strong>{activeRoom?.name || "Pumpkin chat"}</strong><span>{remoteTyping ? "✍️ typing…" : `${activeRoom?.participants?.length || 0} participants`}</span></div>
        <button className="chat-room-action" onClick={()=>navigateTab("video")} aria-label="Open video call"><Video size={20}/></button><button className="chat-room-action" onClick={()=>navigateTab("people")} aria-label="View participants"><Users size={20}/></button><button className="chat-room-action" onClick={()=>setChatSettingsOpen(value=>!value)} aria-label="Chat settings" aria-expanded={chatSettingsOpen}><Settings size={19}/></button>
      </div> : <div className="room-heading">
        <button className="back-button" onClick={leaveRoom}><ArrowLeft size={17}/> Home</button>
        <div className="room-title"><div className="eyebrow"><span className="live-dot"/> YOUR ROOM</div><h1>{activeRoom?.name}</h1><p>Make yourself at home.</p></div>
        <div className="room-share"><button className="code-pill" onClick={()=>copy(activeRoom?.code,"Room code")}>{activeRoom?.code} <Copy size={14}/></button><button className="share-button" onClick={()=>copy(shareLink,"Invite link")}><Share2 size={16}/> Invite</button></div>
      </div>}
      {tab !== "chat" && <nav className="room-tabs">{[["music","Music",Music2],["chat","Chat",MessageCircle],["video","Video",Video],["people","People",Users]].map(([id,label,Icon])=><button key={id} className={tab===id?"room-tab active":"room-tab"} onClick={()=>navigateTab(id)}><Icon size={17}/>{label}{id==="chat" && activeRoom?.messages?.length>0 && <span className="tab-count">{activeRoom.messages.length}</span>}</button>)}</nav>}
      {activeRoom?.id && <RoomVideoCall
        roomId={activeRoom.id}
        userId={userId}
        participants={activeRoom.participants || []}
        tab={tab}
        notify={notify}
        onKicked={() => { setActiveRoom(null); setScreen("home"); history.replaceState({}, "", location.pathname); notify("The host removed you from this room."); }}
      />}
      <div className={tab === "chat" ? "room-content chat-room-content" : "room-content"}>
        <div className={`music-panel panel ${tab==="music" ? "" : "tab-hidden"}`}><div className="music-header"><div><div className="eyebrow">THE ROOM SOUNDTRACK</div><h2>Now playing together</h2><p>Everyone in the room can pick the next song.</p></div><span className="big-note">♫</span></div><div className="youtube-search-box"><label htmlFor="pumpkin-song-search">Search music</label><div className="youtube-search-row"><input id="pumpkin-song-search" value={youtubeInput} onChange={e=>setYoutubeInput(e.target.value)} placeholder="Song title or artist..." aria-label="Search songs and artists on YouTube"/><button type="button" onClick={()=>setYoutubeInput(value=>value.trim())} aria-label="Search music"><Search size={18}/></button></div><div className="youtube-search-hint">Choose a result to update the shared player for everyone.</div></div>{youtubeSearching && <div className="youtube-search-status">Searching…</div>}{youtubeSearchError && <div className={youtubeQuotaResetAt ? "youtube-search-status youtube-quota-notice" : "youtube-search-status"}>{youtubeSearchError}{youtubeQuotaResetAt > Date.now() && <small>Search resumes: {new Date(youtubeQuotaResetAt).toLocaleString()}</small>}</div>}{youtubeResults.length>0 && <div className="youtube-results" aria-label="Music search results">{youtubeResults.map(result=><div className="youtube-result-wrap" key={result.id}><button type="button" className="youtube-result" onClick={()=>chooseYoutubeVideo(result.id,result)}><img src={result.thumbnail} alt="" loading="lazy"/><span><b>{result.title}</b><small>{result.channel}</small></span><Plus size={17}/></button><button type="button" className="song-extra-action" onClick={()=>addSongToQueue(result)}>Queue</button><button type="button" className="song-extra-action" onClick={()=>openDedication(result)}>Dedicate</button></div>)}</div>}<div className="music-placeholder">{activeRoom?.music_video_id ? <SharedYouTubePlayer key={activeRoom.music_track_token || activeRoom.music_video_id} videoId={activeRoom.music_video_id} room={activeRoom} isHost={isHost} onSync={syncMusic} onEnded={autoAdvanceMusic}/> : <><div className="vinyl"><div/></div><div><span className="playing-label"><span className="live-dot"/> READY WHEN YOU ARE</span><h3>No song selected</h3><p>Search above and choose a track to start the room soundtrack.</p></div></>}</div>{roomQueue.length>0 && <div className="room-music-queue"><b>Up next · {roomQueue.length}</b>{roomQueue.slice(0,5).map(item=><div key={item.id}><span>{item.title}</span>{item.added_by===userId && <button type="button" onClick={async()=>{const {error}=await supabase.from("pumpkin_room_music_queue").delete().eq("id",item.id);if(!error)setRoomQueue(current=>current.filter(x=>x.id!==item.id));}}>Remove</button>}</div>)}</div>}{activeRoom?.music_video_id && <button className="outline-wide clear-video" onClick={clearYoutubeVideo}>Clear current song</button>}<div className="notice"><LockKeyhole size={15}/> Music controls are shared with everyone in this room.</div></div>
        {tab==="chat" && <div className="chat-panel chat-panel-full" style={chatWallpaperUrl ? {backgroundImage:`linear-gradient(rgba(15,12,18,.55),rgba(15,12,18,.72)),url("${chatWallpaperUrl}")`,backgroundSize:"cover",backgroundPosition:"center"} : undefined}><div className="messages" ref={messagesRef} onScroll={handleChatScroll}>{dedications.filter(item=>!item.recipient_id || item.recipient_id===userId).map(item=><div className="dedication-chat-card" key={item.id}><div className="dedication-chat-label">♫ SONG DEDICATION</div><div className="dedication-chat-main">{item.song_thumbnail && <img src={item.song_thumbnail} alt=""/>}<div><b>{item.song_title}</b><small>{item.song_artist || item.song_channel || "Shared song"}</small></div><button type="button" onClick={()=>playDedication(item)} aria-label={"Play "+item.song_title}>▶</button></div>{item.message && <p>“{item.message}”</p>}<small className="dedication-chat-from">From {activeRoom?.participants?.find(person=>person.user_id===item.sender_id)?.name || "A room member"}</small></div>)}
          {(activeRoom?.messages||[]).length===0?<div className="empty-chat"><span>👋</span><b>No messages yet</b><small>Send a message to start the conversation.</small></div>:activeRoom.messages.map((m,index)=>{
          const previous=activeRoom.messages[index-1];
          const stamp=new Date(m.created_at||m.client_created_at||Date.now());
          const previousStamp=previous?new Date(previous.created_at||previous.client_created_at||Date.now()):null;
          const grouped=Boolean(previous && previous.sender_id===m.sender_id && stamp-previousStamp<5*60*1000 && stamp.toDateString()===previousStamp.toDateString());
          const showDate=!previous || stamp.toDateString()!==previousStamp.toDateString();
          return <React.Fragment key={m.id}>
            {showDate && <div className="chat-date-separator"><span>{stamp.toLocaleDateString([], {weekday:"short",month:"short",day:"numeric"})}</span></div>}
            <div className={`message-row ${m.sender_id===userId?"mine":""} ${grouped?"grouped":""}`}>
              {grouped?<span className="message-avatar avatar-spacer"/>:<span className="message-avatar">{m.avatar_image_url ? <img src={m.avatar_image_url} alt=""/> : m.avatar}</span>}
              <div className="message-body">
                {!grouped && <div><b>{m.name}</b><time>{m.time}</time></div>}
                {grouped && <time className="grouped-time">{m.time}</time>}
                <p>{m.text}</p>
                {m.sender_id===userId && <small className="message-receipt">{m.status==="sending"?"Sending…":m.status==="failed"?<><span>Not sent · </span><button type="button" className="message-retry" onClick={()=>retryChatMessage(m.client_id)}>Retry</button></>:messageStatuses[m.id]==="seen" ? "Seen ✓✓" : messageStatuses[m.id]==="delivered" ? "Delivered ✓✓" : "Sent ✓"}</small>}
              </div>
            </div>
          </React.Fragment>;
        })}</div>{showNewMessages && <button type="button" className="new-messages-pill" onClick={()=>scrollChatToBottom("smooth")}>↓ New messages</button>}<form className="chat-compose" onSubmit={sendMessage}><input ref={messageInputRef} value={message} onChange={e=>handleChatTyping(e.target.value)} placeholder="Message..." aria-label="Message" enterKeyHint="send"/><button type="submit" disabled={!message.trim()} aria-label="Send message" onMouseDown={e=>e.preventDefault()} onPointerDown={e=>e.preventDefault()} tabIndex={-1}><Send size={18}/></button></form></div>}
        
        {dedicationSong && <div className="dedication-backdrop"><form className="dedication-sheet" onSubmit={sendDedication}><div className="dedication-heading"><div><small>SHARE A SONG MOMENT</small><h3>Dedicate this song</h3></div><button type="button" onClick={()=>setDedicationSong(null)} aria-label="Close dedication"><X size={19}/></button></div><div className="dedication-track"><img src={dedicationSong.thumbnail} alt=""/><span><b>{dedicationSong.title}</b><small>{dedicationSong.channel}</small></span></div><label>Send to<select value={dedicationRecipient} onChange={event=>setDedicationRecipient(event.target.value)}><option value="room">Everyone in this room</option>{(activeRoom?.participants||[]).filter(person=>person.user_id!==userId).map(person=><option key={person.user_id} value={person.user_id}>{person.name}</option>)}</select></label><label>Your message<textarea maxLength={280} value={dedicationMessage} onChange={event=>setDedicationMessage(event.target.value)} placeholder="A little note to go with this song…" rows={3}/></label><div className="dedication-footer"><small>{dedicationMessage.length}/280</small><button type="submit" disabled={dedicationBusy}>{dedicationBusy?"Sending…":"Send dedication"}</button></div></form></div>}{tab==="chat" && chatSettingsOpen && <div className="chat-settings-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setChatSettingsOpen(false);}}><div className="chat-settings-sheet" role="dialog" aria-label="Chat settings"><div className="chat-settings-handle"/><div className="chat-settings-title">Chat settings</div><button type="button" className="chat-settings-option" disabled={chatMediaBusy} onClick={()=>{setChatSettingsOpen(false);profileImageInputRef.current?.click();}}><span className="chat-settings-option-icon">👤</span><span><b>Change profile picture</b><small>Choose a photo from your gallery</small></span></button><button type="button" className="chat-settings-option" disabled={chatMediaBusy} onClick={()=>{setChatSettingsOpen(false);wallpaperInputRef.current?.click();}}><span className="chat-settings-option-icon">🖼️</span><span><b>Change chat wallpaper</b><small>Personal wallpaper for this room</small></span></button>{chatMediaBusy && <div className="chat-settings-uploading">Uploading image…</div>}<button type="button" className="chat-settings-cancel" onClick={()=>setChatSettingsOpen(false)}>Cancel</button></div></div>}
         <input ref={profileImageInputRef} className="chat-media-file-input" type="file" accept="image/*" onChange={handleChatProfileImageChange}/><input ref={wallpaperInputRef} className="chat-media-file-input" type="file" accept="image/*" onChange={handleChatWallpaperChange}/>
         {tab==="people" && <div className="panel people-panel"><div className="panel-heading"><div><div className="eyebrow">THE GUEST LIST</div><h2>Your people.</h2><p>{activeRoom?.participants?.length||0} in this room.</p></div><Users className="heading-art"/></div>{(activeRoom?.participants||[]).map(p=><div className="person-row" key={p.id}><span className="person-avatar">{p.avatar}</span><div><b>{p.name}{p.user_id===userId?" (You)":""}</b><small>{p.role==="host"?"Host":"Guest"}</small></div>{p.role==="host"&&<span className="host-tag">HOST</span>}{isHost && p.user_id!==userId && <button className="remove-person-button" onClick={()=>removeParticipant(p)} aria-label={`Remove ${p.name}`}><X size={15}/> Remove</button>}</div>)}<button className="outline-wide" onClick={()=>copy(shareLink,"Invite link")}><Share2 size={17}/> Invite your friends</button></div>}
      </div>
      {tab !== "chat" && <div className="room-footnote"><span className="live-dot"/> Room is open <span>·</span> Invite friends to join the fun</div>}
    </section>}

    {!(screen === "room" && tab === "chat") && <footer className="footer"><span>🎃 pumpkin</span><span>Made for moments together.</span><span>Made by Chandu<sup>®</sup></span></footer>}

    {modal && <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setModal("")}><div className="modal">
      <button className="modal-close" onClick={()=>setModal("")}><X size={18}/></button>
      {modal==="admin" && <div className="admin-dashboard"><div className="admin-heading"><div><div className="eyebrow">PUMPKIN CONTROL ROOM</div><h2>Admin analytics</h2><p>Usage and audience overview</p></div><button className="icon-button" onClick={()=>setModal("")} aria-label="Close admin"><X size={18}/></button></div>
        {adminLoading && <div className="notice">Loading analytics…</div>}
        {adminStats && <><div className="admin-stat-grid">
          <div className="admin-stat admin-stat-clickable" role="button" tabIndex={0} onClick={loadAdminAccounts} onKeyDown={e=>e.key==="Enter"&&loadAdminAccounts()} title="View registered accounts"><small>Registered accounts · View list</small><strong>{Number(adminStats.registered_users||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Google accounts</small><strong>{Number(adminStats.google_users||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Email accounts</small><strong>{Number(adminStats.email_users||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Users who joined rooms</small><strong>{Number(adminStats.users_joined_rooms||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Active users · 24 hours</small><strong>{Number(adminStats.active_users_24h||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Active users · 30 days</small><strong>{Number(adminStats.active_users_30d||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Total room joins</small><strong>{Number(adminStats.total_room_joins||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Rooms created</small><strong>{Number(adminStats.rooms_created||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Public rooms live</small><strong>{Number(adminStats.public_rooms||0).toLocaleString()}</strong></div>
          <div className="admin-stat"><small>Total app runtime</small><strong>{formatDuration(adminStats.total_runtime_seconds)}</strong></div>
          <div className="admin-stat"><small>Runtime · last 24 hours</small><strong>{formatDuration(adminStats.runtime_24h_seconds)}</strong></div>
          <div className="admin-stat"><small>Tracked sessions</small><strong>{Number(adminStats.sessions_count||0).toLocaleString()}</strong></div>
        </div><div className="admin-foot"><span>Updated {new Date(adminStats.generated_at).toLocaleString()}</span><button className="outline-wide" onClick={loadAdminStats}>Refresh stats</button></div></>}
        {adminAccountsLoading && <div className="notice">Loading registered accounts…</div>}
        {adminAccounts && <section className="admin-accounts"><div className="admin-accounts-heading"><h3>Registered accounts ({adminAccounts.length})</h3><button className="outline-wide" onClick={()=>setAdminAccounts(null)}>Close list</button></div>{adminAccounts.length===0?<p>No registered accounts yet.</p>:adminAccounts.map(account=><div className="admin-account-row" key={account.id}><div><b>{account.email || "No email"}</b><small>{account.provider} · Joined {new Date(account.created_at).toLocaleDateString()}</small></div><small>Last login: {account.last_sign_in_at?new Date(account.last_sign_in_at).toLocaleString():"Never"}</small></div>)}</section>}
        <p className="admin-note">Runtime is measured from signed-in app sessions. Background time is estimated using periodic activity checks; historical usage before tracking was enabled is not included.</p>
      </div>}
      {modal==="auth" && <><div className="modal-emoji">🎃</div><div className="eyebrow">WELCOME TO PUMPKIN</div><h2>{authMode==="signup"?"Create your account":"Welcome back"}</h2><p>Sign in to create or join rooms and meet people.</p><form onSubmit={authenticate}><label>Email address</label><input type="email" autoComplete="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="you@example.com" required/><label>Password</label><input type="password" autoComplete={authMode==="signup"?"new-password":"current-password"} value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="Your password" minLength={6} required/><button className="primary-button full-button" type="submit" disabled={busy}>{busy?"Please wait…":authMode==="signup"?"Create account":"Log in"}</button></form><button className="outline-wide auth-google" onClick={signInWithGoogle} type="button" disabled={busy}>Continue with Google</button><button className="auth-switch" onClick={()=>setAuthMode(authMode==="signup"?"login":"signup")}>{authMode==="signup"?"Already have an account? Log in":"New to Pumpkin? Sign up"}</button></>}
      {modal==="create" && <><div className="modal-emoji">🎃</div><div className="eyebrow">START THE HANGOUT</div><h2>Create your room</h2><p>Give your space a name. Your friends can join with a code or invite link.</p><form onSubmit={createRoom}><label>Room name</label><input autoFocus value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="Friday night hangout" maxLength={60}/><label>Your display name</label><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="What should friends call you?" maxLength={32}/><label className="visibility-label">Room visibility</label><div className="visibility-toggle"><button type="button" className={!isPublicRoom?"selected":""} onClick={()=>setIsPublicRoom(false)}><LockKeyhole size={15}/> Private</button><button type="button" className={isPublicRoom?"selected":""} onClick={()=>setIsPublicRoom(true)}><Users size={15}/> Public</button></div><small className="visibility-help">{isPublicRoom?"Anyone can discover and join this room.":"Only people with your room code or invite link can join."}</small>{isPublicRoom && <><label>Show this room in Explore</label><select className="explore-country-select" value={exploreCountryCode} onChange={e=>setExploreCountryCode(e.target.value)} required><option value="">Choose country</option>{[["IN","India"],["US","United States"],["GB","United Kingdom"],["CA","Canada"],["AU","Australia"],["SG","Singapore"],["AE","United Arab Emirates"],["DE","Germany"],["FR","France"],["BR","Brazil"],["JP","Japan"],["KR","South Korea"],["LK","Sri Lanka"],["MY","Malaysia"],["PH","Philippines"],["NG","Nigeria"],["ZA","South Africa"],["NZ","New Zealand"]].map(([code,name])=><option value={code} key={code}>{name}</option>)}</select><small className="visibility-help">Only the country is displayed. Pumpkin does not collect GPS coordinates.</small></>}<button className="primary-button full-button" disabled={busy||!authReady||!userId} type="submit">{busy?"Creating…":"Create my room"} <ArrowUpRight size={17}/></button></form></>}
      {modal==="join" && <><div className="modal-emoji">👋</div><div className="eyebrow">YOU'RE INVITED</div><h2>Join the room</h2><p>Enter the room code your friend shared with you.</p><form onSubmit={joinRoom}><label>Room code</label><input autoFocus value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="A1B2C3D4" maxLength={8}/><label>Your display name</label><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="What should friends call you?" maxLength={32}/><button className="primary-button full-button" disabled={busy||!authReady} type="submit">{busy?"Joining…":"Let's go"} <ArrowUpRight size={17}/></button></form></>}
      {modal==="settings" && <><div className="modal-emoji"><Settings size={30}/></div><div className="eyebrow">PUMPKIN SETTINGS</div><h2>Settings</h2><p>Manage your profile and account.</p>{userId && <div className="notice"><span>Signed in as</span><br/><b>{authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || authUser?.email?.split("@")[0] || "Google account"}</b><br/><span>{authUser?.email || "Email unavailable"}</span></div>}<button className="outline-wide settings-option" onClick={()=>setModal("profile")}> <span>👤</span> Update profile <ArrowUpRight size={16}/></button><button className="outline-wide settings-option" onClick={()=>setModal("contact")}><span>✉️</span> Contact us <ArrowUpRight size={16}/></button>{userId ? <button className="outline-wide settings-option settings-logout" onClick={signOut}><span>↪</span> Log out</button> : <button className="primary-button full-button" onClick={()=>{setAuthMode("login");setModal("auth");}}>Log in / Sign up</button>}</>}
      {modal==="contact" && <><div className="modal-emoji">✉️</div><div className="eyebrow">WE'RE HERE TO HELP</div><h2>Contact us</h2><p>Our support contact details will appear here. Share the email address you want Pumpkin users to reach, and I can connect this option.</p><button className="outline-wide" onClick={()=>setModal("settings")}><ArrowLeft size={16}/> Back to settings</button></>}
      {modal==="profile" && <><div className="modal-emoji">{avatar}</div><div className="eyebrow">YOUR LITTLE PROFILE</div><h2>Make it yours.</h2><p>Choose a name and avatar for your hangouts.</p><form onSubmit={e=>{e.preventDefault();saveProfile();setModal("");notify("Profile saved");}}><label>Display name</label><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Your name" maxLength={32}/><label>Pick your avatar</label><div className="avatar-picker">{AVATARS.map(a=><button type="button" className={avatar===a?"chosen":""} onClick={()=>setAvatar(a)} key={a}>{a}</button>)}</div><button className="primary-button full-button" type="submit">Save profile <Check size={17}/></button></form></>}
    </div></div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </main>;
}

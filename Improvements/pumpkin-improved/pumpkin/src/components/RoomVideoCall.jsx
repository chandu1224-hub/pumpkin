import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff, Minimize2 } from "lucide-react";
import { supabase } from "../lib/supabase";

const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];

export default function RoomVideoCall({ roomId, userId, participants, tab, notify, onKicked }) {
  const channelRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const callRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const miniVideoRef = useRef(null);
  const onKickedRef = useRef(onKicked);
  useEffect(() => { onKickedRef.current = onKicked; }, [onKicked]);
  const [callStatus, setCallStatus] = useState("idle");
  const [callPeer, setCallPeer] = useState(null);
  const [incoming, setIncoming] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [remoteReady, setRemoteReady] = useState(false);
  const [realtimeReady, setRealtimeReady] = useState(false);

  const attachVideos = useCallback(() => {
    if (localVideoRef.current && localStreamRef.current) localVideoRef.current.srcObject = localStreamRef.current;
    if (remoteVideoRef.current && remoteStreamRef.current) remoteVideoRef.current.srcObject = remoteStreamRef.current;
    if (miniVideoRef.current && remoteStreamRef.current) miniVideoRef.current.srcObject = remoteStreamRef.current;
  }, []);

  useEffect(() => { attachVideos(); }, [attachVideos, tab, callStatus, remoteReady]);

  const sendSignal = useCallback(async (signal) => {
    if (!channelRef.current) return;
    const result = await channelRef.current.send({
      type: "broadcast",
      event: "signal",
      payload: { ...signal, from: userId, roomId }
    });
    if (result === "error") notify("Call signalling failed. Please try again.");
  }, [roomId, userId, notify]);

  const closePeer = useCallback((sendHangup = false) => {
    if (sendHangup && callRef.current?.to) {
      sendSignal({ type: "hangup", to: callRef.current.to, callId: callRef.current.callId });
    }
    try { peerRef.current?.close(); } catch {}
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach(track => track.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    callRef.current = null;
    setCallPeer(null);
    setIncoming(null);
    setCallStatus("idle");
    setMuted(false);
    setCameraOff(false);
    setRemoteReady(false);
  }, [sendSignal]);

  const makePeer = useCallback((targetUserId, callId) => {
    const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    peerRef.current = peer;
    callRef.current = { to: targetUserId, callId };
    remoteStreamRef.current = new MediaStream();
    peer.ontrack = (event) => {
      event.streams?.[0]?.getTracks().forEach(track => remoteStreamRef.current?.addTrack(track));
      if (!event.streams?.length && remoteStreamRef.current && !remoteStreamRef.current.getTracks().some(t => t.id === event.track.id)) {
        remoteStreamRef.current.addTrack(event.track);
      }
      setRemoteReady(true);
      attachVideos();
    };
    peer.onicecandidate = (event) => {
      if (event.candidate) sendSignal({ type: "ice", to: targetUserId, callId, candidate: event.candidate });
    };
    peer.onconnectionstatechange = () => {
      if (["failed", "closed"].includes(peer.connectionState)) {
        if (peer.connectionState === "failed") notify("Video connection failed. Check your network and try again.");
        closePeer(false);
      }
    };
    return peer;
  }, [attachVideos, closePeer, notify, sendSignal]);

  useEffect(() => {
    if (!roomId || !userId) return;
    let alive = true;
    setRealtimeReady(false);
    const channel = supabase.channel(`pumpkin-call:${roomId}`, {
      config: { private: true, broadcast: { ack: true } }
    });
    channelRef.current = channel;
    channel.on("broadcast", { event: "signal" }, async ({ payload }) => {
      if (!alive || !payload || payload.from === userId) return;
      if (payload.type === "offer" && payload.to === userId && !callRef.current) {
        const caller = participants.find(person => person.user_id === payload.from);
        setIncoming({ from: payload.from, name: caller?.name || "Room member", avatar: caller?.avatar || "🎃", offer: payload.offer, callId: payload.callId });
        return;
      }
      if (payload.type === "kick" && payload.to === userId) {
        closePeer(false);
        onKickedRef.current?.();
        return;
      }
      if (payload.type === "ice" && payload.to === userId && !callRef.current && payload.candidate) {
        pendingIceRef.current.push(payload.candidate);
        return;
      }
      if (!callRef.current || payload.callId !== callRef.current.callId || payload.from !== callRef.current.to) return;
      const peer = peerRef.current;
      if (payload.type === "answer" && peer && peer.signalingState === "have-local-offer") {
        await peer.setRemoteDescription(new RTCSessionDescription(payload.answer));
        for (const candidate of pendingIceRef.current) await peer.addIceCandidate(new RTCIceCandidate(candidate));
        pendingIceRef.current = [];
        setCallStatus("connected");
      } else if (payload.type === "ice" && peer && payload.candidate) {
        if (peer.remoteDescription) await peer.addIceCandidate(new RTCIceCandidate(payload.candidate));
        else pendingIceRef.current.push(payload.candidate);
      } else if (payload.type === "hangup" || payload.type === "reject") {
        closePeer(false);
        notify(payload.type === "reject" ? "The call was declined." : "The other person ended the call.");
      }
    });
    channel.subscribe(status => {
      if (status === "SUBSCRIBED") setRealtimeReady(true);
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") notify("Could not connect to room calling. Please refresh and try again.");
    });
    return () => {
      alive = false;
      setRealtimeReady(false);
      closePeer(false);
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [roomId, userId]);

  const startCall = async (person) => {
    if (!realtimeReady) return notify("Connecting to room calling. Try again in a moment.");
    if (callStatus !== "idle" || incoming) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      localStreamRef.current = stream;
      setCallPeer(person);
      setCallStatus("calling");
      const callId = crypto.randomUUID();
      const peer = makePeer(person.user_id, callId);
      stream.getTracks().forEach(track => peer.addTrack(track, stream));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await sendSignal({ type: "offer", to: person.user_id, callId, offer: peer.localDescription });
      attachVideos();
    } catch (error) {
      closePeer(false);
      notify(error.name === "NotAllowedError" ? "Please allow camera and microphone access to start a call." : (error.message || "Could not start the video call."));
    }
  };

  const acceptCall = async () => {
    if (!incoming) return;
    const invite = incoming;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      localStreamRef.current = stream;
      const person = participants.find(p => p.user_id === invite.from) || { user_id: invite.from, name: invite.name, avatar: invite.avatar };
      setCallPeer(person);
      setCallStatus("connected");
      const peer = makePeer(invite.from, invite.callId);
      stream.getTracks().forEach(track => peer.addTrack(track, stream));
      await peer.setRemoteDescription(new RTCSessionDescription(invite.offer));
      for (const candidate of pendingIceRef.current) await peer.addIceCandidate(new RTCIceCandidate(candidate));
      pendingIceRef.current = [];
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendSignal({ type: "answer", to: invite.from, callId: invite.callId, answer: peer.localDescription });
      setIncoming(null);
      attachVideos();
    } catch (error) {
      sendSignal({ type: "reject", to: invite.from, callId: invite.callId });
      closePeer(false);
      notify(error.name === "NotAllowedError" ? "Allow camera and microphone access to accept the call." : (error.message || "Could not join the call."));
    }
  };

  const declineCall = () => {
    if (incoming) sendSignal({ type: "reject", to: incoming.from, callId: incoming.callId });
    setIncoming(null);
  };

  const toggleMic = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  };
  const toggleCamera = () => {
    const next = !cameraOff;
    localStreamRef.current?.getVideoTracks().forEach(track => { track.enabled = !next; });
    setCameraOff(next);
  };

  const active = callStatus !== "idle" && Boolean(callPeer);
  const videoWindow = (mini = false) => (
    <video
      ref={mini ? miniVideoRef : tab === "video" ? remoteVideoRef : undefined}
      autoPlay
      playsInline
      className={mini ? "call-remote-video call-mini-video" : "call-remote-video"}
    />
  );

  return (
    <>
      {tab === "video" && (
        <section className="panel pumpkin-video-panel">
          <div className="video-panel-heading">
            <div><div className="eyebrow">FACE-TO-FACE TIME</div><h2>Room video call</h2><p>Call someone in this room. Your call stays active while you chat.</p></div>
            <Video size={28}/>
          </div>
          {incoming && (
            <div className="incoming-call-card">
              <span className="person-avatar">{incoming.avatar}</span>
              <div><b>{incoming.name} is calling</b><small>Incoming video call</small></div>
              <button className="primary-button" onClick={acceptCall}><Phone size={16}/> Accept</button>
              <button className="outline-wide compact-call-button" onClick={declineCall}>Decline</button>
            </div>
          )}
          {active ? (
            <div className="call-stage">
              <div className="call-video-grid">
                <div className="call-video-tile">{videoWindow()}<span>{callPeer.name}</span></div>
                <div className="call-video-tile local"><video ref={localVideoRef} autoPlay muted playsInline className="call-local-video"/><span>You</span></div>
              </div>
              <div className="call-controls">
                <button onClick={toggleMic} aria-label={muted ? "Unmute microphone" : "Mute microphone"}>{muted ? <MicOff/> : <Mic/>}</button>
                <button onClick={toggleCamera} aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}>{cameraOff ? <VideoOff/> : <Video/>}</button>
                <button className="hangup" onClick={() => closePeer(true)} aria-label="End call"><PhoneOff/></button>
              </div>
              <p className="call-status-text">{callStatus === "calling" ? "Calling…" : "Connected · Return to chat to keep their video in view."}</p>
            </div>
          ) : !incoming ? (
            <div className="call-member-list">
              {(participants || []).filter(person => person.user_id !== userId).map(person => (
                <div className="person-row" key={person.user_id}>
                  <span className="person-avatar">{person.avatar}</span>
                  <div><b>{person.name}</b><small>Available in this room</small></div>
                  <button className="primary-button call-start-button" disabled={callStatus !== "idle" || !realtimeReady} onClick={() => startCall(person)}><Phone size={15}/> Video call</button>
                </div>
              ))}
              {participants.filter(person => person.user_id !== userId).length === 0 && <p className="empty-call-note">Invite a friend to join before starting a call.</p>}
            </div>
          ) : null}
          {!active && <div className="call-permission-note">Your browser will ask for camera and microphone permission when you start or accept a call.</div>}
        </section>
      )}
      {tab === "chat" && active && (
        <div className="call-mini-window">
          <div className="call-mini-heading"><span className="live-dot"/><b>{callPeer?.name || "Video call"}</b><span>LIVE</span></div>
          {videoWindow(true)}
          <div className="call-mini-actions">
            <button onClick={toggleMic} aria-label={muted ? "Unmute microphone" : "Mute microphone"}>{muted ? <MicOff size={15}/> : <Mic size={15}/>}</button>
            <button onClick={toggleCamera} aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}>{cameraOff ? <VideoOff size={15}/> : <Video size={15}/>}</button>
            <button className="hangup" onClick={() => closePeer(true)} aria-label="End call"><PhoneOff size={15}/></button>
          </div>
        </div>
      )}
      {tab === "chat" && incoming && !active && (
        <div className="call-incoming-toast">
          <b>{incoming.name} is calling</b>
          <button onClick={acceptCall}>Accept</button>
          <button onClick={declineCall}>Decline</button>
        </div>
      )}
    </>
  );
}

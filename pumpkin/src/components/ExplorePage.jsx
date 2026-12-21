import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useSpring } from "framer-motion";
import { ComposableMap, Geographies, Geography, ZoomableGroup } from "react-simple-maps";
import { geoCentroid } from "d3-geo";
import { feature } from "topojson-client";
import countriesTopo from "world-atlas/countries-110m.json";
import countries from "i18n-iso-countries";
import en from "i18n-iso-countries/langs/en.json";
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { ArrowLeft, Globe2, Users, MapPin, Radio } from "lucide-react";
import { supabase } from "../lib/supabase";

countries.registerLocale(en);
const GEO_URL = feature(countriesTopo, countriesTopo.objects.countries);
const alpha2For = (id) => countries.numericToAlpha2(String(id).padStart(3, "0"));

export default function ExplorePage({ onBack, onJoinRoom, notify }) {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCode, setSelectedCode] = useState(null);
  const [error, setError] = useState("");
  const [center, setCenter] = useState([0, 18]);
  const zoomSpring = useSpring(1, { stiffness: 90, damping: 20, mass: 0.8 });
  const centerX = useSpring(0, { stiffness: 90, damping: 20, mass: 0.8 });
  const centerY = useSpring(18, { stiffness: 90, damping: 20, mass: 0.8 });
  const [zoom, setZoom] = useState(1);
  const [mapCenter, setMapCenter] = useState([0, 18]);

  useMotionValueEvent(zoomSpring, "change", setZoom);
  useMotionValueEvent(centerX, "change", (x) => setMapCenter(([_, y]) => [x, y]));
  useMotionValueEvent(centerY, "change", (y) => setMapCenter(([x]) => [x, y]));

  const loadRooms = useCallback(async () => {
    const { data, error: queryError } = await supabase.rpc("get_explore_public_rooms");
    if (queryError) throw queryError;
    setRooms(data || []);
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadRooms().catch((e) => { if (alive) setError(e.message || "Explore is temporarily unavailable."); })
      .finally(() => { if (alive) setLoading(false); });
    const channel = supabase.channel("pumpkin-explore-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms" }, () => {
        loadRooms().catch((e) => setError(e.message || "Could not refresh public activity."));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "room_participants" }, () => {
        loadRooms().catch((e) => setError(e.message || "Could not refresh public activity."));
      })
      .subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [loadRooms]);

  const byCountry = useMemo(() => {
    const grouped = new Map();
    for (const room of rooms) {
      if (!room.country_code) continue;
      const current = grouped.get(room.country_code) || [];
      current.push(room);
      grouped.set(room.country_code, current);
    }
    return grouped;
  }, [rooms]);
  const selectedRooms = selectedCode ? (byCountry.get(selectedCode) || []) : [];
  const selectedCountry = selectedCode ? countries.getName(selectedCode, "en") || selectedCode : "";

  const selectRegion = async (geo) => {
    const code = alpha2For(geo.id);
    if (!code || !byCountry.has(code)) return;
    if (Capacitor.isNativePlatform()) {
      try { await Haptics.impact({ style: ImpactStyle.Light }); } catch {}
    }
    const [longitude, latitude] = geoCentroid(geo);
    setSelectedCode(code);
    centerX.set(longitude);
    centerY.set(-latitude);
    zoomSpring.set(2.35);
  };
  const resetWorld = () => {
    setSelectedCode(null);
    centerX.set(0);
    centerY.set(18);
    zoomSpring.set(1);
  };

  return <section className="explore-page">
    <header className="explore-header">
      <button className="back-button" onClick={selectedCode ? resetWorld : onBack}><ArrowLeft size={17}/>{selectedCode ? "World view" : "Home"}</button>
      <div><div className="eyebrow"><Globe2 size={14}/> PUMPKIN AROUND THE WORLD</div><h1>Explore.</h1><p>Find public hangouts happening around the world.</p></div>
      <div className="explore-live"><span className="live-dot"/> LIVE</div>
    </header>
    <div className="explore-map-layout">
      <div className="explore-map-wrap">
        <div className="explore-map-glow"/>
        <ComposableMap projectionConfig={{ scale: 145 }} width={900} height={500} style={{ width:"100%", height:"100%" }}>
          <ZoomableGroup center={mapCenter} zoom={zoom} minZoom={1} maxZoom={4} onMoveEnd={({ coordinates, zoom: nextZoom }) => { if (nextZoom !== zoom) setZoom(nextZoom); }}>
            <Geographies geography={GEO_URL}>
              {({ geographies }) => geographies.map((geo) => {
                const code = alpha2For(geo.id);
                const active = Boolean(code && byCountry.has(code));
                return <Geography key={geo.rsmKey} geography={geo}
                  onClick={() => active && selectRegion(geo)}
                  className={active ? "explore-country-active" : "explore-country"}
                  style={{
                    default: { fill: active ? "#f04452" : "#332c3b", stroke: "#51475b", strokeWidth: 0.55, outline: "none" },
                    hover: { fill: active ? "#ff6873" : "#453b50", stroke: "#ff9b55", strokeWidth: 0.8, outline: "none", cursor: active ? "pointer" : "default" },
                    pressed: { fill: "#ff9b55", outline: "none" }
                  }}
                />;
              })}
            </Geographies>
          </ZoomableGroup>
        </ComposableMap>
        <div className="explore-map-legend"><span className="explore-legend-dot"/> Public activity <span>{byCountry.size} {byCountry.size === 1 ? "region" : "regions"}</span></div>
        {loading && <div className="explore-map-loading">Finding public hangouts…</div>}
        {error && <div className="explore-map-loading">{error}</div>}
      </div>
      <AnimatePresence mode="wait">
        {selectedCode ? <motion.aside key={selectedCode} className="explore-details"
          initial={{ opacity: 0, x: 28, y: 8 }} animate={{ opacity: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, x: 24, y: 8 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}>
          <button className="explore-close" onClick={resetWorld}>×</button>
          <div className="eyebrow"><MapPin size={13}/> REGION ACTIVITY</div>
          <h2>{selectedCountry}</h2>
          <p>{selectedRooms.length} public {selectedRooms.length === 1 ? "hangout" : "hangouts"} live here.</p>
          <div className="explore-room-list">{selectedRooms.map((room) => <article className="explore-room-card" key={room.room_id}>
            <div className="explore-room-icon"><Radio size={18}/></div>
            <div><b>{room.room_name}</b><small>{room.host_name} · {room.participant_count} {Number(room.participant_count) === 1 ? "person" : "people"} active</small></div>
            <button type="button" className="explore-room-join" onClick={() => onJoinRoom?.({ id: room.room_id, code: room.room_code, name: room.room_name })}>Join</button><span className="explore-room-live">LIVE</span>
          </article>)}</div>
          <small className="explore-privacy-note">Only public rooms with a location set are shown.</small>
        </motion.aside> : <motion.aside key="world" className="explore-details explore-world-card"
          initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}>
          <div className="eyebrow"><SparkleIcon/> THE WORLD IS YOUR ROOM</div>
          <h2>Find your people.</h2>
          <p>Tap a glowing red country to discover public Pumpkin hangouts happening there.</p>
          <div className="explore-world-stat"><Users size={18}/><b>{rooms.length}</b><span>public rooms live</span></div>
          <div className="explore-world-stat"><Globe2 size={18}/><b>{byCountry.size}</b><span>active countries</span></div>
        </motion.aside>}
      </AnimatePresence>
    </div>
  </section>;
}

function SparkleIcon() { return <span aria-hidden="true">✦</span>; }

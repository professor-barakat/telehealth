"use client";
import React, { useEffect, useRef, useState } from "react";
import { Video, VideoOff } from "lucide-react";

/**
 * Video area. If JITSI_DOMAIN is configured on the server, both sides join the same unguessable
 * Jitsi room (self-hosted Jitsi recommended for medical data). Otherwise it shows a local camera
 * preview so the flow can still be demoed on one machine.
 */
export function VideoPanel({ jitsiDomain, room, displayName }: { jitsiDomain: string | null; room: string; displayName: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camOn, setCamOn] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  if (jitsiDomain) {
    const src = `https://${jitsiDomain}/${room}#userInfo.displayName=${encodeURIComponent(JSON.stringify(displayName))}&config.prejoinConfig.enabled=false`;
    return <iframe title="Video consultation" src={src} allow="camera; microphone; fullscreen; display-capture" className="w-full aspect-video rounded-2xl border border-slate-800 bg-slate-900" />;
  }

  const toggle = async () => {
    if (camOn) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCamOn(false);
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = s;
      if (videoRef.current) videoRef.current.srcObject = s;
      setCamOn(true);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="relative bg-slate-900 rounded-2xl overflow-hidden aspect-video flex items-center justify-center border border-slate-800">
      <video ref={videoRef} autoPlay muted playsInline className={camOn ? "w-full h-full object-cover" : "hidden"} />
      {!camOn && (
        <div className="text-center text-slate-300 p-6">
          <p className="text-sm">Local camera preview (set <code>JITSI_DOMAIN</code> in .env to enable real two-way video)</p>
          {err && <p className="text-xs text-rose-300 mt-1">{err}</p>}
        </div>
      )}
      <button onClick={toggle} className="absolute bottom-3 end-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/90 text-slate-800 text-xs font-medium">
        {camOn ? <><VideoOff className="w-4 h-4" />Stop camera</> : <><Video className="w-4 h-4" />Start camera</>}
      </button>
    </div>
  );
}

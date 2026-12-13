"use client";
import { useCallback, useEffect, useRef, useState } from "react";

// Browser speech-to-text (Chrome/Edge implement it as webkitSpeechRecognition; supports "ar-EG").
interface SR {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}

export function useSpeech(opts: { lang?: string; onFinal?: (text: string) => void } = {}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<SR | null>(null);
  const wanted = useRef(false);
  const onFinal = useRef(opts.onFinal);
  useEffect(() => { onFinal.current = opts.onFinal; }, [opts.onFinal]);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    setSupported(true);
    const r = new Ctor();
    r.lang = opts.lang ?? "ar-EG";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) onFinal.current?.(res[0].transcript.trim());
        else live += res[0].transcript;
      }
      setInterim(live);
    };
    r.onerror = (e) => { if (e.error !== "no-speech") setError(e.error); };
    r.onend = () => { if (wanted.current) r.start(); else setListening(false); }; // keep going until stopped
    rec.current = r;
    return () => { wanted.current = false; r.stop(); };
  }, [opts.lang]);

  const start = useCallback(() => { if (!rec.current) return; setError(null); wanted.current = true; rec.current.start(); setListening(true); }, []);
  const stop = useCallback(() => { wanted.current = false; rec.current?.stop(); setListening(false); setInterim(""); }, []);
  return { supported, listening, interim, error, start, stop };
}

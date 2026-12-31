import { useCallback, useEffect, useRef, useState } from 'react';
import { synthesizeSpeech, type TtsVoice } from '../lib/aiApi';

export type PlaybackRate = 0.75 | 1 | 1.25;

export const PLAYBACK_RATES: PlaybackRate[] = [0.75, 1, 1.25];
const SPEED_STORAGE_KEY = 'vartha-tts-speed';

function readStoredSpeed(): PlaybackRate {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = Number(window.localStorage.getItem(SPEED_STORAGE_KEY));
    if (raw === 0.75 || raw === 1 || raw === 1.25) return raw;
  } catch {
    // Ignore storage failures
  }
  return 1;
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

export interface SpeechController {
  playingId: string | null;
  loadingId: string | null;
  error: string | null;
  voice: TtsVoice;
  playbackRate: PlaybackRate;
  setVoice: (voice: TtsVoice) => void;
  setPlaybackRate: (rate: PlaybackRate) => void;
  cyclePlaybackRate: () => void;
  togglePlay: (id: string, text: string, lang?: 'ml' | 'en' | 'auto') => Promise<void>;
  stop: () => void;
  clearError: () => void;
}

export function useSpeechPlayer(): SpeechController {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState<TtsVoice>('Kore');
  const [playbackRate, setPlaybackRateState] = useState<PlaybackRate>(() => readStoredSpeed());

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const requestTokenRef = useRef(0);
  const playbackRateRef = useRef<PlaybackRate>(playbackRate);
  playbackRateRef.current = playbackRate;

  const setPlaybackRate = useCallback((rate: PlaybackRate) => {
    playbackRateRef.current = rate;
    setPlaybackRateState(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
    try {
      window.localStorage.setItem(SPEED_STORAGE_KEY, String(rate));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const cyclePlaybackRate = useCallback(() => {
    const idx = PLAYBACK_RATES.indexOf(playbackRateRef.current);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
  }, [setPlaybackRate]);

  const stop = useCallback(() => {
    requestTokenRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setPlayingId(null);
    setLoadingId(null);
  }, []);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const togglePlay = useCallback(
    async (id: string, text: string, lang: 'ml' | 'en' | 'auto' = 'auto') => {
      if (playingId === id || loadingId === id) {
        stop();
        return;
      }

      stop();
      setError(null);
      setLoadingId(id);
      const token = requestTokenRef.current;

      try {
        const result = await synthesizeSpeech({ text, lang, voice });
        if (token !== requestTokenRef.current) return;

        const url = base64ToBlobUrl(result.audioBase64, result.mimeType);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        audio.playbackRate = lang === 'en' ? playbackRateRef.current : 1;
        audioRef.current = audio;

        audio.onended = () => {
          if (token === requestTokenRef.current) {
            stop();
          }
        };
        audio.onerror = () => {
          if (token === requestTokenRef.current) {
            setError('Could not decode audio playback on this device.');
            stop();
          }
        };

        setLoadingId(null);
        setPlayingId(id);
        await audio.play();
      } catch (err) {
        if (token !== requestTokenRef.current) return;
        const message =
          err instanceof Error ? err.message : 'Unable to generate speech right now.';
        setError(message);
        setLoadingId(null);
        setPlayingId(null);
      }
    },
    [playingId, loadingId, voice, stop]
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    playingId,
    loadingId,
    error,
    voice,
    playbackRate,
    setVoice,
    setPlaybackRate,
    cyclePlaybackRate,
    togglePlay,
    stop,
    clearError,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Play, RotateCcw, Square, Trash2 } from 'lucide-react';

interface VoiceShadowControlsProps {
  id: string;
  compact?: boolean;
  onBeforePlay?: () => void;
}

function pickSupportedMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return undefined;
}

export function VoiceShadowControls({
  id,
  compact = false,
  onBeforePlay,
}: VoiceShadowControlsProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const clipUrlRef = useRef<string | null>(null);

  const cleanupPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  const cleanupStream = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    setIsRecording(false);
  }, []);

  const clearClip = useCallback(() => {
    cleanupPlayback();
    if (clipUrlRef.current) {
      URL.revokeObjectURL(clipUrlRef.current);
      clipUrlRef.current = null;
    }
    setClipUrl(null);
    setSeconds(0);
    setError(null);
  }, [cleanupPlayback]);

  // Reset temporary clip cleanly if the parent card changes
  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      cleanupStream();
      cleanupPlayback();
      if (clipUrlRef.current) {
        URL.revokeObjectURL(clipUrlRef.current);
        clipUrlRef.current = null;
      }
    };
  }, [id, cleanupStream, cleanupPlayback]);

  const startRecording = async () => {
    setError(null);
    onBeforePlay?.();
    clearClip();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          clipUrlRef.current = url;
          setClipUrl(url);
        }
        cleanupStream();
      };

      recorder.onerror = () => {
        setError('Recording stopped unexpectedly. Please try again.');
        cleanupStream();
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => {
        setSeconds((prev) => {
          if (prev >= 59) {
            if (recorderRef.current && recorderRef.current.state !== 'inactive') {
              recorderRef.current.stop();
            }
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      cleanupStream();
      setError('Microphone permission denied. Allow mic access to record and compare.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      cleanupStream();
    }
  };

  const togglePlayClip = async () => {
    if (!clipUrl) return;
    if (isPlaying) {
      cleanupPlayback();
      return;
    }

    onBeforePlay?.();
    cleanupPlayback();
    setError(null);

    try {
      const audio = new Audio(clipUrl);
      audioRef.current = audio;
      audio.onended = () => cleanupPlayback();
      audio.onerror = () => {
        setError('Could not play your recording on this device.');
        cleanupPlayback();
      };
      setIsPlaying(true);
      await audio.play();
    } catch {
      setError('Could not play your recording right now.');
      cleanupPlayback();
    }
  };

  const btnHeight = compact ? 'min-h-[34px] px-2.5 text-[11px]' : 'min-h-[38px] px-3 text-xs';

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-2">
        {isRecording ? (
          <button
            type="button"
            onClick={stopRecording}
            aria-label="Stop recording"
            className={`${btnHeight} rounded-xl bg-[var(--t-danger-solid)] text-white font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors`}
          >
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
            <Square className="w-3 h-3 fill-current" />
            <span>Stop ({seconds}s)</span>
          </button>
        ) : !clipUrl ? (
          <button
            type="button"
            onClick={() => void startRecording()}
            aria-label="Record your voice to compare"
            className={`${btnHeight} rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-warm-soft)] hover:border-[var(--t-warm-border)] text-[var(--t-ink)] hover:text-[var(--t-warm-ink)] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors`}
          >
            <Mic className="w-3.5 h-3.5 text-[var(--t-warm-accent)]" />
            <span>Record</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void togglePlayClip()}
              aria-label={isPlaying ? 'Stop playing your voice' : 'Play your recorded voice'}
              className={`${btnHeight} rounded-xl font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                isPlaying
                  ? 'bg-[var(--t-accent)] text-[var(--t-accent-on)]'
                  : 'bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] text-[var(--t-warm-ink)] hover:opacity-90'
              }`}
            >
              {isPlaying ? (
                <Square className="w-3 h-3 fill-current" />
              ) : (
                <Play className="w-3 h-3 fill-current" />
              )}
              <span>{isPlaying ? 'Stop' : `Play My Voice (${seconds}s)`}</span>
            </button>

            <button
              type="button"
              onClick={() => void startRecording()}
              aria-label="Record again"
              title="Record again"
              className={`${btnHeight} rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Retry</span>
            </button>

            <button
              type="button"
              onClick={clearClip}
              aria-label="Discard temporary recording"
              title="Clear recording"
              className="min-w-[34px] min-h-[34px] rounded-xl text-[var(--t-ink-faint)] hover:text-[var(--t-danger-ink)] hover:bg-[var(--t-danger-soft)] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {error && (
        <p className="text-[11px] text-[var(--t-danger-ink)] leading-snug">{error}</p>
      )}
    </div>
  );
}

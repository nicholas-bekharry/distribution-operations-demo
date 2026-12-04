import { useCallback, useEffect, useRef, useState } from "react";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  start(): void;
  abort(): void;
  stop(): void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const recognitionType = () =>
  (window as SpeechWindow).SpeechRecognition ||
  (window as SpeechWindow).webkitSpeechRecognition;

export function useVoiceSearch(
  onTranscript: (text: string) => string | undefined,
  onPreview?: (text: string) => void,
  disabled = false,
) {
  const supported = !disabled && Boolean(recognitionType());
  const speechSupported =
    !disabled &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window;
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [message, setMessage] = useState("");
  const [readAloud, setReadAloud] = useState(() => {
    try {
      return localStorage.getItem("voice-search-read-aloud") !== "false";
    } catch {
      return true;
    }
  });
  const readAloudRef = useRef(readAloud);
  const recognition = useRef<Recognition | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const silenceTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const callback = useRef(onTranscript);
  const preview = useRef(onPreview);
  useEffect(() => {
    callback.current = onTranscript;
    preview.current = onPreview;
  }, [onTranscript, onPreview]);

  const stopSpeaking = useCallback(() => {
    if (speechSupported) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [speechSupported]);

  const cancel = useCallback(() => {
    clearTimeout(timeout.current);
    clearTimeout(silenceTimeout.current);
    const current = recognition.current;
    recognition.current = null;
    if (current) {
      current.onresult = null;
      current.onerror = null;
      current.onend = null;
      current.onspeechstart = null;
      current.abort();
    }
    setListening(false);
    setFinishing(false);
    setTranscript("");
    setMessage("");
    stopSpeaking();
  }, [stopSpeaking]);

  useEffect(
    () => () => {
      clearTimeout(timeout.current);
      clearTimeout(silenceTimeout.current);
      const current = recognition.current;
      recognition.current = null;
      if (current) {
        current.onresult = null;
        current.onerror = null;
        current.onend = null;
        current.onspeechstart = null;
        current.abort();
      }
      if (speechSupported) window.speechSynthesis.cancel();
    },
    [speechSupported],
  );

  const speak = (text: string) => {
    stopSpeaking();
    if (!speechSupported || !readAloudRef.current) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-CA";
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = (event) => {
      setSpeaking(false);
      if (event.error !== "canceled" && event.error !== "interrupted")
        setMessage(
          "Spoken playback is unavailable. Your results are shown below.",
        );
    };
    window.speechSynthesis.speak(utterance);
  };

  const start = () => {
    if (disabled) return;
    cancel();
    const Constructor = recognitionType();
    if (!Constructor) return;
    const current = new Constructor();
    recognition.current = current;
    current.lang = "en-CA";
    current.continuous = true;
    current.interimResults = true;
    let text = "";
    let failed = false;
    let stopping = false;
    let completed = false;
    const active = () => recognition.current === current && !completed;
    const detach = () => {
      current.onresult = null;
      current.onerror = null;
      current.onend = null;
      current.onspeechstart = null;
    };
    const complete = () => {
      if (!active()) return;
      completed = true;
      clearTimeout(timeout.current);
      clearTimeout(silenceTimeout.current);
      recognition.current = null;
      detach();
      setListening(false);
      setFinishing(false);
      if (failed) return;
      if (!text) {
        setMessage("No speech recognized. Try again or type your search.");
      } else {
        setMessage("");
        const response = callback.current(text);
        if (response) speak(response);
      }
    };
    const requestFinish = () => {
      if (!active() || stopping) return;
      stopping = true;
      clearTimeout(timeout.current);
      clearTimeout(silenceTimeout.current);
      setListening(false);
      setFinishing(true);
      setMessage("Finishing voice input…");
      // Some browsers delay onend after stop; retain the latest transcript on timeout.
      timeout.current = setTimeout(() => {
        if (!active()) return;
        detach();
        current.abort();
        complete();
      }, 2_000);
      try {
        current.stop();
      } catch {
        detach();
        current.abort();
        complete();
      }
    };
    current.onresult = (event) => {
      if (!active()) return;
      // The browser returns a cumulative list; replace interim text instead of appending it.
      text = Array.from(event.results)
        .map((result) => result[0]?.transcript || "")
        .join(" ")
        .trim();
      setTranscript(text);
      preview.current?.(text);
      clearTimeout(silenceTimeout.current);
      if (text && !stopping)
        silenceTimeout.current = setTimeout(requestFinish, 2_000);
    };
    current.onerror = (event) => {
      if (!active()) return;
      failed = true;
      setMessage(
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Microphone access was denied. Allow microphone access in your browser, or type your search."
          : event.error === "network"
            ? "Voice recognition could not connect. Your text is preserved; retry or type your search."
            : event.error === "audio-capture"
              ? "No microphone is available. Connect one or type your search."
              : "Voice input stopped. Review any text captured, then search or try again.",
      );
      detach();
      current.abort();
      complete();
    };
    current.onspeechstart = () => {
      if (active() && !stopping) clearTimeout(silenceTimeout.current);
    };
    current.onend = complete;
    try {
      current.start();
      setListening(true);
      setMessage(
        "Listening… Pause after your request to search and hear the results automatically.",
      );
      // Bound recording time while preserving any speech already captured.
      timeout.current = setTimeout(requestFinish, 30_000);
    } catch {
      cancel();
      setMessage(
        "Voice recognition could not start. Try again or type your search.",
      );
    }
  };

  const toggleReadAloud = () => {
    const next = !readAloud;
    readAloudRef.current = next;
    setReadAloud(next);
    try {
      localStorage.setItem("voice-search-read-aloud", String(next));
    } catch {
      /* Preference remains available for this session. */
    }
    if (!next) stopSpeaking();
  };

  return {
    supported,
    speechSupported,
    listening,
    finishing,
    transcript,
    speaking,
    message,
    readAloud,
    start,
    cancel,
    speak,
    stopSpeaking,
    toggleReadAloud,
  };
}

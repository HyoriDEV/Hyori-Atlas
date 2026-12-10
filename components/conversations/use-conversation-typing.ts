"use client";

import { useEffect, useRef } from "react";

const TYPING_INTERVAL_MS = 3000;

export function useConversationTyping(streamUrl: string, disabled: boolean) {
  const signalRef = useRef<((active: boolean) => void) | null>(null);

  useEffect(() => {
    if (disabled) return;

    let sessionId: string | undefined;
    let lastSentAt: number | null = null;
    let pending = Promise.resolve();
    let latestSignal = 0;

    function signal(active: boolean) {
      const now = performance.now();
      if (active) {
        if (document.hidden || (lastSentAt !== null && now - lastSentAt < TYPING_INTERVAL_MS)) {
          return;
        }
        sessionId ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
          byte.toString(16).padStart(2, "0")
        ).join("");
        lastSentAt = now;
      } else {
        if (lastSentAt === null) return;
        lastSentAt = null;
      }

      const value = `${active ? "active" : "idle"}:${sessionId}`;
      const signalNumber = ++latestSignal;
      // Preserve start/stop order when a blur or submit follows the first keystroke.
      pending = pending.then(async () => {
        if (signalNumber !== latestSignal) return;
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), TYPING_INTERVAL_MS);
        try {
          await fetch(streamUrl, {
            method: "POST",
            headers: { "X-Atlas-Typing": value },
            signal: controller.signal,
          });
        } catch {
          // Typing presence expires on its own if a signal cannot reach the server.
        } finally {
          window.clearTimeout(timeout);
        }
      });
    }

    function onVisibilityChange() {
      if (document.hidden) signal(false);
    }

    signalRef.current = signal;
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      signalRef.current = null;
      signal(false);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [streamUrl, disabled]);

  return {
    reportTyping: (hasText: boolean) => signalRef.current?.(hasText),
    stopTyping: () => signalRef.current?.(false),
  };
}

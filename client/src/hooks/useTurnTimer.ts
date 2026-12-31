import { useEffect, useRef, useState } from "react";
import { type SoundEffect } from "./useSoundManager";

/**
 * Seconds left on the current turn, ticking once a second.
 *
 * `expiresAt` is stamped with the *server's* clock, so subtracting a local
 * Date.now() from it is only correct while the two machines agree. They often
 * don't — a container clock that drifted while the host slept is enough to pin
 * the display at 0s even though the server's own timer is running fine. So we
 * anchor to `serverNow` (the server clock at broadcast time) to get the real
 * remaining time, then count that down against the local clock.
 */
export function useTurnTimer(
  expiresAt: number | null,
  pausedTimeLeft: number | null,
  serverNow: number | undefined,
  play: (effect: SoundEffect) => void,
  resumesAt?: number,
) {
  const [resumeIn, setResumeIn] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  // Survives the effect re-running (every state update re-anchors the clock)
  // so we don't replay the same countdown beep.
  const lastBeepedTime = useRef(-1);

  useEffect(() => {
    // A live deadline wins over `pausedTimeLeft`: the server clears one when
    // it sets the other, and taking the paused value first would freeze the
    // display on a snapshot that carried both.
    if (expiresAt) {
      const offset = Date.now() - (serverNow ?? Date.now());
      const deadline = expiresAt + offset;
      const resume = resumesAt ? resumesAt + offset : 0;

      const updateTimer = () => {
        const now = Date.now();
        const delay = Math.max(0, resume - now);
        setResumeIn(Math.ceil(delay / 1000));
        const remaining = Math.max(
          0,
          Math.ceil((deadline - now - delay) / 1000),
        );
        setTimeLeft(remaining);

        if (delay > 0) return;
        if (remaining > 5) {
          lastBeepedTime.current = -1;
        } else if (remaining > 0 && remaining !== lastBeepedTime.current) {
          play("tick");
          lastBeepedTime.current = remaining;
        }
      };

      updateTimer();
      const interval = setInterval(updateTimer, 1000);
      const wake = resume > Date.now() ? setTimeout(updateTimer, resume - Date.now()) : undefined;
      return () => {
        clearInterval(interval);
        clearTimeout(wake);
      };
    }

    setResumeIn(0);
    if (pausedTimeLeft !== null && pausedTimeLeft !== undefined) {
      // Paused (an action is pending) — hold the remaining time on screen.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTimeLeft(Math.ceil(pausedTimeLeft / 1000));
      return;
    }

    setTimeLeft(null);
  }, [expiresAt, pausedTimeLeft, serverNow, play, resumesAt]);

  return { timeLeft, resumeIn };
}

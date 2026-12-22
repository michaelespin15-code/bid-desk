import { useCallback, useEffect, useRef, useState } from "react";

export interface Loaded<T> { data: T | null; error: unknown; reload(): Promise<void> }

// old data stays on screen while it reloads; an answer for an old address is thrown away
export function useLoad<T>(load: () => Promise<T>, key: string): Loaded<T> {
  const [state, setState] = useState<{ key: string; data: T | null; error: unknown }>(
    { key, data: null, error: null });
  const latest = useRef({ load, key, turn: 0 });
  latest.current.load = load;
  latest.current.key = key;

  const reload = useCallback(async () => {
    const turn = ++latest.current.turn;
    const asked = latest.current.key;
    try {
      const data = await latest.current.load();
      if (turn === latest.current.turn) setState({ key: asked, data, error: null });
    } catch (error) {
      if (turn !== latest.current.turn) return;
      setState((old) => ({ key: asked, data: old.key === asked ? old.data : null, error }));
    }
  }, []);
  useEffect(() => { void reload(); }, [key, reload]);

  const current = state.key === key;
  return { data: current ? state.data : null, error: current ? state.error : null, reload };
}

// a gentle poll: the next look is timed from the end of the last one
export function usePoll(active: boolean, reload: () => Promise<void>, seconds = 3) {
  useEffect(() => {
    if (!active) return;
    let timer: number;
    let stopped = false;
    const again = () => {
      timer = window.setTimeout(() => void reload().finally(() => { if (!stopped) again(); }), seconds * 1000);
    };
    again();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [active, reload, seconds]);
}

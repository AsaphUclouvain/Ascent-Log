import { useCallback, useRef, useState, type MutableRefObject } from "react";
import type { Sketch } from "@/lib/sketch";

const HISTORY_CAP = 100;

/**
 * The sketch with Undo and Redo. `apply(next)` saves the state before it as one Undo step;
 * `apply(next, false)` changes it without one, for the moves of a drag that `record()` opened.
 * `ref` always holds the latest sketch, for pointer handlers that run between renders.
 */
export function useSketchHistory(initial: () => Sketch) {
  const [sketch, setSketch] = useState<Sketch>(initial);
  const ref = useRef(sketch);
  const past = useRef<Sketch[]>([]);
  const future = useRef<Sketch[]>([]);
  const [depth, setDepth] = useState({ undo: 0, redo: 0 });

  const sync = () => setDepth({ undo: past.current.length, redo: future.current.length });

  const show = (next: Sketch) => {
    ref.current = next;
    setSketch(next);
  };

  const record = useCallback(() => {
    past.current = [...past.current.slice(-(HISTORY_CAP - 1)), ref.current];
    future.current = [];
    sync();
  }, []);

  const apply = useCallback((next: Sketch, undoable = true) => {
    if (next === ref.current) return;
    if (undoable) record();
    show(next);
  }, [record]);

  const step = useCallback((from: MutableRefObject<Sketch[]>, to: MutableRefObject<Sketch[]>): Sketch | null => {
    const prev = from.current.pop();
    if (!prev) return null;
    to.current.push(ref.current);
    show(prev);
    sync();
    return prev;
  }, []);

  const undo = useCallback(() => step(past, future), [step]);
  const redo = useCallback(() => step(future, past), [step]);

  return { sketch, ref, apply, record, undo, redo, canUndo: depth.undo > 0, canRedo: depth.redo > 0 };
}

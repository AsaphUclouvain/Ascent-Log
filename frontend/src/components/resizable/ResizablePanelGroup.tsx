"use client";
import { PANELS_KEY_PREFIX } from "@/lib/localData";
/**
 * Minimal, dependency-free Split.js-style panel group.
 *
 * Design goals (deliberately different from a generic "flex + overflow" layout):
 *  - Pairwise resize only: dragging a handle trades size between its two
 *    immediate neighbors. Every other panel is untouched — this is the
 *    actual mechanic people expect from VS Code / LeetCode split panes,
 *    and it's what makes "grow one, shrink its neighbor" true instead of
 *    "grow one, redistribute the remainder across everything".
 *  - Sizes are stored as flex-basis percentages of the group's main axis,
 *    so the group reflows correctly on window resize without extra code.
 *  - minSize/maxSize are pixel constraints, converted against the live
 *    container size at drag time (not baked in at mount).
 *  - Optional persistId persists the size array to localStorage, debounced,
 *    the same way the rest of this app persists user state.
 *
 * Usage:
 *   <ResizablePanelGroup direction="vertical" persistId="session.left">
 *     <ResizablePanel id="a" defaultSize={60} minSize={200}>...</ResizablePanel>
 *     <ResizablePanel id="b" defaultSize={40} minSize={160}>...</ResizablePanel>
 *   </ResizablePanelGroup>
 */
import {
  Children,
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";

type Direction = "horizontal" | "vertical";

export interface ResizablePanelProps {
  id: string;
  /** Initial share of the group's main axis, in percent. Need not sum to 100 — normalized on mount. */
  defaultSize?: number;
  /** Hard floor, in pixels, enforced against the live container size. */
  minSize?: number;
  /** Optional ceiling, in pixels. */
  maxSize?: number;
  className?: string;
  children: ReactNode;
}

/** Marker component — ResizablePanelGroup reads its props via Children.map and sizes the slot; this just fills it. */
export function ResizablePanel({ children, className = "" }: ResizablePanelProps) {
  return <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${className}`}>{children}</div>;
}
ResizablePanel.displayName = "ResizablePanel";

interface GroupProps {
  direction: Direction;
  children: ReactElement<ResizablePanelProps>[] | ReactElement<ResizablePanelProps>;
  /** When set, the pixel-to-percent layout is remembered across reloads. */
  persistId?: string;
  className?: string;
  /** Thickness of the drag handle in px. */
  handleSize?: number;
}

function loadPersisted(key: string): number[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((n) => typeof n === "number") ? parsed : null;
  } catch {
    return null;
  }
}

function savePersisted(key: string, sizes: number[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(sizes));
  } catch {}
}

export function ResizablePanelGroup({
  direction,
  children,
  persistId,
  className = "",
  handleSize = 8,
}: GroupProps) {
  const panels = useMemo(
    () => Children.toArray(children).filter(isValidElement) as ReactElement<ResizablePanelProps>[],
    [children]
  );
  const storageKey = persistId ? `${PANELS_KEY_PREFIX}${persistId}.v1` : null;

  const [sizes, setSizes] = useState<number[]>(() => {
    const fallback = panels.map((p) => p.props.defaultSize ?? 100 / panels.length);
    const total = fallback.reduce((a, b) => a + b, 0) || 1;
    return fallback.map((s) => (s / total) * 100);
  });

  // Reconcile persisted sizes / panel-count changes after mount (SSR-safe).
  useEffect(() => {
    if (storageKey) {
      const persisted = loadPersisted(storageKey);
      if (persisted && persisted.length === panels.length) {
        setSizes(persisted);
        return;
      }
    }
    setSizes((prev) => {
      if (prev.length === panels.length) return prev;
      const fallback = panels.map((p) => p.props.defaultSize ?? 100 / panels.length);
      const total = fallback.reduce((a, b) => a + b, 0) || 1;
      return fallback.map((s) => (s / total) * 100);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panels.length, storageKey]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!storageKey) return;
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => savePersisted(storageKey, sizes), 300);
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [sizes, storageKey]);

  const dragState = useRef<{
    handleIndex: number;
    startPos: number;
    startSizes: [number, number]; // percent
    containerMain: number; // px
  } | null>(null);

  const mainAxisPx = useCallback(() => {
    const el = containerRef.current;
    if (!el) return 0;
    return direction === "horizontal" ? el.clientWidth : el.clientHeight;
  }, [direction]);

  const onPointerDown = useCallback(
    (handleIndex: number) => (e: React.PointerEvent) => {
      const containerMain = mainAxisPx();
      if (!containerMain) return;
      (e.target as Element).setPointerCapture?.(e.pointerId);
      dragState.current = {
        handleIndex,
        startPos: direction === "horizontal" ? e.clientX : e.clientY,
        startSizes: [sizes[handleIndex], sizes[handleIndex + 1]],
        containerMain,
      };
    },
    [direction, mainAxisPx, sizes]
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragState.current;
      if (!drag) return;
      const pos = direction === "horizontal" ? e.clientX : e.clientY;
      const deltaPx = pos - drag.startPos;
      const deltaPct = (deltaPx / drag.containerMain) * 100;

      const [i, j] = [drag.handleIndex, drag.handleIndex + 1];
      const panelI = panels[i]?.props;
      const panelJ = panels[j]?.props;
      const minPctI = panelI?.minSize ? (panelI.minSize / drag.containerMain) * 100 : 0;
      const minPctJ = panelJ?.minSize ? (panelJ.minSize / drag.containerMain) * 100 : 0;
      const maxPctI = panelI?.maxSize ? (panelI.maxSize / drag.containerMain) * 100 : Infinity;
      const maxPctJ = panelJ?.maxSize ? (panelJ.maxSize / drag.containerMain) * 100 : Infinity;

      let nextI = drag.startSizes[0] + deltaPct;
      let nextJ = drag.startSizes[1] - deltaPct;
      const pairTotal = drag.startSizes[0] + drag.startSizes[1];

      nextI = Math.min(Math.max(nextI, minPctI), Math.min(maxPctI, pairTotal - minPctJ));
      nextJ = pairTotal - nextI;
      if (nextJ < minPctJ || nextJ > maxPctJ) {
        nextJ = Math.min(Math.max(nextJ, minPctJ), maxPctJ);
        nextI = pairTotal - nextJ;
      }

      setSizes((prev) => {
        const next = [...prev];
        next[i] = nextI;
        next[j] = nextJ;
        return next;
      });
    };
    const onUp = () => {
      dragState.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [direction, panels]);

  const resetPair = (handleIndex: number) => () => {
    const [i, j] = [handleIndex, handleIndex + 1];
    const equalShare = (sizes[i] + sizes[j]) / 2;
    setSizes((prev) => {
      const next = [...prev];
      next[i] = equalShare;
      next[j] = equalShare;
      return next;
    });
  };

  const isRow = direction === "horizontal";

  return (
    <div
      ref={containerRef}
      className={`flex ${isRow ? "flex-row" : "flex-col"} min-h-0 min-w-0 ${className}`}
    >
      {panels.map((panel, idx) => {
        const style: CSSProperties = {
          flexGrow: 0,
          flexShrink: 0,
          flexBasis: `${sizes[idx] ?? 0}%`,
          minWidth: isRow ? panel.props.minSize ?? 0 : undefined,
          minHeight: !isRow ? panel.props.minSize ?? 0 : undefined,
        };
        return (
          <Fragment key={panel.props.id}>
            <div style={style} className="flex min-h-0 min-w-0 flex-col overflow-hidden">
              {cloneElement(panel)}
            </div>
            {idx < panels.length - 1 && (
              <ResizeHandle
                direction={direction}
                size={handleSize}
                onPointerDown={onPointerDown(idx)}
                onDoubleClick={resetPair(idx)}
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

function ResizeHandle({
  direction,
  size,
  onPointerDown,
  onDoubleClick,
}: {
  direction: Direction;
  size: number;
  onPointerDown: (e: React.PointerEvent) => void;
  onDoubleClick: () => void;
}) {
  const isRow = direction === "horizontal";
  return (
    <div
      role="separator"
      aria-orientation={isRow ? "vertical" : "horizontal"}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      title="Drag to resize · double-click to reset"
      className={[
        "group relative flex shrink-0 touch-none select-none items-center justify-center",
        isRow ? "cursor-col-resize" : "cursor-row-resize",
      ].join(" ")}
      style={{ width: isRow ? size : "100%", height: isRow ? "100%" : size }}
    >
      <div
        className={[
          "rounded-full bg-line transition-colors group-hover:bg-ink-muted group-active:bg-ink",
          isRow ? "h-full w-px" : "h-px w-full",
        ].join(" ")}
      />
    </div>
  );
}

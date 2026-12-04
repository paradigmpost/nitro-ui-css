// `onLayout` for NitroUI's views, which have no layout events, when the component has no layout
// view to render instead (the className-aware `View` renders @nitro-ui-native-components/layout-view's
// `LayoutView`, which reports its frame natively).
//
// react-native-css gives a component `onLayout` when its className makes it a container (and
// passes the app's own `onLayout` through), and container queries resolve from the sizes it
// reports. NitroUI solves layout in JavaScript, synchronously, in the renderer's
// `resetAfterCommit()`, before React runs layout effects, so a view's `getFrame()` is final for
// the commit by the time a layout effect reads it.
//
// The adapter in styled.tsx reads its own frame in a layout effect after every render, and
// registers here. Every className component's commit, and every root resize, schedules one
// microtask that re-reads the frames of all registered views, so a container that moves or
// resizes because its parent or a sibling changed also reports it, without re-rendering itself.
// Each view calls `onLayout` only when its frame differs from the last one it reported.
//
// Missed: layout that changes with no React commit and no root resize, such as a TextInput
// growing as the user types (NitroUI re-solves layout for it inside the renderer), until the next
// commit. A layout view closes this gap.

type Listener = () => void;

const listeners = new Set<Listener>();
let scheduled = false;

function checkAll() {
  scheduled = false;
  for (const listener of [...listeners]) listener();
}

/**
 * Re-reads every registered view's frame in a microtask. Call it after a commit, or after the
 * root resizes: NitroUI re-solves a resized root in a microtask queued before this one.
 */
export function scheduleLayoutCheck(): void {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(checkAll);
}

/** Registers a view's frame check. Returns the function that removes it. */
export function subscribeLayout(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

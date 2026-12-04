/* eslint-disable */
import { createContext } from "react";
// NITRO-UI: type-only react-native imports; runtime APIs come from NitroUI directly.
import type { ColorSchemeName, LayoutRectangle } from "react-native";

import { Appearance as NitroAppearance } from "nitro-ui-renderer";

import { warnOnce } from "../nitro-ui/runtime/dev";

import type { StyleDescriptor } from "nitro-ui-css/compiler";

import type { ReducedMotionPreference } from "../runtime.types";

export type Effect = {
  observers: Set<Observable<any, any>>;
  run(): void;
};

export type Observable<Value, Arg = Value> = {
  observers: Set<Effect>;
  /** Advances each time the value changes, so a read can be checked later without subscribing */
  readonly version: number;
  get: (effect?: Effect) => Value;
  set: (arg: Arg) => void;
  run: () => void;
  unsubscribe: (effect: Effect) => void;
};
type Read<Value, Arg> = (get: Getter, arg?: Arg) => Value;
export type Getter = <Value>(observable: Observable<Value, any>) => Value;

export type ObservableBatch = {
  current?: Set<Effect>;
};

declare global {
  var __react_native_css_changes: { count: number } | undefined;
}

/** Advances whenever any observable's value changes, so an unobserved value checked since then skips re-walking its sources. Pinned like the reactivity state for dual-package splits. */
const changes = (globalThis.__react_native_css_changes ??= { count: 0 });

export function observable<Value, Arg = Value>(
  init: Value | Read<Value, Arg>,
  equality: (value1: Value, value2: Value) => boolean = Object.is,
) {
  const isStatic = typeof init !== "function";
  let value = (isStatic ? init : undefined) as Value;
  let lastArg: Arg | undefined;
  let hasComputed = false;
  /** Lazily allocated only when a computed observable reads at least one source */
  let sources: Map<Observable<any, any>, number> | undefined;
  /** The value of `changes.count` when `sources` were last confirmed current */
  let checkedAt = -1;

  const observers = new Set<Effect>();
  const effect: Effect = {
    observers: new Set(),
    run: () => {
      if (isStatic || compute(lastArg)) {
        notify();
      }
    },
  };

  const getter: Getter = (source) => {
    const sourceValue = source.get(observers.size > 0 ? effect : undefined);
    (sources ??= new Map()).set(source, source.version);
    return sourceValue;
  };

  /** Computes the value, answering whether it changed. Subscribes to the sources only while observed. */
  function compute(arg: Arg | undefined) {
    cleanupEffect(effect);
    const isFirstComputation = !hasComputed;
    sources = undefined;
    let nextValue: Value;
    try {
      nextValue = (init as Read<Value, Arg>)(getter, arg);
    } catch (error) {
      // A computation that threw produced no value, so the next read computes again rather than trusting a partial read
      hasComputed = false;
      sources = undefined;
      checkedAt = -1;
      throw error;
    }
    hasComputed = true;
    if (!isFirstComputation && equality(value, nextValue)) {
      checkedAt = changes.count;
      return false;
    }
    value = nextValue;
    obs.version++;
    changes.count++;
    checkedAt = changes.count;
    return true;
  }

  function get(subscriber?: Effect) {
    // While observed, a computed value is kept current by its sources
    const isObserved = observers.size > 0;
    if (subscriber) {
      observers.add(subscriber);
      subscriber.observers.add(obs);
    }
    if (isStatic || isObserved) {
      return value;
    }

    let current = hasComputed;
    if (current && sources !== undefined && checkedAt !== changes.count) {
      // Bring each source up to date first, and compute again if any moved
      for (const [source, seenVersion] of sources) {
        source.get();
        if (source.version !== seenVersion) {
          current = false;
          break;
        }
      }
      if (current) checkedAt = changes.count;
    }

    if (!current) {
      compute(lastArg);
    } else if (subscriber && sources !== undefined) {
      for (const source of sources.keys()) {
        source.get(effect);
      }
    }

    return value;
  }

  function set(arg: Arg) {
    if (isStatic) {
      if (equality(value, arg as unknown as Value)) {
        return;
      }
      value = arg as unknown as Value;
      obs.version++;
      changes.count++;
    } else {
      lastArg = arg;
      if (!compute(arg)) {
        return;
      }
    }

    notify();

    return obs;
  }

  function notify() {
    if (observers.size === 0) return;
    if (observableBatch.current) {
      const batchSet = observableBatch.current;
      for (const observer of observers) {
        batchSet.add(observer);
      }
      return;
    }
    const snapshot = Array.from(observers);
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i]!.run();
    }
  }

  const obs: Observable<Value, Arg> & { version: number } = {
    observers,
    version: 0,
    get,
    set,
    run: effect.run,
    unsubscribe(subscriber) {
      if (observers.delete(subscriber) && observers.size === 0 && !isStatic) {
        cleanupEffect(effect);
      }
      subscriber.observers.delete(obs);
    },
  };

  return obs;
}

export function cleanupEffect(effect: Effect) {
  if (!effect || effect.observers.size === 0) return;
  for (const dep of effect.observers) {
    dep.unsubscribe(effect);
  }
  effect.observers.clear();
}

export function batch(update: () => void) {
  const notified = new Set<Effect>();
  observableBatch.current = notified;
  update();

  // Deleted before it runs, so an effect notified again during the drain is re-added and runs again
  for (const effect of notified) {
    notified.delete(effect);
    effect.run();
  }

  observableBatch.current = undefined;
}

/** What a render read, stored flat as [observable0, version0, observable1, version1, ...] */
export type RenderReads = readonly unknown[];

export const EMPTY_READS: RenderReads = [];

/** Read an observable unsubscribed and append [observable, version] into a flat reads array */
export function recordRead<Value>(
  reads: unknown[],
  observable: Observable<Value, any>,
): Value {
  const value = observable.get();
  reads.push(observable, observable.version);
  return value;
}

/** Whether two passes read the same observables, whatever their versions */
export function readSameObservables(left: RenderReads, right: RenderReads) {
  if (left === right) return true;
  // A pass over the same rules reads them in the same order, so compare in place before building sets
  if (left.length === right.length) {
    let i = 0;
    while (i < left.length && left[i] === right[i]) i += 2;
    if (i === left.length) return true;
  }
  const leftObservables = new Set<unknown>();
  for (let i = 0; i < left.length; i += 2) {
    leftObservables.add(left[i]);
  }
  const rightObservables = new Set<unknown>();
  for (let i = 0; i < right.length; i += 2) {
    rightObservables.add(right[i]);
  }
  if (leftObservables.size !== rightObservables.size) {
    return false;
  }
  for (const observable of leftObservables) {
    if (!rightObservables.has(observable)) {
      return false;
    }
  }
  return true;
}

/** Make `effect` observe exactly what a committed render read, answering whether any of it moved since */
export function observeReads(
  effect: Effect,
  reads: RenderReads,
): "moved" | "unmoved" {
  // An effect that observes nothing yet has nothing to release
  const read =
    effect.observers.size > 0 ? new Set<Observable<any, any>>() : undefined;
  let moved = false;
  for (let i = 0; i < reads.length; i += 2) {
    const observable = reads[i] as Observable<any, any>;
    read?.add(observable);
    observable.get(effect);
    if (observable.version !== reads[i + 1]) {
      moved = true;
    }
  }
  if (read) {
    for (const observable of effect.observers) {
      if (!read.has(observable)) {
        observable.unsubscribe(effect);
      }
    }
  }
  return moved ? "moved" : "unmoved";
}

/** Family Helpers ************************************************************/

export function family<Key, Result = Key, Args extends any = void>(
  fn: (key: Key, args: Args) => Result,
) {
  const map = new Map<Key, Result>();
  return Object.assign(
    (key: Key, args: Args) => {
      if (map.has(key)) return map.get(key)!;
      const value = fn(key, args);
      map.set(key, value);
      return value;
    },
    {
      delete(key: Key) {
        return map.delete(key);
      },
      deleteIf(key: Key, value: Result) {
        return map.get(key) === value && map.delete(key);
      },
      size() {
        return map.size;
      },
      getOrInsert(key: Key, value: Result) {
        const existing = map.get(key);
        if (existing !== undefined || map.has(key)) return existing!;
        map.set(key, value);
        return value;
      },
      clear() {
        return map.clear();
      },
    },
  );
}

type WeakFamilyFn<Key, Args = undefined, Result = Key> = ((
  key: Key,
  args: Args,
) => Result) & {
  has(key: Key): boolean;
};

export function weakFamily<Key extends WeakKey, Result = Key>(
  fn: (key: Key) => Result,
): WeakFamilyFn<Key, void, Result>;
export function weakFamily<Key extends WeakKey, Args = undefined, Result = Key>(
  fn: (key: Key, args: Args) => Result,
): WeakFamilyFn<Key, Args, Result>;
export function weakFamily<Key extends WeakKey, Args = undefined, Result = Key>(
  fn: (key: Key, args: Args) => Result,
): WeakFamilyFn<Key, Args, Result> {
  const map = new WeakMap<Key, Result>();
  return Object.assign(
    (key: Key, args: Args) => {
      if (map.has(key)) return map.get(key)!;
      const value = fn(key, args);
      map.set(key, value);
      return value;
    },
    {
      has: (key: Key) => map.has(key),
    },
  );
}

/********************************* Variables **********************************/

export const VAR_SYMBOL = Symbol.for("react-native-css.var");
export type VariableContextValue = Record<string, StyleDescriptor> & {
  [VAR_SYMBOL]: true;
};

// Variable lookup is presence-keyed, so an entry with no value produces no key rather than one that stops the cascade
export function toVariableRecord(
  variables: Record<string, StyleDescriptor>,
): Record<string, StyleDescriptor> {
  const record: Record<string, StyleDescriptor> = {};

  for (const [name, value] of Object.entries(variables)) {
    if (value !== undefined) {
      record[name.replace(/^--/, "")] = value;
    }
  }

  return record;
}

/** Reduced Motion ************************************************************/
// NITRO-UI: NitroUI has no reduce-motion API yet (margelo.md #16); reducedMotion defaults to "no-preference".

// NITRO-UI: Appearance.getColorScheme() throws on iOS before the first window exists, and
// react-native-css reads this at module load. Fall back to null until syncColorScheme() runs.
export function getColorScheme(): ColorSchemeName | null | undefined {
  try {
    const scheme = NitroAppearance.getColorScheme();
    return scheme === "dark" ? "dark" : "light";
  } catch {
    return null;
  }
}

/******************************* Process globals ******************************/

export type ContainerContextValue = Record<
  string,
  {
    key: WeakKey;
    props: Record<string, unknown> | null | undefined;
  }
>;

// The exports map sends import and require to two builds, so one app can evaluate this module twice; one pinned object keeps a single copy of every observable, context and listener
function createReactivityState() {
  const observableBatch: ObservableBatch = {};

  // NITRO-UI: No window exists at module load; start at 0x0 and update via setWindowSize()
  // once the root ViewController mounts (display scale is 1 until NitroUI exposes Screen).
  const dimensions = observable({
    width: 0,
    height: 0,
    scale: 1,
    fontScale: 1,
  });
  // NITRO-UI: Whether useNitroUICSSRoot() has fed the window store.
  const windowFed = { current: false };
  const vw = observable<number>(
    (read, value) => value ?? windowSize(read(dimensions))?.width,
  );
  const vh = observable<number>(
    (read, value) => value ?? windowSize(read(dimensions))?.height,
  );

  // NITRO-UI: Read and observe colour scheme through nitro-ui-renderer's Appearance.
  const colorScheme = observable<ColorSchemeName | null | undefined>(
    getColorScheme(),
  );
  NitroAppearance.addOnColorSchemeChangedListener((scheme) =>
    colorScheme.set(scheme === "dark" ? "dark" : "light"),
  );

  // NITRO-UI: Constant "no-preference" until NitroUI exposes reduce motion (margelo.md #16).
  const reducedMotion = observable<ReducedMotionPreference | undefined>(
    "no-preference",
  );

  const containerLayoutFamily = weakFamily(() => {
    return observable<LayoutRectangle>({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
  });

  return {
    observableBatch,

    hoverFamily: weakFamily(() => observable(false)),
    activeFamily: weakFamily(() => observable<boolean>(false)),
    focusFamily: weakFamily(() => observable<boolean>(false)),

    dimensions,
    windowFed,
    vw,
    vh,
    colorScheme,
    reducedMotion,

    ContainerContext: createContext<ContainerContextValue>({}),
    containerLayoutFamily,
    containerWidthFamily: weakFamily((key: WeakKey) => {
      return observable((read) => {
        return read(containerLayoutFamily(key))?.width || 0;
      });
    }),
    containerHeightFamily: weakFamily((key: WeakKey) => {
      return observable((read) => {
        return read(containerLayoutFamily(key))?.height || 0;
      });
    }),
  };
}

declare global {
  var __react_native_css_reactivity:
    | ReturnType<typeof createReactivityState>
    | undefined;
}

globalThis.__react_native_css_reactivity ??= createReactivityState();

export const {
  observableBatch,
  hoverFamily,
  activeFamily,
  focusFamily,
  dimensions,
  windowFed,
  vw,
  vh,
  colorScheme,
  reducedMotion,
  ContainerContext,
  containerLayoutFamily,
  containerWidthFamily,
  containerHeightFamily,
} = globalThis.__react_native_css_reactivity;

// NITRO-UI: A style read the window before useNitroUICSSRoot() fed it: the app hasn't called the hook.
function windowSize<T>(size: T): T {
  if (!globalThis.__react_native_css_reactivity?.windowFed.current) {
    warnOnce(
      "window-size",
      "A style uses the window size (vw, vh or a width/height media query) but nothing has fed it yet, so it reads 0×0. Call useNitroUICSSRoot() (nitro-ui-css/nitro-ui/runtime) once in the component registerApp renders.",
    );
  }
  return size;
}

// NITRO-UI: Feeds the window store once the root ViewController reports its frame or resizes.
export function setWindowSize(width: number, height: number): void {
  windowFed.current = true;
  const current = dimensions.get();
  if (current.width === width && current.height === height) return;
  dimensions.set({ width, height, scale: 1, fontScale: 1 });
}

// NITRO-UI: Re-reads Appearance once a window exists so iOS dark-mode launches don't stay null.
export function syncColorScheme(): void {
  const current = getColorScheme();
  if (current !== null && current !== undefined) {
    colorScheme.set(current);
  }
}

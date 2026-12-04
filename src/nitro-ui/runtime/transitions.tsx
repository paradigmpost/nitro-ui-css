// CSS transitions on NitroUI, played natively with the view's animate().
//
// react-native-css compiles `transition-*` into Reanimated's CSS-transition style props
// (transitionProperty, transitionDuration, transitionDelay, transitionTimingFunction) and marks
// the element animated, which wraps its component through native/reanimated.ts. On NitroUI that
// wrapper is this one: after each commit, for every transitioned NitroUI style prop whose value
// changed, it puts the previous value back and applies the new one inside view.animate(), all
// before the frame is drawn.
//
// - Transitioned: opacity, background colour, border colour, corner radius and the transforms,
//   which NitroUI's views animate natively. Layout (width, margins, …) and text colour change at
//   once.
// - Curves: NitroUI has linear, ease-in, ease-out and ease-in-out. A cubic-bezier() takes the
//   nearest of those; steps() plays linearly.
// - A transition interrupted by another starts from the previous target, not from where the view
//   is on screen.
// - Keyframe animations (`animation-*`) aren't played; they warn once.
import {
  createElement,
  useCallback,
  useLayoutEffect,
  useRef,
  type ComponentType,
} from "react";

import {
  AnimationCurve,
  viewPropsSetters,
  type SharedStyleProps,
  type ViewRef,
} from "nitro-ui-renderer";

import { warnOnce } from "./dev";
import { CSS_STYLE, splitStyle } from "./style";

type AnyProps = Record<string, unknown>;
type NitroStyle = Record<string, unknown>;

/** A CSS property in transition-property, as the NitroUI style props it animates. */
const PROPERTIES: Record<string, readonly string[]> = {
  opacity: ["opacity"],
  backgroundColor: ["background"],
  background: ["background"],
  borderColor: ["borderColor"],
  borderRadius: ["cornerRadius"],
  transform: [
    "translateX",
    "translateY",
    "translateZ",
    "scale",
    "scaleX",
    "scaleY",
    "scaleZ",
    "rotate",
  ],
  translate: ["translateX", "translateY", "translateZ"],
  scale: ["scale", "scaleX", "scaleY", "scaleZ"],
  rotate: ["rotate"],
};
const ALL = [...new Set(Object.values(PROPERTIES).flat())];

const camel = (name: string) =>
  name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** A cubic-bezier() resolves to `{ cubicBezier: [x1, y1, x2, y2] }` (native/styles/functions/animation-timing.ts). */
type TimingFunction = string | { cubicBezier?: number[]; steps?: unknown[] };

/** NitroUI's curves as cubic-bezier control points (read when needed, not at import). */
const curves = (): [AnimationCurve, number[]][] => [
  [AnimationCurve.Linear, [0, 0, 1, 1]],
  [AnimationCurve.EaseIn, [0.42, 0, 1, 1]],
  [AnimationCurve.EaseOut, [0, 0, 0.58, 1]],
  [AnimationCurve.EaseInOut, [0.42, 0, 0.58, 1]],
];

export function curveFor(fn: TimingFunction | undefined): AnimationCurve {
  if (fn === undefined || fn === "ease") return AnimationCurve.EaseInOut;
  if (typeof fn === "string") {
    if (fn === "linear") return AnimationCurve.Linear;
    if (fn === "ease-in") return AnimationCurve.EaseIn;
    if (fn === "ease-out") return AnimationCurve.EaseOut;
    if (fn === "ease-in-out") return AnimationCurve.EaseInOut;
    return AnimationCurve.EaseInOut;
  }
  const points = fn.cubicBezier;
  if (!points || points.length !== 4) return AnimationCurve.Linear; // steps()
  let best = AnimationCurve.EaseInOut;
  let distance = Infinity;
  for (const [curve, p] of curves()) {
    const d = points.reduce((sum, v, i) => sum + (v - (p[i] ?? 0)) ** 2, 0);
    if (d < distance) [best, distance] = [curve, d];
  }
  return best;
}

const list = <T,>(value: T | T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

interface Transition {
  keys: string[];
  seconds: number;
  delay: number;
  curve: AnimationCurve;
}

/** The NitroUI style props each transition-property covers, with its duration, delay and curve (lists repeat, as in CSS). */
function transitionsOf(css: AnyProps | undefined): Transition[] {
  if (!css) return [];
  const properties = list(css.transitionProperty as string | string[]);
  const durations = list(css.transitionDuration as number | number[]);
  const delays = list(css.transitionDelay as number | number[]);
  const curves = list(
    css.transitionTimingFunction as TimingFunction | TimingFunction[],
  );
  return properties.map((property, i) => {
    const name = camel(property);
    return {
      keys: name === "all" ? ALL : [...(PROPERTIES[name] ?? [])],
      seconds: (durations[i % durations.length] ?? 0) / 1000,
      delay: (delays[i % delays.length] ?? 0) / 1000,
      curve: curveFor(curves[i % curves.length]),
    };
  });
}

function flatStyle(css: unknown): AnyProps | undefined {
  if (!css || typeof css !== "object") return undefined;
  if (!Array.isArray(css)) return css as AnyProps;
  const out: AnyProps = {};
  for (const entry of (css as unknown[]).flat(Infinity)) {
    if (entry && typeof entry === "object") Object.assign(out, entry);
  }
  return out;
}

/**
 * The resolved React Native style, and the NitroUI style the view will get. NitroUI's own
 * components get the className style through the adapter's CSS_STYLE prop (with `style` being
 * NitroUI's, given directly); components taking a React Native `style`, such as the
 * `react-native` shim's, get it as `style`.
 */
function styles(props: AnyProps): {
  css: AnyProps | undefined;
  nitro: NitroStyle;
} {
  if (CSS_STYLE in props) {
    const split = splitStyle(props[CSS_STYLE] as never).style as
      | NitroStyle
      | undefined;
    const given =
      typeof props.style === "object" ? (props.style as NitroStyle) : undefined;
    return { css: flatStyle(props[CSS_STYLE]), nitro: { ...split, ...given } };
  }
  const split = splitStyle(props.style as never).style as
    | NitroStyle
    | undefined;
  return { css: flatStyle(props.style), nitro: { ...split } };
}

/** The NitroUI view behind a ref: NitroUI components give the view, host components give `nativeView`. */
function nativeView(value: unknown): ViewRef | null {
  if (!value || typeof value !== "object") return null;
  if ("nativeView" in value)
    return (value as { nativeView?: ViewRef | null }).nativeView ?? null;
  return typeof (value as ViewRef).animate === "function"
    ? (value as ViewRef)
    : null;
}

const applyStyle = (view: ViewRef, next: NitroStyle, previous: NitroStyle) =>
  viewPropsSetters.style?.(
    view,
    next as SharedStyleProps,
    previous as SharedStyleProps,
  );

/** Wraps an animated component so its transitioned style props animate on its NitroUI view. */
export function createTransitionComponent(
  component: ComponentType<AnyProps>,
): ComponentType<AnyProps> {
  function NitroTransition(props: AnyProps) {
    const { ref } = props;
    const view = useRef<ViewRef | null>(null);
    const committed = useRef<NitroStyle | undefined>(undefined);
    const setRef = useCallback(
      (value: unknown) => {
        view.current = nativeView(value);
        if (typeof ref === "function") (ref as (v: unknown) => void)(value);
        else if (ref && typeof ref === "object")
          (ref as { current: unknown }).current = value;
      },
      [ref],
    );

    const { css, nitro: style } = styles(props);
    if (css?.animationName !== undefined) {
      warnOnce(
        "animations",
        "CSS keyframe animations are not supported on NitroUI yet; styles use their final values.",
      );
    }

    useLayoutEffect(() => {
      const previous = committed.current;
      committed.current = style;
      const target = view.current;
      if (!previous || !target) return;
      // A style prop belongs to the last transition naming it, as in CSS: Tailwind's
      // transition-transform lists transform, translate, scale and rotate, which overlap
      const transitions = transitionsOf(css);
      const owner = new Map<string, Transition>();
      for (const t of transitions) for (const key of t.keys) owner.set(key, t);
      for (const t of transitions) {
        const changed = t.keys.filter(
          (key) =>
            owner.get(key) === t && !Object.is(previous[key], style[key]),
        );
        if (changed.length === 0 || t.seconds <= 0) continue;
        const from: NitroStyle = { ...style };
        for (const key of changed) from[key] = previous[key];
        // Back to where it was (the adapter has applied the new style), then animate to it
        applyStyle(target, from, style);
        target
          .animate(t.seconds, t.curve, () => applyStyle(target, style, from))
          .startAnimation(t.delay);
      }
    });

    return createElement(component, { ...props, ref: setRef });
  }
  NitroTransition.displayName = `NitroTransition(${component.displayName ?? component.name})`;
  return NitroTransition;
}

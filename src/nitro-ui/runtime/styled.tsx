/**
 * react-native-css's `styled()` and `useCssElement()` for NitroUI components.
 *
 * On React Native, className resolves to a React Native `style` that the component takes as it is.
 * NitroUI's components take `layout` (geometry) and `style` (drawing) instead, and text attributes
 * as props, so the resolved style is split (style.ts) and merged under the props given directly,
 * which win. A component's own `style` keeps NitroUI's meaning.
 *
 * The component's `kind` says which props the split fills besides `layout` and `style`: `text`
 * also sets color, fontSize, fontWeight, lineHeight, letterSpacing and textAlign; `image` also
 * sets resizeMode and the style's tintColor.
 *
 * `pressable` is what a component becomes once it has press handlers: react-native-css adds
 * `onPress`, `onPressIn` and `onPressOut` for `active:`, and on React Native a `View` with them
 * renders a `Pressable`. NitroUI's `View` has no press events, so the className-aware `View` names
 * @nitro-ui-native-components/pressable's `Pressable` here.
 *
 * NitroUI's views also have no `onLayout`, which react-native-css adds to containers for container
 * queries. `layoutView` is what a component becomes once it has `onLayout`: the className-aware
 * `View` names @nitro-ui-native-components/layout-view's `LayoutView`, whose native view reports
 * every frame NitroUI applies to it. With press handlers too (react-native-css gives every
 * container them, for `:active`), the pressable gets it as its `layoutView` prop and draws it.
 * Components without one get `onLayout` read from their frame instead (the pressable package's
 * fallback, layout.ts), unless they fire it themselves: the pressable, the layout view, and
 * components styled with `layoutEvents`.
 */
import {
  createElement,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  type ComponentType,
  type Ref,
} from "react";

import {
  useLayoutEvents,
  type LayoutChangeEvent,
} from "@nitro-ui-native-components/pressable";

import {
  mappingToConfig,
  useNativeCss,
  type Config,
} from "../../native/react/useNativeCss";
import type { StyledConfiguration } from "../../runtime.types";
import {
  CSS_STYLE,
  splitStyle,
  type SplitStyle,
  type TextAttributes,
} from "./style";

export type NitroComponentKind = "view" | "text" | "image";

export interface NitroStyledOptions {
  /** Which NitroUI props the resolved style fills. Defaults to `view`. */
  kind?: NitroComponentKind | undefined;
  /** The component to render instead when the props include press handlers. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a component of any props
  pressable?: ComponentType<any> | undefined;
  /**
   * The component to render instead when the props include `onLayout`. It fires `onLayout` itself.
   * With press handlers too, the pressable gets it as its `layoutView` prop.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a component of any props
  layoutView?: ComponentType<any> | undefined;
  /**
   * The component calls `onLayout` itself, as @nitro-ui-native-components/pressable's do, so it gets
   * `onLayout` as a prop. Otherwise the adapter calls `onLayout` from the view's frame.
   */
  layoutEvents?: boolean | undefined;
}

const PRESS_HANDLERS = ["onPress", "onPressIn", "onPressOut", "onLongPress"];

const TEXT_ATTRIBUTES = [
  "color",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "textAlign",
] as const satisfies readonly (keyof TextAttributes)[];

/** object-fit's keywords as NitroUI's resize modes. */
const OBJECT_FIT: Partial<Record<string, string>> = {
  "cover": "cover",
  "contain": "contain",
  "fill": "stretch",
  "none": "center",
  "scale-down": "contain",
};

type AnyProps = Record<string, unknown> & { ref?: Ref<unknown> };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a component of any props
type AnyComponent = ComponentType<any>;
type AnyMapping = StyledConfiguration<AnyComponent>;
interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface NativeView {
  setHidden?: (hidden: boolean) => void;
  getFrame?: () => Frame;
}

function merge(derived: object | undefined, given: unknown): unknown {
  if (!derived) return given;
  // A pressable's `layout` and `style` can be functions of its state
  if (typeof given === "function") {
    return (state: unknown) =>
      merge(derived, (given as (state: unknown) => unknown)(state));
  }
  if (!given || typeof given !== "object") return derived;
  return { ...derived, ...given };
}

function assignRef(ref: Ref<unknown> | undefined, value: unknown) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: unknown }).current = value;
}

/** The props for `base`, with the split style under the ones given directly. */
function nitroProps(
  split: SplitStyle,
  props: AnyProps,
  kind: NitroComponentKind,
): AnyProps {
  const next: AnyProps = {
    ...props,
    layout: merge(split.layout, props.layout),
    style: merge(split.style, props.style),
  };
  if (split.hidden) next.hidden = true;
  if (
    split.pointerEvents === "none" &&
    next.isUserInteractionEnabled === undefined
  ) {
    next.isUserInteractionEnabled = false;
  }
  if (kind === "text" && split.text) {
    for (const key of TEXT_ATTRIBUTES) {
      if (next[key] === undefined && split.text[key] !== undefined) {
        next[key] = split.text[key];
      }
    }
  }
  if (kind === "image") {
    // object-fit arrives as `contentFit` (the compiler's mapping for Expo Image)
    const { contentFit } = next;
    delete next.contentFit;
    if (next.resizeMode === undefined && typeof contentFit === "string") {
      next.resizeMode = OBJECT_FIT[contentFit];
    }
    if (next.resizeMode === undefined && split.resizeMode !== undefined) {
      // NitroUI has no `repeat`
      next.resizeMode =
        split.resizeMode === "repeat" ? "cover" : split.resizeMode;
    }
    if (split.tintColor !== undefined) {
      next.style = merge({ tintColor: split.tintColor }, next.style);
    }
  }
  return next;
}

function createAdapter(
  base: AnyComponent,
  kind: NitroComponentKind,
  pressable: AnyComponent | undefined,
  layoutView: AnyComponent | undefined,
  layoutEvents: boolean,
) {
  function NitroCss(props: AnyProps) {
    const { [CSS_STYLE]: css, ref, onLayout, ...rest } = props;
    const target =
      pressable && PRESS_HANDLERS.some((name) => rest[name] != null)
        ? pressable
        : layoutView && typeof onLayout === "function"
          ? layoutView
          : base;
    // The pressable and the layout view fire onLayout themselves; NitroUI's own views don't
    const firesLayout = layoutEvents || target !== base;
    if (firesLayout && onLayout !== undefined) rest.onLayout = onLayout;
    if (target === pressable && layoutView && typeof onLayout === "function") {
      rest.layoutView = layoutView;
    }
    const synthesizeLayout = !firesLayout && typeof onLayout === "function";
    const split = useMemo(
      () => splitStyle(css as Parameters<typeof splitStyle>[0]),
      [css],
    );

    // NitroUI's views have no `hidden` prop, so `display: none` hides the native view. Components
    // that take `hidden` themselves get it as a prop too.
    const node = useRef<NativeView | null>(null);
    const shown = useRef(true);
    const setRef = useCallback(
      (value: unknown) => {
        node.current = value as NativeView | null;
        assignRef(ref, value);
      },
      [ref],
    );
    useLayoutEffect(() => {
      if (shown.current === !split.hidden) return;
      shown.current = !split.hidden;
      node.current?.setHidden?.(split.hidden);
    }, [split.hidden]);

    // onLayout from the view's frame (@nitro-ui-native-components/pressable's layout.ts), when
    // the target doesn't call it itself
    useLayoutEvents(
      node,
      synthesizeLayout
        ? (onLayout as (event: LayoutChangeEvent) => void)
        : undefined,
      () => node.current,
      false,
    );

    return createElement(target, {
      ...nitroProps(split, rest, kind),
      ref: setRef,
    });
  }
  NitroCss.displayName = `NitroCss(${typeof base === "string" ? base : (base.displayName ?? base.name)})`;
  return NitroCss;
}

// One adapter per component, kind, pressable, layout view and layoutEvents, so a component keeps its identity across renders
// NitroUI's host components (View, Text, Image, ScrollViewContent) are plain strings, as
// react-reconciler takes them, so they can't be WeakMap keys.
const adapters = new WeakMap<object, Map<string, AnyComponent>>();
const hostAdapters = new Map<string, Map<string, AnyComponent>>();
const componentIds = new WeakMap<AnyComponent, number>();
let nextComponentId = 1;

function componentId(component: AnyComponent | undefined): number {
  if (!component) return 0;
  let id = componentIds.get(component);
  if (id === undefined) {
    id = nextComponentId++;
    componentIds.set(component, id);
  }
  return id;
}

function adapterFor(base: AnyComponent, options: NitroStyledOptions = {}) {
  const kind = options.kind ?? "view";
  const pressable = options.pressable;
  const layoutView = options.layoutView;
  const layoutEvents = options.layoutEvents === true;
  const host = typeof base === "string";
  let byOptions = host ? hostAdapters.get(base) : adapters.get(base);
  if (!byOptions) {
    byOptions = new Map();
    if (host) hostAdapters.set(base, byOptions);
    else adapters.set(base, byOptions);
  }
  const key = `${kind}:${componentId(pressable)}:${componentId(layoutView)}:${layoutEvents ? 1 : 0}`;
  let adapter = byOptions.get(key);
  if (!adapter) {
    adapter = createAdapter(base, kind, pressable, layoutView, layoutEvents);
    byOptions.set(key, adapter);
  }
  return adapter;
}

/** react-native-css's configs, with the `style` target routed to the adapter. */
function nitroConfigs(mapping: AnyMapping): Config[] {
  return mappingToConfig(mapping).map((config) =>
    config.target === "style" ||
    (Array.isArray(config.target) &&
      config.target.length === 1 &&
      config.target[0] === "style")
      ? { ...config, target: CSS_STYLE }
      : config,
  );
}

const defaultMapping: AnyMapping = { className: "style" };

/** `useCssElement` for a NitroUI component: className becomes its `layout`, `style` and text props. */
export function useCssElement(
  component: AnyComponent,
  props: Record<string, unknown> | null | undefined,
  mapping: AnyMapping = defaultMapping,
  options?: NitroStyledOptions,
) {
  const configs = useMemo(() => nitroConfigs(mapping), [mapping]);
  return useNativeCss(adapterFor(component, options), props, configs);
}

/**
 * Wraps a NitroUI component so it takes className, as react-native-css's `styled()` does for React
 * Native components.
 */
export function styled<P extends object>(
  component: ComponentType<P>,
  mapping: AnyMapping = defaultMapping,
  options?: NitroStyledOptions,
): ComponentType<P & { className?: string | undefined }> {
  const adapter = adapterFor(component, options);
  const configs = nitroConfigs(mapping);
  function Styled(props: P & { className?: string | undefined }) {
    return useNativeCss(adapter, props as Record<string, unknown>, configs);
  }
  Styled.displayName = `CssInterop.${typeof component === "string" ? component : (component.displayName ?? component.name)}`;
  return Styled;
}

/**
 * react-native-css's runtime for NitroUI components: `styled()` and `useCssElement()` turn
 * className into NitroUI's `layout`, `style` and text props. The rest of the runtime (variables,
 * color scheme, StyleCollection) is react-native-css's own, from `nitro-ui-css`.
 */
export { useNitroUICSSRoot } from "./root";
export {
  styled,
  useCssElement,
  type NitroComponentKind,
  type NitroStyledOptions,
} from "./styled";
export {
  flattenStyle,
  splitStyle,
  transformText,
  type NitroLayoutProps,
  type SplitStyle,
  type TextAttributes,
  type TextTransform,
} from "./style";

import type { ComponentType } from "react";

import { LayoutView } from "@nitro-ui-native-components/layout-view";
import {
  Pressable as NitroPressable,
  type PressableProps,
} from "@nitro-ui-native-components/pressable";

import { styled } from "../runtime/styled";

/**
 * @nitro-ui-native-components/pressable's `Pressable`, drawing
 * @nitro-ui-native-components/layout-view's `LayoutView` when it has `onLayout`, as nitro-ui-css's
 * `View` does.
 */
function LayoutPressable(props: PressableProps) {
  // `as never`: a Pressable's style can hold a boxShadow or gradient background, which LayoutView
  // doesn't take (it draws neither), so the types differ there
  return <NitroPressable layoutView={LayoutView as never} {...props} />;
}

/**
 * React Native's `Pressable` on NitroUI (@nitro-ui-native-components/pressable), taking className.
 * `active:` follows its press-in and press-out, as on React Native.
 */
export const Pressable: ComponentType<
  PressableProps & { className?: string | undefined }
> = styled(LayoutPressable, undefined, { layoutEvents: true });

export default Pressable;

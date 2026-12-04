/**
 * @nitro-ui-native-components/layout-view with its `LayoutView` taking className. Resolving a
 * library's imports of the package here gives it a className-aware `LayoutView`, as
 * nitro-ui-css/nitro-ui/pressable does for the pressable package. Imports from nitro-ui-css itself,
 * and the package's own, must keep resolving to the package.
 */
export * from "@nitro-ui-native-components/layout-view";
export { LayoutView } from "./components/LayoutView";

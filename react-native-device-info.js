
import Constants from "expo-constants";

export const getBundleId = () =>
  Constants.expoConfig?.ios?.bundleIdentifier ?? "";

export const getVersion = () =>
  Constants.expoConfig?.version ?? "";

export default {
  getBundleId,
  getVersion,
};

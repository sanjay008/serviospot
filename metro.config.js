const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

const nested = path.resolve(__dirname, 'serviospot2');
const escaped = nested.replace(/[/\\]/g, '[/\\\\]');
config.resolver.blockList = [new RegExp(`^${escaped}[/\\\\].*$`)];

// sp-react-native-in-app-updates bundles its own react-native-device-info (v10) whose native
// module is not linked. Point its import to the Expo-based shim instead.
const deviceInfoShim = path.resolve(__dirname, 'react-native-device-info.js');
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName === 'react-native-device-info' &&
    context.originModulePath.includes(`${path.sep}sp-react-native-in-app-updates${path.sep}`)
  ) {
    return { type: 'sourceFile', filePath: deviceInfoShim };
  }
  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;

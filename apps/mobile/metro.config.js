const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const coreRoot = path.resolve(workspaceRoot, 'packages/core');
const publicDataRoot = path.resolve(workspaceRoot, 'public/data');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [coreRoot, publicDataRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
config.resolver.extraNodeModules = {
  '@soberonly/core': coreRoot,
};

module.exports = config;

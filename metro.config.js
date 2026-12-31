// The Windows app in desktop/ has packages of its own that the phone app must not pick up.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const escaped = require('path').join(__dirname, 'desktop').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const desktop = new RegExp(`^${escaped}[\\\\/].*`);
const was = config.resolver.blockList;
config.resolver.blockList = [...(Array.isArray(was) ? was : was ? [was] : []), desktop];
module.exports = config;

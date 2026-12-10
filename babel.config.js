const fs = require('fs');
const path = require('path');

// React Native CLI does not load .env files (Expo CLI does), so load
// EXPO_PUBLIC_* variables here for babel-preset-expo to inline.
for (const file of ['.env.local', '.env']) {
  const full = path.join(__dirname, file);
  if (!fs.existsSync(full)) {
    continue;
  }
  for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(EXPO_PUBLIC_\w+)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

module.exports = {
  presets: ['babel-preset-expo'],
};

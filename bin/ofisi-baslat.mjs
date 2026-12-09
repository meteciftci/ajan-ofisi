#!/usr/bin/env node
// `ofisi-baslat`: sunucuyu açar ve varsayılan tarayıcıyı ofise götürür.
process.argv.push('--open');
await import('../server.mjs');

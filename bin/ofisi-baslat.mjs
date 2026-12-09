#!/usr/bin/env node
// `ofisi-baslat`: sunucuyu açar ve varsayılan tarayıcıyı ofise götürür.
// `ofisi-baslat kontrol`: yalnız kurulu uygulamaları ve girişleri denetler.
if (process.argv[2] === 'kontrol') {
  const { yazdir } = await import('../kontrol.mjs');
  process.exit(yazdir() ? 0 : 1);
}
process.argv.push('--open');
await import('../server.mjs');

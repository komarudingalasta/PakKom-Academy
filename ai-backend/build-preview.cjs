// Serve only the diagnostic page and, on Preview, the exact Pages editor.
const { copyFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const output = join(__dirname, 'public');
mkdirSync(output, {recursive:true});
copyFileSync(join(__dirname, 'index.html'), join(output, 'index.html'));
if (process.env.VERCEL_ENV === 'preview') {
  copyFileSync(join(__dirname, '..', 'index.html'), join(output, 'studio.html'));
}

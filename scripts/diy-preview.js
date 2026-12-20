// Local preview of a guide: node scripts/diy-preview.js content/diy/<name>.json
const fs = require('node:fs');
const path = require('node:path');
const { renderGuide } = require('../netlify/lib/diy');
const file = process.argv[2];
const out = path.join('_site', `diy-${path.basename(file, '.json')}.html`);
fs.writeFileSync(out, renderGuide(JSON.parse(fs.readFileSync(file, 'utf8'))));
console.log(out);

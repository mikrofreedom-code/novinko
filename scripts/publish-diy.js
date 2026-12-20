// Publishes one DIY guide into the Sheet. Without --apply it only shows the row.
//   node --env-file=<path>/.env scripts/publish-diy.js content/diy/<name>.json [--apply]
const fs = require('node:fs');
const { validateGuide, guideText } = require('../netlify/lib/diy');
const { articleToRow } = require('../netlify/lib/article-row');
const { checkArticle } = require('../netlify/lib/article-check');
const sheets = require('../netlify/lib/sheets');

(async () => {
  const file = process.argv[2];
  const guide = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errors = validateGuide(guide);
  const body = errors.length ? '' : guideText(guide);
  const problem = errors.join('\n') || checkArticle({ headline: guide.title, perex: guide.intro, text: body });
  if (problem) throw new Error(problem);
  const row = articleToRow({ headline: guide.title, perex: guide.intro, body, category: 'zahrada',
    sources: [{ name: 'Novinko', url: '' }], image_url: guide.cardImage, image_credit: 'Ilustrácia: Novinko' }, 'zahrada');
  row[9] = JSON.stringify({ diy: guide });
  if (row[9].length > 50000) throw new Error('Návod presahuje limit bunky hárku (50 000 znakov).');
  console.log({ title: row[1], category: row[6], image: row[7], bodyChars: row[3].length, jsonChars: row[9].length });
  if (!process.argv.includes('--apply')) return console.log('Nasucho: nič sa nezapísalo.');
  const id = process.env.GOOGLE_SHEETS_ID, key = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  const token = await sheets.getAccessToken(key);
  const titles = await (await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent('articles!B:B')}`,
    { headers: { Authorization: `Bearer ${token}` } })).json();
  if (!titles.values) throw new Error('Hárok sa nedá prečítať.');
  if (titles.values.some(([title]) => title === row[1])) throw new Error('Článok s týmto titulkom už v hárku je.');
  await sheets.appendRow(id, row, key);
  console.log('Zverejnené, id', row[0], `https://novinko.sk/clanok/${require('../netlify/lib/clanok-render').slugify(row[1])}-${row[0]}`);
})().catch(error => { console.error(error.message); process.exit(1); });

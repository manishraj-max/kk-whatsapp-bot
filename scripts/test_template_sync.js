// Checks that the intro text inside the outreach workflow is exactly the text in
// knowledge/opening_message.md, and that a preview only ever changes the name.
// Run: node scripts/test_template_sync.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const md = fs.readFileSync(path.join(root, 'knowledge/opening_message.md'), 'utf8').replace(/\r\n/g, '\n');
const body = md.split('\n---\n')[1].trim();

const sdk = fs.readFileSync(path.join(root, 'workflows/outreach-m1.sdk.ts'), 'utf8').replace(/\r\n/g, '\n');
const at = sdk.indexOf("name: 'Make previews'");
if (at < 0) throw new Error('Make previews node not found in workflows/outreach-m1.sdk.ts');
const m = sdk.slice(at).match(/jsCode: (`(?:\\[\s\S]|[^`\\])*`)/);
const code = eval(m[1]);

let failed = 0;
const check = (label, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + label); if (!ok) failed++; };

const tpl = code.match(/const TEMPLATE = (".*");/)[1];
check('workflow template = knowledge/opening_message.md', JSON.parse(tpl) === body);
check('template has exactly one {{1}}', body.split('{{1}}').length === 2);

const run = j => new Function('$json', code)(j).json;
const cases = [
  ['Rajesh Kumar', 'Rajesh'],
  ['RAJESH KUMAR', 'Rajesh'],
  ['Mr. Anil Sharma', 'Anil'],
];
for (const [name, first] of cases) {
  const r = run({ name });
  check(`"${name}" -> only the name changes ("${first}")`, r.preview_status === 'ready' && r.message_preview === body.replace('{{1}}', first));
}
check('initials only -> needs_review, no message', (r => r.preview_status === 'needs_review' && r.message_preview === '')(run({ name: 'R.K. Sharma' })));
check('override is used as typed', run({ name: 'R.K. Sharma', first_name_override: 'Ravi' }).message_preview === body.replace('{{1}}', 'Ravi'));

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');

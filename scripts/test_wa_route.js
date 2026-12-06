// Local test for the WhatsApp inbound logic: workflows/wa-normalize.js + workflows/wa-route.js,
// with the kk_faqs rows from knowledge/faqs.csv. Nothing is sent.
// Run: node scripts/test_wa_route.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const normCode = fs.readFileSync(path.join(root, 'workflows', 'wa-normalize.js'), 'utf8');
const routeCode = fs.readFileSync(path.join(root, 'workflows', 'wa-route.js'), 'utf8');

const lines = fs.readFileSync(path.join(root, 'knowledge', 'faqs.csv'), 'utf8').trim().split(/\r?\n/);
const parse = l => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replace(/""/g, '"'));
const head = parse(lines[0]);
const faqs = lines.slice(1).map(l => Object.fromEntries(parse(l).map((v, i) => [head[i], v])))
  .map(r => ({ faq_id: r.id, priority: Number(r.priority), button_label: r.button_label, keywords: r.keywords, answer: r.answer, status: r.status }));

const wrap = arr => ({ first: () => arr[0], all: () => arr });
// WhatsApp webhook bodies, as Meta sends them
const hook = message => ({ body: { object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ field: 'messages', value: {
  messaging_product: 'whatsapp', metadata: { display_phone_number: '15550000000', phone_number_id: 'PNID' },
  contacts: [{ profile: { name: 'Asha Verma' }, wa_id: '919000000001' }],
  messages: [{ from: '919000000001', id: 'wamid.' + Math.random().toString(36).slice(2), timestamp: '1796562600', ...message }] } }] }] } });
const text = t => hook({ type: 'text', text: { body: t } });
const tap = (id, title = id) => hook({ type: 'interactive', interactive: { type: 'list_reply', list_reply: { id, title } } });

const run = (webhook, { optedOut = false, prospect = null, seen = [] } = {}) => {
  const n = new Function('$input', normCode)(wrap([{ json: webhook }]));
  if (!n.length) return null;
  const nodes = {
    Normalize: n,
    'Load answers': faqs.map(r => ({ json: r })),
    'Get contact': optedOut ? [{ json: { contact_id: '+919000000001', opted_out: true } }] : [{ json: {} }],
    'Get prospect': prospect ? [{ json: prospect }] : [{ json: {} }],
    'Check duplicate': seen.length ? seen.map(id => ({ json: { in_message_id: id } })) : [{ json: {} }],
  };
  const r = new Function('$', routeCode)(n => wrap(nodes[n]));
  return r.length ? r[0].json : 'DUPLICATE';
};

const prospect = { phone: '+919000000001', name: 'RAJESH KUMAR', first_name: 'Rajesh', consent_status: 'yes', opted_out: false };
const dupHook = text('hello');
const dupId = dupHook.body.entry[0].changes[0].value.messages[0].id;
const status = { body: { entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.x', status: 'delivered' }] } }] }] } };

const cases = [
  ['hi → opening with profile first name', () => run(text('Hi')), r => r.matched === 'OPENING' && r.text.startsWith('Hi Asha,') && r.reply_type === 'list'],
  ['hi from prospect → prospect first name', () => run(text('hello'), { prospect }), r => r.text.startsWith('Hi Rajesh,') && r.is_prospect],
  ['opening fits a list body (≤1024)', () => run(text('namaste')), r => [...r.text].length <= 1024 && r.wa_payload.type === 'interactive'],
  ['menu = the 6 options as one list', () => run(text('Hi')), r => r.wa_payload.interactive.action.sections[0].rows.map(x => x.id).join() === 'F03,F05,F01,F09,HANDOFF,F10'],
  ['list titles ≤ 24 chars', () => run(text('Hi')), r => r.wa_payload.interactive.action.sections[0].rows.every(x => [...x.title].length <= 24)],
  ['kitna fees → F05', () => run(text('kitna fees hai?')), r => r.matched === 'F05'],
  ['should I buy Tata → refusal F08', () => run(text('Should I buy Tata Motors?')), r => r.matched === 'F08'],
  ['guaranteed → F06', () => run(text('is profit gauranteed')), r => r.matched === 'F06'],
  ['sebi → F01', () => run(text('are you sebi registered or scam')), r => r.matched === 'F01'],
  ['book a call → slots list', () => run(text('I want to book a call')), r => r.matched === 'F09' && r.wa_payload.interactive.action.rows === undefined && r.wa_payload.interactive.action.sections[0].rows.length === 5 && r.wa_payload.interactive.action.button === 'Pick a time'],
  ['tap slot → booking + alert to Manish', () => { const s = run(text('book')).wa_payload.interactive.action.sections[0].rows[0]; return run(tap(s.id, s.title)); }, r => r.isBooking && r.alertTo === 'Manish' && r.text.includes('Request noted')],
  ['bad slot → pick again', () => run(tap('SLOT|2020-01-01-9')), r => !r.isBooking && r.keyboard === 'slots'],
  ['tap How it works → F03', () => run(tap('F03', 'How it works')), r => r.matched === 'F03'],
  ['template quick reply payload works', () => run(hook({ type: 'button', button: { payload: 'F05', text: 'Plans & fees' } })), r => r.matched === 'F05'],
  ['unknown question → hand-off alert to Manish', () => run(text('do you have an office in Pune?')), r => r.matched === 'HANDOFF' && r.alertTo === 'Manish'],
  ['partnership → PARTNER, alert to Kaushal', () => run(text('I am a sub broker, can we do a partnership?')), r => r.matched === 'PARTNER' && r.alertTo === 'Kaushal' && r.alertText.includes('Kaushal')],
  ['commission → PARTNER', () => run(text('what commission do you give for referral')), r => r.matched === 'PARTNER'],
  ['"stop loss" is not an opt-out', () => run(text('my stop loss keeps hitting')), r => r.setOptOut === null],
  ['STOP → opt out, plain text, no menu', () => run(text('STOP')), r => r.setOptOut === true && r.reply_type === 'text'],
  ['opted out → silent', () => run(text('hello'), { optedOut: true }), r => r.send === false && r.matched === 'SILENT' && r.wa_payload === null],
  ['opted-out prospect → silent', () => run(text('fees?'), { prospect: { ...prospect, opted_out: true } }), r => r.send === false],
  ['START → back in + opening', () => run(text('start'), { optedOut: true }), r => r.setOptOut === false && r.matched === 'OPENING'],
  ['photo → text-only reply', () => run(hook({ type: 'image', image: { id: 'm1' } })), r => r.matched === 'NON_TEXT'],
  ['same message twice → handled once', () => run(dupHook, { seen: [dupId] }), r => r === 'DUPLICATE'],
  ['delivery status → ignored', () => run(status), r => r === null],
  ['payload goes to the sender wa_id', () => run(text('fees')), r => r.wa_payload.to === '919000000001' && r.contact_id === '+919000000001'],
  ['DRAFT tag in WhatsApp style', () => run(text('fees')), r => r.text.includes('_[DRAFT answer, not yet approved]_') && !r.text.includes('<i>')],
];

let fail = 0;
for (const [name, fn, ok] of cases) {
  let pass = false, err = '';
  try { pass = ok(fn()); } catch (e) { err = e.message; }
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (err ? '  (' + err + ')' : ''));
  if (!pass) fail++;
}
console.log(fail ? `${fail} of ${cases.length} failed` : `all ${cases.length} passed`);
process.exit(fail ? 1 : 0);

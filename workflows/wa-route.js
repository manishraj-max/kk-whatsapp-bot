// Phase 7 · n8n Code node "Route" (run once for all items). WhatsApp version of workflows/t3-route.js.
// Reads: Normalize (the message), Get contact (kk_wa_contacts), Get prospect (kk_prospects),
//        Check duplicate (kk_chat_log), Load answers (kk_faqs).
// Decides one reply and builds it exactly as the WhatsApp Cloud API needs it (wa_payload).
// NOTHING IS SENT here; Phase 8 sends wa_payload. Never writes advice: answers come from kk_faqs.
// Returns nothing for a message we already handled (WhatsApp can deliver the same message twice).

const OPENING = "Hi {{1}},\n\nDoes your trading look like this?\n❌ Panic stop-loss hit, then the stock rallies without you\n❌ Random entry and exit points\n❌ Trades driven by fear or greed\n❌ Scalping intraday against machines faster than you\n❌ Acting on \"tips\" you can't verify\n\nIf your portfolio keeps slipping, the problem is usually the method, not the market.\n\n*KK Stock Trading Research* helps you trade on research, not noise: a clear reason behind every idea, with planned entry, exit and risk levels.\n\n📈 *Transforming your speculation into research-based trading.*\n\nWould you like to see how it works?\n\nKaushal Kumar · SEBI Registered Research Analyst · INH000031587\n_Investments in the securities market are subject to market risks. Read all related documents carefully before investing. Registration granted by SEBI and certification from NISM in no way guarantee performance of the intermediary or provide any assurance of returns to investors._\n\nReply STOP to opt out";
const DRAFT_TAG = '\n\n_[DRAFT answer, not yet approved]_';
const DEMO_TAG = '\n\n_[DEMO times: Kaushal ji will set the real ones]_';
const GREETINGS = ['hi', 'hii', 'hello', 'hey', 'namaste', 'namaskar', 'good morning', 'good evening'];
const MENU_IDS = ['F03', 'F05', 'F01', 'F09', 'HANDOFF', 'F10'];   // the 6 Telegram buttons, as one list
const MAX_BODY = 1024;      // WhatsApp interactive body limit
const MAX_TEXT = 4096;      // WhatsApp text message limit
const ALERT_TO = { handoff: 'Manish', booking: 'Manish', partner: 'Kaushal' };

// Demo call slots: next 2 days that aren't Sunday, at 11:00 and 16:00 India time (same as Telegram).
const SLOT_HOURS = [11, 16];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOW_MS = (typeof $now !== 'undefined' && $now.toMillis) ? $now.toMillis() : Date.now();
const nextSlots = () => {
  const ist = new Date(NOW_MS + 330 * 60000);
  let day = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  const slots = [];
  while (slots.length < 4) {
    day += 86400000;
    const d = new Date(day);
    if (d.getUTCDay() === 0) continue;
    for (const h of SLOT_HOURS) {
      slots.push({ key: d.toISOString().slice(0, 10) + '-' + h,
        label: DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' · ' + (h === 11 ? '11:00 am' : '4:00 pm') });
    }
  }
  return slots.slice(0, 4);
};
const slotLabel = key => {
  const m = /^(\d{4})-(\d{2})-(\d{2})-(\d{1,2})$/.exec(key || '');
  if (!m || !SLOT_HOURS.includes(Number(m[4]))) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' · ' + (m[4] === '11' ? '11:00 am' : '4:00 pm');
};

const norm = s => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9%'\s-]/g, ' ').replace(/\s+/g, ' ').trim();
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cut = (s, n) => { const a = [...String(s)]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };

const m = $('Normalize').first().json;
if ($('Check duplicate').all().some(i => i.json.in_message_id && i.json.in_message_id === m.in_message_id)) return [];

const faqs = $('Load answers').all().map(i => i.json).filter(r => r.faq_id)
  .sort((a, b) => Number(a.priority) - Number(b.priority));
const byId = Object.fromEntries(faqs.map(r => [r.faq_id, r]));
const contact = $('Get contact').all().map(i => i.json).find(r => r.contact_id) || {};
const prospect = $('Get prospect').all().map(i => i.json).find(r => r.phone) || null;
const optedOut = contact.opted_out === true || (prospect && prospect.opted_out === true);

const firstName = (prospect && (prospect.first_name_override || prospect.first_name))
  || (String(m.profile_name).trim().split(/\s+/)[0] || 'there');
const name = (prospect && prospect.name) || m.profile_name || 'Someone';

const answerText = id => {
  const r = byId[id];
  if (!r) return 'Sorry, that is not set up yet. Someone from our team will reply.';
  let a = String(r.answer);
  if (id === 'F09') a = a.replace('[slots]', 'the times below');
  return a + (r.status === 'APPROVED' ? '' : DRAFT_TAG) + (id === 'F09' ? DEMO_TAG : '');
};
const matches = (r, text) => {
  const kws = String(r.keywords || '').split('|').map(k => norm(k)).filter(Boolean);
  return kws.some(k => {
    if (r.faq_id === 'F10' && !k.includes(' ')) return text === k;   // STOP words only as the whole message
    return new RegExp('(^|[^a-z0-9])' + reEsc(k) + '($|[^a-z0-9])').test(text);
  });
};
const menuRows = () => MENU_IDS.filter(id => byId[id]).map(id => ({ id, title: cut(byId[id].button_label || id, 24) }));

const slots = nextSlots();
const out = {
  channel: 'whatsapp', contact_id: m.contact_id, wa_id: m.wa_id, in_message_id: m.in_message_id,
  name, first_name: firstName, is_prospect: !!prospect,
  said: '', matched: null, text: '', keyboard: 'menu', send: true,
  setOptOut: null, alert: false, alertKind: '', alertTo: '', alertText: '',
  isBooking: false, slotKey: '', slotLabel: '',
  consent_status: prospect ? prospect.consent_status : '',
};
const pick = id => {
  out.matched = id;
  out.text = answerText(id);
  if (id === 'F10') { out.setOptOut = true; out.keyboard = 'none'; }
  if (id === 'F09') out.keyboard = 'slots';
  if (id === 'HANDOFF') { out.alert = true; out.alertKind = 'handoff'; }
  if (id === 'PARTNER') { out.alert = true; out.alertKind = 'partner'; }
};

if (m.kind === 'button') {
  out.said = '(tapped ' + (m.button_title || m.button_id) + ')';
  if (optedOut) { out.send = false; out.matched = 'SILENT'; }
  else if (String(m.button_id).startsWith('SLOT|')) {
    const key = m.button_id.slice(5);
    const label = slotLabel(key);
    out.matched = 'SLOT';
    if (label) {
      out.isBooking = true; out.slotKey = key; out.slotLabel = label;
      out.text = '✅ Request noted: *' + label + '*.\nSomeone from our team will confirm the call on this chat.' + DEMO_TAG;
      out.alert = true; out.alertKind = 'booking';
      out.said = '(picked slot ' + label + ')';
    } else {
      out.text = 'Sorry, that time is no longer available. Please pick another one.';
      out.keyboard = 'slots';
    }
  } else if (byId[m.button_id]) {
    pick(m.button_id);
  } else {
    pick('HANDOFF');
  }
} else {
  out.said = m.kind === 'text' ? m.text : '(non-text message: ' + m.msg_type + ')';
  const text = norm(m.text);
  const isStart = text === 'start' || text === '/start';
  if (isStart) {
    if (optedOut) out.setOptOut = false;
    out.matched = 'OPENING';
    out.text = OPENING.replace('{{1}}', firstName);
  } else if (optedOut) {
    out.send = false; out.matched = 'SILENT';
  } else if (m.kind !== 'text') {
    out.matched = 'NON_TEXT';
    out.text = 'I can only read text for now. Please type your question or pick an option.';
  } else if (GREETINGS.includes(text)) {
    out.matched = 'OPENING';
    out.text = OPENING.replace('{{1}}', firstName);
  } else {
    const hit = faqs.find(r => r.faq_id !== 'HANDOFF' && matches(r, text));
    pick(hit ? hit.faq_id : 'HANDOFF');
  }
}

// Build the WhatsApp Cloud API message (sent in Phase 8; stored now).
const to = m.wa_id;
let payload = null, replyType = 'none';
if (out.send) {
  let rows = null, button = '';
  if (out.keyboard === 'menu') { rows = menuRows(); button = 'Options'; }
  if (out.keyboard === 'slots') {
    rows = slots.map(s => ({ id: 'SLOT|' + s.key, title: cut(s.label, 24) }));
    if (byId.HANDOFF) rows.push({ id: 'HANDOFF', title: cut(byId.HANDOFF.button_label || 'Talk to a person', 24) });
    button = 'Pick a time';
  }
  if (rows && rows.length && [...out.text].length <= MAX_BODY) {
    replyType = 'list';
    payload = { messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'interactive',
      interactive: { type: 'list', body: { text: out.text }, action: { button, sections: [{ title: 'Choose one', rows }] } } };
  } else {
    replyType = 'text';
    payload = { messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text',
      text: { preview_url: false, body: cut(out.text, MAX_TEXT) } };
  }
}
out.reply_type = replyType;
out.wa_payload = payload;
out.said = cut(out.said, 500);
if (out.alert) {
  out.alertTo = ALERT_TO[out.alertKind] || 'Manish';
  const from = 'From: ' + name + ' (' + m.contact_id + ')' + (prospect ? ', broker prospect' : '');
  out.alertText = out.alertKind === 'booking' ? '📅 KK WhatsApp: call request\n' + from + '\nSlot: ' + out.slotLabel
    : out.alertKind === 'partner' ? '🤝 KK WhatsApp: partnership / business question for Kaushal\n' + from + '\nMessage: ' + out.said
    : '🔔 KK WhatsApp: a person needs to reply\n' + from + '\nMessage: ' + out.said;
}
return [{ json: out }];

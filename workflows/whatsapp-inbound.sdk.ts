// KK - WhatsApp Inbound (Test) · local n8n
// Phase 7: answers incoming WhatsApp messages with the same logic as the Telegram bot (kk_faqs, STOP,
// booking, hand-off), plus a partnership route to Kaushal. NOTHING IS SENT: each reply is built as the
// WhatsApp Cloud API needs it and stored in kk_chat_log; Phase 8 connects WhatsApp and sends it.
// Code: workflows/wa-normalize.js, workflows/wa-route.js (tests: scripts/test_wa_route.js).
import { workflow, node, trigger } from '@n8n/workflow-sdk';

const hook = trigger({
  type: 'n8n-nodes-base.webhook',
  version: 2.1,
  config: {
    name: 'WhatsApp webhook',
    parameters: { httpMethod: 'POST', path: 'kk-wa', responseMode: 'onReceived', options: {} }
  }
});

const normalize = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: { name: 'Normalize', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// Phase 7 · n8n Code node "Normalize" (run once for all items).
// Turns a WhatsApp Cloud API webhook into the channel-neutral message shape used by Route.
// Returns nothing (run stops) for events that are not a customer message, e.g. delivery statuses
// of our own messages; those are handled in Phase 8.
const body = $input.first().json.body ?? $input.first().json;
const value = body?.entry?.[0]?.changes?.[0]?.value ?? {};
const msg = (value.messages || [])[0];
if (!msg) return [];

const contacts = value.contacts || [];
const contact = contacts.find(c => c.wa_id === msg.from) || contacts[0] || {};
const wa = String(msg.from || '').replace(/\\D/g, '');

let kind = 'non_text', text = '', buttonId = '', buttonTitle = '';
if (msg.type === 'text') {
  kind = 'text'; text = String(msg.text?.body ?? '');
} else if (msg.type === 'interactive') {
  const r = msg.interactive?.list_reply || msg.interactive?.button_reply;
  if (r) { kind = 'button'; buttonId = String(r.id ?? ''); buttonTitle = String(r.title ?? ''); }
} else if (msg.type === 'button') {          // quick-reply button on a template message
  kind = 'button'; buttonId = String(msg.button?.payload ?? ''); buttonTitle = String(msg.button?.text ?? '');
}

const ts = Number(msg.timestamp || 0);
return [{ json: {
  channel: 'whatsapp',
  wa_id: wa,
  contact_id: wa ? '+' + wa : '',
  profile_name: String(contact.profile?.name ?? ''),
  kind,
  text,
  button_id: buttonId,
  button_title: buttonTitle,
  msg_type: String(msg.type ?? ''),
  in_message_id: String(msg.id ?? ''),
  at: new Date(ts ? ts * 1000 : Date.now()).toISOString(),
  phone_number_id: String(value.metadata?.phone_number_id ?? ''),
} }];` } }
});

const getContact = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Get contact',
    executeOnce: true,
    alwaysOutputData: true,   // no row yet is a normal case; Route ignores the empty item
    parameters: { resource: 'row', operation: 'get', dataTableId: { __rl: true, mode: 'id', value: 'q4UMeHowkY6VtBHe', cachedResultName: 'kk_wa_contacts' }, returnAll: true, filters: { conditions: [{ keyName: 'contact_id', condition: 'eq', keyValue: '={{ $('Normalize').first().json.contact_id }}' }] } }
  }
});

const getProspect = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Get prospect',
    executeOnce: true,
    alwaysOutputData: true,   // no row yet is a normal case; Route ignores the empty item
    parameters: { resource: 'row', operation: 'get', dataTableId: { __rl: true, mode: 'id', value: 'M7sQP8Lyz1rNi7vk', cachedResultName: 'kk_prospects' }, returnAll: true, filters: { conditions: [{ keyName: 'phone', condition: 'eq', keyValue: '={{ $('Normalize').first().json.contact_id }}' }] } }
  }
});

const checkDuplicate = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Check duplicate',
    executeOnce: true,
    alwaysOutputData: true,   // no row yet is a normal case; Route ignores the empty item
    parameters: { resource: 'row', operation: 'get', dataTableId: { __rl: true, mode: 'id', value: 'QQNttB3U9ldepbBP', cachedResultName: 'kk_chat_log' }, returnAll: true, filters: { conditions: [{ keyName: 'in_message_id', condition: 'eq', keyValue: '={{ $('Normalize').first().json.in_message_id }}' }] } }
  }
});

const loadAnswers = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Load answers',
    executeOnce: true,
    alwaysOutputData: true,   // no row yet is a normal case; Route ignores the empty item
    parameters: { resource: 'row', operation: 'get', dataTableId: { __rl: true, mode: 'id', value: 'kqNkwhAT2EY89H1J', cachedResultName: 'kk_faqs' }, returnAll: true }
  }
});

const route = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: { name: 'Route', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// Phase 7 · n8n Code node "Route" (run once for all items). WhatsApp version of workflows/t3-route.js.
// Reads: Normalize (the message), Get contact (kk_wa_contacts), Get prospect (kk_prospects),
//        Check duplicate (kk_chat_log), Load answers (kk_faqs).
// Decides one reply and builds it exactly as the WhatsApp Cloud API needs it (wa_payload).
// NOTHING IS SENT here; Phase 8 sends wa_payload. Never writes advice: answers come from kk_faqs.
// Returns nothing for a message we already handled (WhatsApp can deliver the same message twice).

const OPENING = "Hi {{1}},\\n\\nDoes your trading look like this?\\n❌ Panic stop-loss hit, then the stock rallies without you\\n❌ Random entry and exit points\\n❌ Trades driven by fear or greed\\n❌ Scalping intraday against machines faster than you\\n❌ Acting on \\"tips\\" you can't verify\\n\\nIf your portfolio keeps slipping, the problem is usually the method, not the market.\\n\\n*KK Stock Trading Research* helps you trade on research, not noise: a clear reason behind every idea, with planned entry, exit and risk levels.\\n\\n📈 *Transforming your speculation into research-based trading.*\\n\\nWould you like to see how it works?\\n\\nKaushal Kumar · SEBI Registered Research Analyst · INH000031587\\n_Investments in the securities market are subject to market risks. Read all related documents carefully before investing. Registration granted by SEBI and certification from NISM in no way guarantee performance of the intermediary or provide any assurance of returns to investors._\\n\\nReply STOP to opt out";
const DRAFT_TAG = '\\n\\n_[DRAFT answer, not yet approved]_';
const DEMO_TAG = '\\n\\n_[DEMO times: Kaushal ji will set the real ones]_';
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
  const m = /^(\\d{4})-(\\d{2})-(\\d{2})-(\\d{1,2})$/.exec(key || '');
  if (!m || !SLOT_HOURS.includes(Number(m[4]))) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' · ' + (m[4] === '11' ? '11:00 am' : '4:00 pm');
};

const norm = s => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9%'\\s-]/g, ' ').replace(/\\s+/g, ' ').trim();
const reEsc = s => s.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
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
  || (String(m.profile_name).trim().split(/\\s+/)[0] || 'there');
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
      out.text = '✅ Request noted: *' + label + '*.\\nSomeone from our team will confirm the call on this chat.' + DEMO_TAG;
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
  out.alertText = out.alertKind === 'booking' ? '📅 KK WhatsApp: call request\\n' + from + '\\nSlot: ' + out.slotLabel
    : out.alertKind === 'partner' ? '🤝 KK WhatsApp: partnership / business question for Kaushal\\n' + from + '\\nMessage: ' + out.said
    : '🔔 KK WhatsApp: a person needs to reply\\n' + from + '\\nMessage: ' + out.said;
}
return [{ json: out }];` } }
});

const contactRow = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: { name: 'Contact row', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// The contact's row in kk_wa_contacts: opt-out state and when they last wrote (for WhatsApp's 24-hour window).
const r = $('Route').first().json;
const prev = $('Get contact').all().map(i => i.json).find(c => c.contact_id) || {};
const now = new Date().toISOString();
const opted = r.setOptOut !== null ? r.setOptOut : prev.opted_out === true;
return [{ json: {
  contact_id: r.contact_id,
  name: r.name,
  is_prospect: r.is_prospect,
  opted_out: opted,
  opted_out_at: r.setOptOut === true ? now : r.setOptOut === false ? '' : String(prev.opted_out_at ?? ''),
  last_inbound_at: $('Normalize').first().json.at,
} }];` } }
});

const saveContact = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Save contact',
    parameters: {
      resource: 'row',
      operation: 'upsert',
      dataTableId: { __rl: true, mode: 'id', value: 'q4UMeHowkY6VtBHe', cachedResultName: 'kk_wa_contacts' },
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'contact_id', condition: 'eq', keyValue: '={{ $json.contact_id }}' }] },
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] }
    }
  }
});

const chatRow = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: { name: 'Chat log row', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// One row per incoming message. The reply is stored, not sent: WhatsApp is connected in Phase 8.
const r = $('Route').first().json;
return [{ json: {
  at: $('Normalize').first().json.at,
  channel: r.channel,
  contact_id: r.contact_id,
  name: r.name,
  in_message_id: r.in_message_id,
  said: r.said,
  matched: r.matched,
  reply_type: r.reply_type,
  reply_text: r.send ? r.text : '',
  wa_payload: r.wa_payload ? JSON.stringify(r.wa_payload) : '',
  sent: false,
  send_note: r.send ? 'not sent: WhatsApp not connected yet (Phase 8)' : 'no reply: opted out',
} }];` } }
});

const saveChat = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Save chat log',
    parameters: {
      resource: 'row',
      operation: 'insert',
      dataTableId: { __rl: true, mode: 'id', value: 'QQNttB3U9ldepbBP', cachedResultName: 'kk_chat_log' },
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] }
    }
  }
});

const bookingRow = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: { name: 'Booking?', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// Only when a time slot was picked.
const r = $('Route').first().json;
if (!r.isBooking) return [];
return [{ json: { channel: r.channel, contact_id: r.contact_id, name: r.name, slot_key: r.slotKey, slot_label: r.slotLabel,
  status: 'requested', requested_at: new Date().toISOString() } }];` } }
});

const saveBooking = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Save booking',
    parameters: {
      resource: 'row',
      operation: 'insert',
      dataTableId: { __rl: true, mode: 'id', value: 'rkt8aKXup3qyg3ZC', cachedResultName: 'kk_bookings' },
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] }
    }
  }
});

const alertRow = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: { name: 'Alert?', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// Hand-off and booking alerts go to Manish, partnership questions to Kaushal. Queued, not sent yet.
const r = $('Route').first().json;
if (!r.alert) return [];
return [{ json: { created_at: new Date().toISOString(), to_person: r.alertTo, kind: r.alertKind, channel: r.channel,
  contact_id: r.contact_id, name: r.name, text: r.alertText, status: 'pending' } }];` } }
});

const saveAlert = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Queue alert',
    parameters: {
      resource: 'row',
      operation: 'insert',
      dataTableId: { __rl: true, mode: 'id', value: '50vbkgpjmHlu2IdQ', cachedResultName: 'kk_alerts' },
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] }
    }
  }
});

const prospectRow = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: { name: 'Prospect opt-out?', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// STOP / START from a broker prospect also updates kk_prospects, so outreach skips (or includes) them.
const r = $('Route').first().json;
if (r.setOptOut === null || !r.is_prospect) return [];
const yes = r.consent_status === 'yes';
return [{ json: {
  phone: r.contact_id,
  opted_out: r.setOptOut,
  eligibility: r.setOptOut ? 'excluded' : yes ? 'eligible' : 'pending_consent',
  eligibility_reason: r.setOptOut ? 'opted_out' : yes ? '' : 'no_consent_record',
} }];` } }
});

const updateProspect = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Update prospect',
    parameters: {
      resource: 'row',
      operation: 'upsert',
      dataTableId: { __rl: true, mode: 'id', value: 'M7sQP8Lyz1rNi7vk', cachedResultName: 'kk_prospects' },
      matchType: 'allConditions',
      filters: { conditions: [{ keyName: 'phone', condition: 'eq', keyValue: '={{ $json.phone }}' }] },
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] }
    }
  }
});

export default workflow('kk-whatsapp-inbound', 'KK - WhatsApp Inbound (Test)')
  .add(hook)
  .to(normalize)
  .to(getContact)
  .to(getProspect)
  .to(checkDuplicate)
  .to(loadAnswers)
  .to(route)
  .to(contactRow)
  .to(saveContact)
  .to(chatRow)
  .to(saveChat)
  .add(route)
  .to(bookingRow)
  .to(saveBooking)
  .add(route)
  .to(alertRow)
  .to(saveAlert)
  .add(route)
  .to(prospectRow)
  .to(updateProspect);

// Phase 7 · n8n Code node "Normalize" (run once for all items).
// Turns a WhatsApp Cloud API webhook into the channel-neutral message shape used by Route.
// Returns nothing (run stops) for events that are not a customer message, e.g. delivery statuses
// of our own messages; those are handled in Phase 8.
const body = $input.first().json.body ?? $input.first().json;
const value = body?.entry?.[0]?.changes?.[0]?.value ?? {};
const msg = (value.messages || [])[0];
if (!msg) return [];

const contacts = value.contacts || [];
const contact = contacts.find(c => c.wa_id === msg.from) || contacts[0] || {};
const wa = String(msg.from || '').replace(/\D/g, '');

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
} }];

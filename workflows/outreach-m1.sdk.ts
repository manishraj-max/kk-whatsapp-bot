// KK - Outbound Broker Outreach (Development)
// Local n8n workflow MDUSHvS0i6TL4HKy (n8n Cloud copy: tWEhZAVweZsQYiSU, synthetic test version).
// Phase 3: read the real broker Excel (read-only mount) -> one item per broker -> field checks.
// Phase 4: P1 rows -> one prospect per phone in Data table kk_prospects (id M7sQP8Lyz1rNi7vk).
// Consent: Manish confirmed on 4 Dec 2026 that every broker in the file gave consent.
// Phase 5: name-only intro preview per prospect (template = knowledge/opening_message.md; check: scripts/test_template_sync.js).
// The source file is never changed: n8n sees data/ read-only at /files/brokers.
// Sends nothing. Broker data stays in n8n and data/, never in this repo.
import { workflow, node, trigger } from '@n8n/workflow-sdk';

const start = trigger({
  type: 'n8n-nodes-base.manualTrigger',
  version: 1,
  config: { name: 'Run (manual)' }
});

const readFile = node({
  type: 'n8n-nodes-base.readWriteFile',
  version: 1.1,
  config: {
    name: 'Read broker file (read-only)',
    parameters: {
      operation: 'read',
      fileSelector: '/files/brokers/Filter Data.xlsx',
      options: { dataPropertyName: 'data' }
    }
  }
});

const readBrokers = node({
  type: 'n8n-nodes-base.extractFromFile',
  version: 1.2,
  config: {
    name: 'Read broker records (xlsx)',
    parameters: {
      operation: 'xlsx',
      binaryPropertyName: 'data',
      options: { headerRow: true, includeEmptyCells: true, sheetName: 'Brokers' }
    }
  }
});

const checkFields = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Check fields',
    parameters: {
      mode: 'runOnceForEachItem',
      language: 'javaScript',
      jsCode: `// One item per broker. Original columns are kept exactly as read; checks only ADD fields.
// _valid      false when a required field (Broker Name, Name, Number) is missing or the number is not an Indian mobile
// _issues     why it is not valid (comma list): broker_name_missing, name_missing, number_missing, number_invalid
// _notes      not blocking: email_missing, email_invalid
const blank = v => v === undefined || v === null || String(v).trim() === '';
const issues = [];
const notes = [];
if (blank($json['Broker Name'])) issues.push('broker_name_missing');
if (blank($json['Name'])) issues.push('name_missing');
const raw = blank($json['Number']) ? '' : String($json['Number']).trim().replace(/\\.0$/, '');
const digits = raw.replace(/\\D/g, '').replace(/^(91|0)(?=\\d{10}$)/, '');
if (raw === '') issues.push('number_missing');
else if (!/^[6-9]\\d{9}$/.test(digits)) issues.push('number_invalid');
const email = blank($json['Emails']) ? '' : String($json['Emails']).trim();
if (email === '') notes.push('email_missing');
else if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) notes.push('email_invalid');
return {
  json: {
    ...$json,
    _excel_row: $itemIndex + 2,   // row 1 is the header
    _item_index: $itemIndex,
    _valid: issues.length === 0,
    _issues: issues.join(','),
    _notes: notes.join(','),
  }
};`
    }
  }
});

const getExisting = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Get existing prospects',
    executeOnce: true,        // run once, not once per broker
    alwaysOutputData: true,   // continue when the table is still empty
    parameters: { resource: 'row', operation: 'get', dataTableId: { __rl: true, mode: 'id', value: 'M7sQP8Lyz1rNi7vk', cachedResultName: 'kk_prospects' }, returnAll: true }
  }
});

const buildProspects = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Build prospects',
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Phase 4: P1 brokers -> one prospect per phone number.
// Reads every broker from "Check fields" and the rows already in kk_prospects.
// Keeps consent, opted_out and outreach_status already in the table; never changes the source file.
const SCOPE = 'P1';
// File-level consent: Manish confirmed on 4 Dec 2026 that every broker in Filter Data.xlsx gave consent.
// Used only when the table has no consent value yet (or 'unknown'); a later 'no' or opt-out always wins.
const FILE_CONSENT = {
  status: 'yes',
  source: 'Manish confirmed 2026-12-04: all brokers in Filter Data.xlsx gave consent',
  on: '2026-12-04',
};
const brokers = $('Check fields').all().map(i => i.json);
const existing = {};
for (const i of $('Get existing prospects').all()) if (i.json.phone) existing[i.json.phone] = i.json;

const toE164 = raw => {
  const d = String(raw ?? '').trim().replace(/\\.0$/, '').replace(/\\D/g, '').replace(/^(91|0)(?=\\d{10}$)/, '');
  return /^[6-9]\\d{9}$/.test(d) ? '+91' + d : '';
};

const inScope = brokers.filter(b => String(b['Status '] ?? b['Status'] ?? '').trim().toUpperCase() === SCOPE);
const byPhone = new Map();
for (const b of inScope) {
  const phone = toE164(b['Number']);
  if (!phone) continue; // reported by the summary as unusable
  if (byPhone.has(phone)) byPhone.get(phone).dups.push(b._excel_row);
  else byPhone.set(phone, { b, dups: [] });
}

const out = [];
for (const [phone, { b, dups }] of byPhone) {
  const prev = existing[phone] || {};
  const kept = prev.consent_status && prev.consent_status !== 'unknown';
  const consent = kept ? prev.consent_status : FILE_CONSENT.status;
  const optedOut = prev.opted_out === true;
  let eligibility = 'pending_consent', reason = 'no_consent_record';
  if (optedOut) { eligibility = 'excluded'; reason = 'opted_out'; }
  else if (consent === 'no') { eligibility = 'excluded'; reason = 'consent_refused'; }
  else if (consent === 'yes') { eligibility = 'eligible'; reason = ''; }
  out.push({ json: {
    phone,
    name: String(b['Name'] ?? '').trim(),
    broker_name: String(b['Broker Name'] ?? '').trim(),
    city: String(b['City'] ?? '').trim(),
    scope: SCOPE,
    source_row: b._excel_row,
    duplicate_rows: dups.join(','),
    consent_status: consent,
    consent_source: kept ? (prev.consent_source || '') : FILE_CONSENT.source,
    consent_recorded_on: kept ? (prev.consent_recorded_on || '') : FILE_CONSENT.on,
    opted_out: optedOut,
    eligibility,
    eligibility_reason: reason,
    outreach_status: prev.outreach_status || 'not_contacted',
    first_name_override: String(prev.first_name_override ?? ''), // typed by a person; kept between runs
  } });
}
return out;`
    }
  }
});

const makePreviews = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Make previews',
    parameters: {
      mode: 'runOnceForEachItem',
      language: 'javaScript',
      jsCode: `// Phase 5: personalised intro preview. NOTHING IS SENT.
// Only {{1}} (first name) changes. Every other character is the template in knowledge/opening_message.md,
// Version A, still DRAFT until Kaushal and his compliance person sign off.
// No first name -> no preview: preview_status = needs_review (type a first_name_override in kk_prospects).
const TEMPLATE_VERSION = 'A-draft-2026-11-19';
const TEMPLATE = "Hi {{1}},\\n\\nDoes your trading look like this?\\n❌ Panic stop-loss hit, then the stock rallies without you\\n❌ Random entry and exit points\\n❌ Trades driven by fear or greed\\n❌ Scalping intraday against machines faster than you\\n❌ Acting on \\"tips\\" you can't verify\\n\\nIf your portfolio keeps slipping, the problem is usually the method, not the market.\\n\\n*KK Stock Trading Research* helps you trade on research, not noise: a clear reason behind every idea, with planned entry, exit and risk levels.\\n\\n📈 *Transforming your speculation into research-based trading.*\\n\\nWould you like to see how it works?\\n\\nKaushal Kumar · SEBI Registered Research Analyst · INH000031587\\n_Investments in the securities market are subject to market risks. Read all related documents carefully before investing. Registration granted by SEBI and certification from NISM in no way guarantee performance of the intermediary or provide any assurance of returns to investors._\\n\\nReply STOP to opt out";
const MAX_CHARS = 1024; // WhatsApp template body limit
const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'shri', 'sri', 'smt', 'dr', 'ca', 'km', 'kumari']);

const override = String($json.first_name_override ?? '').trim();
let first = '';
let issue = '';
if (override) {
  first = override; // typed by a person: used exactly as written
} else {
  const words = String($json.name ?? '').replace(/\\s+/g, ' ').trim().split(' ').filter(Boolean);
  while (words.length > 1 && TITLES.has(words[0].replace(/\\.$/, '').toLowerCase())) words.shift();
  first = words[0] || '';
  const initialsOnly = /^([A-Za-z]\\.?)+$/.test(first) && first.replace(/\\./g, '').length <= 2;
  if (!first) issue = 'name_missing';
  else if (initialsOnly) issue = 'first_name_is_initial';
  else if (!/^[A-Za-z][A-Za-z'-]*$/.test(first)) issue = 'first_name_unusual';
  else if (first === first.toUpperCase() || first === first.toLowerCase()) {
    first = first[0].toUpperCase() + first.slice(1).toLowerCase(); // RAJESH -> Rajesh
  }
}

let message = '';
if (!issue) {
  message = TEMPLATE.split('{{1}}').join(first);
  if (message.replace(first, '{{1}}') !== TEMPLATE) issue = 'text_changed'; // proves only the name differs
  else if (message.includes('{{')) issue = 'placeholder_left';
  else if ([...message].length > MAX_CHARS) issue = 'too_long';
  else if (!message.includes('Investments in the securities market are subject to market risks')) issue = 'disclaimer_missing';
  else if (!message.includes('Reply STOP to opt out')) issue = 'stop_line_missing';
  if (issue) message = '';
}

return {
  json: {
    ...$json,
    first_name: first,
    preview_status: issue ? 'needs_review' : 'ready',
    preview_issue: issue,
    message_preview: message,
    template_version: TEMPLATE_VERSION,
  }
};`
    }
  }
});

const saveProspects = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Save prospects',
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

const summary = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Summary (counts only)',
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Counts only, no names or numbers, so results can be checked without exposing broker data.
const brokers = $('Check fields').all().map(i => i.json);
const prospects = $('Make previews').all().map(i => i.json);
const tally = (rows, key) => {
  const out = {};
  for (const j of rows) for (const k of String(j[key] ?? '').split(',').filter(Boolean)) out[k] = (out[k] || 0) + 1;
  return out;
};
const columns = brokers.length ? Object.keys(brokers[0]).filter(k => !k.startsWith('_')) : [];
const required = ['Broker Name', 'Name', 'Number'];
const inScope = brokers.filter(b => String(b['Status '] ?? b['Status'] ?? '').trim().toUpperCase() === 'P1');
const used = new Set();
for (const p of prospects) { used.add(p.source_row); for (const r of String(p.duplicate_rows).split(',').filter(Boolean)) used.add(Number(r)); }
return [{ json: {
  file: {
    total: brokers.length,
    valid: brokers.filter(j => j._valid).length,
    flagged: brokers.filter(j => !j._valid).length,
    issues: tally(brokers, '_issues'),
    notes: tally(brokers, '_notes'),
    columns,
    missing_required_columns: required.filter(c => !columns.includes(c)),
    flagged_excel_rows: brokers.filter(j => !j._valid).map(j => j._excel_row),
  },
  prospects: {
    scope: 'P1',
    in_scope_rows: inScope.length,
    prospects: prospects.length,
    table_rows_before_run: $('Get existing prospects').all().filter(i => i.json.phone).length,
    saved_to_table: $input.all().length,
    duplicate_rows_merged: prospects.reduce((n, p) => n + String(p.duplicate_rows).split(',').filter(Boolean).length, 0),
    unusable_excel_rows: inScope.map(b => b._excel_row).filter(r => !used.has(r)),
    eligibility: tally(prospects, 'eligibility'),
    consent: tally(prospects, 'consent_status'),
    cities: tally(prospects, 'city'),
  },
  previews: {
    template_version: prospects[0]?.template_version ?? '',
    ready: prospects.filter(p => p.preview_status === 'ready').length,
    needs_review: prospects.filter(p => p.preview_status === 'needs_review').length,
    issues: tally(prospects, 'preview_issue'),
    overrides_used: prospects.filter(p => String(p.first_name_override ?? '').trim()).length,
    longest_chars: Math.max(0, ...prospects.map(p => [...String(p.message_preview ?? '')].length)),
    ready_and_eligible: prospects.filter(p => p.preview_status === 'ready' && p.eligibility === 'eligible').length,
  },
} }];`
    }
  }
});

export default workflow('kk-outbound-broker-outreach-dev', 'KK - Outbound Broker Outreach (Development)')
  .add(start)
  .to(readFile)
  .to(readBrokers)
  .to(checkFields)
  .to(getExisting)
  .to(buildProspects)
  .to(makePreviews)
  .to(saveProspects)
  .to(summary);

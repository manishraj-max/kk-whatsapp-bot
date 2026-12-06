// KK - Outreach Send (Simulation) · local n8n
// Phase 6: picks up to 10 ready prospects per run and SIMULATES sending the intro. NOTHING IS SENT:
// no WhatsApp, no network call. Every event goes to kk_outreach_log; each prospect gets sim_* columns.
// Rules: one message per person per template (idempotency key), temporary failures retried up to 3 times,
// permanent failures never retried, opted-out / no consent / no ready preview never picked.
// Simulation keys start with 'simulation|' so they never block real sends in Phase 8.
import { workflow, node, trigger } from '@n8n/workflow-sdk';

const start = trigger({ type: 'n8n-nodes-base.manualTrigger', version: 1, config: { name: 'Run (manual)' } });

const getProspects = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: { name: 'Get prospects', parameters: { resource: 'row', operation: 'get', dataTableId: { __rl: true, mode: 'id', value: 'M7sQP8Lyz1rNi7vk', cachedResultName: 'kk_prospects' }, returnAll: true } }
});

const getHistory = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Get send history',
    executeOnce: true,        // once, not once per prospect
    alwaysOutputData: true,   // first run: history is empty; Select batch ignores the empty item
    parameters: { resource: 'row', operation: 'get', dataTableId: { __rl: true, mode: 'id', value: 'byuGrlml26rAloaX', cachedResultName: 'kk_outreach_log' }, returnAll: true }
  }
});

const selectBatch = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Select batch',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// Phase 6: pick who gets a message in this run. NOTHING IS SENT in simulation mode.
// Outputs ONE item: { run, batch: [...], skipped: {reason: count} }.
const MODE = 'simulation';     // Phase 8 adds 'whatsapp_test'; keys never collide across modes
const BATCH_SIZE = 10;         // messages per run
const MAX_ATTEMPTS = 3;        // tries per message, then it stops for good
const DONE = new Set(['accepted', 'sent', 'delivered', 'read']);

const prospects = $('Get prospects').all().map(i => i.json).filter(p => p.phone);
const history = $('Get send history').all().map(i => i.json).filter(h => h.idempotency_key);
const byKey = {};
for (const h of history) (byKey[h.idempotency_key] ||= []).push(h);

const run = { mode: MODE, batch_id: MODE + '-' + new Date().toISOString(), batch_size: BATCH_SIZE, max_attempts: MAX_ATTEMPTS };
const skipped = {};
const skip = r => { skipped[r] = (skipped[r] || 0) + 1; };
const queue = [];
for (const p of [...prospects].sort((a, b) => (a.source_row ?? 0) - (b.source_row ?? 0))) {
  if (p.opted_out === true) { skip('opted_out'); continue; }
  if (p.consent_status !== 'yes') { skip('no_consent'); continue; }
  if (p.eligibility !== 'eligible') { skip('not_eligible'); continue; }
  if (p.preview_status !== 'ready' || !p.message_preview) { skip('no_ready_preview'); continue; }
  const key = \`\${MODE}|\${p.phone}|\${p.template_version}\`;   // one message per person per template
  const events = byKey[key] || [];
  if (events.some(e => DONE.has(e.event))) { skip('already_sent'); continue; }
  if (events.some(e => e.event === 'failed' && e.retryable === false)) { skip('failed_permanent'); continue; }
  const attempts = Math.max(0, ...events.map(e => Number(e.attempt) || 0));
  if (attempts >= MAX_ATTEMPTS) { skip('max_attempts_reached'); continue; }
  queue.push({ phone: p.phone, idempotency_key: key, template_version: p.template_version, attempt: attempts + 1, message: p.message_preview });
}
const batch = queue.slice(0, BATCH_SIZE);
if (queue.length > batch.length) skipped.waiting_for_next_run = queue.length - batch.length;
return [{ json: { run, batch, skipped } }];` }
  }
});

const simulateSend = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Simulate send',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// Phase 6: SIMULATED send. No network call, no WhatsApp, nothing leaves n8n.
// Mimics the WhatsApp Cloud API: the send call either fails or returns a message id ("accepted"),
// then status updates arrive: sent -> delivered -> read, or failed.
// Outcomes are pseudo-random but repeatable for the same message + attempt.
const { run, batch } = $input.first().json;
const now = new Date().toISOString();

const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rand = (s) => hash(s) / 4294967296;

const logRows = [];
const prospectUpdates = [];
const tally = {};
for (const m of batch) {
  const seed = \`\${m.idempotency_key}#\${m.attempt}\`;
  const u = rand(seed);
  const row = (event, extra = {}) => logRows.push({
    mode: run.mode, batch_id: run.batch_id, idempotency_key: m.idempotency_key, phone: m.phone,
    template_version: m.template_version, attempt: m.attempt, event,
    message_id: '', error_code: '', retryable: null, at: now, ...extra,
  });
  let final, messageId = '', error = '';
  if (u < 0.05) {            // permanent: number not on WhatsApp (like Meta error 131026)
    error = 'not_on_whatsapp'; row('failed', { error_code: error, retryable: false }); final = 'failed_final';
  } else if (u < 0.15) {     // temporary: rate limited (like Meta error 130429) -> retry next run
    error = 'rate_limited'; row('failed', { error_code: error, retryable: true });
    final = m.attempt >= run.max_attempts ? 'failed_final' : 'failed_retry';
  } else {
    messageId = 'sim.wamid.' + hash(seed + 'id').toString(16);
    row('accepted', { message_id: messageId });
    row('sent', { message_id: messageId });
    final = 'sent';
    if (rand(seed + 'd') < 0.9) { row('delivered', { message_id: messageId }); final = 'delivered';
      if (rand(seed + 'r') < 0.6) { row('read', { message_id: messageId }); final = 'read'; } }
  }
  tally[final] = (tally[final] || 0) + 1;
  prospectUpdates.push({ phone: m.phone, sim_status: final, sim_message_id: messageId, sim_attempts: m.attempt, sim_last_error: error, sim_last_event_at: now });
}
return [{ json: { run, log_rows: logRows, prospect_updates: prospectUpdates, outcome: tally } }];` }
  }
});

const summary = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Summary (counts only)',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// Counts only, no names or numbers.
const s = $('Select batch').first().json;
const r = $('Simulate send').first().json;
return [{ json: {
  mode: s.run.mode,
  batch_id: s.run.batch_id,
  picked: s.batch.length,
  outcome: r.outcome,
  skipped: s.skipped,
  history_rows_to_write: r.log_rows.length,
} }];` }
  }
});

const splitHistory = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'History rows',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// One item per history event (0 when nothing was picked: the run stops here).
return $('Simulate send').first().json.log_rows.map(r => ({ json: r }));` }
  }
});

const saveHistory = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Save history',
    parameters: { resource: 'row', operation: 'insert', dataTableId: { __rl: true, mode: 'id', value: 'byuGrlml26rAloaX', cachedResultName: 'kk_outreach_log' },
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] } }
  }
});

const splitUpdates = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Prospect updates',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: `// One item per prospect that was tried in this run.
return $('Simulate send').first().json.prospect_updates.map(u => ({ json: u }));` }
  }
});

const updateProspects = node({
  type: 'n8n-nodes-base.dataTable',
  version: 1.1,
  config: {
    name: 'Update prospects',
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

export default workflow('kk-outreach-send-sim', 'KK - Outreach Send (Simulation)')
  .add(start)
  .to(getProspects)
  .to(getHistory)
  .to(selectBatch)
  .to(simulateSend)
  .to(summary)
  .to(splitHistory)
  .to(saveHistory)
  .to(splitUpdates)
  .to(updateProspects);

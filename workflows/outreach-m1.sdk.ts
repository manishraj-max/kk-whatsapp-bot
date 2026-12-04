// KK - Outbound Broker Outreach (Development) · n8n workflow tWEhZAVweZsQYiSU
// Milestone 1: read broker records from .xlsx -> one n8n item per broker.
// Test data below is SYNTHETIC. Real broker data never goes into this repo.
import { workflow, node, trigger } from '@n8n/workflow-sdk';

const start = trigger({
  type: 'n8n-nodes-base.manualTrigger',
  version: 1,
  config: { name: 'Run test (manual)' }
});

const testBrokers = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'TEST: 3 synthetic brokers',
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// TEMPORARY TEST INPUT - SYNTHETIC DATA ONLY, NOT REAL BROKERS.
// Same column names as the real Excel database. Replace this node (and "TEST: make .xlsx")
// with the real file source once we know where the Excel file lives.
const rows = [
  { 'Broker Name': 'TEST Alpha Broking Pvt Ltd (SYNTHETIC)', 'Name': 'Test Person One', 'Address': '1 Test Street', 'City': 'Testpur', 'State': 'Test State', 'PIN Code': '000001', 'Number': '+91 00000 00001', 'Emails': 'test1@example.com' },
  { 'Broker Name': 'TEST Beta Securities Ltd (SYNTHETIC)', 'Name': 'Test Person Two', 'Address': '2 Sample Road', 'City': 'Samplenagar', 'State': 'Test State', 'PIN Code': '000002', 'Number': '+91 00000 00002', 'Emails': 'test2@example.com' },
  { 'Broker Name': 'TEST Gamma Capital (SYNTHETIC)', 'Name': 'Test Person Three', 'Address': '3 Demo Lane', 'City': 'Demoabad', 'State': 'Other Test State', 'PIN Code': '000003', 'Number': '+91 00000 00003', 'Emails': 'test3@example.com' },
];
return rows.map(r => ({ json: r }));`
    }
  }
});

const makeXlsx = node({
  type: 'n8n-nodes-base.convertToFile',
  version: 1.2,
  config: {
    name: 'TEST: make .xlsx',
    parameters: {
      operation: 'xlsx',
      binaryPropertyName: 'data',
      options: { fileName: 'TEST_synthetic_brokers.xlsx', sheetName: 'Brokers', headerRow: true }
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

const processEach = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Process each broker',
    parameters: {
      mode: 'runOnceForEachItem',
      language: 'javaScript',
      jsCode: `// Runs once per broker (one n8n item = one Excel row).
// Keeps every original column exactly as read; only adds two bookkeeping fields.
return {
  json: {
    ...$json,
    _excel_row: $itemIndex + 2,   // row 1 is the header
    _item_index: $itemIndex,
  }
};`
    }
  }
});

export default workflow('kk-outbound-broker-outreach-dev', 'KK - Outbound Broker Outreach (Development)')
  .add(start)
  .to(testBrokers)
  .to(makeXlsx)
  .to(readBrokers)
  .to(processEach);

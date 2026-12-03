/**
 * Deterministic data-query layer tests on the real seeded store (fixed date 2026-11-30) plus user edits.
 * No model involved. Expected values are recomputed independently from the store, not hard-coded.
 */
import { render, screen, within } from '@testing-library/react';
import { Markdown } from '../components/Markdown';
import { isPoOverdue, isRoDelayed, poTotal } from '../domain/rules';
import { makeTestStore } from '../test/renderApp';
import { buildDataExplanationMessages, buildQuerySelectionPrompt, resultsForModel } from './dataPrompts';
import { extractRecordNumbers, parseQuerySelection, REASON_NOT_RECORDED, routeByKeywords, runQuery, validateQueries, type QueryContext } from './dataQuery';
import { sanitizeAnswer, isInternalPath } from './sanitize';
import { AGENTS } from '../agents/registry';
import { loadKnowledgeIndex } from './retrieval';

const TODAY = '2026-11-30';

function ctxFor(store = makeTestStore()): QueryContext & { store: ReturnType<typeof makeTestStore> } {
  const db = store.getSnapshot();
  return { store, db, alerts: store.getAlerts(), today: TODAY };
}

describe('deterministic data queries (current store)', () => {
  it('open_orders lists every open PO and RO with documented reason, status details and rule-based action', () => {
    const { db, alerts, today } = ctxFor();
    const res = runQuery({ id: 'open_orders' }, { db, alerts, today });
    const openPos = db.purchaseOrders.filter((p) => ['DRAFT', 'SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED'].includes(p.status));
    const openRos = db.repairOrders.filter((r) => ['DRAFT', 'SENT_TO_VENDOR', 'RECEIVED_BY_VENDOR', 'UNDER_EVALUATION', 'QUOTE_APPROVED', 'IN_REPAIR', 'AWAITING_PARTS', 'COMPLETED'].includes(r.status));
    expect(res.totalRows).toBe(openPos.length + openRos.length);
    expect(res.summary).toContain(`${openPos.length} purchase orders, ${openRos.length} repair orders`);
    expect(res.columns).toEqual(expect.arrayContaining(['Documented reason', 'Status details (from record)', 'Suggested action (rule-based)']));
    const reasonCol = res.columns.indexOf('Documented reason');
    expect(res.rows.some((r) => r[reasonCol] === REASON_NOT_RECORDED)).toBe(true);
    // overdue rows come first
    const daysCol = res.columns.indexOf('Days overdue');
    const firstNonOverdue = res.rows.findIndex((r) => r[daysCol] === '0');
    expect(res.rows.slice(firstNonOverdue).every((r) => r[daysCol] === '0')).toBe(true);
  });

  it('reflects user edits immediately: a recorded note becomes the documented reason', async () => {
    const store = makeTestStore();
    const po = store.getSnapshot().purchaseOrders.find((p) => p.status === 'SUBMITTED' || p.status === 'ACKNOWLEDGED');
    if (!po) throw new Error('no open PO in seed');
    await store.purchaseOrders.update(po.id, { notes: 'Supplier waiting for export licence (synthetic)' });
    const { db, alerts, today } = ctxFor(store);
    const res = runQuery({ id: 'open_orders', filter: 'purchase' }, { db, alerts, today });
    const row = res.rows.find((r) => r[0] === po.number);
    expect(row?.[res.columns.indexOf('Documented reason')]).toBe('Note: Supplier waiting for export licence (synthetic)');
  });

  it('overdue_by_supplier totals equal the overdue POs, delayed ROs and overdue shipments', () => {
    const { db, alerts, today } = ctxFor();
    const res = runQuery({ id: 'overdue_by_supplier' }, { db, alerts, today });
    const total = res.rows.reduce((s, r) => s + Number(r[4]), 0);
    const overduePos = db.purchaseOrders.filter((p) => isPoOverdue(p, today)).length;
    const delayedRos = db.repairOrders.filter((r) => isRoDelayed(r, today)).length;
    expect(res.rows.reduce((s, r) => s + Number(r[1]), 0)).toBe(overduePos);
    expect(res.rows.reduce((s, r) => s + Number(r[2]), 0)).toBe(delayedRos);
    expect(total).toBeGreaterThanOrEqual(overduePos + delayedRos);
    const totals = res.rows.map((r) => Number(r[4]));
    expect([...totals].sort((a, b) => b - a)).toEqual(totals); // most overdue first
  });

  it('delayed_repairs returns exactly the ROs past expected completion', () => {
    const { db, alerts, today } = ctxFor();
    const res = runQuery({ id: 'delayed_repairs' }, { db, alerts, today });
    expect(res.rows.map((r) => r[0]).sort()).toEqual(db.repairOrders.filter((r) => isRoDelayed(r, today)).map((r) => r.number).sort());
    expect(res.rows.every((r) => Number(r[5]) > 0)).toBe(true);
  });

  it('outstanding_spend sums committed POs not yet received and reports drafts separately', () => {
    const { db, alerts, today } = ctxFor();
    const res = runQuery({ id: 'outstanding_spend' }, { db, alerts, today });
    const committed = db.purchaseOrders.filter((p) => ['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED'].includes(p.status));
    const expected = Math.round(committed.reduce((s, p) => s + poTotal(p), 0)).toLocaleString('en-US');
    expect(res.summary).toContain(`${expected} USD across ${committed.length} purchase orders`);
    expect(res.summary).toMatch(/draft POs worth/);
  });

  it('other queries, record lookup and missing records', () => {
    const { db, alerts, today } = ctxFor();
    for (const id of ['purchase_orders', 'repair_orders', 'spare_parts', 'suppliers', 'shipments', 'alerts'] as const) {
      const r = runQuery({ id }, { db, alerts, today });
      expect(r.rows.length).toBeGreaterThan(0);
      expect(r.columns.length).toBe(r.rows[0]?.length);
    }
    const ro = db.repairOrders[0];
    if (!ro) throw new Error('no RO');
    const lookup = runQuery({ id: 'record_lookup' }, { db, alerts, today, numbers: [ro.number, 'PO-99-9999'] });
    expect(lookup.rows[0]?.[0]).toBe(ro.number);
    expect(lookup.rows[1]?.[1]).toBe('Not found');
    expect(runQuery({ id: 'spare_parts', filter: 'documents_missing' }, { db, alerts, today }).rows.every((r) => r[7] === 'Documents missing')).toBe(true);
  });
});

describe('query selection', () => {
  it('routes the four reference questions to the right deterministic queries', () => {
    expect(routeByKeywords('Bring me all open purchase orders and repair orders with reasons why they are still open.')).toEqual([{ id: 'open_orders', filter: 'all' }]);
    expect(routeByKeywords('Which suppliers have the most overdue orders?').map((q) => q.id)).toEqual(['overdue_by_supplier']);
    expect(routeByKeywords('Which repair orders have exceeded their expected completion dates?').map((q) => q.id)).toContain('delayed_repairs');
    expect(routeByKeywords('What is our total outstanding procurement expenditure?').map((q) => q.id)).toEqual(['outstanding_spend']);
    expect(routeByKeywords('What does AOG mean?')).toEqual([]);
    expect(routeByKeywords('Status of RO-26-0127?').map((q) => q.id)).toContain('record_lookup');
    expect(extractRecordNumbers('see po-26-0318 and RO-26-0127')).toEqual(['PO-26-0318', 'RO-26-0127']);
  });

  it('parses and validates the model selection; unknown ids and filters are dropped', () => {
    expect(parseQuerySelection('[{"id":"open_orders","filter":"repair"}]')).toEqual([{ id: 'open_orders', filter: 'repair' }]);
    expect(parseQuerySelection('Sure: {"queries":[{"id":"suppliers"},{"id":"drop_table"}]}')).toEqual([{ id: 'suppliers', filter: undefined }]);
    expect(parseQuerySelection('[]')).toEqual([]);
    expect(parseQuerySelection('none needed')).toEqual([]);
    expect(parseQuerySelection('I think open orders')).toBeNull();
    expect(validateQueries([{ id: 'shipments', filter: 'rm -rf' }])).toEqual([{ id: 'shipments', filter: undefined }]);
    expect(buildQuerySelectionPrompt('x')[0]?.content).toContain('outstanding_spend');
  });

  it('gives the model exact computed data and forbids invented reasons', () => {
    const { db, alerts, today } = ctxFor();
    const res = [runQuery({ id: 'open_orders' }, { db, alerts, today })];
    const maya = AGENTS[0];
    if (!maya) throw new Error('missing');
    const msgs = buildDataExplanationMessages(maya, 'Open orders?', res, []);
    expect(msgs[0]?.content).toContain(REASON_NOT_RECORDED);
    expect(msgs[0]?.content).toContain('Recommendations (AI-generated, not documented)');
    expect(msgs.at(-1)?.content).toContain(res[0]?.summary ?? '');
    expect(resultsForModel(res, 2)).toMatch(/more rows are in the table shown to the user/);
    expect(resultsForModel(res, 2)).not.toContain('Suggested action'); // compact view: key columns only
  });
});

describe('handoff sanitising and Markdown rendering', () => {
  it('removes internal handoff boilerplate but keeps the answer', () => {
    const raw = '**Findings**\n- RO-26-0127 is 3 days late.\nREPORT T13 — DONE\nFiles created/changed: docs/x.md\nKnowledge to file: none\nOpen questions (for whom): Maya\nRead knowledge/mro-specialist/README.md first.\n- Ask the vendor for a date.';
    expect(sanitizeAnswer(raw)).toBe('**Findings**\n- RO-26-0127 is 3 days late.\n- Ask the vendor for a date.');
    expect(isInternalPath('.claude/skills/agent-handoff-protocol/SKILL.md')).toBe(true);
    expect(isInternalPath('.claude/skills/kpi-definitions/SKILL.md')).toBe(false);
  });

  it('keeps internal protocol skills out of the retrieval corpus', async () => {
    const index = await loadKnowledgeIndex();
    const hits = index.search('REPORT brief handoff task owner acceptance criteria', 10);
    expect(hits.some((h) => h.path.includes('agent-handoff-protocol') || h.path.includes('task-orchestration'))).toBe(false);
  });

  it('renders headings, emphasis, lists, tables and code without HTML injection', () => {
    render(<Markdown text={'### Findings\n**3** orders are *late*:\n- PO-26-0001\n- RO-26-0002\n\n| Record | Status |\n|---|---|\n| PO-26-0001 | Submitted |\n\n`code` <script>alert(1)</script>'} />);
    expect(screen.getByRole('heading', { name: 'Findings' })).toBeInTheDocument();
    expect(screen.getByText('3').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    const table = screen.getByRole('table');
    expect(within(table).getByRole('cell', { name: 'Submitted' })).toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
  });
});

describe('figure check of AI text against documented data', () => {
  it('accepts real figures however they are spaced and flags invented ones (strings captured from a real local-model run)', async () => {
    const { findUnsupportedNumbers, numbersIn } = await import('./numberCheck');
    const { db, alerts, today } = ctxFor();
    const results = [runQuery({ id: 'open_orders' }, { db, alerts, today })];
    const realCost = results[0]?.rows.find((r) => r[7] === '3,450,000 USD');
    expect(realCost).toBeDefined(); // RO-26-0015 in the seed
    expect(numbersIn('3, 450, 000 USD and 1 900 000')).toEqual([{ raw: '3, 450, 000', value: 3450000 }, { raw: '1 900 000', value: 1900000 }]);
    // From the real Qwen2.5-0.5B outputs in web/e2e/results/local-ai-recovery-results.json:
    expect(findUnsupportedNumbers('Findings: Open Purchase Orders: There were 3, 450, 000 USD worth', results)).toEqual([]);
    expect(findUnsupportedNumbers('Findings: Overdue Orders: There were 1, 900, 000, 000 overdue orders', results)).toEqual(['1, 900, 000, 000']);
    expect(findUnsupportedNumbers('Ask 2 suppliers; see step 3', results)).toEqual([]); // small numbers not checked
  });
});

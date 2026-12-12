// Worked example 1 (Tomasz): forward-only migration adding FX fields to purchase orders without breaking existing USD data.
import assert from 'node:assert/strict';
function migrateV1toV2(db) {
  if (db.schemaVersion !== 1) throw new Error('expected v1');
  return { ...db, schemaVersion: 2, data: { ...db.data, purchaseOrders: db.data.purchaseOrders.map((po) => ({
    ...po, quoteCurrency: po.currency ?? 'USD', amountOriginal: null, fxRate: 1, fxRateDate: null, fxSource: 'native USD' })) } };
}
const v1 = { schemaVersion: 1, data: { purchaseOrders: [{ number: 'PO-26-0318', currency: 'USD', lines: [] }] } };
const v2 = migrateV1toV2(v1);
assert.equal(v2.schemaVersion, 2);
assert.equal(v2.data.purchaseOrders[0].quoteCurrency, 'USD');
assert.equal(v2.data.purchaseOrders[0].fxRate, 1);
assert.equal(v1.schemaVersion, 1, 'input not mutated');
assert.throws(() => migrateV1toV2(v2));
console.log('PASS v1→v2 migration adds quoteCurrency/fxRate/fxRateDate/fxSource; history stays USD at rate 1');

/*
# Add purchase-order counter

1. Plain-English summary
- Adds a per-workspace sequence column used to number purchase orders
  (PO-YYMM-NNNN), matching the existing counters for orders and
  appointments. Defaults to 0 so existing rows are backfilled.

2. Modified tables
- tenant_counters: new column `po_seq` (integer, default 0, not null).

3. Security
- No policy changes; grants on tenant_counters are unchanged.

4. Important notes
- Required by the create_purchase_order function, which increments this
  counter under a row lock when generating a purchase order number.
*/

ALTER TABLE tenant_counters ADD COLUMN IF NOT EXISTS po_seq integer NOT NULL DEFAULT 0;
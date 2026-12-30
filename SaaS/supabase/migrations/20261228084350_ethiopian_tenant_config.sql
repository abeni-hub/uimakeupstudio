/*
# Ethiopian business configuration for U & I Make Up Studio

1. Plain-English summary
- Reconfigures the U & I Make Up Studio demo tenant to Ethiopian business
  settings: currency Ethiopian Birr (ETB), timezone Africa/Addis_Ababa, and an
  Addis Ababa address and phone number.
- Lumière Hair & Nails intentionally keeps its own different settings to
  demonstrate that currency/timezone are per-tenant, not global.

2. Modified tables
- `tenants`: data update only (no schema change) for slug 'uandimakeup'.

3. Security
- None. Data-only migration, idempotent by slug.
*/
UPDATE tenants SET
  currency = 'ETB',
  timezone = 'Africa/Addis_Ababa',
  address = 'Bole Road, Bole Michael, Addis Ababa, Ethiopia',
  phone = '+251 911 234 567'
WHERE slug = 'uandimakeup';
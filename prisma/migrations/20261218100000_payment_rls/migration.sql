-- Deny by default, like every other table (see 20261122114400_enable_row_level_security): only the server reads or writes payments.
-- The table came with 20261218090000_payments, which forgot this line; CI's row-level-security check caught it.
ALTER TABLE "Payment" ENABLE ROW LEVEL SECURITY;

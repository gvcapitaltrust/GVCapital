-- ============================================================
-- GV Capital Trust — security and money migration
--
-- TAKE A DATABASE BACKUP FIRST. Section 3 hashes every security
-- PIN and clears the plain text; that cannot be undone. Section 11
-- moves portfolio passwords into Supabase Vault (encrypted) and drops
-- the plain-text column. Backups made before this still hold both.
--
-- THEN RUN THESE TWO CHECKS. Both should return no rows. If either
-- does, settle those clients by hand before running this file:
--   a) Money held only in the old RM column; the next credit would clear it:
--      SELECT id, email, balance, balance_usd FROM profiles
--      WHERE COALESCE(balance_usd, 0) = 0 AND balance > 0;
--   b) Capital withdrawals rejected by the old app, which returned the
--      money to a column nothing reads. Check each was given back:
--      SELECT user_id, ref_id, original_currency_amount, created_at FROM transactions
--      WHERE type = 'Withdrawal' AND status = 'Rejected'
--        AND metadata->>'withdrawal_source' = 'Capital';
--
-- AND LOOK AT THIS LIST. These clients have a fund name typed in a
-- different way, so fund dividends have been missing them and still will.
-- After deploying, choose their fund in Accounting > Client Accounts if they belong:
--   SELECT id, email, portfolio_platform_name FROM profiles
--   WHERE lower(trim(portfolio_platform_name)) IN ('forex trading', 'stock trading', 'other investments')
--     AND portfolio_platform_name NOT IN ('Forex Trading', 'Stock Trading', 'Other Investments');
--
-- AND THIS ONE. Funds are in USD only. Any fund listed here shows clients
-- wrong gains until its values and results are converted to USD:
--   SELECT account_code, account_name, base_currency, current_capital FROM fund_accounts
--   WHERE base_currency <> 'USD';
--
-- Run in the Supabase SQL Editor AFTER the existing migrations
-- (it needs public.is_admin() from supabase_fix_rls_recursion.sql),
-- then deploy the matching app version straight away: the previous
-- version cannot submit withdrawals once this has run.
-- Idempotent: safe to re-run.
-- ============================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ------------------------------------------------------------
-- 1. Suspension and archiving, separate from KYC
-- ------------------------------------------------------------
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- The fund a client gets dividends from, apart from the trading platform
-- (they shared portfolio_platform_name). Copied over once only: a re-run
-- must not put back a client that staff have since taken out of a fund.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'dividend_fund') THEN
        ALTER TABLE public.profiles ADD COLUMN dividend_fund TEXT
            CHECK (dividend_fund IN ('Forex Trading', 'Stock Trading', 'Other Investments'));
        UPDATE public.profiles SET dividend_fund = portfolio_platform_name
        WHERE portfolio_platform_name IN ('Forex Trading', 'Stock Trading', 'Other Investments');
    END IF;
END $$;

-- Columns the app writes that no earlier script creates. Where they
-- were already added by hand, this does nothing.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS address TEXT,
    ADD COLUMN IF NOT EXISTS city TEXT,
    ADD COLUMN IF NOT EXISTS phone TEXT,
    ADD COLUMN IF NOT EXISTS tax_id TEXT,
    ADD COLUMN IF NOT EXISTS country TEXT,
    ADD COLUMN IF NOT EXISTS nationality_match BOOLEAN,
    ADD COLUMN IF NOT EXISTS account_purpose TEXT,
    ADD COLUMN IF NOT EXISTS employment_status TEXT,
    ADD COLUMN IF NOT EXISTS industry TEXT,
    ADD COLUMN IF NOT EXISTS source_of_wealth TEXT[],
    ADD COLUMN IF NOT EXISTS total_wealth TEXT,
    ADD COLUMN IF NOT EXISTS annual_income TEXT,
    ADD COLUMN IF NOT EXISTS yearly_deposit TEXT,
    ADD COLUMN IF NOT EXISTS accuracy_confirmed BOOLEAN,
    ADD COLUMN IF NOT EXISTS risk_acknowledged BOOLEAN,
    ADD COLUMN IF NOT EXISTS is_not_pep BOOLEAN,
    ADD COLUMN IF NOT EXISTS id_type TEXT,
    ADD COLUMN IF NOT EXISTS kyc_id_front TEXT,
    ADD COLUMN IF NOT EXISTS kyc_id_back TEXT;

ALTER TABLE public.withdrawal_methods ADD COLUMN IF NOT EXISTS bank_account_holder TEXT;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
               AND table_name = 'withdrawal_methods' AND column_name = 'account_holder') THEN
        UPDATE public.withdrawal_methods SET bank_account_holder = account_holder
        WHERE bank_account_holder IS NULL AND account_holder IS NOT NULL;
    END IF;
END $$;

UPDATE public.profiles
SET is_deactivated = TRUE,
    kyc_status = CASE
        WHEN is_verified THEN 'Verified'
        WHEN kyc_completed THEN 'Pending'
        ELSE 'Draft'
    END
WHERE kyc_status = 'Suspended';

-- A suspended or archived admin loses access at once, not when the session ends.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
          AND NOT COALESCE(is_deactivated, FALSE) AND archived_at IS NULL
    );
$$;

-- Agreements are signed through the server only; clients could forge a row.
DO $$
BEGIN
    IF to_regclass('public.deposit_agreements') IS NOT NULL THEN
        DROP POLICY IF EXISTS "deposit_agreements_self_insert" ON public.deposit_agreements;
        DROP POLICY IF EXISTS "deposit_agreements_self_read" ON public.deposit_agreements;
        CREATE POLICY "deposit_agreements_self_read" ON public.deposit_agreements
            FOR SELECT USING (user_id = auth.uid() OR public.is_admin());
    END IF;
    IF to_regclass('public.wallet_address_audit') IS NOT NULL THEN
        DROP POLICY IF EXISTS "wallet_audit_admin_read" ON public.wallet_address_audit;
        CREATE POLICY "wallet_audit_admin_read" ON public.wallet_address_audit
            FOR SELECT USING (public.is_admin());
    END IF;
END $$;

-- Deposits are by DuitNow Transfer only. The bank accounts are the rows 'duitnow'; clients pay into the active one.
-- The USDT rows stay for the change history, but the app no longer shows them.
DO $$
BEGIN
    IF to_regclass('public.wallet_addresses') IS NOT NULL THEN
        ALTER TABLE public.wallet_addresses
            ADD COLUMN IF NOT EXISTS bank_name TEXT,
            ADD COLUMN IF NOT EXISTS account_name TEXT;
        ALTER TABLE public.wallet_addresses DROP CONSTRAINT IF EXISTS wallet_addresses_network_check;
        ALTER TABLE public.wallet_addresses ADD CONSTRAINT wallet_addresses_network_check
            CHECK (network IN ('duitnow', 'tron', 'sol', 'bep20', 'erc20'));
        UPDATE public.wallet_addresses SET is_active = FALSE WHERE network <> 'duitnow' AND is_active;

        -- Several saved accounts, never two in use.
        ALTER TABLE public.wallet_addresses DROP CONSTRAINT IF EXISTS wallet_addresses_network_key;
        CREATE UNIQUE INDEX IF NOT EXISTS wallet_addresses_one_active ON public.wallet_addresses (network) WHERE is_active;
        CREATE UNIQUE INDEX IF NOT EXISTS wallet_addresses_one_account ON public.wallet_addresses (bank_name, address) WHERE network = 'duitnow';

        -- Clients see only the account in use.
        DROP POLICY IF EXISTS "wallet_addresses_authed_read" ON public.wallet_addresses;
        CREATE POLICY "wallet_addresses_authed_read" ON public.wallet_addresses
            FOR SELECT TO authenticated USING (is_active OR public.is_admin());
    END IF;
    IF to_regclass('public.wallet_address_audit') IS NOT NULL THEN
        ALTER TABLE public.wallet_address_audit ADD COLUMN IF NOT EXISTS action TEXT;
    END IF;
END $$;

-- Switches the account clients pay into and records it, all or nothing.
-- Called only by the staff API route, which checks who is asking.
CREATE OR REPLACE FUNCTION public.use_duitnow_account(p_id UUID, p_by UUID, p_email TEXT, p_name TEXT, p_ip TEXT, p_agent TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    v_old public.wallet_addresses;
    v_new public.wallet_addresses;
BEGIN
    PERFORM 1 FROM wallet_addresses WHERE network = 'duitnow' ORDER BY id FOR UPDATE;
    SELECT * INTO v_new FROM wallet_addresses WHERE id = p_id AND network = 'duitnow';
    IF NOT FOUND THEN RETURN FALSE; END IF;
    IF v_new.is_active THEN RETURN TRUE; END IF;
    SELECT * INTO v_old FROM wallet_addresses WHERE network = 'duitnow' AND is_active;
    UPDATE wallet_addresses SET is_active = FALSE WHERE id = v_old.id;
    UPDATE wallet_addresses SET is_active = TRUE, updated_by = p_by, updated_by_email = p_email WHERE id = p_id;
    INSERT INTO wallet_address_audit (wallet_id, network, action, old_address, new_address, old_qr_path, new_qr_path,
        changed_by, changed_by_email, changed_by_name, ip_address, user_agent)
    VALUES (p_id, 'duitnow', 'used',
        CASE WHEN v_old.id IS NOT NULL THEN concat_ws(', ', v_old.bank_name, v_old.account_name, v_old.address) END,
        concat_ws(', ', v_new.bank_name, v_new.account_name, v_new.address), v_old.qr_path, v_new.qr_path,
        p_by, p_email, p_name, p_ip, p_agent);
    RETURN TRUE;
END $$;
REVOKE ALL ON FUNCTION public.use_duitnow_account(UUID, UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.use_duitnow_account(UUID, UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- A client could replace a signed certificate or a receipt already uploaded.
DO $$
BEGIN
    DROP POLICY IF EXISTS "agreements_owner_update" ON storage.objects;
EXCEPTION WHEN insufficient_privilege THEN
    RAISE WARNING 'Delete the storage policy "agreements_owner_update" in the dashboard, if it is there.';
END $$;

-- ------------------------------------------------------------
-- 2. Clients may not change protected columns on their own row.
--    SECURITY INVOKER on purpose: inside our SECURITY DEFINER
--    functions current_user is the owner, so those writes pass.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    col TEXT;
    old_row JSONB;
    new_row JSONB := to_jsonb(NEW);
BEGIN
    IF current_user NOT IN ('authenticated', 'anon') OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        -- Registration upserts run this trigger even when the row exists; the
        -- UPDATE branch then checks these same values against the stored row.
        FOREACH col IN ARRAY ARRAY['balance', 'balance_usd', 'profit'] LOOP
            IF COALESCE((new_row ->> col)::NUMERIC, 0) <> 0 THEN
                RAISE EXCEPTION 'not allowed to set %', col USING ERRCODE = '42501';
            END IF;
        END LOOP;
        IF COALESCE(NEW.role, 'User') <> 'User'
           OR COALESCE(NEW.is_verified, FALSE)
           OR COALESCE(NEW.kyc_status, 'Draft') NOT IN ('Draft', 'Pending')
           OR NEW.archived_at IS NOT NULL
           OR NEW.verified_at IS NOT NULL
           OR NEW.dividend_fund IS NOT NULL
           OR COALESCE(new_row ->> 'tier', 'Standard') NOT IN ('Standard', 'No Tier') THEN
            RAISE EXCEPTION 'not allowed to set protected profile fields' USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    old_row := to_jsonb(OLD);

    FOREACH col IN ARRAY ARRAY[
        'id', 'role', 'balance', 'balance_usd', 'profit', 'is_verified', 'verified_at',
        'is_deactivated', 'archived_at', 'tier', 'internal_remarks', 'created_at',
        'portfolio_platform_name', 'portfolio_account_id', 'dividend_fund'
    ] LOOP
        IF (old_row -> col) IS DISTINCT FROM (new_row -> col)
           AND NOT ((old_row ->> col) IS NULL AND (new_row ->> col) IN ('0', '0.00', 'false', 'User')) THEN
            RAISE EXCEPTION 'not allowed to change %', col USING ERRCODE = '42501';
        END IF;
    END LOOP;

    -- Set once at registration, then fixed.
    FOREACH col IN ARRAY ARRAY['email', 'username', 'referred_by', 'referred_by_username'] LOOP
        IF (old_row ->> col) IS NOT NULL AND (old_row -> col) IS DISTINCT FROM (new_row -> col) THEN
            RAISE EXCEPTION 'not allowed to change %', col USING ERRCODE = '42501';
        END IF;
    END LOOP;

    IF NEW.kyc_status IS DISTINCT FROM OLD.kyc_status THEN
        IF OLD.kyc_status = 'Verified' AND NEW.kyc_status = 'Draft' THEN
            NEW.kyc_status := OLD.kyc_status; -- form autosave must not undo a verification
        ELSIF NEW.kyc_status NOT IN ('Draft', 'Pending') THEN
            RAISE EXCEPTION 'not allowed to change kyc_status' USING ERRCODE = '42501';
        END IF;
    END IF;

    -- What staff are checking, or have checked, stays as it was submitted.
    IF OLD.kyc_status IN ('Pending', 'Verified') AND NEW.kyc_status = OLD.kyc_status THEN
        FOREACH col IN ARRAY ARRAY[
            'full_name', 'dob', 'bank_name', 'account_number', 'bank_account_holder',
            'bank_statement_url', 'kyc_id_front', 'kyc_id_back', 'kyc_data'
        ] LOOP
            IF (old_row -> col) IS DISTINCT FROM (new_row -> col) THEN
                RAISE EXCEPTION 'not allowed to change %', col USING ERRCODE = '42501';
            END IF;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS a_guard_profile_columns ON public.profiles;
CREATE TRIGGER a_guard_profile_columns
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_profile_columns();

-- ------------------------------------------------------------
-- 3. Security PIN: hashed, in a table no client can read.
--    Writing profiles.security_pin still works (registration, or
--    an admin reset in the SQL editor); the value is hashed and
--    the column is cleared in the same statement.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_pins (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    pin_hash TEXT NOT NULL,
    failed_attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ
);
ALTER TABLE public.user_pins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_pins FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.store_security_pin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
    IF NEW.security_pin IS NULL OR btrim(NEW.security_pin) = '' THEN
        RETURN NEW;
    END IF;

    IF auth.uid() = NEW.id AND EXISTS (SELECT 1 FROM public.user_pins WHERE user_id = NEW.id) THEN
        RAISE EXCEPTION 'security PIN is already set' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.user_pins (user_id, pin_hash)
    VALUES (NEW.id, crypt(btrim(NEW.security_pin), gen_salt('bf', 10)))
    ON CONFLICT (user_id) DO UPDATE
        SET pin_hash = EXCLUDED.pin_hash, failed_attempts = 0, locked_until = NULL;

    NEW.security_pin := NULL;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS b_store_security_pin ON public.profiles;
CREATE TRIGGER b_store_security_pin
    BEFORE INSERT OR UPDATE OF security_pin ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.store_security_pin();

UPDATE public.profiles SET security_pin = security_pin WHERE security_pin IS NOT NULL;

-- ------------------------------------------------------------
-- 4. Clients may only insert their own pending USD deposits
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_account()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND NOT COALESCE(is_deactivated, FALSE) AND archived_at IS NULL
    );
$$;
REVOKE ALL ON FUNCTION public.is_active_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_account() TO authenticated;

DROP POLICY IF EXISTS "transactions_self_insert" ON public.transactions;
CREATE POLICY "transactions_self_insert" ON public.transactions
    FOR INSERT WITH CHECK (
        public.is_admin()
        OR (
            user_id = auth.uid()
            AND type = 'Deposit'
            AND status = 'Pending'
            AND amount > 0
            AND original_currency = 'USD'
            AND original_currency_amount = amount
            AND public.is_active_account()
        )
    );

-- The rate for deposits: ringgit the client transfers for one US dollar.
-- KEEP IN STEP WITH depositRate in src/providers/SettingsProvider.tsx.
CREATE OR REPLACE FUNCTION public.deposit_usd_rate()
RETURNS NUMERIC
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT COALESCE((SELECT value::NUMERIC FROM public.platform_settings WHERE key = 'usd_to_myr_rate' AND value::NUMERIC > 0), 4.4)
         + COALESCE((SELECT value::NUMERIC FROM public.platform_settings WHERE key = 'forex_spread_rm' AND value::NUMERIC >= 0), 0.20);
$$;

-- Server clock and server rate only: a back-dated deposit would shorten the
-- lock-in, and a changed rate would show staff too low a ringgit amount.
CREATE OR REPLACE FUNCTION public.guard_client_deposit()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') AND NOT public.is_admin() THEN
        NEW.created_at := NOW();
        NEW.transfer_date := NOW();
        NEW.metadata := COALESCE(NEW.metadata, '{}'::jsonb)
            - ARRAY['is_adjustment', 'adjustment_category', 'adjustment_type', 'reason', 'is_penalty']
            || jsonb_build_object('forex_rate', public.deposit_usd_rate(),
                                  'amount_myr', ROUND(NEW.amount * public.deposit_usd_rate(), 2));
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS a_guard_client_deposit ON public.transactions;
CREATE TRIGGER a_guard_client_deposit
    BEFORE INSERT ON public.transactions
    FOR EACH ROW EXECUTE FUNCTION public.guard_client_deposit();

-- ------------------------------------------------------------
-- 5. Ledger rules. KEEP IN STEP WITH src/lib/ledger.ts and
--    src/lib/tierUtils.ts (tests/migration.test.mjs compares them).
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_usd_rate()
RETURNS NUMERIC
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT COALESCE(
        (SELECT value::NUMERIC FROM public.platform_settings WHERE key = 'usd_to_myr_rate' AND value::NUMERIC > 0),
        4.4
    );
$$;

CREATE OR REPLACE FUNCTION public.tier_for_amount(p_usd NUMERIC)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN p_usd >= 10000 THEN 'vvip'
        WHEN p_usd >= 5000 THEN 'platinum'
        WHEN p_usd >= 3000 THEN 'gold'
        WHEN p_usd >= 1 THEN 'silver'
        ELSE 'none'
    END;
$$;

-- All capital unlocks together, counted from the LATEST approved deposit:
-- 6 calendar months, or 12 for VVIP. Platinum clients choose 6 or 12 when they
-- deposit (metadata.lock_in_months). A new deposit cannot shorten a 12-month
-- lock-in that is still running; withdrawing the principal ends it.
CREATE OR REPLACE FUNCTION public.capital_unlock_at(p_user_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
    e RECORD;
    v_tier TEXT;
    v_last TIMESTAMP;
    v_long_until TIMESTAMP;
BEGIN
    FOR e IN
        SELECT * FROM (
            SELECT lower(t.type) = 'withdrawal' AS is_withdrawal,
                   (CASE WHEN lower(t.type) = 'withdrawal' THEN t.created_at
                         ELSE COALESCE(t.transfer_date, t.created_at) END) AT TIME ZONE 'UTC' AS at,
                   COALESCE(t.metadata ->> 'lock_in_months', '') = '12' AS chose_long
            FROM public.transactions t
            WHERE t.user_id = p_user_id
              AND (
                (
                    t.status IN ('Approved', 'Completed')
                    AND lower(t.type) IN ('deposit', 'adjustment')
                    AND lower(COALESCE(t.metadata ->> 'adjustment_category', '')) NOT IN ('dividend', 'profit', 'bonus')
                    AND COALESCE(t.metadata ->> 'adjustment_type', '') <> 'Decrease'
                    AND COALESCE(t.original_currency_amount, t.amount) > 0
                ) OR (
                    -- A client's own withdrawal. Staff corrections do not touch the lock-in.
                    lower(t.type) = 'withdrawal'
                    AND lower(COALESCE(t.metadata ->> 'withdrawal_source', '')) = 'capital'
                    AND t.status <> 'Rejected'
                )
              )
        ) events
        WHERE at IS NOT NULL
        ORDER BY at
    LOOP
        IF e.is_withdrawal THEN
            v_long_until := NULL;
        ELSE
            v_last := e.at;
            v_long_until := CASE WHEN e.chose_long OR v_long_until > e.at
                THEN e.at + INTERVAL '12 months' END;
        END IF;
    END LOOP;

    SELECT public.tier_for_amount(COALESCE(balance_usd, 0)) INTO v_tier FROM public.profiles WHERE id = p_user_id;
    RETURN (v_last + CASE
        WHEN v_tier = 'vvip' OR (v_tier = 'platinum' AND v_long_until IS NOT NULL) THEN INTERVAL '12 months'
        ELSE INTERVAL '6 months' END) AT TIME ZONE 'UTC';
END;
$$;

CREATE OR REPLACE FUNCTION public.withdrawable_dividends(p_user_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
    t RECORD;
    v_rate NUMERIC := public.current_usd_rate();
    v_profit NUMERIC := 0;
    v_amount NUMERIC;
    v_category TEXT;
    v_source TEXT;
BEGIN
    FOR t IN
        SELECT * FROM public.transactions WHERE user_id = p_user_id ORDER BY created_at, id
    LOOP
        v_category := lower(COALESCE(t.metadata ->> 'adjustment_category', ''));
        v_source := lower(COALESCE(t.metadata ->> 'withdrawal_source', ''));
        v_amount := COALESCE(t.original_currency_amount, t.amount / v_rate);

        IF lower(t.type) = 'withdrawal' THEN
            IF t.status <> 'Rejected' AND v_source <> 'capital' AND v_category <> 'capital' THEN
                v_profit := GREATEST(0, v_profit
                    - COALESCE((t.metadata ->> 'profit_portion')::NUMERIC, ABS(v_amount)));
            END IF;
        ELSIF t.status IN ('Approved', 'Completed') AND (
            lower(t.type) IN ('dividend', 'bonus')
            OR v_category IN ('dividend', 'bonus', 'profit')
            OR (v_category <> 'capital' AND lower(COALESCE(t.metadata ->> 'reason', '')) LIKE '%dividend%')
        ) THEN
            v_profit := GREATEST(0, v_profit + v_amount);
        END IF;
    END LOOP;
    RETURN ROUND(v_profit, 2);
END;
$$;

-- These take any user id, so only our own functions may call them.
REVOKE ALL ON FUNCTION public.capital_unlock_at(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.withdrawable_dividends(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_stamp()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'unauthorized: admin role required' USING ERRCODE = '42501';
    END IF;
    RETURN (
        SELECT jsonb_build_object(
            'processed_by_id', id,
            'processed_by_name', COALESCE(full_name, 'Admin'),
            'processed_by_email', email
        ) FROM public.profiles WHERE id = auth.uid()
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.new_ref(p_prefix TEXT)
RETURNS TEXT
LANGUAGE sql
VOLATILE
AS $$
    SELECT p_prefix || '-' || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 10));
$$;

-- ------------------------------------------------------------
-- 6. Client withdrawal request: PIN, limits, penalty, balance and
--    record in one transaction. Business errors are RETURNED, not
--    raised, so that the failed-PIN counter is saved.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_withdrawal(
    p_amount NUMERIC,
    p_source TEXT,
    p_method_id TEXT,
    p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_uid UUID := auth.uid();
    p public.profiles%ROWTYPE;
    v_pin public.user_pins%ROWTYPE;
    v_method public.withdrawal_methods%ROWTYPE;
    v_payout_label TEXT;
    v_payout JSONB; -- the account chosen now, even if the client edits it later
    v_amount NUMERIC := ROUND(p_amount, 2);
    v_unlock TIMESTAMPTZ;
    v_penalty NUMERIC := 0;
    v_net_rate NUMERIC;
    v_ref TEXT := public.new_ref('WDL');
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
    END IF;

    -- Locks the row: two requests at once cannot both spend the balance.
    SELECT * INTO p FROM public.profiles WHERE id = v_uid FOR UPDATE;
    IF NOT FOUND OR COALESCE(p.is_deactivated, FALSE) OR p.archived_at IS NOT NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'code', 'ACCOUNT_INACTIVE');
    END IF;
    IF p.kyc_status IS DISTINCT FROM 'Verified' THEN
        RETURN jsonb_build_object('ok', FALSE, 'code', 'KYC_REQUIRED');
    END IF;

    SELECT * INTO v_pin FROM public.user_pins WHERE user_id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', FALSE, 'code', 'PIN_NOT_SET');
    END IF;
    IF v_pin.locked_until > NOW() THEN
        RETURN jsonb_build_object('ok', FALSE, 'code', 'PIN_LOCKED');
    END IF;
    IF v_pin.pin_hash <> crypt(btrim(COALESCE(p_pin, '')), v_pin.pin_hash) THEN
        UPDATE public.user_pins
        SET failed_attempts = CASE WHEN failed_attempts >= 4 THEN 0 ELSE failed_attempts + 1 END,
            locked_until = CASE WHEN failed_attempts >= 4 THEN NOW() + INTERVAL '15 minutes' END
        WHERE user_id = v_uid;
        RETURN jsonb_build_object('ok', FALSE, 'code', 'PIN_INVALID');
    END IF;
    UPDATE public.user_pins SET failed_attempts = 0, locked_until = NULL WHERE user_id = v_uid;

    IF v_amount IS NULL OR v_amount <= 0 THEN
        RETURN jsonb_build_object('ok', FALSE, 'code', 'AMOUNT_INVALID');
    END IF;

    IF p_method_id = 'KYC_BANK' THEN
        IF COALESCE(p.bank_name, '') = '' OR COALESCE(p.account_number, '') = '' THEN
            RETURN jsonb_build_object('ok', FALSE, 'code', 'METHOD_INVALID');
        END IF;
        v_payout_label := p.bank_name || ' (' || p.account_number || ')';
        v_payout := jsonb_build_object('type', 'BANK', 'bank_name', p.bank_name,
            'account_number', p.account_number, 'bank_account_holder', p.bank_account_holder);
    ELSE
        SELECT * INTO v_method FROM public.withdrawal_methods
        WHERE id::TEXT = p_method_id AND user_id = v_uid AND type = 'BANK';
        IF NOT FOUND THEN
            RETURN jsonb_build_object('ok', FALSE, 'code', 'METHOD_INVALID');
        END IF;
        v_payout_label := v_method.bank_name || ' (' || v_method.account_number || ')';
        v_payout := to_jsonb(v_method) - ARRAY['id', 'user_id', 'is_default', 'created_at', 'updated_at'];
    END IF;

    -- The app shows and sends two decimals; an older balance may hold more.
    p.balance_usd := ROUND(COALESCE(p.balance_usd, 0), 2);

    IF p_source = 'Dividends' THEN
        IF v_amount > public.withdrawable_dividends(v_uid) THEN
            RETURN jsonb_build_object('ok', FALSE, 'code', 'INSUFFICIENT');
        END IF;
        UPDATE public.profiles SET profit = GREATEST(0, COALESCE(profit, 0) - v_amount) WHERE id = v_uid;
    ELSIF p_source = 'Capital' THEN
        IF v_amount > p.balance_usd THEN
            RETURN jsonb_build_object('ok', FALSE, 'code', 'INSUFFICIENT');
        END IF;
        v_unlock := public.capital_unlock_at(v_uid);
        IF v_unlock > NOW() THEN
            IF v_amount <> p.balance_usd THEN
                RETURN jsonb_build_object('ok', FALSE, 'code', 'LOCKED_PARTIAL', 'unlock_at', v_unlock);
            END IF;
            v_penalty := ROUND(v_amount * 0.4, 2);
        END IF;
        UPDATE public.profiles SET balance_usd = p.balance_usd - v_amount WHERE id = v_uid;
    ELSE
        RETURN jsonb_build_object('ok', FALSE, 'code', 'SOURCE_INVALID');
    END IF;

    v_net_rate := GREATEST(0, public.current_usd_rate() - COALESCE(
        (SELECT value::NUMERIC FROM public.platform_settings WHERE key = 'forex_spread_rm'), 0.20));

    INSERT INTO public.transactions
        (user_id, type, amount, status, ref_id, original_currency, original_currency_amount, metadata)
    VALUES (
        v_uid, 'Withdrawal', -v_amount, 'Pending', v_ref, 'USD', v_amount,
        jsonb_build_object(
            'withdrawal_source', p_source,
            'payout_method', v_payout_label,
            'method_details', v_payout,
            'forex_rate', v_net_rate,
            'original_request_amount_usd', v_amount,
            'final_payout_usd', v_amount - v_penalty,
            'final_payout_rm', ROUND((v_amount - v_penalty) * v_net_rate, 2)
        ) || CASE WHEN v_penalty > 0 THEN jsonb_build_object(
            'penalty_applied', TRUE,
            'penalty_rate', '40%',
            'penalty_amount_usd', v_penalty,
            'penalty_amount', ROUND(v_penalty * v_net_rate, 2)
        ) ELSE '{}'::jsonb END
    );

    RETURN jsonb_build_object('ok', TRUE, 'ref_id', v_ref, 'amount_usd', v_amount,
        'penalty_usd', v_penalty, 'payout_usd', v_amount - v_penalty);
END;
$$;

-- ------------------------------------------------------------
-- 7. Admin money actions, each one database transaction
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_approve_deposit(p_tx_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stamp JSONB := public.admin_stamp();
    v_rate NUMERIC := public.current_usd_rate();
    v_tx public.transactions%ROWTYPE;
BEGIN
    UPDATE public.transactions
    SET status = 'Approved',
        metadata = COALESCE(metadata, '{}'::jsonb) || v_stamp || jsonb_build_object('approved_at', NOW())
    WHERE id = p_tx_id AND type = 'Deposit' AND status = 'Pending'
    RETURNING * INTO v_tx;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'This deposit is no longer pending.';
    END IF;

    UPDATE public.profiles
    SET balance_usd = COALESCE(balance_usd, balance / v_rate, 0)
            + COALESCE(v_tx.original_currency_amount, v_tx.amount / v_rate),
        balance = 0
    WHERE id = v_tx.user_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Client profile not found.';
    END IF;
END;
$$;

-- The old function changed the status without crediting anyone.
CREATE OR REPLACE FUNCTION public.approve_deposit(p_tx_id UUID, p_user_id UUID, p_amount NUMERIC)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.admin_approve_deposit(p_tx_id);
$$;

CREATE OR REPLACE FUNCTION public.admin_reject_deposit(p_tx_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stamp JSONB := public.admin_stamp();
BEGIN
    UPDATE public.transactions
    SET status = 'Rejected',
        metadata = COALESCE(metadata, '{}'::jsonb) || v_stamp
            || jsonb_build_object('reason', p_reason, 'rejected_at', NOW())
    WHERE id = p_tx_id AND type = 'Deposit' AND status = 'Pending';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'This deposit is no longer pending.';
    END IF;
END;
$$;

-- The balance was deducted and the penalty fixed when the client submitted;
-- accepting must not calculate it again.
CREATE OR REPLACE FUNCTION public.admin_accept_withdrawal(p_tx_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stamp JSONB := public.admin_stamp();
    v_rate NUMERIC := public.current_usd_rate();
    v_tx public.transactions%ROWTYPE;
    v_gross NUMERIC;
    v_penalty NUMERIC;
    v_net_rate NUMERIC;
BEGIN
    SELECT * INTO v_tx FROM public.transactions
    WHERE id = p_tx_id AND type = 'Withdrawal' AND status = 'Pending' FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'This withdrawal is no longer pending.';
    END IF;

    v_gross := ABS(COALESCE(v_tx.original_currency_amount, v_tx.amount / v_rate));
    -- original_usd_penalty is what requests made before this migration stored.
    v_penalty := COALESCE((v_tx.metadata ->> 'penalty_amount_usd')::NUMERIC,
                          (v_tx.metadata ->> 'original_usd_penalty')::NUMERIC, 0);
    v_net_rate := COALESCE((v_tx.metadata ->> 'forex_rate')::NUMERIC, v_rate);

    UPDATE public.transactions
    SET status = 'Pending Release',
        metadata = COALESCE(metadata, '{}'::jsonb) || v_stamp || jsonb_build_object(
            'original_request_amount_usd', v_gross,
            'penalty_applied', v_penalty > 0,
            'penalty_amount_usd', v_penalty,
            'final_payout_usd', v_gross - v_penalty,
            'final_payout_rm', ROUND((v_gross - v_penalty) * v_net_rate, 2),
            'approved_by_name', v_stamp -> 'processed_by_name', -- a later rejection replaces processed_by_name
            'approved_at', NOW())
    WHERE id = p_tx_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_release_withdrawal(p_tx_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stamp JSONB := public.admin_stamp();
BEGIN
    UPDATE public.transactions
    SET status = 'Completed',
        metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
            'released_by_id', v_stamp -> 'processed_by_id',
            'released_by_name', v_stamp -> 'processed_by_name',
            'released_at', NOW(),
            'completed_at', NOW())
    WHERE id = p_tx_id AND type = 'Withdrawal' AND status = 'Pending Release';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'This withdrawal is not awaiting release.';
    END IF;

    -- Older versions stored the penalty as a separate linked row.
    UPDATE public.transactions
    SET status = 'Completed',
        metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('released_at', NOW(), 'completed_at', NOW())
    WHERE type = 'Withdrawal' AND status = 'Pending Release'
      AND metadata ->> 'parent_withdrawal_id' = p_tx_id::TEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reject_withdrawal(p_tx_id UUID, p_reason TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stamp JSONB := public.admin_stamp();
    v_tx public.transactions%ROWTYPE;
    v_refund NUMERIC;
    v_capital BOOLEAN;
BEGIN
    UPDATE public.transactions
    SET status = 'Rejected',
        metadata = COALESCE(metadata, '{}'::jsonb) || v_stamp
            || jsonb_build_object('reason', p_reason, 'rejected_at', NOW())
    WHERE id = p_tx_id AND type = 'Withdrawal' AND status IN ('Pending', 'Pending Release')
    RETURNING * INTO v_tx;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'This withdrawal can no longer be rejected.';
    END IF;

    v_refund := ABS(COALESCE(v_tx.original_currency_amount, v_tx.amount / public.current_usd_rate()));
    v_capital := v_tx.metadata ->> 'withdrawal_source' = 'Capital';

    UPDATE public.profiles
    SET balance_usd = COALESCE(balance_usd, 0) + CASE WHEN v_capital THEN v_refund ELSE 0 END,
        profit = COALESCE(profit, 0) + CASE WHEN v_capital THEN 0 ELSE v_refund END
    WHERE id = v_tx.user_id;

    RETURN CASE WHEN v_capital THEN 'Capital' ELSE 'Dividends' END;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_adjust_balance(
    p_user_id UUID,
    p_amount NUMERIC,
    p_kind TEXT,
    p_reason TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stamp JSONB := public.admin_stamp();
    v_rate NUMERIC := public.current_usd_rate();
    v_amount NUMERIC := ROUND(p_amount, 2);
    p public.profiles%ROWTYPE;
    v_type TEXT;
    v_category TEXT;
BEGIN
    IF COALESCE(v_amount, 0) = 0 THEN
        RAISE EXCEPTION 'Enter an amount other than zero.';
    END IF;
    IF btrim(COALESCE(p_reason, '')) = '' THEN
        RAISE EXCEPTION 'A reason is required.';
    END IF;

    SELECT * INTO p FROM public.profiles WHERE id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Client profile not found.';
    END IF;

    IF p_kind = 'profit' THEN
        IF v_amount < 0 AND public.withdrawable_dividends(p_user_id) + v_amount < 0 THEN
            RAISE EXCEPTION 'The dividend balance cannot go below zero.';
        END IF;
        v_category := CASE WHEN p_reason ILIKE '%bonus%' THEN 'Bonus' ELSE 'Dividend' END;
        v_type := v_category;
        UPDATE public.profiles SET profit = GREATEST(0, COALESCE(profit, 0) + v_amount) WHERE id = p_user_id;
    ELSIF p_kind = 'balance' THEN
        IF COALESCE(p.balance_usd, p.balance / v_rate, 0) + v_amount < 0 THEN
            RAISE EXCEPTION 'The capital balance cannot go below zero.';
        END IF;
        v_category := 'Capital';
        v_type := CASE WHEN v_amount > 0 THEN 'Deposit' ELSE 'Withdrawal' END;
        UPDATE public.profiles
        SET balance_usd = COALESCE(balance_usd, balance / v_rate, 0) + v_amount, balance = 0
        WHERE id = p_user_id;
    ELSE
        RAISE EXCEPTION 'Unknown adjustment type.';
    END IF;

    INSERT INTO public.transactions
        (user_id, type, amount, status, ref_id, original_currency, original_currency_amount, metadata)
    VALUES (
        p_user_id, v_type, v_amount, 'Approved', public.new_ref(upper(left(v_type, 3))), 'USD', v_amount,
        v_stamp || jsonb_build_object(
            'is_adjustment', TRUE,
            'adjustment_category', v_category,
            'adjustment_type', CASE WHEN v_amount > 0 THEN 'Increase' ELSE 'Decrease' END,
            'reason', p_reason,
            'description', p_reason,
            'original_usd_amount', v_amount,
            'forex_rate', v_rate)
    );
END;
$$;

-- ------------------------------------------------------------
-- 8. Monthly dividends: at most one run per calendar month
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dividend_runs (
    month DATE PRIMARY KEY CHECK (month = date_trunc('month', month)::DATE),
    rates JSONB NOT NULL,
    client_count INT NOT NULL,
    total_usd NUMERIC(18, 2) NOT NULL,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.dividend_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dividend_runs_admin_read" ON public.dividend_runs;
CREATE POLICY "dividend_runs_admin_read" ON public.dividend_runs
    FOR SELECT USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.admin_preview_dividends(p_rates JSONB)
RETURNS TABLE (user_id UUID, full_name TEXT, tier TEXT, balance_usd NUMERIC, rate NUMERIC, dividend_usd NUMERIC)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
    PERFORM public.admin_stamp();

    IF COALESCE((p_rates ->> 'silver')::NUMERIC, 0) <> 0.03
       OR COALESCE((p_rates ->> 'gold')::NUMERIC, 0) NOT BETWEEN 0.03 AND 0.05
       OR COALESCE((p_rates ->> 'platinum')::NUMERIC, 0) <> 0.05
       OR COALESCE((p_rates ->> 'vvip')::NUMERIC, 0) <> 0.06 THEN
        RAISE EXCEPTION 'Dividend rates are outside the published tier rates.';
    END IF;

    RETURN QUERY
    SELECT c.id, c.full_name, c.tier_id, c.balance_usd, (p_rates ->> c.tier_id)::NUMERIC,
           ROUND(c.balance_usd * (p_rates ->> c.tier_id)::NUMERIC, 2)
    FROM (
        -- profiles.tier is a manual override that exists only on some databases.
        SELECT p.id, p.full_name, p.balance_usd,
               CASE WHEN lower(to_jsonb(p) ->> 'tier') IN ('silver', 'gold', 'platinum', 'vvip')
                    THEN lower(to_jsonb(p) ->> 'tier')
                    ELSE public.tier_for_amount(p.balance_usd) END AS tier_id
        FROM public.profiles p
        WHERE p.balance_usd >= 1 AND p.archived_at IS NULL AND NOT COALESCE(p.is_deactivated, FALSE)
    ) c
    ORDER BY c.full_name, c.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_run_dividends(
    p_month DATE,
    p_rates JSONB,
    p_expected_total NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stamp JSONB := public.admin_stamp();
    v_month DATE := date_trunc('month', p_month)::DATE;
    v_label TEXT := to_char(p_month, 'YYYY-MM');
    v_count INT;
    v_total NUMERIC;
    r RECORD;
BEGIN
    IF v_month > (NOW() AT TIME ZONE 'Asia/Kuala_Lumpur')::DATE THEN
        RAISE EXCEPTION 'Dividends cannot be paid for a future month.';
    END IF;

    -- Blocks balance changes and a second run until this one finishes.
    LOCK TABLE public.dividend_runs IN EXCLUSIVE MODE;
    PERFORM 1 FROM public.profiles ORDER BY id FOR UPDATE;

    IF EXISTS (SELECT 1 FROM public.dividend_runs WHERE month = v_month)
       OR EXISTS (
            SELECT 1 FROM public.transactions
            WHERE type = 'Dividend' AND metadata ->> 'reason' LIKE 'Monthly Dividend Distribution%'
              AND date_trunc('month', created_at AT TIME ZONE 'UTC')::DATE = v_month
       ) THEN
        RAISE EXCEPTION 'Dividends for % have already been paid.', v_label;
    END IF;

    SELECT COUNT(*), COALESCE(SUM(dividend_usd), 0) INTO v_count, v_total
    FROM public.admin_preview_dividends(p_rates);
    IF v_count = 0 THEN
        RAISE EXCEPTION 'No client has an eligible balance.';
    END IF;
    IF v_total <> ROUND(p_expected_total, 2) THEN
        RAISE EXCEPTION 'Balances changed since the preview. Preview again before paying.';
    END IF;

    FOR r IN SELECT * FROM public.admin_preview_dividends(p_rates) LOOP
        UPDATE public.profiles SET profit = COALESCE(profit, 0) + r.dividend_usd WHERE id = r.user_id;
        INSERT INTO public.transactions
            (user_id, type, amount, status, ref_id, original_currency, original_currency_amount, metadata)
        VALUES (r.user_id, 'Dividend', r.dividend_usd, 'Approved', public.new_ref('DIV'), 'USD', r.dividend_usd,
            v_stamp || jsonb_build_object(
                'is_adjustment', TRUE,
                'adjustment_category', 'Dividend',
                'adjustment_type', 'Increase',
                'dividend_month', v_label,
                'tier', r.tier,
                'dividend_rate', r.rate,
                'reason', 'Monthly dividend ' || v_label,
                'description', 'Monthly dividend ' || v_label));
    END LOOP;

    INSERT INTO public.dividend_runs (month, rates, client_count, total_usd, created_by)
    VALUES (v_month, p_rates, v_count, v_total, auth.uid());

    RETURN jsonb_build_object('client_count', v_count, 'total_usd', v_total);
END;
$$;

-- ------------------------------------------------------------
-- 9. Fund profit distribution: record and client dividends together
-- ------------------------------------------------------------
ALTER TABLE public.fund_transactions DROP CONSTRAINT IF EXISTS fund_transactions_transaction_type_check;
ALTER TABLE public.fund_transactions ADD CONSTRAINT fund_transactions_transaction_type_check
    CHECK (transaction_type IN ('allocation', 'return', 'loss', 'reallocation', 'withdrawal', 'distribution'));

CREATE OR REPLACE FUNCTION public.admin_distribute_fund(p_fund_type TEXT, p_amount NUMERIC)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stamp JSONB := public.admin_stamp();
    v_label TEXT := CASE p_fund_type
        WHEN 'forex' THEN 'Forex Trading' WHEN 'stock' THEN 'Stock Trading' WHEN 'other' THEN 'Other Investments' END;
    v_amount NUMERIC := ROUND(p_amount, 2);
    v_aum NUMERIC;
    v_count INT;
    v_left NUMERIC;
    v_share NUMERIC;
    v_n INT := 0;
    r RECORD;
BEGIN
    IF v_label IS NULL OR COALESCE(v_amount, 0) <= 0 THEN
        RAISE EXCEPTION 'Enter a fund and an amount above zero.';
    END IF;

    PERFORM 1 FROM public.profiles WHERE dividend_fund = v_label ORDER BY id FOR UPDATE;
    SELECT SUM(balance_usd), COUNT(*) INTO v_aum, v_count FROM public.profiles
    WHERE dividend_fund = v_label AND balance_usd > 0 AND archived_at IS NULL AND NOT COALESCE(is_deactivated, FALSE);
    IF v_count = 0 THEN
        RAISE EXCEPTION 'No active client with a balance is assigned to this fund.';
    END IF;

    INSERT INTO public.fund_transactions (fund_type, transaction_type, amount_usd, description, created_by)
    VALUES (p_fund_type, 'distribution', v_amount, 'Profit distribution to ' || v_count || ' investors', auth.uid());

    v_left := v_amount;
    FOR r IN
        SELECT id, balance_usd FROM public.profiles
        WHERE dividend_fund = v_label AND balance_usd > 0 AND archived_at IS NULL AND NOT COALESCE(is_deactivated, FALSE)
        ORDER BY balance_usd, id
    LOOP
        v_n := v_n + 1;
        -- The largest holder comes last and takes the rounding difference.
        v_share := CASE WHEN v_n = v_count THEN v_left ELSE TRUNC(v_amount * r.balance_usd / v_aum, 2) END;
        v_left := v_left - v_share;
        CONTINUE WHEN v_share <= 0;
        UPDATE public.profiles SET profit = COALESCE(profit, 0) + v_share WHERE id = r.id;
        INSERT INTO public.transactions
            (user_id, type, amount, status, ref_id, original_currency, original_currency_amount, metadata)
        VALUES (r.id, 'Dividend', v_share, 'Approved', public.new_ref('DIV'), 'USD', v_share,
            v_stamp || jsonb_build_object(
                'is_adjustment', TRUE, 'adjustment_category', 'Dividend', 'adjustment_type', 'Increase',
                'reason', 'Profit distribution: ' || v_label,
                'description', 'Profit distribution: ' || v_label));
    END LOOP;
    RETURN v_count;
END;
$$;

-- ------------------------------------------------------------
-- 10. Payment gateway: one credit per gateway reference
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gateway_payments (
    ref_id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount_myr NUMERIC(18, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.gateway_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "gateway_payments_admin_read" ON public.gateway_payments;
CREATE POLICY "gateway_payments_admin_read" ON public.gateway_payments
    FOR SELECT USING (public.is_admin());

-- Payments the old callback already credited: a late repeat must not credit them again.
INSERT INTO public.gateway_payments (ref_id, user_id, amount_myr)
SELECT t.ref_id, t.user_id, ABS(t.amount) FROM public.transactions t JOIN public.profiles p ON p.id = t.user_id
WHERE t.type = 'Deposit' AND t.ref_id IS NOT NULL AND t.metadata ->> 'description' LIKE 'Automated Deposit%'
ON CONFLICT (ref_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.gateway_credit_deposit(p_user_id UUID, p_amount_myr NUMERIC, p_ref TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rate NUMERIC := public.current_usd_rate();
    v_usd NUMERIC := ROUND(p_amount_myr / public.current_usd_rate(), 2);
BEGIN
    IF btrim(COALESCE(p_ref, '')) = '' OR COALESCE(p_amount_myr, 0) <= 0 THEN
        RAISE EXCEPTION 'reference and positive amount required';
    END IF;

    INSERT INTO public.gateway_payments (ref_id, user_id, amount_myr)
    VALUES (p_ref, p_user_id, p_amount_myr) ON CONFLICT (ref_id) DO NOTHING;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('credited', FALSE, 'amount_usd', v_usd);
    END IF;

    UPDATE public.profiles
    SET balance_usd = COALESCE(balance_usd, balance / v_rate, 0) + v_usd, balance = 0
    WHERE id = p_user_id;

    INSERT INTO public.transactions
        (user_id, type, amount, status, ref_id, original_currency, original_currency_amount, transfer_date, metadata)
    VALUES (p_user_id, 'Deposit', v_usd, 'Approved', p_ref, 'USD', v_usd, NOW(), jsonb_build_object(
        'payment_method', 'bank', 'amount_myr', p_amount_myr, 'forex_rate', v_rate,
        'description', 'Automated deposit (RM ' || p_amount_myr || ')'));

    RETURN jsonb_build_object('credited', TRUE, 'amount_usd', v_usd);
END;
$$;

-- ------------------------------------------------------------
-- 11. Portfolio passwords, encrypted in Supabase Vault
-- ------------------------------------------------------------
DO $$
BEGIN
    IF to_regprocedure('vault.create_secret(text, text, text, uuid)') IS NULL THEN
        CREATE EXTENSION supabase_vault CASCADE;
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.store_portfolio_password(p_user_id UUID, p_password TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_name TEXT := 'portfolio_password:' || p_user_id;
    v_id UUID;
BEGIN
    SELECT id INTO v_id FROM vault.secrets WHERE name = v_name;
    IF v_id IS NULL THEN
        PERFORM vault.create_secret(p_password, v_name);
    ELSE
        PERFORM vault.update_secret(v_id, p_password);
    END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.store_portfolio_password(UUID, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_portfolio_password(p_user_id UUID, p_password TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.admin_stamp(); -- refuses anyone but an active admin
    IF COALESCE(p_password, '') = '' THEN
        RAISE EXCEPTION 'Enter a password.';
    END IF;
    PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Client not found.';
    END IF;
    PERFORM public.store_portfolio_password(p_user_id, p_password);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_portfolio_password(p_user_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.admin_stamp();
    RETURN (SELECT decrypted_secret FROM vault.decrypted_secrets
            WHERE name = 'portfolio_password:' || p_user_id);
END;
$$;

-- Existing passwords: encrypt, read back, and only then drop the plain text.
DO $$
DECLARE
    r RECORD;
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
               AND table_name = 'profiles' AND column_name = 'portfolio_account_password') THEN
        FOR r IN EXECUTE 'SELECT id, portfolio_account_password AS pw FROM public.profiles
                          WHERE portfolio_account_password <> ''''' LOOP
            PERFORM public.store_portfolio_password(r.id, r.pw);
            IF (SELECT decrypted_secret FROM vault.decrypted_secrets
                WHERE name = 'portfolio_password:' || r.id) IS DISTINCT FROM r.pw THEN
                RAISE EXCEPTION 'Vault did not return the password stored for %', r.id;
            END IF;
        END LOOP;
        ALTER TABLE public.profiles DROP COLUMN portfolio_account_password;
    END IF;
END $$;

-- ------------------------------------------------------------
-- 11b. Exchange rate and spread: changed together, always recorded
-- ------------------------------------------------------------
ALTER TABLE public.forex_history
    ADD COLUMN IF NOT EXISTS old_spread NUMERIC(10, 4),
    ADD COLUMN IF NOT EXISTS new_spread NUMERIC(10, 4);

CREATE OR REPLACE FUNCTION public.admin_set_exchange_rate(p_rate NUMERIC, p_spread NUMERIC)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rate NUMERIC := ROUND(p_rate, 4);
    v_spread NUMERIC := ROUND(p_spread, 4);
    v_old_rate NUMERIC;
    v_old_spread NUMERIC;
BEGIN
    PERFORM public.admin_stamp();
    IF v_rate IS NULL OR v_spread IS NULL OR v_spread < 0 OR v_rate <= v_spread OR v_rate >= 1000 THEN
        RAISE EXCEPTION 'The rate must be higher than the spread, and the spread cannot be negative.';
    END IF;

    INSERT INTO public.platform_settings (key, value) VALUES ('usd_to_myr_rate', '4.4'), ('forex_spread_rm', '0.20')
    ON CONFLICT (key) DO NOTHING;
    -- One change at a time, so each record starts where the last one ended.
    PERFORM 1 FROM public.platform_settings WHERE key IN ('usd_to_myr_rate', 'forex_spread_rm') ORDER BY key FOR UPDATE;
    SELECT value::NUMERIC INTO v_old_rate FROM public.platform_settings WHERE key = 'usd_to_myr_rate';
    SELECT value::NUMERIC INTO v_old_spread FROM public.platform_settings WHERE key = 'forex_spread_rm';
    IF v_rate = v_old_rate AND v_spread = v_old_spread THEN
        RAISE EXCEPTION 'The rate and spread have not changed.';
    END IF;

    UPDATE public.platform_settings SET value = v_rate::TEXT, updated_at = NOW() WHERE key = 'usd_to_myr_rate';
    UPDATE public.platform_settings SET value = v_spread::TEXT, updated_at = NOW() WHERE key = 'forex_spread_rm';
    INSERT INTO public.forex_history (old_rate, new_rate, old_spread, new_spread, changed_by)
    VALUES (v_old_rate, v_rate, v_old_spread, v_spread, auth.uid());
END;
$$;

-- ------------------------------------------------------------
-- 12. Who may call what
-- ------------------------------------------------------------
DO $$
DECLARE
    fn TEXT;
BEGIN
    FOREACH fn IN ARRAY ARRAY[
        'request_withdrawal(NUMERIC, TEXT, TEXT, TEXT)',
        'admin_approve_deposit(UUID)',
        'approve_deposit(UUID, UUID, NUMERIC)',
        'admin_reject_deposit(UUID, TEXT)',
        'admin_accept_withdrawal(UUID)',
        'admin_release_withdrawal(UUID)',
        'admin_reject_withdrawal(UUID, TEXT)',
        'admin_adjust_balance(UUID, NUMERIC, TEXT, TEXT)',
        'admin_preview_dividends(JSONB)',
        'admin_run_dividends(DATE, JSONB, NUMERIC)',
        'admin_distribute_fund(TEXT, NUMERIC)',
        'admin_set_exchange_rate(NUMERIC, NUMERIC)',
        'admin_set_portfolio_password(UUID, TEXT)',
        'admin_get_portfolio_password(UUID)'
    ] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', fn);
    END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.admin_stamp() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.store_security_pin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gateway_credit_deposit(UUID, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_credit_deposit(UUID, NUMERIC, TEXT) TO service_role;

-- ------------------------------------------------------------
-- Clients could never open their own fund: "fund_account_id = id" compared
-- the member row with itself. Skipped where the fund tables do not exist.
-- ------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'fund_accounts' AND column_name = 'deleted_at') THEN
        DROP POLICY IF EXISTS "fund_accounts_user_read" ON public.fund_accounts;
        CREATE POLICY "fund_accounts_user_read" ON public.fund_accounts
            FOR SELECT USING (
                deleted_at IS NULL
                AND EXISTS (
                    SELECT 1 FROM public.fund_account_members m
                    WHERE m.fund_account_id = fund_accounts.id AND m.user_id = auth.uid()
                )
            );
        DROP POLICY IF EXISTS "fund_account_performance_user_read" ON public.fund_account_performance;
        CREATE POLICY "fund_account_performance_user_read" ON public.fund_account_performance
            FOR SELECT USING (
                is_deleted IS NOT TRUE
                AND EXISTS (
                    SELECT 1 FROM public.fund_account_members m
                    WHERE m.fund_account_id = fund_account_performance.fund_account_id AND m.user_id = auth.uid()
                )
            );
        DROP POLICY IF EXISTS "fund_account_members_user_read" ON public.fund_account_members;
        CREATE POLICY "fund_account_members_user_read" ON public.fund_account_members
            FOR SELECT USING (user_id = auth.uid());
        -- Staff read and write through these; a suspended one loses both.
        DROP POLICY IF EXISTS "fund_accounts_admin_write" ON public.fund_accounts;
        CREATE POLICY "fund_accounts_admin_write" ON public.fund_accounts FOR ALL USING (public.is_admin());
        DROP POLICY IF EXISTS "fund_account_performance_admin_write" ON public.fund_account_performance;
        CREATE POLICY "fund_account_performance_admin_write" ON public.fund_account_performance FOR ALL USING (public.is_admin());
        DROP POLICY IF EXISTS "fund_account_members_admin_write" ON public.fund_account_members;
        CREATE POLICY "fund_account_members_admin_write" ON public.fund_account_members FOR ALL USING (public.is_admin());
    END IF;
END;
$$;

-- ------------------------------------------------------------
-- A client has one main withdrawal account at most. With none chosen,
-- the app uses the bank account from the identity check.
-- ------------------------------------------------------------
UPDATE public.withdrawal_methods m SET is_default = FALSE
WHERE is_default AND id <> (SELECT id FROM public.withdrawal_methods
    WHERE user_id = m.user_id AND is_default ORDER BY created_at DESC, id LIMIT 1);

CREATE OR REPLACE FUNCTION public.keep_one_main_withdrawal_method()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    UPDATE public.withdrawal_methods SET is_default = FALSE
    WHERE user_id = NEW.user_id AND id <> NEW.id AND is_default;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS one_main_withdrawal_method ON public.withdrawal_methods;
CREATE TRIGGER one_main_withdrawal_method
    AFTER INSERT OR UPDATE OF is_default ON public.withdrawal_methods
    FOR EACH ROW WHEN (NEW.is_default) EXECUTE FUNCTION public.keep_one_main_withdrawal_method();

COMMIT;

-- ============================================================
-- REVIEW — the old holes were open to the public. Check these by
-- hand; nothing below changes data.
-- ============================================================
-- Every admin should be someone you know:
--   SELECT id, email, full_name, created_at FROM profiles WHERE role = 'admin';
-- Approved money rows with no admin recorded on them:
--   SELECT * FROM transactions WHERE status IN ('Approved','Completed')
--     AND type <> 'Audit' AND metadata->>'processed_by_id' IS NULL ORDER BY created_at DESC;
-- Verified clients that an old reactivation reset to Pending:
--   SELECT id, email FROM profiles WHERE is_verified AND kyc_status = 'Pending';

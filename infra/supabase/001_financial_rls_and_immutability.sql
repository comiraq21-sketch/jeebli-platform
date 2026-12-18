-- ==============================================================================
-- JEEBLI | جيبلي — Supabase PostgreSQL Financial Security, RLS & Ledger Immutability
-- ==============================================================================
-- Enforces:
--   * Requirement 2: Clients/Riders CANNOT mutate balances or financial tables directly.
--   * Requirement 5: Immutable append-only `wallets_ledger` enforced at DB trigger level.
--   * Requirement 7: Strict Row Level Security (RLS) on all financial tables.
--   * Requirement 8: Supabase Realtime publication strictly for read-only display sync.
--
-- Apply this migration on Supabase PostgreSQL after running `python manage.py migrate`.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. IMMUTABLE FINANCIAL LEDGER TRIGGER (BLOCKS UPDATE AND DELETE AT DB ENGINE LEVEL)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_wallet_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'wallets_ledger is an immutable append-only financial ledger: % is prohibited.', TG_OP
        USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_wallets_ledger_immutable ON public.wallets_ledger;
CREATE TRIGGER trg_wallets_ledger_immutable
    BEFORE UPDATE OR DELETE ON public.wallets_ledger
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_wallet_ledger_mutation();

-- ------------------------------------------------------------------------------
-- 2. REVOKE ALL DIRECT CLIENT WRITE PRIVILEGES (anon & authenticated)
--    All financial mutations MUST execute exclusively through the Django Backend.
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
    financial_tables TEXT[] := ARRAY[
        'wallets_wallets',
        'wallets_ledger',
        'wallets_topup_requests',
        'wallets_payment_transactions',
        'wallets_idempotency_records',
        'wallets_settlements',
        'wallets_merchant_payouts',
        'wallets_reconciliations',
        'billing_commission_entries',
        'billing_subscription_payments'
    ];
BEGIN
    FOREACH tbl IN ARRAY financial_tables LOOP
        IF to_regclass('public.' || tbl) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
            EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
                EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', tbl);
            END IF;
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM authenticated;', tbl);
            END IF;
        END IF;
    END LOOP;
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. READ-ONLY ROW LEVEL SECURITY POLICIES FOR `authenticated` USERS
--    Users may ONLY read their own financial records (display & Realtime sync).
--    Platform admin/backend tables remain completely inaccessible to clients.
-- ------------------------------------------------------------------------------

-- 3.1 wallets_wallets: owner can SELECT own wallet only
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
       AND to_regclass('public.wallets_wallets') IS NOT NULL THEN
        GRANT SELECT ON TABLE public.wallets_wallets TO authenticated;
        DROP POLICY IF EXISTS wallets_select_own ON public.wallets_wallets;
        CREATE POLICY wallets_select_own
            ON public.wallets_wallets
            FOR SELECT
            TO authenticated
            USING (owner_user_id IS NOT NULL AND owner_user_id::text = auth.uid()::text);
    END IF;
END;
$$;

-- 3.2 wallets_ledger: owner can SELECT own wallet ledger entries only (read-only)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
       AND to_regclass('public.wallets_ledger') IS NOT NULL THEN
        GRANT SELECT ON TABLE public.wallets_ledger TO authenticated;
        DROP POLICY IF EXISTS ledger_select_own ON public.wallets_ledger;
        CREATE POLICY ledger_select_own
            ON public.wallets_ledger
            FOR SELECT
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1
                    FROM public.wallets_wallets w
                    WHERE w.id = wallets_ledger.wallet_id
                      AND w.owner_user_id IS NOT NULL
                      AND w.owner_user_id::text = auth.uid()::text
                )
            );
    END IF;
END;
$$;

-- 3.3 wallets_topup_requests: owner can SELECT own top-up requests only
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
       AND to_regclass('public.wallets_topup_requests') IS NOT NULL THEN
        GRANT SELECT ON TABLE public.wallets_topup_requests TO authenticated;
        DROP POLICY IF EXISTS topups_select_own ON public.wallets_topup_requests;
        CREATE POLICY topups_select_own
            ON public.wallets_topup_requests
            FOR SELECT
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1
                    FROM public.wallets_wallets w
                    WHERE w.id = wallets_topup_requests.wallet_id
                      AND w.owner_user_id IS NOT NULL
                      AND w.owner_user_id::text = auth.uid()::text
                )
            );
    END IF;
END;
$$;

-- 3.4 wallets_payment_transactions: owner can SELECT own electronic payments only
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
       AND to_regclass('public.wallets_payment_transactions') IS NOT NULL THEN
        GRANT SELECT ON TABLE public.wallets_payment_transactions TO authenticated;
        DROP POLICY IF EXISTS payments_select_own ON public.wallets_payment_transactions;
        CREATE POLICY payments_select_own
            ON public.wallets_payment_transactions
            FOR SELECT
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1
                    FROM public.wallets_wallets w
                    WHERE w.id = wallets_payment_transactions.wallet_id
                      AND w.owner_user_id IS NOT NULL
                      AND w.owner_user_id::text = auth.uid()::text
                )
            );
    END IF;
END;
$$;

-- 3.5 Backend service_role bypass policies (Django backend connects as service_role / postgres owner)
DO $$
DECLARE
    tbl TEXT;
    financial_tables TEXT[] := ARRAY[
        'wallets_wallets',
        'wallets_ledger',
        'wallets_topup_requests',
        'wallets_payment_transactions',
        'wallets_idempotency_records',
        'wallets_settlements',
        'wallets_merchant_payouts',
        'wallets_reconciliations',
        'billing_commission_entries',
        'billing_subscription_payments'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        FOREACH tbl IN ARRAY financial_tables LOOP
            IF to_regclass('public.' || tbl) IS NOT NULL THEN
                EXECUTE format('DROP POLICY IF EXISTS service_role_all ON public.%I;', tbl);
                EXECUTE format(
                    'CREATE POLICY service_role_all ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
                    tbl
                );
            END IF;
        END LOOP;
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. SUPABASE REALTIME PUBLICATION (DISPLAY-ONLY: BALANCES & OPERATION STATUSES)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.wallets_wallets;
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.wallets_topup_requests;
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.wallets_payment_transactions;
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;
    END IF;
END;
$$;

COMMIT;

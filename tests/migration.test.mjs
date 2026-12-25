// Runs the real migrations in an in-memory Postgres and attacks them.
import { fundShares } from "../src/lib/investments.ts";
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { computeLedger, quoteWithdrawal } from "../src/lib/ledger.ts";

const sql = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const ADMIN = "00000000-0000-0000-0000-0000000000aa";
const PIN = "123456";
const IN_FUND = [1, 2, 3].map((n) => `00000000-0000-0000-0000-0000000000d${n}`);
let db, seq = 0;

const RATES = { silver: 0.03, gold: 0.04, platinum: 0.05, vvip: 0.06 };
const q = async (text, params) => (await db.query(text, params)).rows;

/** Runs as a signed-in browser user, like PostgREST does. */
async function as(uid, text, params, role = "authenticated") {
    await db.exec(`SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE ${role};`);
    try { return await q(text, params); }
    finally { await db.exec("RESET ROLE; SELECT set_config('test.uid', '', false);"); }
}
const denied = (p, re = /not allowed|violates row-level security|permission denied/) => assert.rejects(p, re);

async function client({ balance = 0, profit = 0, kyc = "Verified", depositDaysAgo } = {}) {
    const id = `00000000-0000-0000-0000-${String(++seq).padStart(12, "0")}`;
    await q("INSERT INTO auth.users VALUES ($1)", [id]);
    await q(`INSERT INTO profiles (id, email, full_name, username, balance_usd, profit, kyc_status, is_verified, security_pin, bank_name, account_number)
             VALUES ($1, $2, $2, $2, $3, $4, $5, $5 = 'Verified', $6, 'Bank', '111')`, [id, `u${seq}`, balance, profit, kyc, PIN]);
    if (depositDaysAgo !== undefined) await paid(id, "Deposit", balance, depositDaysAgo);
    if (profit) await paid(id, "Dividend", profit, 1);
    return id;
}
const paid = (id, type, usd, daysAgo) =>
    q(`INSERT INTO transactions (user_id, type, status, amount, original_currency, original_currency_amount, created_at)
       VALUES ($1, $2, 'Approved', $3, 'USD', $3, NOW() - make_interval(days => $4))`, [id, type, usd, daysAgo]);
const profile = async (id) => (await q("SELECT *, balance_usd::float b, profit::float pr FROM profiles WHERE id = $1", [id]))[0];
const withdraw = async (id, amount, source, pin = PIN, method = "KYC_BANK") =>
    (await as(id, "SELECT request_withdrawal($1, $2, $3, $4) r", [amount, source, method, pin]))[0].r;
const lastTx = async (id) => (await q("SELECT *, amount::float a FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1", [id]))[0];

before(async () => {
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec(`
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
        CREATE SCHEMA auth; CREATE TABLE auth.users (id UUID PRIMARY KEY);
        CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
        CREATE FUNCTION auth.role() RETURNS TEXT LANGUAGE sql STABLE AS $$ SELECT current_user::text $$;
        CREATE SCHEMA storage;
        CREATE TABLE storage.buckets (id TEXT PRIMARY KEY, name TEXT, public BOOLEAN);
        CREATE TABLE storage.objects (bucket_id TEXT, name TEXT);
        CREATE FUNCTION storage.foldername(TEXT) RETURNS TEXT[] LANGUAGE sql AS $$ SELECT string_to_array($1, '/') $$;
        CREATE SCHEMA vault; -- stand-in for Supabase Vault: same calls, base64 instead of encryption
        CREATE TABLE vault.secrets (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT UNIQUE, secret TEXT NOT NULL);
        CREATE VIEW vault.decrypted_secrets AS SELECT *, convert_from(decode(secret, 'base64'), 'UTF8') AS decrypted_secret FROM vault.secrets;
        CREATE FUNCTION vault.create_secret(new_secret TEXT, new_name TEXT = NULL, new_description TEXT = '', new_key_id UUID = NULL) RETURNS UUID
            LANGUAGE sql AS $$ INSERT INTO vault.secrets (name, secret) VALUES (new_name, encode(convert_to(new_secret, 'UTF8'), 'base64')) RETURNING id $$;
        CREATE FUNCTION vault.update_secret(secret_id UUID, new_secret TEXT = NULL, new_name TEXT = NULL, new_description TEXT = NULL, new_key_id UUID = NULL) RETURNS VOID
            LANGUAGE sql AS $$ UPDATE vault.secrets SET secret = encode(convert_to(new_secret, 'UTF8'), 'base64') WHERE id = secret_id $$;
        CREATE PUBLICATION supabase_realtime;
        GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
        SET check_function_bodies = off;
        CREATE FUNCTION public.is_admin() RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$ SELECT FALSE $$;
    `);
    for (const f of ["supabase_fund_transactions.sql", "supabase_critical_migration.sql", "supabase_fix_rls_recursion.sql"]) await db.exec(sql(f));
    await db.exec(`INSERT INTO auth.users VALUES ('${ADMIN}');
        INSERT INTO profiles (id, email, full_name, role, security_pin) VALUES ('${ADMIN}', 'admin', 'Admin', 'admin', '999999');`);
    // One suspended, once-verified client from before the migration.
    await db.exec(`INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-0000000000bb');
        INSERT INTO profiles (id, email, kyc_status, is_verified, portfolio_account_password) VALUES ('00000000-0000-0000-0000-0000000000bb', 'old', 'Suspended', TRUE, 'Old''pass 密');`);
    // Three clients whose dividend fund was kept in the trading platform field.
    for (const [i, name] of ["Forex Trading", "Forex Trading", "MetaTrader 5"].entries()) {
        await q("INSERT INTO auth.users VALUES ($1)", [IN_FUND[i]]);
        await q("INSERT INTO profiles (id, email, portfolio_platform_name) VALUES ($1, $2, $3)", [IN_FUND[i], `fund${i}`, name]);
    }
    await db.exec(sql("supabase_security_money_migration.sql"));
    await q("UPDATE profiles SET dividend_fund = NULL WHERE id = $1", [IN_FUND[1]]); // staff take one out of the fund
    await db.exec(sql("supabase_wallet_addresses_migration.sql"));
    await db.exec(sql("supabase_security_money_migration.sql")); // must be re-runnable
});

test("existing data is migrated", async () => {
    const old = await profile("00000000-0000-0000-0000-0000000000bb");
    assert.equal(old.kyc_status, "Verified");
    assert.equal(old.is_deactivated, true);
    assert.equal((await q("SELECT count(*)::int n FROM profiles WHERE security_pin IS NOT NULL"))[0].n, 0);
    assert.equal((await q("SELECT pin_hash FROM user_pins WHERE user_id = $1", [ADMIN]))[0].pin_hash.startsWith("$2a$"), true);
});

test("portfolio passwords are encrypted, and only an admin can read them", async () => {
    const old = "00000000-0000-0000-0000-0000000000bb";
    const get = (uid) => as(uid, "SELECT admin_get_portfolio_password($1) p", [old]);
    assert.equal((await get(ADMIN))[0].p, "Old'pass 密", "the old password survives the move");
    assert.equal("portfolio_account_password" in (await profile(old)), false, "no plain text is left");
    await as(ADMIN, "SELECT admin_set_portfolio_password($1, 'new')", [old]);
    assert.equal((await get(ADMIN))[0].p, "new");
    await assert.rejects(as(ADMIN, "SELECT admin_set_portfolio_password($1, '')", [old]), /Enter a password/);
    const id = await client();
    await denied(get(id), /admin role required/);
    await denied(get(null), /admin role required/);
    await denied(as(id, "SELECT admin_set_portfolio_password($1, 'x')", [old]), /admin role required/);
    await denied(as(id, "SELECT store_portfolio_password($1, 'x')", [old]));
    await denied(as(id, "SELECT * FROM vault.decrypted_secrets"));
});

test("a client cannot raise their own rights or money", async () => {
    const id = await client({ balance: 100, depositDaysAgo: 1, kyc: "Draft" });
    for (const set of ["role = 'admin'", "balance_usd = 999999", "profit = 999999", "balance = 5", "is_verified = TRUE",
        "kyc_status = 'Verified'", "archived_at = NOW()", "is_deactivated = TRUE", "username = 'x'", "dividend_fund = 'Forex Trading'", "security_pin = '000000'"]) {
        await denied(as(id, `UPDATE profiles SET ${set} WHERE id = '${id}'`), /not allowed|already set/);
    }
    await denied(as(id, "SELECT * FROM user_pins"));
    const p = await profile(id);
    assert.deepEqual([p.role, p.b, p.kyc_status], ["User", 100, "Draft"]);
});

test("normal client profile writes still work", async () => {
    const id = "00000000-0000-0000-0000-0000000000cc";
    await q("INSERT INTO auth.users VALUES ($1)", [id]);
    const register = (extra = "") => as(id, `INSERT INTO profiles (id, email, full_name, username, balance, profit, kyc_completed, security_pin, active_sessions${extra && ", role"})
        VALUES ('${id}', 'new', 'New', 'new1', 0, 0, FALSE, '222222', '["d"]'${extra})
        ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, balance = EXCLUDED.balance, profit = EXCLUDED.profit`);
    await denied(register(", 'admin'"));
    await denied(as(id, `INSERT INTO profiles (id, email, dividend_fund) VALUES ('${id}', 'new', 'Forex Trading')`));
    await register();
    await as(id, `UPDATE profiles SET kyc_step = 2, kyc_status = 'Draft', bank_name = 'B', active_sessions = '["e"]' WHERE id = '${id}'`);
    await as(id, `UPDATE profiles SET kyc_status = 'Pending', kyc_completed = TRUE WHERE id = '${id}'`);
    assert.equal((await profile(id)).kyc_status, "Pending");
    await as(ADMIN, `UPDATE profiles SET kyc_status = 'Verified', is_verified = TRUE WHERE id = '${id}'`);
    await as(id, `UPDATE profiles SET kyc_status = 'Draft', kyc_step = 1 WHERE id = '${id}'`);
    assert.equal((await profile(id)).kyc_status, "Verified", "autosave must not undo a verification");
});

test("submitted identity details cannot be changed while under review or verified", async () => {
    const id = await client({ kyc: "Draft" });
    const set = (what) => as(id, `UPDATE profiles SET ${what} WHERE id = '${id}'`);
    await set("bank_name = 'B', kyc_data = '{\"a\": 1}', kyc_status = 'Pending'"); // the submit itself
    for (const status of ["Pending", "Verified"]) {
        await q("UPDATE profiles SET kyc_status = $1 WHERE id = $2", [status, id]);
        for (const what of ["account_number = '999'", "full_name = 'Other'", "kyc_data = '{}'", "bank_name = 'C', kyc_status = 'Draft'"]) {
            if (status === "Pending" && what.includes("Draft")) continue; // taking an application back is allowed
            await denied(set(what));
        }
        await set("active_sessions = '[\"x\"]'");
    }
    await q("UPDATE profiles SET kyc_status = 'Rejected' WHERE id = $1", [id]);
    await set("account_number = '999', kyc_status = 'Pending'"); // submitting again
    assert.equal((await profile(id)).account_number, "999");
});

test("a client can only insert a pending deposit, dated by the server", async () => {
    const id = await client();
    const ins = (type, status, amount, usd = amount, uid = id) => as(id, `INSERT INTO transactions
        (user_id, type, status, amount, original_currency, original_currency_amount, transfer_date, created_at, metadata)
        VALUES ('${uid}', '${type}', '${status}', ${amount}, 'USD', ${usd}, '2020-01-01', '2020-01-01', '{"adjustment_category":"Dividend","remark":"hi","forex_rate":1,"amount_myr":1}')`);
    await denied(ins("Dividend", "Approved", 500));
    await denied(ins("Deposit", "Approved", 500));
    await denied(ins("Withdrawal", "Pending", -500));
    await denied(ins("Deposit", "Pending", 1, 5000));
    await denied(ins("Deposit", "Pending", 100, 100, ADMIN));
    await ins("Deposit", "Pending", 100);
    const t = await lastTx(id);
    assert.deepEqual(t.metadata, { remark: "hi", forex_rate: 4.6, amount_myr: 460 }, "staff see the ringgit amount at our rate, not the client's");
    assert.ok(Date.now() - new Date(t.transfer_date) < 60000);
    await q("UPDATE profiles SET is_deactivated = TRUE WHERE id = $1", [id]);
    await denied(ins("Deposit", "Pending", 100));
});

test("admin functions refuse clients and visitors", async () => {
    const id = await client({ balance: 100 });
    for (const call of [`admin_adjust_balance('${id}', 100, 'balance', 'x')`, `admin_approve_deposit('${id}')`,
        `approve_deposit('${id}', '${id}', 1)`, `admin_reject_withdrawal('${id}', 'x')`, `admin_release_withdrawal('${id}')`,
        `admin_accept_withdrawal('${id}')`, `admin_reject_deposit('${id}', 'x')`, "admin_distribute_fund('forex', 1)", "admin_set_exchange_rate(4, 0.1)",
        `admin_run_dividends(NOW()::date, '${JSON.stringify(RATES)}', 0)`, `admin_preview_dividends('${JSON.stringify(RATES)}')`]) {
        await denied(as(id, `SELECT * FROM ${call}`), /unauthorized/);
        await denied(as(null, `SELECT * FROM ${call}`, [], "anon"));
    }
    await denied(as(id, `SELECT gateway_credit_deposit('${id}', 100, 'r')`));
    await denied(as(id, `SELECT withdrawable_dividends('${ADMIN}')`));
});

test("a client can save the identity form and a payout method", async () => {
    const id = await client({ kyc: "Draft" });
    await as(id, `UPDATE profiles SET address = 'x', phone = '1', source_of_wealth = '{Salary}', id_type = 'Passport',
        kyc_id_front = 'a', nationality_match = TRUE, kyc_status = 'Pending' WHERE id = $1`, [id]);
    await as(id, "INSERT INTO withdrawal_methods (user_id, type, bank_name, account_number, bank_account_holder) VALUES ($1, 'BANK', 'Maybank', '1', 'Me')", [id]);
    assert.equal((await q("SELECT bank_account_holder h FROM withdrawal_methods WHERE user_id = $1", [id]))[0].h, "Me");
});

test("a new main withdrawal account replaces the old one, for that client only", async () => {
    const [id, other] = [await client(), await client()];
    const add = async (uid, name) => (await as(uid, "INSERT INTO withdrawal_methods (user_id, type, bank_name, is_default) VALUES ($1, 'BANK', $2, TRUE) RETURNING id", [uid, name]))[0].id;
    const mains = async (uid) => (await q("SELECT bank_name n FROM withdrawal_methods WHERE user_id = $1 AND is_default", [uid])).map((r) => r.n);
    await add(other, "Theirs");
    const first = await add(id, "First");
    await add(id, "Second");
    assert.deepEqual(await mains(id), ["Second"]);
    await as(id, "UPDATE withdrawal_methods SET is_default = TRUE WHERE id = $1", [first]);
    assert.deepEqual([await mains(id), await mains(other)], [["First"], ["Theirs"]]);
});

test("a suspended admin loses access at once", async () => {
    const id = await client();
    await q("UPDATE profiles SET role = 'admin' WHERE id = $1", [id]);
    assert.equal((await as(id, "SELECT is_admin() a"))[0].a, true);
    await q("UPDATE profiles SET is_deactivated = TRUE WHERE id = $1", [id]);
    assert.equal((await as(id, "SELECT is_admin() a"))[0].a, false);
    await q("UPDATE profiles SET role = 'User' WHERE id = $1", [id]);
});

test("a negative exchange rate is ignored", async () => {
    await q("INSERT INTO platform_settings (key, value) VALUES ('usd_to_myr_rate', '-4') ON CONFLICT (key) DO UPDATE SET value = '-4'");
    assert.equal(Number((await q("SELECT current_usd_rate() r"))[0].r), 4.4);
    await q("DELETE FROM platform_settings WHERE key = 'usd_to_myr_rate'");
});

test("approving credits once", async () => {
    const id = await client({ balance: 100, depositDaysAgo: 300 });
    await as(id, `INSERT INTO transactions (user_id, type, status, amount, original_currency, original_currency_amount) VALUES ('${id}', 'Deposit', 'Pending', 250, 'USD', 250)`);
    const t = await lastTx(id);
    await as(ADMIN, "SELECT admin_approve_deposit($1)", [t.id]);
    await assert.rejects(as(ADMIN, "SELECT admin_approve_deposit($1)", [t.id]), /no longer pending/);
    await assert.rejects(as(ADMIN, "SELECT admin_reject_deposit($1, 'x')", [t.id]), /no longer pending/);
    assert.equal((await profile(id)).b, 350);
});

test("PIN: wrong tries lock the account for a while", async () => {
    const id = await client({ balance: 100, depositDaysAgo: 400 });
    for (let i = 0; i < 5; i++) assert.equal((await withdraw(id, 10, "Capital", "000000")).code, "PIN_INVALID");
    assert.equal((await withdraw(id, 10, "Capital")).code, "PIN_LOCKED");
    await q("UPDATE user_pins SET locked_until = NOW() - INTERVAL '1 second' WHERE user_id = $1", [id]);
    assert.equal((await withdraw(id, 10, "Capital")).ok, true);
    assert.equal((await profile(id)).b, 90);
});

test("the newest deposit locks everything; penalty is fixed at request and never recalculated", async () => {
    const id = await client({ balance: 3000, depositDaysAgo: 220 });
    assert.equal((await withdraw(id, 1000, "Capital")).ok, true, "220 days old: unlocked");
    await paid(id, "Deposit", 1000, 100);
    await q("UPDATE profiles SET balance_usd = 3000 WHERE id = $1", [id]);
    assert.equal((await withdraw(id, 500, "Capital")).code, "LOCKED_PARTIAL");
    const all = await withdraw(id, 3000, "Capital");
    assert.deepEqual([Number(all.penalty_usd), Number(all.payout_usd)], [1200, 1800]);
    const t = await lastTx(id);
    await as(ADMIN, "SELECT admin_accept_withdrawal($1)", [t.id]);
    const accepted = await lastTx(id);
    assert.deepEqual([accepted.metadata.penalty_amount_usd, accepted.metadata.final_payout_usd].map(Number), [1200, 1800]);
    await as(ADMIN, "SELECT admin_release_withdrawal($1)", [t.id]);
    assert.equal((await lastTx(id)).status, "Completed");
    await assert.rejects(as(ADMIN, "SELECT admin_reject_withdrawal($1, 'x')", [t.id]), /can no longer/);
});

test("Platinum: the client's 12-month choice sets the penalty date, and a top-up cannot shorten it", async () => {
    const deposit = async (id, amount, daysAgo, months) => {
        await as(id, `INSERT INTO transactions (user_id, type, status, amount, original_currency, original_currency_amount, metadata)
            VALUES ('${id}', 'Deposit', 'Pending', ${amount}, 'USD', ${amount}, '${JSON.stringify(months ? { lock_in_months: months } : {})}')`);
        const t = await lastTx(id);
        await as(ADMIN, "SELECT admin_approve_deposit($1)", [t.id]);
        await q("UPDATE transactions SET created_at = NOW() - make_interval(days => $2), transfer_date = NOW() - make_interval(days => $2) WHERE id = $1", [t.id, daysAgo]);
    };
    const six = await client(), twelve = await client(), topUp = await client(), restart = await client();
    await deposit(six, 6000, 200, 6);
    assert.equal((await withdraw(six, 1000, "Capital")).ok, true, "6 months are over");
    await deposit(twelve, 6000, 200, 12);
    assert.equal((await withdraw(twelve, 1000, "Capital")).code, "LOCKED_PARTIAL");
    await deposit(topUp, 6000, 300, 12);
    await deposit(topUp, 100, 200, 6);
    assert.equal((await withdraw(topUp, 1000, "Capital")).code, "LOCKED_PARTIAL");
    await deposit(restart, 6000, 300, 12);
    assert.equal(Number((await withdraw(restart, 6000, "Capital")).penalty_usd), 2400);
    await q("UPDATE transactions SET created_at = NOW() - INTERVAL '250 days' WHERE user_id = $1 AND type = 'Withdrawal'", [restart]);
    await deposit(restart, 5000, 200, 6);
    assert.equal((await withdraw(restart, 1000, "Capital")).ok, true, "the full withdrawal ended the 12 months");
});

test("a rejected withdrawal returns to where it came from", async () => {
    const id = await client({ balance: 1000, profit: 50, depositDaysAgo: 400 });
    await withdraw(id, 400, "Capital");
    let r = await as(ADMIN, "SELECT admin_reject_withdrawal($1, 'bad bank') s", [(await lastTx(id)).id]);
    assert.equal(r[0].s, "Capital");
    let p = await profile(id);
    assert.deepEqual([p.b, p.pr], [1000, 50]);
    assert.equal((await withdraw(id, 50.01, "Dividends")).code, "INSUFFICIENT");
    await withdraw(id, 50, "Dividends");
    assert.equal((await withdraw(id, 1, "Dividends")).code, "INSUFFICIENT");
    await as(ADMIN, "SELECT admin_accept_withdrawal($1)", [(await lastTx(id)).id]);
    await as(ADMIN, "SELECT admin_reject_withdrawal($1, 'x')", [(await lastTx(id)).id]);
    const { metadata } = await lastTx(id);
    assert.ok(metadata.approved_by_name && metadata.approved_at && metadata.rejected_at, "the approval stays on record");
    p = await profile(id);
    assert.deepEqual([p.b, p.pr], [1000, 50]);
});

test("withdrawals need KYC, an active account and the client's own method", async () => {
    const other = await client();
    const m = (await q("INSERT INTO withdrawal_methods (user_id, type, bank_name, account_number) VALUES ($1, 'BANK', 'B', '1') RETURNING id", [other]))[0].id;
    const id = await client({ balance: 100, depositDaysAgo: 400 });
    assert.equal((await withdraw(id, 10, "Capital", PIN, m)).code, "METHOD_INVALID");
    assert.equal((await withdraw(id, -10, "Capital")).code, "AMOUNT_INVALID");
    const own = (await q("INSERT INTO withdrawal_methods (user_id, type, bank_name, account_number) VALUES ($1, 'BANK', 'Mine', '222') RETURNING id", [id]))[0].id;
    assert.equal((await withdraw(id, 10, "Capital", PIN, own)).ok, true);
    const { method_details } = (await lastTx(id)).metadata;
    assert.deepEqual([method_details.bank_name, method_details.account_number], ["Mine", "222"]); // the account admin pays
    assert.equal((await withdraw(await client({ balance: 100, kyc: "Pending" }), 10, "Capital")).code, "KYC_REQUIRED");
    await q("UPDATE profiles SET is_deactivated = TRUE WHERE id = $1", [id]);
    assert.equal((await withdraw(id, 10, "Capital")).code, "ACCOUNT_INACTIVE");
});

test("a balance with more than two decimals can still be withdrawn in full", async () => {
    const id = await client();
    await db.exec("ALTER TABLE profiles ALTER COLUMN balance_usd TYPE NUMERIC");
    await q("UPDATE profiles SET balance_usd = 100.126 WHERE id = $1", [id]);
    await paid(id, "Deposit", 100.13, 1); // locked: the whole principal only
    assert.equal((await withdraw(id, 100.13, "Capital")).ok, true);
    assert.equal((await profile(id)).b, 0);
});

test("several DuitNow accounts can be saved, and only staff switch the one in use", async () => {
    const add = (bank, number) => q("INSERT INTO wallet_addresses (network, bank_name, account_name, address, is_active) VALUES ('duitnow', $1, 'Sample', $2, FALSE) RETURNING id", [bank, number]).then((r) => r[0].id);
    const [a, b] = [await add("Maybank", "500000000001"), await add("CIMB Bank", "700000000002")];
    await assert.rejects(add("Maybank", "500000000001"), /wallet_addresses_one_account/);
    const use = (id) => q("SELECT use_duitnow_account($1, $2, 'admin', 'Admin', NULL, NULL) ok", [id, ADMIN]).then((r) => r[0].ok);
    const id = await client();
    const seen = () => as(id, "SELECT address FROM wallet_addresses").then((r) => r.map((x) => x.address));
    assert.deepEqual(await seen(), []);
    for (const [account, number] of [[a, "500000000001"], [b, "700000000002"], [b, "700000000002"]]) {
        assert.equal(await use(account), true);
        assert.deepEqual(await seen(), [number], "a client sees only the account in use");
    }
    assert.deepEqual(await q("SELECT action, old_address o, new_address n FROM wallet_address_audit WHERE network = 'duitnow' ORDER BY changed_at"), [
        { action: "used", o: null, n: "Maybank, Sample, 500000000001" },
        { action: "used", o: "Maybank, Sample, 500000000001", n: "CIMB Bank, Sample, 700000000002" },
    ]);
    const usdt = (await q("SELECT id FROM wallet_addresses WHERE network = 'tron'"))[0].id;
    for (const bad of [usdt, ADMIN]) assert.equal(await use(bad), false);
    assert.deepEqual(await seen(), ["700000000002"], "a refused switch leaves the old account in use");
    await assert.rejects(q("UPDATE wallet_addresses SET is_active = TRUE WHERE id = $1", [a]), /wallet_addresses_one_active/);
    for (const who of [id, ADMIN]) await assert.rejects(as(who, "SELECT use_duitnow_account($1, $2, '', '', '', '')", [a, who]), /permission denied/);
    // Both files can run again without new or changed accounts.
    const all = () => q("SELECT network, address, is_active FROM wallet_addresses ORDER BY network, address");
    const before = await all();
    for (const f of ["supabase_wallet_addresses_migration.sql", "supabase_security_money_migration.sql"]) await db.exec(sql(f));
    assert.deepEqual(await all(), before);
    await q("DELETE FROM wallet_addresses WHERE network = 'duitnow'");
});

test("USDT is closed: old addresses are hidden, and money cannot go to a USDT account", async () => {
    assert.deepEqual(await q("SELECT network FROM wallet_addresses WHERE is_active"), []);
    await q("INSERT INTO wallet_addresses (network, bank_name, account_name, address) VALUES ('duitnow', 'Maybank', 'Sample', '500000000001')");
    await db.exec(sql("supabase_security_money_migration.sql"));
    const id = await client({ balance: 100, depositDaysAgo: 400 });
    assert.deepEqual((await as(id, "SELECT address FROM wallet_addresses WHERE is_active")).map((r) => r.address), ["500000000001"]);
    await as(id, "UPDATE wallet_addresses SET address = '999' WHERE network = 'duitnow'"); // no rule lets a client write: nothing changes
    assert.equal((await q("SELECT address a FROM wallet_addresses WHERE network = 'duitnow'"))[0].a, "500000000001");
    const usdt = (await q("INSERT INTO withdrawal_methods (user_id, type, usdt_address) VALUES ($1, 'USDT', 'T1') RETURNING id", [id]))[0].id;
    assert.equal((await withdraw(id, 10, "Capital", PIN, usdt)).code, "METHOD_INVALID");
    assert.equal((await profile(id)).b, 100);
});

test("+$100 then -$100 leaves $10,000 as it was", async () => {
    const id = await client({ balance: 10000, depositDaysAgo: 10 });
    await as(ADMIN, "SELECT admin_adjust_balance($1, 100, 'balance', 'add')", [id]);
    await as(ADMIN, "SELECT admin_adjust_balance($1, -100, 'balance', 'remove')", [id]);
    assert.equal((await profile(id)).b, 10000);
    await assert.rejects(as(ADMIN, "SELECT admin_adjust_balance($1, -10001, 'balance', 'x')", [id]), /below zero/);
});

test("dividends: preview equals payment, once per month", async () => {
    const rates = JSON.stringify(RATES);
    const suspended = await client({ balance: 5000, depositDaysAgo: 5 });
    await q("UPDATE profiles SET is_deactivated = TRUE WHERE id = $1", [suspended]);
    const rows = await as(ADMIN, "SELECT *, dividend_usd::float d FROM admin_preview_dividends($1)", [rates]);
    const total = Math.round(rows.reduce((s, r) => s + r.d, 0) * 100) / 100;
    const run = (expected, r = rates, month = "NOW()::date") => as(ADMIN, `SELECT admin_run_dividends(${month}, $1, $2) r`, [r, expected]);
    await assert.rejects(run(total + 1), /Balances changed/);
    await assert.rejects(run(total, JSON.stringify({ ...RATES, silver: 0.5 })), /outside the published/);
    await assert.rejects(run(total, rates, "(NOW() + INTERVAL '40 days')::date"), /future/);
    const result = (await run(total))[0].r;
    assert.deepEqual([result.client_count, Number(result.total_usd)], [rows.length, total]);
    await assert.rejects(run(total), /already been paid/);
    assert.equal((await profile(suspended)).pr, 0, "a suspended client is not paid");
});

test("fund distribution pays out exactly the amount entered", async () => {
    for (const b of [100, 250.55, 100]) {
        const id = await client({ balance: b, depositDaysAgo: 5 });
        await q("UPDATE profiles SET dividend_fund = 'Stock Trading' WHERE id = $1", [id]);
    }
    const suspended = await client({ balance: 100, depositDaysAgo: 5 });
    await q("UPDATE profiles SET dividend_fund = 'Stock Trading', is_deactivated = TRUE WHERE id = $1", [suspended]);
    const shown = fundShares("stock", 100, await q("SELECT id, balance_usd, dividend_fund, is_deactivated, archived_at FROM profiles"));
    await as(ADMIN, "SELECT admin_distribute_fund('stock', 100)");
    for (const { client: c, share } of shown) assert.equal((await profile(c.id)).pr, share, "staff see the share the client is paid");
    assert.equal(shown.length, 3);
    assert.equal((await profile(suspended)).pr, 0, "a suspended client gets no share");
    const [s] = await q("SELECT sum(amount)::float s FROM transactions WHERE metadata->>'reason' = 'Profit distribution: Stock Trading'");
    assert.equal(s.s, 100);
    await assert.rejects(as(ADMIN, "SELECT admin_distribute_fund('other', 100)"), /No active client/);
    assert.equal((await q("SELECT count(*)::int n FROM fund_transactions"))[0].n, 1, "a failed run leaves nothing behind");
});

test("the dividend fund is copied once, then the trading platform no longer matters", async () => {
    const funds = () => Promise.all(IN_FUND.map(async (id) => (await profile(id)).dividend_fund));
    assert.deepEqual(await funds(), ["Forex Trading", null, null], "a re-run must not undo a staff change");
    await as(ADMIN, `UPDATE profiles SET portfolio_platform_name = 'cTrader', balance_usd = 100 WHERE id IN ('${IN_FUND.join("','")}')`);
    await as(ADMIN, "SELECT admin_distribute_fund('forex', 50)");
    assert.deepEqual(await Promise.all(IN_FUND.map(async (id) => (await profile(id)).pr)), [50, 0, 0]);
    await assert.rejects(as(ADMIN, "UPDATE profiles SET dividend_fund = 'forex trading' WHERE id = $1", [IN_FUND[0]]), /check constraint/);
});

test("the exchange rate and spread change together and are recorded", async () => {
    const setting = async (key) => (await q("SELECT value FROM platform_settings WHERE key = $1", [key]))[0].value;
    const before = ["4.4", "0.2"];
    await q("DELETE FROM platform_settings WHERE key IN ('usd_to_myr_rate', 'forex_spread_rm')"); // the function fills in the defaults
    const set = (rate, spread) => as(ADMIN, "SELECT admin_set_exchange_rate($1, $2)", [rate, spread]);
    for (const [rate, spread] of [[0.1, 0.2], [4, -0.1], [0, 0], [null, 0.2], [4, null]]) await assert.rejects(set(rate, spread), /higher than the spread/);
    await assert.rejects(set(...before), /not changed/);
    await set(4.38, 0.15);
    assert.deepEqual([Number(await setting("usd_to_myr_rate")), Number(await setting("forex_spread_rm"))], [4.38, 0.15]);
    const [h] = await q("SELECT old_rate::float o, new_rate::float n, old_spread::float os, new_spread::float ns, changed_by c FROM forex_history");
    assert.deepEqual(h, { o: Number(before[0]), n: 4.38, os: Number(before[1]), ns: 0.15, c: ADMIN });
    await set(...before);
});

test("a repeated gateway callback credits once", async () => {
    const id = await client();
    const call = () => as(null, `SELECT gateway_credit_deposit('${id}', 440, 'REF1') r`, [], "service_role");
    assert.equal((await call())[0].r.credited, true);
    assert.equal((await call())[0].r.credited, false);
    assert.equal((await profile(id)).b, 100);

    // Paid through the old callback, before the payments table existed.
    await q(`INSERT INTO transactions (user_id, type, status, amount, ref_id, metadata) VALUES ($1, 'Deposit', 'Approved', 440, 'OLD1',
        '{"description": "Automated Deposit (RM 440) - USD Equiv: $100.00"}')`, [id]);
    await db.exec(sql("supabase_security_money_migration.sql"));
    const late = await as(null, `SELECT gateway_credit_deposit('${id}', 440, 'OLD1') r`, [], "service_role");
    assert.equal(late[0].r.credited, false);
});

test("a client sees only the funds they are in", async () => {
    for (const f of ["fund_accounts_migration.sql", "fund_accounts_migration_v2.sql"]) await db.exec(sql(f));
    await db.exec(`DROP POLICY "fund_accounts_user_read" ON fund_accounts;
        CREATE POLICY "fund_accounts_user_read" ON fund_accounts FOR SELECT USING (
            auth.uid() IN (SELECT user_id FROM fund_account_members WHERE fund_account_id = id))`); // as it is live
    const [mine, gone, other] = await q(`INSERT INTO fund_accounts (account_name, account_code, deleted_at)
        VALUES ('Mine', 'A', NULL), ('Deleted', 'B', NOW()), ('Other', 'C', NULL) RETURNING id`);
    const id = await client();
    for (const fund of [mine, gone]) await q("INSERT INTO fund_account_members (fund_account_id, user_id) VALUES ($1, $2)", [fund.id, id]);
    await q("INSERT INTO fund_account_members (fund_account_id, user_id) VALUES ($1, $2)", [other.id, await client()]);
    const seen = async (uid) => (await as(uid, "SELECT account_name n FROM fund_accounts ORDER BY 1")).map((r) => r.n);
    assert.deepEqual(await seen(id), []);
    await db.exec(sql("supabase_security_money_migration.sql"));
    assert.deepEqual(await seen(id), ["Mine"]);
    assert.deepEqual(await seen(ADMIN), ["Deleted", "Mine", "Other"]);

    await q(`INSERT INTO fund_account_performance (fund_account_id, snapshot_date, snapshot_type, opening_capital, closing_capital, is_deleted)
        SELECT f, d::date, 'daily', 1, 1, x FROM (VALUES ($1::uuid, '2026-01-01', FALSE), ($1, '2026-01-02', TRUE), ($2, '2026-01-01', FALSE)) v (f, d, x)`, [mine.id, other.id]);
    const results = async (uid) => (await as(uid, "SELECT * FROM fund_account_performance")).length;
    const members = async (uid) => (await as(uid, "SELECT * FROM fund_account_members")).length;
    assert.deepEqual([await results(id), await results(ADMIN), await members(id), await members(ADMIN)], [1, 3, 2, 3]);
    const rename = (uid) => as(uid, "UPDATE fund_accounts SET account_name = account_name RETURNING id");
    assert.equal((await rename(ADMIN)).length, 3);
    await q("UPDATE profiles SET is_deactivated = TRUE WHERE id = $1", [ADMIN]);
    assert.deepEqual([(await rename(ADMIN)).length, await results(ADMIN), await members(ADMIN)], [0, 0, 0], "a suspended admin loses the funds too");
    await q("UPDATE profiles SET is_deactivated = FALSE WHERE id = $1", [ADMIN]);
});

test("the app and the database agree on every client", async () => {
    let checked = 0;
    for (const p of await q("SELECT id, balance_usd::float b FROM profiles WHERE role <> 'admin'")) {
        const txs = (await q("SELECT * FROM transactions WHERE user_id = $1", [p.id])).map((t) => ({ ...t,
            created_at: t.created_at.toISOString(), transfer_date: t.transfer_date?.toISOString() }));
        const now = new Date();
        const ts = computeLedger(txs, p.b, 4.4, now);
        const [d] = await q("SELECT withdrawable_dividends($1)::float w, capital_unlock_at($1) u", [p.id]);
        assert.equal(ts.profitUSD, d.w);
        const dbLocked = !!d.u && d.u > now && p.b > 0;
        assert.equal(ts.lockedCapitalUSD > 0, dbLocked);
        if (dbLocked) assert.equal(ts.unlockDate.getTime(), d.u.getTime());
        if (p.b > 0) assert.equal(quoteWithdrawal(p.b, "Capital", { profitUSD: 0, balanceUSD: p.b, isLocked: dbLocked }).penaltyUSD > 0, dbLocked);
        checked++;
    }
    assert.ok(checked > 10);
});

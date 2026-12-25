import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

/** Master admin email — change only here, referenced everywhere else */
export const MASTER_ADMIN_EMAIL = process.env.NEXT_PUBLIC_MASTER_ADMIN_EMAIL ?? 'support@gvcapital.asia'

/** Read before the client below removes the link's token from the address bar. */
export const openedFromRecoveryLink =
    typeof window !== 'undefined' && window.location.hash.includes('type=recovery')
export const recoveryLinkExpired =
    typeof window !== 'undefined' && window.location.hash.includes('error=')

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'gv-auth-v1',
    }
})

/** Changes the password only after the current one has been checked. */
export async function changePassword(email: string, currentPassword: string, newPassword: string) {
    const { error: wrongPassword } = await supabase.auth.signInWithPassword({ email, password: currentPassword })
    if (wrongPassword) return wrongPassword
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    return error
}

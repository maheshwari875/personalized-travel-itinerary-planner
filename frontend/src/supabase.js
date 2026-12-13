import { createClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()

let client = null
try {
  if (/^https?:\/\//.test(url) && key && !url.includes('YOUR_PROJECT') && !key.includes('YOUR_')) {
    client = createClient(url, key)
  }
} catch (e) {
  console.error('Supabase setup failed:', e)
}

export const supabaseReady = Boolean(client)
export const supabase = client

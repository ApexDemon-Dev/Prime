import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { previewClient } from './preview.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
const live = !SUPABASE_URL.includes('YOUR_') && !SUPABASE_ANON_KEY.includes('YOUR_');
export const configured = true;
if (!live) document.getElementById('pv').hidden = false;
export const sb = live ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : previewClient;

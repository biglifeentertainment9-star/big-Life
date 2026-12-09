var SUPABASE_URL = "https://eamozrccksfvyngpgee.supabase.co";
var SUPABASE_KEY = "sb_publishable_m8qvPQl8twH96bm_njCt-A_wUl1tm4X";
var supabaseClient = null;
if (window.supabase && window.supabase.createClient) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  window.supabase = supabaseClient;
  window.sb = supabaseClient;
}

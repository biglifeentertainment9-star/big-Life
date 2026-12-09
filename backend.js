var SUPABASE_URL = "https://eamozcrcksfsyvngwgee.supabase.co";
var SUPABASE_KEY = "sb_publishable_1_4wIthV0gjkzvuNqEKsPA_tpTL2HPF";
var supabaseClient = null;
if (window.supabase && window.supabase.createClient) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  window.supabase = supabaseClient;
  window.sb = supabaseClient;
}

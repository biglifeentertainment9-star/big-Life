var SUPABASE_URL = "https://eamozcrcksfsyvngwgee.supabase.co";
var SUPABASE_KEY = "sb_publishable_1_4wIthV0gjkzvuNqEKsPA_tpTL2HPF";
var supabaseClient = null;
if (window.supabase && window.supabase.createClient) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  window.supabase = supabaseClient;
  window.sb = supabaseClient;
}
function songFromSupabase(r) {
  if (!r) return null;
  return {
    id: r.id,
    title: r.title || r.name || "",
    artist: r.artist || r.uploader_name || "",
    uploader_name: r.uploader_name || r.artist || "",
    uploader_id: r.uploader_id || "",
    genre: r.genre || "",
    price: r.price || 0,
    youtube: r.youtube || "",
    lyrics: r.lyrics || "",
    story: r.story || "",
    release_date: r.release_date || r.created_at || "",
    audio_url: r.audio_url || r.audio_path || "",
    cover_url: r.cover_url || r.cover_path || "",
    approved: r.approved !== false,
    created_at: r.created_at || "",
    plays: r.plays || 0,
    downloads: r.downloads || 0
  };
}
window.songFromSupabase = songFromSupabase;

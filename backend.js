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
  var extra = {};
  try { extra = JSON.parse(r.description || "{}"); } catch(e) { extra = {}; }
  var audio = r.audio_url || r.audio_path || r.url || "";
  var cover = r.cover_url || r.cover_path || r.cover || "";
  // Fix broken logo fallback - use a real placeholder, not logo.png
  if (!cover || cover.indexOf("logo.png") !== -1) {
    cover = "https://eamozcrcksfsyvngwgee.supabase.co/storage/v1/object/public/covers/1796809193498-441.jpg";
  }
  return {
    id: r.id,
    title: r.title || r.name || "",
    artist: r.artist || r.uploader_name || "",
    uploader_name: r.uploader_name || r.artist || "",
    uploader_id: r.uploader_id || "",
    genre: r.genre || "",
    price: r.price || extra.price || 0,
    youtube: r.youtube || extra.youtube || "",
    lyrics: r.lyrics || extra.lyrics || "",
    story: r.story || extra.bio || "",
    bio: extra.bio || "",
    feat: extra.feat || "",
    producer: extra.producer || "",
    album: extra.album || "",
    type: extra.type || "single",
    // BOTH names so player + upload both work for ALL songs
    url: audio,
    audio_url: audio,
    cover: cover,
    cover_url: cover,
    // Approval: only approved songs show on home
    approved: r.approved === true,
    status: extra.status || "live",
    date: extra.date || r.release_date || r.created_at || "",
    release_date: r.release_date || extra.date || r.created_at || "",
    created_at: r.created_at || "",
    plays: r.plays || 0,
    downloads: r.downloads || extra.downloads || 0,
    likes: extra.likes || 0,
    dislikes: extra.dislikes || 0
  };
}
window.songFromSupabase = songFromSupabase;

async function fetchSupabaseSongs() {
  if (!supabaseClient) return [];
  var res = await supabaseClient.from("songs").select("*").eq("approved", true).order("created_at", { ascending: false });
  if (res.error) throw res.error;
  return (res.data || []).map(songFromSupabase).filter(Boolean);
}
window.fetchSupabaseSongs = fetchSupabaseSongs;

// Save likes / dislikes / plays / downloads to Supabase so everyone sees them
async function saveSongStats(s){
  if(!supabaseClient || !s || !s.id) return;
  try{
    var extra = {feat:s.feat||"", producer:s.producer||"", type:s.type||"single", album:s.album||"", price:s.price||0, youtube:s.youtube||"", lyrics:s.lyrics||"", bio:s.bio||"", date:s.date||"", status:s.status||"live", downloads:s.downloads||0, likes:s.likes||0, dislikes:s.dislikes||0};
    await supabaseClient.from("songs").update({plays:s.plays||0, description:JSON.stringify(extra)}).eq("id", s.id);
  }catch(e){ console.log("stats save failed", e); }
}
window.saveSongStats = saveSongStats;

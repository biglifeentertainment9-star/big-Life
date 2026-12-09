// BIG LIFE - Supabase Backend V2 - FIXED PROJECT
const SUPABASE_URL = "https://eamozcrcksfsyvngwgee.supabase.co";
const SUPABASE_KEY = "sb_publishable_1_4wIthV0gjkzvuNqEKsPA_tpTL2HPF";
const supabase = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

function songFromSupabase(d){
  let extra = {};
  try{ extra = JSON.parse(d.description || "{}"); }catch(e){}
  return {
    id: d.id, title: d.title, artist: d.artist, genre: d.genre || "Afrobeat",
    cover: d.cover_url || "logo.png", audio: d.audio_url, url: d.audio_url,
    plays: d.plays || 0, likes: extra.likes || 0, dislikes: extra.dislikes || 0,
    price: extra.price || 0, date: extra.date || d.created_at?.slice(0,10),
    status: extra.status || "live", feat: extra.feat || "", producer: extra.producer || "",
    type: extra.type || "Single", album: extra.album || "", youtube: extra.youtube || "",
    lyrics: extra.lyrics || "", bio: extra.bio || "", downloads: extra.downloads || 0,
    uploader: d.uploader_name || d.artist
  };
}

async function fetchSupabaseSongs(){
  if(!supabase) return [];
  const { data, error } = await supabase.from("songs").select("*").order("created_at", { ascending: false });
  if(error){ console.error("Fetch songs failed:", error); return []; }
  return (data || []).map(songFromSupabase);
}

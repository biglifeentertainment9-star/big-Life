// BIG LIFE - Supabase Backend V2 - FIXED PROJECT
const SUPABASE_URL = "https://eamozrccksfvyngpgee.supabase.co";
const SUPABASE_KEY = "PASTE-YOUR-FULL-sb_publishable_KEY-HERE-FROM-YOUR-OLD-FILE";

// FIX: Create client ONCE and make it global so index.html can use it
// Before, index.html was seeing the library (no .storage, no .from)
// Now window.supabase IS the client (has .storage and .from)
const supabaseClient = (window.supabase && window.supabase.createClient)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

// Overwrite window.supabase with the CLIENT, not the library
if (supabaseClient) {
  window.supabase = supabaseClient;
  window.supabaseClient = supabaseClient;
}
// This const is what backend.js itself uses
const supabase = supabaseClient;

function songFromSupabase(d){
  return {
    id: d.id,
    title: d.title || "Untitled",
    artist: d.artist || "Unknown Artist",
    cover: d.cover_url || "logo.png",
    audio: d.audio_url || "",
    genre: d.genre || "",
    plays: d.plays || 0,
    downloads: d.downloads || 0,
    created_at: d.created_at
  };
}

async function fetchSupabaseSongs(){
  if(!supabase) return [];
  const { data, error } = await supabase
    .from("songs")
    .select("*")
    .order("created_at", { ascending: false });
  if(error){ console.warn("Supabase fetch error", error); return []; }
  return (data || []).map(songFromSupabase);
}

// Make functions available to index.html
window.fetchSupabaseSongs = fetchSupabaseSongs;
window.songFromSupabase = songFromSupabase;

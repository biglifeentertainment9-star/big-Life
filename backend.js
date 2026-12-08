// BIG LIFE BACKEND V2 - Forces client
const SUPABASE_URL = "https://qnsscgzqujrytnmbnbu.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFuc3NzY2d6cXVyanl0bm1iYm51Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MzgyMDAsImV4cCI6MjExMjMxNDIwMH0.q9sL3DK0824WC4upEsw9mIWf1FM4tMyPi_7KsKnB_8A";
var BL_CLIENT = null;
try {
  var lib = window.supabase;
  if (lib && lib.createClient) {
    BL_CLIENT = lib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    window.supabase = BL_CLIENT;
    window.BL_CLIENT = BL_CLIENT;
  }
} catch(e){ console.log("Backend init failed", e); }
var supabase = BL_CLIENT;
async function fetchSupabaseSongs(){
  var client = window.BL_CLIENT || supabase;
  if(!client) return null;
  try{
    var q = client.from('songs').select('*').order('created_at',{ascending:false});
    var t = new Promise(function(_,rej){ setTimeout(function(){ rej(new Error('timeout')); },5000); });
    var res = await Promise.race([q,t]);
    if(res.error) return null;
    return (res.data||[]).map(function(r){
      var ex={}; try{ ex=JSON.parse(r.description||'{}'); }catch(e){ ex={}; }
      return {id:r.id,title:r.title||'',artist:r.artist||'',genre:r.genre||'Other',cover:r.cover_url||'logo.png',url:r.audio_url||'',plays:Number(r.plays||0),likes:Number(ex.likes||0),dislikes:Number(ex.dislikes||0),bio:ex.bio||'',lyrics:ex.lyrics||'',feat:ex.feat||'',producer:ex.producer||'',type:ex.type||'Song',date:ex.date||r.created_at||''};
    });
  }catch(e){ return null; }
}
async function saveSongToSupabase(s){
  var client = window.BL_CLIENT || supabase;
  if(!client) return false;
  try{
    var res = await client.from('songs').insert([{title:s.title,artist:s.artist,genre:s.genre,cover_url:s.cover,audio_url:s.url,description:JSON.stringify({likes:s.likes||0,dislikes:s.dislikes||0,bio:s.bio||'',lyrics:s.lyrics||'',feat:s.feat||'',producer:s.producer||'',type:s.type||'Song',date:s.date||''})}]);
    return !res.error;
  }catch(e){ return false; }
}

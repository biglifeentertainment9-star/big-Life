// BIG LIFE - Part 1 Server
const express=require('express'); const multer=require('multer'); const path=require('path'); const fs=require('fs');
const app=express(); app.use(express.json()); app.use(express.static('.')); app.use('/uploads',express.static('uploads'));
if(!fs.existsSync('uploads')) fs.mkdirSync('uploads');
let songs=[]; let videos=[];
const storage=multer.diskStorage({destination:'uploads/',filename:(req,file,cb)=>cb(null,Date.now()+'-'+file.originalname)});
const upload=multer({storage:storage,limits:{fileSize:50*1024*1024},fileFilter:(req,file,cb)=>{
 if(file.fieldname==='audio' && !/\.mp3$|\.wav$/i.test(file.originalname)) return cb(new Error('Only MP3 and WAV allowed for audio!'));
 if(file.fieldname==='video' && !file.mimetype.startsWith('video/')) return cb(new Error('Only video files allowed!'));
 cb(null,true);
}});
app.get('/api/songs',(req,res)=>res.json(songs));
app.get('/api/videos',(req,res)=>res.json(videos));
app.post('/api/upload-song',upload.fields([{name:'audio',maxCount:1},{name:'cover',maxCount:1}]),(req,res)=>{
 if(req.files.audio && req.files.audio[0].size>10*1024*1024) return res.json({success:false,message:'Audio must be max 10MB!'});
 let s={_id:Date.now().toString(),title:req.body.title,artist:req.body.artist,genre:req.body.genre,audio:'/uploads/'+req.files.audio[0].filename,cover:req.files.cover?'/uploads/'+req.files.cover[0].filename:'',likes:0,plays:0,downloads:0,createdAt:new Date()};
 songs.unshift(s); res.json({success:true,message:'Song published instantly!',song:s});
});
app.post('/api/upload-video',upload.single('video'),(req,res)=>{
 if(req.file.size>50*1024*1024) return res.json({success:false,message:'Video must be max 50MB!'});
 let v={_id:Date.now().toString(),title:req.body.title,user:req.body.user,video:'/uploads/'+req.file.filename,likes:0,views:0,comments:[],createdAt:new Date()};
 videos.unshift(v); res.json({success:true,message:'Video posted instantly!',video:v});
});
app.post('/api/like-song/:id',(req,res)=>{let s=songs.find(x=>x._id===req.params.id); if(s)s.likes++; res.json({success:true});});
app.post('/api/like-video/:id',(req,res)=>{let v=videos.find(x=>x._id===req.params.id); if(v)v.likes++; res.json({success:true});});
app.post('/api/comment-video/:id',(req,res)=>{let v=videos.find(x=>x._id===req.params.id); if(v)v.comments.push({text:req.body.text,date:new Date()}); res.json({success:true});});
app.post('/api/follow',(req,res)=>res.json({success:true,message:'Followed!'}));
app.get('/',(req,res)=>res.sendFile(path.join(__dirname,'index.html')));
const PORT=process.env.PORT||3000; app.listen(PORT,()=>console.log('BIG LIFE Part 1 running on '+PORT));

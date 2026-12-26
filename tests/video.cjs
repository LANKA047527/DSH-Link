// node tests/video.cjs path-to-ffmpeg
const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict'),path=require('node:path')
const ui=fs.readFileSync(path.join(__dirname,'../desktop/client.js'),'utf8')
const {packets,codecName}=new Function(ui.slice(ui.indexOf('function packets('),ui.indexOf('function LivePane('))+';return {packets,codecName}')()
const run=(args,input)=>cp.execFileSync(process.argv[2]||'ffmpeg',['-v','error',...args],{input,maxBuffer:8000000})
const sample=run(['-f','lavfi','-i','testsrc2=size=720x1280:rate=30','-frames:v','60','-an','-c:v','libx264','-preset','ultrafast','-tune','zerolatency','-profile:v','baseline','-x264-params','aud=1:keyint=30','-b:v','3M','-f','h264','pipe:1'])
const marker=Buffer.from('0000000109','hex')
let parts=[],frames=[],i=0
while(i<sample.length){
 const j=sample.indexOf(marker,i+5)
 const data=sample.subarray(i,j===-1?sample.length:j)
 const h=Buffer.alloc(5)
 h[0]=i===0||data.includes(Buffer.from('00000167','hex'))?1:2
 h.writeUInt32BE(data.length,1);parts.push(h,data)
 i+=data.length
}
const feed=packets((kind,data)=>{
 if(kind===1)assert.match(codecName(data),/^avc1\.42/)
 frames.push(Buffer.from(data))
})
const wire=Buffer.concat(parts)
for(let p=0;p<wire.length;){let n=1+(p*37%16384);feed(wire.subarray(p,p+n));p+=n}
assert.equal(frames.length,60)
const rebuilt=Buffer.concat(frames)
assert.deepEqual(rebuilt,sample)
const decoded=run(['-f','h264','-i','pipe:0','-f','framemd5','pipe:1'],rebuilt).toString().split(/\r?\n/).filter(s=>s.startsWith('0,'))
assert.equal(decoded.length,60)
console.log('PASS:',rebuilt.length,'bytes, 60 identical access units, 60 decoded frames, 720x1280')

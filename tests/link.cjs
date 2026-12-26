const fs=require('node:fs'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events')
const path=require('node:path'),cp=require('node:child_process'),os=require('node:os')
process.chdir(path.resolve(__dirname,'..'))
const ui=fs.readFileSync('desktop/client.js','utf8')
const api=fs.readFileSync('desktop/index.js','utf8')
const {packets,codecName}=new Function(ui.slice(ui.indexOf('function packets('),ui.indexOf('function LivePane('))+';return {packets,codecName}')()
function packet(k,b){const head=Buffer.alloc(5);head[0]=k;head.writeUInt32BE(b.length,1);return Buffer.concat([head,b])}
const key=Buffer.from('000000016742c01f00000168a000000165ab','hex')
const delta=Buffer.from('00000141010203','hex')
const msg=Buffer.from('仅分享这一段 📱')
const bytes=Buffer.concat([packet(1,key),packet(2,delta),packet(3,msg)])
assert.equal(codecName(key),'avc1.42c01f')
assert.throws(()=>codecName(delta))
for(let i=0;i<=bytes.length;i++){
 let frames=[];const feed=packets((kind,b)=>frames.push([kind,Buffer.from(b)]))
 feed(bytes.subarray(0,i));feed(bytes.subarray(i))
 assert.deepEqual(frames,[[1,key],[2,delta],[3,msg]])
}
assert.throws(()=>packets(()=>{})(Buffer.from([1,255,255,255,255])))
console.log('PASS: '+(bytes.length+1)+' split positions, AVC config, UTF-8, malformed packets')
let socket,seen=[],count=1,cleaned=0
const point=new Function(ui.slice(ui.indexOf('function screenPoint('),ui.indexOf('function LivePane('))+';return screenPoint')()
const canvas={width:720,height:1280,getBoundingClientRect:()=>({left:10,top:20,width:600,height:640})}
assert.equal(point(canvas,{clientX:50,clientY:300}),null)
assert.deepEqual(point(canvas,{clientX:310,clientY:340}),[.5,.5])
assert.deepEqual(point(canvas,{clientX:490,clientY:660}),[1,1])
globalThis.transport={
 createConnection({host,port}){
  assert.equal(host,'127.0.0.1');assert.equal(port,34999)
  socket=Object.assign(new EventEmitter(),{setTimeout(ms){this.timeout=ms},setNoDelay(){},destroy(){this.dead=true},write(data){this.pin=data}})
  return socket
 },
 execFile(file,args,opts,cb){
  seen.push(args)
  if(args.includes('dumpsys'))return cb(null,'Display: mDisplayId=1\n cur=720x1280\n Display: mDisplayId=0\n cur=1080x1920 app=1080x1800','')
  if(args.includes('--remove'))cleaned++
  cb(null,args[0]==='devices'?'List of devices attached\n'+'ABC123 device\n'.repeat(count):'34999\n','')
 }
}
function response(){
 return Object.assign(new EventEmitter(),{writeHead(code,headers){this.code=code;this.headers=headers;this.headersSent=true},write(b){this.chunk=b;return true},end(){this.finished=true}})
}
;(async()=>{
 const js=api.replaceAll("'node:child_process'","'data:text/javascript,export const {spawn,execFile}=globalThis.transport'").replace("'node:net'","'data:text/javascript,export const {createConnection}=globalThis.transport'")
 const server=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
 let route,control
 server.apply({effect:fn=>fn(),webServer:{register:r=>{if(r.path.endsWith('/live'))route=r;if(r.path.endsWith('/control'))control=r}}})
 assert.equal(control.auth,'required')
 assert.equal(route.auth,'required')
 const req={method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{origin:'dsh-app://app','x-dsh-link':'00123456'}}
 let r=response();await route.handler({...req,method:'GET'},r);assert.equal(r.code,403)
 r=response();await route.handler({...req,headers:{...req.headers,origin:'https://external.invalid'}},r);assert.equal(r.code,403)
 assert.equal(seen.length,0)
 for(count of [0,2]){r=response();await route.handler(req,r);assert.equal(r.code,409)}
 count=1;r=response();await route.handler(req,r);socket.emit('connect')
 assert.equal(socket.timeout,10000)
 assert.equal(socket.pin,'00123456');socket.emit('data',bytes);assert.equal(r.code,200);assert.deepEqual(r.chunk,bytes)
 assert.equal(socket.timeout,0)
 console.log('PASS: timeout only during pairing, no idle cutoff after first data')
 const id=r.headers['x-dsh-control']
 assert.ok(id)
 async function send(action,headers={}){
   const res=response()
   await control.handler({...req,headers:{origin:'dsh-app://app','x-dsh-control':id,'x-dsh-action':JSON.stringify(action),...headers}},res)
   return res.code
 }
 assert.equal(await send(['touch',.5,.5,.5,.5,0,9/16]),200)
 assert.deepEqual(seen.at(-1),['-s','ABC123','shell','input','tap','540','960'])
 assert.equal(await send(['touch',0,1,1,0,400,9/16]),200)
 assert.deepEqual(seen.at(-1).slice(-6),['swipe','0','1919','1079','0','400'])
 assert.equal(await send(['back']),200)
 assert.deepEqual(seen.at(-1).slice(-2),['keyevent','4'])
 assert.equal(await send(['touch',0,0,0,0,0,16/9]),409)
 assert.equal(await send(['touch',2,0,0,0,0,9/16]),400)
 assert.equal(await send(['home'],{origin:'https://external.invalid'}),403)
 assert.equal(await send(['other']),400)
 assert.equal(await send(['home'],{'x-dsh-control':'invalid'}),403)
 r.emit('close');assert.equal(socket.dead,true);assert.equal(cleaned,1)
 assert.equal(await send(['home']),403)
 console.log('PASS: main display, letterboxing, gestures, navigation and disconnect')
 r=response();await route.handler(req,r);socket.emit('close');assert.equal(r.code,502);assert.equal(cleaned,2)
 console.log('PASS: reject cross-origin, require one phone, send PIN, relay video, release forward, failed pairing')
 const callbacks=new Map(),closed=[],drawn=[]
 const {timedReader,latestPaint}=new Function('requestAnimationFrame','cancelAnimationFrame',
   ui.slice(ui.indexOf('function packets('),ui.indexOf('function LivePane('))+';return {timedReader,latestPaint}')(
   fn=>{callbacks.set(1,fn);return 1},id=>callbacks.delete(id))
 r=response();await route.handler({...req,headers:{...req.headers,'x-dsh-timing':'1'}},r)
 const blocks=[]
 for(let i=0;i<bytes.length;i+=7){socket.emit('data',bytes.subarray(i,i+7));blocks.push(r.chunk)}
 assert.equal(r.headers['x-dsh-timing'],'1')
 const timed=Buffer.concat(blocks)
 for(let split=0;split<=timed.length;split++){
   const got=[]
   const parse=packets((k,b)=>got.push([k,Buffer.from(b)]))
   const read=timedReader((b,ts)=>{assert.ok(ts>0&&ts<=Date.now());parse(b)})
   read(timed.subarray(0,split));read(timed.subarray(split))
   assert.deepEqual(got,[[1,key],[2,delta],[3,msg]])
 }
 r.emit('close')
 const paint=latestPaint(f=>drawn.push(f.i))
 for(let i=0;i<60;i++)paint.offer({i,close:()=>closed.push(i)})
 assert.equal(callbacks.size,1)
 callbacks.get(1)()
 assert.deepEqual(drawn,[59]);assert.equal(new Set(closed).size,60)
 paint.offer({i:60,close:()=>closed.push(60)});paint.cancel()
 assert.equal(callbacks.size,0);assert.equal(closed.at(-1),60)
 console.log('PASS: timestamped USB fragments, latest-frame-only rendering and cleanup')
 if(process.argv[2]){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'dsh-check-'))
  const dest=path.join(root,'.dsh/profiles/desktop/node_modules/@local/dsh-phone-screen')
  fs.mkdirSync(dest,{recursive:true})
  const files=['index.js','client.js']
  const setup=action=>cp.execFileSync(process.execPath,['desktop/setup.cjs',action],{env:{...process.env,USERPROFILE:root,HOME:root}})
  for(const f of files)fs.copyFileSync(path.join(process.argv[2],f),path.join(dest,f))
  setup('install');setup('install')
  for(const f of files)assert.deepEqual(fs.readFileSync(path.join(dest,f)),fs.readFileSync(path.join('desktop',f)))
  setup('restore')
  for(const f of files)assert.deepEqual(fs.readFileSync(path.join(dest,f)),fs.readFileSync(path.join(process.argv[2],f)))
  console.log('PASS: install twice and restore original byte-for-byte',root)
 }
})().catch(e=>{console.error(e.message);process.exitCode=1})

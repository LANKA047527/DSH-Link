const assert=require('node:assert/strict')
const ui=require('node:fs').readFileSync(__dirname+'/../desktop/client.js','utf8')
const src=ui.slice(ui.indexOf('function packets('),ui.indexOf('function PhoneScreenPane('))
let slots=[],idx=0,effect,callback,decoder,feed,stats='',closed=0,drawn=[]
function useState(initial){
 const i=idx++
 if(!(i in slots))slots[i]=initial
 return [slots[i],v=>{slots[i]=v;if(i===2)stats=v}]
}
const React={useRef:v=>useState({current:v})[0]}
class Decoder{
 constructor(hooks){decoder=this;this.hooks=hooks;this.decodeQueueSize=0;this.pending=[]}
 configure(c){this.state='configured';this.config=c}
 decode(chunk){this.pending.push(chunk);this.decodeQueueSize++}
 reset(){this.pending=[];this.decodeQueueSize=0}
 close(){this.reset();this.state='closed'}
 drain(){
   while(this.pending.length){
    const f=this.pending.shift();this.decodeQueueSize--
    this.hooks.output({...f,displayWidth:720,displayHeight:1280,clone(){return {...this,close(){}}},close(){closed++}})
    this.ondequeue()
   }
 }
}
class Chunk{constructor(obj){Object.assign(this,obj);this.data=Buffer.from(obj.data)}}
const reader={read:()=>new Promise(r=>{feed=value=>r({value,done:false})}),cancel:async()=>{}}
let connects=0,signal
const fetch=async(url,opts)=>{connects++;signal=opts.signal;return {ok:true,headers:{get:k=>k==='x-dsh-timing'?'1':'paired'},body:{getReader:()=>reader}}}
const {render,startStream,endStream,publish}=new Function('React','h','useState','useEffect','styles','fetch','window','VideoDecoder','EncodedVideoChunk','requestAnimationFrame','cancelAnimationFrame',src+';return {render:LivePane,startStream,endStream,publish}')(
 React,()=>{},useState,fn=>{effect=fn},{},fetch,{VideoDecoder:Decoder},Decoder,Chunk,fn=>{callback=fn;return 1},()=>{callback=null})
function packet(kind,b){let h=Buffer.alloc(5);h[0]=kind;h.writeUInt32BE(b.length,1);return Buffer.concat([h,b])}
function frame(i,key=false){
 const t=Buffer.alloc(8);t.writeDoubleBE(Date.now()-15)
 return packet(1,Buffer.concat([t,packet(key?1:2,Buffer.from([0,0,1,key?103:65,66,0,31,i]))]))
}
const tick=()=>new Promise(r=>setImmediate(r))
;(async()=>{
 function mount(){
   idx=0;slots=[];render()
   slots[2].current={getContext:()=>({drawImage:f=>drawn.push(f.data.at(-1))})}
   return effect()
 }
 let detach=mount();startStream('00000000');await tick()
 feed(Buffer.concat(Array.from({length:20},(_,i)=>frame(i,i===0))))
 await tick()
 assert.equal(decoder.decodeQueueSize,3)
 feed(Buffer.concat([frame(20,true),frame(21)]));await tick()
 decoder.drain();callback()
 assert.deepEqual(drawn,[21]);assert.equal(closed,2);assert.equal(slots[1].session,'paired')
 decoder.hooks.error(Error('unsupported software decoder'))
 feed(Buffer.concat([frame(22),frame(23,true)]));await tick()
 assert.equal(decoder.config.hardwareAcceleration,'no-preference')
 decoder.drain();callback()
 assert.deepEqual(drawn,[21,23])
 publish({enabled:true})
 for(let i=24;i<44;i++){
   detach()
   feed(frame(i));await tick();decoder.drain();callback()
   assert.equal(drawn.at(-1),i-1)
   detach=mount()
   assert.equal(drawn.at(-1),i)
   assert.equal(slots[1].enabled,true);assert.equal(slots[1].session,'paired')
   assert.equal(signal.aborted,false);assert.equal(connects,1)
 }
 endStream();assert.equal(decoder.state,'closed');assert.equal(signal.aborted,true)
 assert.equal(slots[1].active,false);assert.equal(slots[1].enabled,false)
 detach()
 console.log('PASS: 20 tab switches, one USB connection, immediate latest frame, ADB stays enabled')
 console.log('PASS: decoder backlog recovery, latest frame, control ready, decoder fallback, disconnect')
})().catch(e=>{console.error(e);process.exitCode=1})

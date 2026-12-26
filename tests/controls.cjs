const fs=require('node:fs'), assert=require('node:assert/strict')
const js=fs.readFileSync(__dirname+'/../desktop/client.js','utf8')
const source=js.slice(js.indexOf('function screenPoint('),js.indexOf('function PhoneScreenPane('))
const actions=[],signals=[]
let slots=[],i=0,time=0
function useState(value){
  const n=i++
  if(!(n in slots))slots[n]=value
  return [slots[n],v=>slots[n]=v]
}
const React={useRef:v=>useState({current:v})[0]}
const fetch=async(url,opts)=>{
  assert.equal(url,'/api/phone-screen/control')
  assert.equal(opts.headers['X-DSH-Control'],'paired')
  actions.push(JSON.parse(opts.headers['X-DSH-Action']))
  signals.push(opts.signal)
  return {ok:true}
}
const h=(type,props,...children)=>({type,props,children})
let mount
const pane=new Function('React','h','useState','useEffect','styles','fetch','performance',source+';publish({active:true,session:"paired"});return LivePane')(React,h,useState,fn=>{mount=fn},{},fetch,{now:()=>time})
function render(){i=0;return pane()}
render()
const detach=mount()
const target={width:720,height:1280,getBoundingClientRect:()=>({width:600,height:640,top:0,left:0}),setPointerCapture(){}}
const event=(x,y)=>({button:0,isPrimary:true,pointerId:1,currentTarget:target,clientX:x,clientY:y})
function surface(){return render().children.find(el=>el?.children?.[0]?.type==='canvas').children[0].props}
async function drag(x,y,dx,dy,ms){
 const p=surface()
 p.onPointerDown(event(x,y));time+=ms;p.onPointerUp(event(x+dx,y+dy))
 await Promise.resolve()
}
;(async()=>{
 await drag(300,320,0,0,50)
 assert.equal(actions.length,0)
 const controls=render().children.find(el=>el?.children?.[0]?.children?.[0]==='开启 ADB 控制')
 controls.children[0].props.onClick()
 await drag(0,100,50,0,200)
 await drag(300,320,0,0,80)
 await drag(300,320,0,0,750)
 await drag(300,320,90,-160,250)
 assert.deepEqual(actions,[
  ['touch',.5,.5,.5,.5,0,9/16],
  ['touch',.5,.5,.5,.5,750,9/16],
  ['touch',.5,.5,.75,.25,250,9/16]])
 surface().onWheel({...event(300,320),deltaY:120})
 assert.equal(actions.length,4)
 assert.ok(actions[3][2]>actions[3][4])
 detach()
 assert.equal(signals[3].aborted,true)
 slots=[];render();mount()
 assert.equal(slots[1].enabled,true)
 assert.equal(slots[1].session,'paired')
 const toolbar=render().children.find(el=>el?.children?.[0]?.children?.[0]==='关闭控制')
 toolbar.children.find(el=>el.children[0]==='返回').props.onClick()
 assert.deepEqual(actions.at(-1),['back'])
 assert.equal(signals[4].aborted,false)
 console.log('PASS: switch during input, cancel obsolete request, use ADB after remount')
 console.log('PASS: view-only default, black bars, tap, hold, drag and wheel')
})().catch(e=>{console.error(e);process.exitCode=1})

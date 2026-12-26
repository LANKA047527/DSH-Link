import { execFile } from 'node:child_process'

export const name = 'phone-screen'
export const inject = ['webServer']

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const adbName=process.platform==='win32'?'adb.exe':'adb'
const sdkRoots=[process.env.ANDROID_HOME,process.env.ANDROID_SDK_ROOT,
  join(homedir(),'AppData','Local','Android','Sdk'),join(homedir(),'.dsh-link-build','sdk')]
const ADB_PATH=process.env.DSH_PHONE_SCREEN_ADB ||
  sdkRoots.filter(Boolean).map(dir=>join(dir,'platform-tools',adbName)).find(file=>existsSync(file)) || adbName
const FORCED_SERIAL = process.env.DSH_PHONE_SCREEN_SERIAL || ''
const MAX_BUFFER = 32 * 1024 * 1024
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const FRAME_ROUTE = '/api/phone-screen/frame.png'

class ScreenError extends Error {
  constructor(code, message, status = 503) {
    super(message)
    this.name = 'ScreenError'
    this.code = code
    this.status = status
  }
}

function asText(value) {
  if (Buffer.isBuffer(value)) return value.toString('utf8')
  return String(value ?? '')
}

function adb(args, { encoding = 'buffer', timeout = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    execFile(ADB_PATH, args, {
      encoding,
      timeout,
      maxBuffer: MAX_BUFFER,
      windowsHide: true,
    }, (error, stdout, stderr) => {
      if (error) {
        error.adbStderr = asText(stderr).trim()
        error.adbStdout = asText(stdout).trim()
        reject(error)
        return
      }
      resolve({ stdout, stderr })
    })
  })
}


function friendlyAdbError(error) {
  if (error instanceof ScreenError) return error
  if (error && error.code === 'ENOENT') {
    return new ScreenError('ADB_MISSING', `找不到 adb 可执行文件：${ADB_PATH}`, 503)
  }
  const detail = asText(error && error.adbStderr).trim()
    || asText(error && error.message).trim()
  if (/unauthorized/i.test(detail)) {
    return new ScreenError('UNAUTHORIZED', '手机尚未授权 USB 调试。请在手机弹出的提示中点击“允许”，然后重试。', 503)
  }
  if (/offline/i.test(detail)) {
    return new ScreenError('OFFLINE', '手机当前为离线状态，请重新连接 USB 数据线。', 503)
  }
  if (/no devices|device .* not found|not found.*device/i.test(detail)) {
    return new ScreenError('NO_DEVICE', '没有检测到可用的 ADB 设备。请检查 USB 连接，并在手机上允许 USB 调试。', 503)
  }
  if (error && (error.killed || error.code === 'ETIMEDOUT')) {
    return new ScreenError('TIMEOUT', 'ADB 操作超时，请检查手机连接后重试。', 504)
  }
  return new ScreenError('ADB_FAILED', detail ? `ADB 调用失败：${detail.split(/\r?\n/)[0]}` : 'ADB 调用失败。', 502)
}

async function resolveSerial() {
  if (FORCED_SERIAL) return FORCED_SERIAL
  let output
  try {
    output = (await adb(['devices'], { encoding: 'utf8', timeout: 5000 })).stdout
  } catch (error) {
    throw friendlyAdbError(error)
  }
  const rows = String(output).split(/\r?\n/).slice(1).map(line => line.trim()).filter(Boolean)
  const states = rows.map((line) => {
    const parts = line.split(/\s+/)
    return { serial: parts[0], state: parts[1] }
  })
  const ready = states.find(entry => entry.state === 'device')
  if (ready) return ready.serial
  if (states.some(entry => entry.state === 'unauthorized')) {
    throw new ScreenError('UNAUTHORIZED', '手机尚未授权 USB 调试。请在手机弹出的提示中点击“允许”，然后重试。', 503)
  }
  if (states.some(entry => entry.state === 'offline')) {
    throw new ScreenError('OFFLINE', '手机当前为离线状态，请重新连接 USB 数据线。', 503)
  }
  throw new ScreenError('NO_DEVICE', '没有检测到手机。请连接 USB 数据线，并确认已开启 USB 调试。', 503)
}

import { spawn } from 'node:child_process'

// Parse complete PNG chunks, even when ADB splits a chunk across reads.
async function* pngFrames(input) {
  let buf = Buffer.allocUnsafe(256 * 1024), used = 0, pos = 0
  for await (const data of input) {
    if (used + data.length > MAX_BUFFER) throw new Error('PNG too large')
    if (used + data.length > buf.length) {
      const grown = Buffer.allocUnsafe(Math.min(MAX_BUFFER, Math.max(buf.length * 2, used + data.length)))
      buf.copy(grown, 0, 0, used)
      buf = grown
    }
    data.copy(buf, used)
    used += data.length
    for (;;) {
      if (!pos) {
        if (used < 8) break
        if (!buf.subarray(0,8).equals(PNG_SIGNATURE)) throw new Error('Invalid PNG signature')
        pos = 8
      }
      if (used < pos + 12) break
      const size = buf.readUInt32BE(pos)
      if (size > MAX_BUFFER - pos - 12) throw new Error('Invalid PNG chunk length')
      if (used < pos + size + 12) break
      const kind = buf.toString('ascii',pos+4,pos+8)
      if (pos === 8 && (kind !== 'IHDR' || size !== 13)) throw new Error('Invalid IHDR')
      pos += size + 12
      if (kind === 'IEND') {
        if (size) throw new Error('Invalid IEND')
        const png = Buffer.from(buf.subarray(0,pos))
        buf.copy(buf,0,pos,used)
        used -= pos
        pos = 0
        yield png
      }
    }
  }
  throw new Error('ADB stream closed')
}

let session, pending, idle, fallbackUntil = 0
function stopStream() {
  clearTimeout(idle)
  const old = session
  session = undefined
  if (old?.child) old.child.kill()
}
async function nextFrame() {
  clearTimeout(idle)
  try {
    if (!session) {
      const serial = await resolveSerial()
      await adb(['-s',serial,'shell','input','keyevent','KEYCODE_WAKEUP'],{timeout:3000}).catch(()=>{})
      session = { serial }
    }
    const { serial } = session
    if (Date.now() >= fallbackUntil) {
      let timer
      try {
        if (!session.child) {
          const child = spawn(ADB_PATH,['-s',serial,'exec-out','while :; do screencap -p || break; done'],
            { windowsHide:true, stdio:['ignore','pipe','ignore'] })
          child.on('error', () => child.stdout.destroy())
          session.child = child
          session.frames = pngFrames(child.stdout)
        }
        const frame = await Promise.race([session.frames.next(),new Promise((_,reject)=>{
          timer = setTimeout(()=>reject(new Error('Stream timeout')),4500)
        })])
        if (frame.done) throw new Error('No frame')
        return {serial,png:frame.value,mode:'USB'}
      } catch {
        stopStream()
        session = {serial}
        fallbackUntil = Date.now()+30000
      } finally { clearTimeout(timer) }
    }
    const {stdout:png} = await adb(['-s',serial,'exec-out','screencap','-p'])
    if (!png.subarray(0,8).equals(PNG_SIGNATURE)) throw new ScreenError('BAD_FRAME','Invalid PNG',502)
    return {serial,png,mode:'PNG'}
  } catch (error) {
    stopStream()
    throw friendlyAdbError(error)
  } finally {
    if (session) idle = setTimeout(stopStream,1500)
  }
}
function getFrame() {
  return pending ||= nextFrame().finally(()=>{pending=undefined})
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

async function frameResponse() {
  try {
    const {serial,png,mode} = await getFrame()
    return new Response(png, {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'cache-control': 'no-store, no-cache, must-revalidate',
        'pragma': 'no-cache',
        'x-phone-serial': serial, 'x-stream-mode': mode,
      },
    })
  } catch (error) {
    const failure = error instanceof ScreenError
      ? error
      : new ScreenError('UNEXPECTED', error && error.message ? error.message : '无法获取手机画面。', 500)
    return jsonResponse(failure.status, { code: failure.code, message: failure.message })
  }
}

import { createConnection } from 'node:net'
import { randomUUID } from 'node:crypto'

const liveSockets = new Set()
const controls = new Map()
function localPost(req) {
  const {origin,host}=req.headers
  return req.method==='POST' &&
    (['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress) ||
      (!req.socket?.remoteAddress && origin==='dsh-app://app')) &&
    (!req.headers['sec-fetch-site'] || ['same-origin','none'].includes(req.headers['sec-fetch-site'])) &&
    (!origin || ['dsh-app://app','dsh-app://app/','https://'+host,'http://'+host].includes(origin))
}
const keys=new Map([['back','4'],['home','3'],['recent','187'],['up','24'],['down','25']])
async function control(req,res){
  function reply(status,text=''){
    res.writeHead(status,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'})
    res.end(text)
  }
  const id=req.headers['x-dsh-control'], session=controls.get(id)
  if(!localPost(req)||!session)return reply(403,'请重新配对')
  if(session.busy)return reply(409,'上一操作尚未结束')
  const raw=req.headers['x-dsh-action']
  let a
  try{if(typeof raw==='string'&&raw.length<=256)a=JSON.parse(raw)}catch{}
  if(!Array.isArray(a))return reply(400,'无效操作')
  const [op,x,y,u,v,ms,ratio]=a
  const prefix=['-s',session.serial,'shell']
  session.busy=true
  try{
    let args
    if(keys.has(op)&&a.length===1)args=['keyevent',keys.get(op)]
    else {
      if(op!=='touch'||a.length!==7||![x,y,u,v].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||
        !Number.isInteger(ms)||ms<0||ms>2000||!Number.isFinite(ratio)||ratio<=0)
        return reply(400,'无效手势')
      const {stdout}=await adb([...prefix,'dumpsys','window','displays'],{encoding:'utf8',timeout:3000})
      const primary=stdout.split(/\bDisplay:\s*/).find(s=>/^mDisplayId=0\b/.test(s))
      const match=primary?.match(/\bcur=(\d+)x(\d+)/)
      if(!match)return reply(409,'无法获取手机当前屏幕尺寸')
      const w=Number(match[1]),h=Number(match[2])
      if(!w||!h||Math.abs(w/h/ratio-1)>0.035)return reply(409,'屏幕方向变化，请重新开始共享')
      const point=(px,py)=>[String(Math.round(px*(w-1))),String(Math.round(py*(h-1)))]
      args=ms?['swipe',...point(x,y),...point(u,v),String(ms)]:['tap',...point(x,y)]
    }
    if(controls.get(id)!==session||res.destroyed)return reply(403,'共享已结束')
    const result=await adb([...prefix,'input',...args],{timeout:5000,encoding:'utf8'})
    if(/Error|Exception/i.test(result.stderr+result.stdout))throw Error()
    reply(200,'OK')
  }catch{reply(502,'操作失败，请检查 USB 调试和手机输入权限')}
  finally{session.busy=false}
}
async function mirror(req,res) {
  const fail=(status,msg)=>{
    if(res.destroyed)return
    if(res.headersSent){res.end();return}
    res.writeHead(status,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'})
    res.end(msg)
  }
  const pin=req.headers['x-dsh-link']
  if(!localPost(req)||typeof pin!=='string'||!/^\d{8}$/.test(pin))
    return fail(403,'请从 DSH 右栏输入手机显示的 8 位配对码')
  const id=randomUUID()
  let serial,port,socket,closed=false
  const release=()=>{
    controls.delete(id)
    closed=true
    if(socket){liveSockets.delete(socket);socket.destroy()}
    if(port){
      const arg='tcp:'+port
      port=null
      adb(['-s',serial,'forward','--remove',arg],{timeout:3000}).catch(()=>{})
    }
  }
  res.once('close',release)
  try {
    const rows=(await adb(['devices'],{encoding:'utf8',timeout:5000})).stdout.split(/\r?\n/)
      .map(s=>s.trim().split(/\s+/)).filter(([id,state])=>state==='device' && !id.includes(':') && !id.startsWith('emulator-') && (!FORCED_SERIAL||FORCED_SERIAL===id))
    if(rows.length!==1)return fail(409,'请连接一台已授权 USB 调试的手机')
    serial=rows[0][0]
    if(closed)return
    const value=(await adb(['-s',serial,'forward','tcp:0','localabstract:dsh_link_v1'],{encoding:'utf8',timeout:6000})).stdout.trim()
    if(!/^\d{1,5}$/.test(value)||Number(value)<1||Number(value)>65535)throw Error('ADB forward')
    port=value
    if(closed)return release()
    socket=createConnection({host:'127.0.0.1',port:Number(port)})
    liveSockets.add(socket)
    socket.setNoDelay(true)
    socket.setTimeout(10000,()=>socket.destroy())
    socket.on('error',()=>socket.destroy())
    socket.once('close',()=>{release();fail(502,'连接已结束，请确认已开始共享并重新查看配对码')})
    socket.once('connect',()=>socket.write(pin,'ascii'))
    const timed=req.headers['x-dsh-timing']==='1'
    socket.on('data',chunk=>{
      if(closed)return
      const arrived=Date.now()
      if(!res.headersSent){
        // The handshake has completed. A static or sleeping display can go quiet
        // indefinitely. Actual USB disconnects still close the forwarded socket.
        socket.setTimeout(0)
        res.setTimeout?.(0)
        controls.set(id,{serial,busy:false})
        res.socket?.setNoDelay?.(true)
        res.writeHead(200,{'content-type':'application/octet-stream','cache-control':'no-store, no-transform','x-accel-buffering':'no','x-content-type-options':'nosniff','x-dsh-control':id,'x-dsh-timing':timed?'1':'0'})
      }
      // Timestamp each USB read, including fragments of a larger access unit.
      if(timed){
        const block=Buffer.allocUnsafe(13+chunk.length)
        block[0]=1;block.writeUInt32BE(chunk.length+8,1)
        block.writeDoubleBE(arrived,5);chunk.copy(block,13);chunk=block
      }
      if(!res.write(chunk)){socket.pause();res.once('drain',()=>socket.resume())}
      res.flush?.()
    })
  }catch(e){release();fail(502,friendlyAdbError(e).message)}
}

export function apply(ctx) {
  ctx.effect(()=>()=>{controls.clear();for(const s of liveSockets)s.destroy()},'DSH Link cleanup')
  ctx.effect(()=>ctx.webServer.register({
    kind:'exact',path:'/api/phone-screen/control',auth:'required',handler:control
  }),'DSH Link control')
  ctx.effect(()=>ctx.webServer.register({
    kind:'exact', path:'/api/phone-screen/live',auth:'required', handler:mirror
  }),'DSH Link USB')
  ctx.effect(() => () => stopStream(), "phone-screen cleanup")
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: FRAME_ROUTE,
    auth: 'required',
    resource: frameResponse,
  }), 'phone-screen frame route')
}

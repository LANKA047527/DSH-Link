window.__ModuleLoader__.load({
  id: '@local/dsh-phone-screen',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect } = React

    const locale = (typeof document !== 'undefined' && document.documentElement.lang)
      || (typeof navigator !== 'undefined' && navigator.language)
      || ''
    const isChinese = !locale || locale.toLowerCase().startsWith('zh')
    const text = isChinese ? {
      tabTitle: '手机屏幕',
      guideTitle: '查看手机屏幕',
      guideDescription: '在右栏实时查看通过 USB 连接、已开启 USB 调试的手机屏幕。',
      title: '手机屏幕',
      pause: '暂停',
      resume: '继续',
      refresh: '刷新',
      connecting: '正在连接…',
      connected: '已连接',
      disconnected: '未连接',
      cannotConnect: '暂时看不到手机画面',
      waiting: '正在等待手机返回第一帧画面…',
      hintUnlock: '请确认 USB 连接和 USB 调试授权；如果手机显示锁屏，请先在手机上解锁。',
      imageAlt: '手机实时屏幕',
      updated: '更新于',
      captureHint: '连续取帧',
      unknown: '未知错误',
    } : {
      tabTitle: 'Phone screen',
      guideTitle: 'View phone screen',
      guideDescription: 'View the screen of a USB-connected phone with USB debugging enabled in the right sidebar.',
      title: 'Phone screen',
      pause: 'Pause',
      resume: 'Resume',
      refresh: 'Refresh',
      connecting: 'Connecting…',
      connected: 'Connected',
      disconnected: 'Disconnected',
      cannotConnect: 'Phone screen is unavailable',
      waiting: 'Waiting for the first frame from the phone…',
      hintUnlock: 'Check the USB connection and debugging authorization; unlock the phone if its lock screen is shown.',
      imageAlt: 'Live phone screen',
      updated: 'Updated',
      captureHint: 'Live',
      unknown: 'Unknown error',
    }
    const copy = key => text[key] || key

    const styles = {
      root: {
        boxSizing: 'border-box',
        height: '100%',
        minHeight: '260px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: '12px',
        background: 'var(--dsw-alias-bg-base)',
        color: 'var(--dsw-alias-label-primary)',
        fontFamily: 'inherit',
        lineHeight: 1.4,
      },
      header: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '8px',
      },
      title: { fontSize: '14px', fontWeight: 600 },
      statusRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        marginTop: '4px',
        fontSize: '11px',
        color: 'var(--dsw-alias-label-secondary)',
        minWidth: 0,
      },
      dot: { width: '6px', height: '6px', borderRadius: '50%', flex: 'none' },
      statusText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      buttons: { display: 'flex', gap: '6px', flex: 'none' },
      button: {
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: '7px',
        background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
        padding: '4px 9px',
        fontSize: '12px',
        fontFamily: 'inherit',
        cursor: 'pointer',
      },
      stage: {
        flex: '1 1 auto',
        minHeight: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: '10px',
        background: 'var(--dsw-alias-bg-layer-2)',
      },
      image: {
        display: 'block',
        width: '100%',
        height: '100%',
        maxHeight: '100%',
        objectFit: 'contain',
        userSelect: 'none',
      },
      placeholder: {
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        padding: '18px',
        textAlign: 'center',
        maxWidth: '300px',
      },
      placeholderTitle: { fontSize: '13px', fontWeight: 600 },
      placeholderBody: {
        fontSize: '12px',
        color: 'var(--dsw-alias-label-secondary)',
        overflowWrap: 'anywhere',
      },
      hint: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' },
      footer: {
        display: 'flex',
        justifyContent: 'space-between',
        gap: '8px',
        fontSize: '10px',
        color: 'var(--dsw-alias-label-secondary)',
      },
    }

    function PhoneIcon({ size = 16 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': true, style: { display: 'block' },
      },
      h('rect', { x: 5, y: 2.5, width: 14, height: 19, rx: 2.5, stroke: 'currentColor', strokeWidth: 1.8 }),
      h('path', { d: 'M9.5 18.5h5', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }))
    }

        function packets(onPacket){
      let buffer=new Uint8Array(65536), used=0
      return chunk=>{
        if(used+chunk.length>12*1024*1024)throw Error('数据包超限')
        if(used+chunk.length>buffer.length){
          const next=new Uint8Array(Math.max(used+chunk.length,buffer.length*2))
          next.set(buffer.subarray(0,used));buffer=next
        }
        buffer.set(chunk,used);used+=chunk.length
        let i=0
        while(used-i>=5){
          const kind=buffer[i], len=new DataView(buffer.buffer).getUint32(i+1)
          if(![1,2,3].includes(kind)||!len||len>8*1024*1024)throw Error('不支持的数据包')
          if(used-i<5+len)break
          onPacket(kind,buffer.subarray(i+5,i+5+len))
          i+=5+len
        }
        if(i){buffer.copyWithin(0,i,used);used-=i}
      }
    }
    function codecName(data){
      for(let i=0;i+6<data.length;i++){
        if(!data[i]&&!data[i+1]&&data[i+2]===1&&(data[i+3]&31)===7)
          return 'avc1.'+Array.from(data.slice(i+4,i+7),v=>v.toString(16).padStart(2,'0')).join('')
      }
      throw Error('手机未返回 Annex B 的 H.264 参数，请改用截图模式')
    }
    function timedReader(feed){
      return packets((kind,data)=>{
        if(kind!==1||data.length<=8)throw Error('无效的 USB 时间戳')
        const timestamp=new DataView(data.buffer,data.byteOffset,8).getFloat64(0)
        feed(data.subarray(8),timestamp)
      })
    }
    function latestPaint(draw){
      let latest=null,handle=null
      function cancel(){
        if(handle!==null)cancelAnimationFrame(handle)
        handle=null;latest?.close();latest=null
      }
      function offer(frame){
        latest?.close()
        latest=frame
        if(handle===null)handle=requestAnimationFrame(()=>{
          handle=null
          const f=latest;latest=null
          try{draw(f)}finally{f.close()}
        })
      }
      return {offer,cancel}
    }
    function screenPoint(c,e){
      const r=c.getBoundingClientRect()
      const k=Math.min(r.width/c.width,r.height/c.height)
      if(!(k>0))return null
      const x=(e.clientX-r.left-r.width/2)/(c.width*k)+.5
      const y=(e.clientY-r.top-r.height/2)/(c.height*k)+.5
      return x>=0&&x<=1&&y>=0&&y<=1?[x,y]:null
    }
    // The plugin owns one transport. Sidebar panes are temporary views of it.
    const views=new Set()
    const idle=stats=>({active:false,stats,shared:'',session:'',enabled:false})
    let live=idle('等待配对'),stopStream=null,lastFrame=null
    function publish(patch){
      live={...live,...patch}
      for(const view of views)view.update(live)
    }
    function endStream(reason='已断开，请在手机上结束共享'){
      const stop=stopStream
      stopStream=null
      stop?.()
      lastFrame?.close();lastFrame=null
      for(const view of views)view.cancel()
      publish(idle(reason))
    }
    function drawFrame(c,frame){
      if(!c)return
      if(c.width!==frame.displayWidth||c.height!==frame.displayHeight){
        c.width=frame.displayWidth;c.height=frame.displayHeight
      }
      c.getContext('2d',{alpha:false,desynchronized:true}).drawImage(frame,0,0)
    }
    function startStream(key){
      if(live.active)return
      publish({...idle('正在连接 USB…'),active:true})
      const setStats=stats=>publish({stats})
      let gone=false,decoder=null,count=0,since=performance.now(),arrived=0
      let painter,config,waiting=false,queued=[],lastStamp=0,software=true
      const ctrl=new AbortController()
      function failed(e){
        if(gone)return
        endStream(e.message || '连接已断开')
      }
      async function connect(){
        if(!window.VideoDecoder)throw Error('当前 DSH 不支持 WebCodecs，请切换到截图模式')
        setStats('正在连接 USB…')
        const res=await fetch('/api/phone-screen/live',{method:'POST',credentials:'same-origin',
          headers:{'X-DSH-Link':key,'X-DSH-Timing':'1'},cache:'no-store',signal:ctrl.signal})
        if(!res.ok)throw Error((await res.text()).slice(0,130)||'连接失败')
        if(gone)return
        const reader=res.body.getReader()
        const controlId=res.headers.get('x-dsh-control')
        const timed=res.headers.get('x-dsh-timing')==='1'
        ctrl.signal.addEventListener('abort',()=>reader.cancel().catch(()=>{}),{once:true})
        painter=latestPaint(frame=>{
          if(gone)return
          lastFrame?.close()
          lastFrame=frame.clone()
          for(const view of views)drawFrame(view.canvas.current,frame)
          if(controlId&&!live.session)publish({session:controlId})
          const t=performance.now()
          count++
          if(t-since>=1000){
            const age=Math.max(0,Math.round(Date.now()-frame.timestamp/1000))
            setStats(frame.displayWidth+' × '+frame.displayHeight+'  ·  '+(count*1000/(t-since)).toFixed(1)+' FPS · '+(timed?'电脑端 ':'解码 ')+age+' ms')
            count=0;since=t
          }
        })
        function pump(){
          if(gone||!decoder||decoder.state!=='configured')return
          try{
            while(queued.length&&decoder.decodeQueueSize<3)decoder.decode(queued.shift())
          }catch(e){failed(e)}
        }
        function decodeError(error){
          if(gone)return
          if(!software)return failed(error)
          software=false;queued=[];painter.cancel()
          if(decoder&&decoder.state!=='closed')decoder.close()
          decoder=null
          setStats('切换系统解码器，等待关键帧…')
        }
        const parse=packets((kind,data)=>{
          if(kind===3){publish({shared:new TextDecoder().decode(data)});return}
          if(!decoder){
            if(kind!==1)return
            config={codec:codecName(data),optimizeForLatency:true,hardwareAcceleration:software?'prefer-software':'no-preference'}
            decoder=new VideoDecoder({error:decodeError,output:f=>gone?f.close():painter.offer(f)})
            decoder.ondequeue=pump
            decoder.configure(config)
            since=performance.now();setStats('已连接 · 低延迟 H.264')
          }
          // Never discard an individual reference frame and keep its dependents.
          if(kind===1){
            if(waiting||queued.length||decoder.decodeQueueSize>=3){
              queued=[];decoder.reset();decoder.configure(config);painter.cancel()
            }
            waiting=false
          }else if(waiting||queued.length>=60){
            waiting=true;queued=[];return
          }
          lastStamp=Math.max(lastStamp+1,arrived*1000)
          queued.push(new EncodedVideoChunk({type:kind===1?'key':'delta',timestamp:lastStamp,data}))
          pump()
        })
        const feed=timed?timedReader((chunk,ts)=>{arrived=ts;parse(chunk)}):chunk=>{arrived=Date.now();parse(chunk)}
        while(!gone){const {done,value}=await reader.read();if(done)throw Error('已断开，请使用新配对码');if(!gone)feed(value)}
      }
      stopStream=()=>{gone=true;queued=[];painter?.cancel();ctrl.abort();if(decoder&&decoder.state!=='closed')decoder.close()}
      connect().catch(failed)
    }
    function LivePane(){
      const [pin,setPin]=useState(''),[state,update]=useState(live)
      const {active:key,stats,shared,session,enabled}=state
      const canvas=React.useRef(null)
      const [notice,setNotice]=useState(''),gesture=React.useRef(null),pending=React.useRef(null)
      function cancelInput(){
        gesture.current=null
        pending.current?.abort()
        pending.current=null
      }
      useEffect(()=>{
        const view={canvas,update,cancel:cancelInput}
        views.add(view)
        update(live)
        if(lastFrame)drawFrame(canvas.current,lastFrame)
        return ()=>{views.delete(view);cancelInput()}
      },[])
      function toggleControl(){
        cancelInput();setNotice('')
        publish({enabled:!enabled})
      }
      async function input(action){
        if(!enabled||!live.enabled||!session||session!==live.session||pending.current)return
        const task=new AbortController()
        pending.current=task
        setNotice('操作中…')
        try{
          const res=await fetch('/api/phone-screen/control',{method:'POST',credentials:'same-origin',
            signal:task.signal,headers:{'X-DSH-Control':session,'X-DSH-Action':JSON.stringify(action)}})
          if(!res.ok)throw Error((await res.text()).slice(0,100)||'操作失败')
          if(!task.signal.aborted)setNotice('')
        }catch(e){if(!task.signal.aborted)setNotice(e.message)}
        finally{if(pending.current===task)pending.current=null}
      }
      function down(e){
        if(!enabled||!e.isPrimary||e.button!==0||pending.current)return
        const p=screenPoint(e.currentTarget,e)
        if(!p)return
        e.currentTarget.setPointerCapture(e.pointerId)
        gesture.current={p,id:e.pointerId,t:performance.now(),x:e.clientX,y:e.clientY}
      }
      function up(e){
        const g=gesture.current,c=e.currentTarget
        if(!g||g.id!==e.pointerId)return
        gesture.current=null
        const end=screenPoint(c,e)
        if(!end)return
        const elapsed=Math.round(performance.now()-g.t)
        const drag=Math.hypot(e.clientX-g.x,e.clientY-g.y)>5
        const ms=drag?Math.max(100,Math.min(1500,elapsed)):elapsed>=500?Math.min(2000,elapsed):0
        input(['touch',...g.p,...(drag?end:g.p),ms,c.width/c.height])
      }
      function wheel(e){
        if(!enabled||!e.deltaY||e.ctrlKey)return
        const c=e.currentTarget,p=screenPoint(c,e)
        if(!p)return
        const d=Math.sign(e.deltaY)*.18
        input(['touch',p[0],.5+d,p[0],.5-d,240,c.width/c.height])
      }
      return h('div',{style:{...styles.root,flex:1,minHeight:0,padding:0}},
        h('div',{style:styles.hint,role:'status'},stats),
        !key?h('div',{style:styles.hint},'切换侧栏保持连接 · 配对后可开启 ADB 控制'):null,
        key?h('div',{style:{...styles.header,gap:6}},
          h('span',{style:styles.hint},'隐藏面板后继续共享'),
          h('button',{style:styles.button,onClick:()=>endStream()},'断开 USB')) :
        h('form',{style:styles.buttons,onSubmit:e=>{e.preventDefault();if(pin.length===8){setNotice('');startStream(pin);setPin('')}}},
          h('input',{type:'password',inputMode:'numeric',autoComplete:'off',placeholder:'手机上的 8 位配对码',value:pin,
             style:{...styles.button,minWidth:0,flex:1},onChange:e=>setPin(e.target.value.replace(/\D/g,'').slice(0,8))}),
          h('button',{style:styles.button,disabled:pin.length!==8},'连接')),
        key&&session?h('div',{style:{display:'flex',gap:5,flexWrap:'wrap',alignItems:'center'}},
          h('button',{type:'button','aria-pressed':enabled,style:{...styles.button,...(enabled?{background:'#00695c',color:'white'}:{})},
            onClick:toggleControl},enabled?'关闭控制':'开启 ADB 控制'),
          ...(enabled?[['back','返回'],['home','主页'],['recent','最近任务'],['down','音量−'],['up','音量+']].map(([op,label])=>
            h('button',{key:op,type:'button',style:styles.button,onClick:()=>input([op])},label)):[])):null,
        enabled?h('div',{style:styles.hint,role:'status'},notice||'单击点按 · 按住后松开长按 · 拖动或滚轮滑动'):null,
        h('div',{style:styles.stage},key?h('canvas',{ref:canvas,style:{...styles.image,cursor:enabled?'crosshair':'default',touchAction:'none'},
          onPointerDown:down,onPointerUp:up,onPointerCancel:()=>{gesture.current=null},onLostPointerCapture:()=>{gesture.current=null},onWheel:wheel}):
          h('div',{style:styles.placeholder},h('strong',null,'DSH Link'),h('span',{style:styles.placeholderBody},'请在手机上打开 DSH Link，选择开始共享，再输入配对码。'))),
        shared&&key?h('div',{style:{maxHeight:130,overflow:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere',userSelect:'text'}},
          h('button',{style:styles.button,onClick:()=>publish({shared:''})},'清除文字'),h('p',null,shared)):null)
    }
    function PhoneScreenPane(){
      const [legacy,setLegacy]=useState(false)
      return h('div',{style:styles.root},h('div',{style:styles.header},
        h('strong',null,legacy?'ADB 截图':'DSH Link  /  USB'),
        h('button',{style:styles.button,onClick:()=>{if(!legacy&&live.active)endStream('已切换到截图模式，请重新配对');setLegacy(!legacy)}},legacy?'返回视频':'截图模式')),
        legacy?h('div',{style:{flex:1,minHeight:0}},h(SnapshotPane)):h(LivePane))
    }

    function SnapshotPane() {
      const saved = React.useRef({epoch:0,url:null})
      useEffect(()=>()=>{ if(saved.current.url) URL.revokeObjectURL(saved.current.url) },[])
      const [frameUrl, setFrameUrl] = useState(null)
      const [status, setStatus] = useState({ kind: 'loading', message: '' })
      const [running, setRunning] = useState(true)
      const [epoch, setEpoch] = useState(0)
      const [rate,setRate] = useState('')
      const [updatedAt, setUpdatedAt] = useState(0)

      useEffect(() => {
        let disposed = false, count = 0, since = performance.now()
        setRate('')
        
        let timer = null
        if (!running && saved.current.epoch === epoch) return
        saved.current.epoch = epoch
        let currentUrl = saved.current.url
        let controller = null

        async function load() {
          if (disposed) return
          const start = performance.now()
          let delay = 1500
          controller = new AbortController()
          try {
            const response = await fetch(`/api/phone-screen/frame.png?t=${Date.now()}`, {
              cache: 'no-store',
              credentials: 'same-origin',
              signal: controller.signal,
            })
            if (!response.ok) {
              let message = `HTTP ${response.status}`
              try {
                const body = await response.json()
                if (body && body.message) message = body.message
              } catch (_) {}
              throw new Error(message)
            }
            const blob = await response.blob()
            if (disposed) return
            const nextUrl = URL.createObjectURL(blob)
            const img = new Image()
            img.src = nextUrl
            try { await img.decode() } catch (e) { URL.revokeObjectURL(nextUrl); throw e }
            if (disposed) { URL.revokeObjectURL(nextUrl); return }
            const now = performance.now()
            count++
            if (now - since >= 1000) {
              setRate((response.headers.get('x-stream-mode') || 'USB') + ' · ' + (1000 * count / (now - since)).toFixed(1) + ' FPS')
              since = now
              count = 0
            }
            delay = Math.max(0, 1000/30 - (now-start))
            if (currentUrl) URL.revokeObjectURL(currentUrl)
            saved.current.url = currentUrl = nextUrl
            setFrameUrl(nextUrl)
            setUpdatedAt(Date.now())
            const serial = response.headers.get('x-phone-serial') || ''
            setStatus(previous => previous.kind === 'ok' && previous.serial === serial
              ? previous
              : { kind: 'ok', serial })
          } catch (error) {
            if (disposed || (error && error.name === 'AbortError')) return
            if (currentUrl) {
              URL.revokeObjectURL(currentUrl)
              saved.current.url = currentUrl = null
            }
            setRate(''); count=0; since=performance.now(); setFrameUrl(null)
            setStatus({ kind: 'error', message: error && error.message ? error.message : copy('unknown') })
          } finally {
            if (!disposed && running) timer = setTimeout(load, delay)
          }
        }

        load()
        return () => {
          disposed = true
          if (timer) clearTimeout(timer)
          if (controller) controller.abort()
        }
      }, [running, epoch])

      const dotColor = status.kind === 'ok'
        ? 'var(--dsw-alias-state-success-primary)'
        : status.kind === 'error'
          ? 'var(--dsw-alias-state-error-primary)'
          : 'var(--dsw-alias-state-idle-primary)'
      const statusLabel = status.kind === 'ok'
        ? copy('connected') + (status.serial ? ` · ${status.serial}` : '')
        : status.kind === 'error'
          ? copy('disconnected')
          : copy('connecting')

      return h('div', { style: styles.root },
        h('div', { style: styles.header },
          h('div', { style: { minWidth: 0 } },
            h('div', { style: styles.title }, copy('title')),
            h('div', { style: styles.statusRow },
              h('span', { style: { ...styles.dot, background: dotColor }, 'aria-hidden': true }),
              h('span', { style: styles.statusText, role: 'status', 'aria-live': 'polite' }, statusLabel))),
          h('div', { style: styles.buttons },
            h('button', {
              type: 'button', style: styles.button,
              onClick: () => setRunning(value => !value),
            }, running ? copy('pause') : copy('resume')),
            h('button', {
              type: 'button', style: styles.button,
              onClick: () => setEpoch(value => value + 1),
            }, copy('refresh')))),
        h('div', { style: styles.stage },
          frameUrl
            ? h('img', { src: frameUrl, alt: copy('imageAlt'), style: styles.image, draggable: false })
            : h('div', { style: styles.placeholder },
              h('div', { style: styles.placeholderTitle },
                status.kind === 'error' ? copy('cannotConnect') : copy('connecting')),
              h('div', { style: styles.placeholderBody },
                status.kind === 'error' ? status.message : copy('waiting')),
              status.kind === 'error' ? h('div', { style: styles.hint }, copy('hintUnlock')) : null)),
        h('div', { style: styles.footer },
          h('span', null, updatedAt ? `${copy('updated')} ${new Date(updatedAt).toLocaleTimeString()}` : '\u00a0'),
          h('span', null, running ? (rate || copy('captureHint')) : copy('pause'))))
    }

    return {
      inject: ['slots', 'sidebarRightTabs'],
      apply(ctx) {
        ctx.effect?.(()=>{
          const unload=()=>endStream()
          window.addEventListener('pagehide',unload)
          return ()=>{window.removeEventListener('pagehide',unload);unload()}
        },'DSH Link session')
        const tab={
          id: 'phone-screen',
          kind: 'phone-screen',
          title: () => copy('tabTitle'),
          guide: [{
            id: 'phone-screen',
            order: 30,
            title: () => copy('guideTitle'),
            description: () => copy('guideDescription'),
            icon: PhoneIcon,
          }],
        }
        // DSH can retain the tab type while reloading its view.
        try{ctx.sidebarRightTabs.register(tab)}catch(error){
          if(!String(error.message).includes('tab type id "phone-screen" is already registered'))throw error
        }
        ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: 'phone-screen',
        }, PhoneScreenPane))
      },
    }
  },
})

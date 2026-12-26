// Windows x64. Use an existing SDK/JDK when present. No machine-wide PATH edits.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto')
const {join}=path,exists=fs.existsSync,env=process.env
process.chdir(__dirname)
const base=join(require('os').homedir(),'.dsh-link-build')
const sdk=env.ANDROID_HOME||env.ANDROID_SDK_ROOT||join(base,'sdk')
fs.mkdirSync(base,{recursive:true})
function exec(file,args,opts={}){
 const r=cp.spawnSync(file,args,{stdio:'inherit',...opts})
 if(r.error || r.status!==0)throw r.error||Error(file+' failed '+r.status)
 return r.stdout
}
function fetchFile(url,f){
 console.log('Downloading',url)
 exec('curl.exe',['-fLSs','--retry','2','--connect-timeout','20','--proto','=https','--proto-redir','=https',url,'-o',f])
}
function extract(url,file,folder,sum){
 const archive=join(base,file+'.zip')
 fetchFile(url,archive)
 if(sum && crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex')!==sum.trim().toLowerCase())throw Error('SHA256 mismatch: '+file)
 fs.mkdirSync(folder,{recursive:true})
 exec('tar.exe',['-xf',archive,'-C',folder])
 fs.unlinkSync(archive)
}
function bat(file,args){
 for(const a of [file,...args])if(/[%"!\r\n]/.test(a))throw Error('Unsupported path character')
 const cmd='"'+[file,...args].map(v=>'"'+v+'"').join(' ')+'"'
 exec('cmd.exe',['/d','/s','/c',cmd],{windowsVerbatimArguments:true})
}
function build(){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('Use Windows x64 or Android Studio.')
 const javaRoot=join(base,'java')
 const cached=()=>exists(javaRoot)&&fs.readdirSync(javaRoot).map(n=>join(javaRoot,n)).find(n=>exists(join(n,'bin','javac.exe')))
 if(!env.JAVA_HOME && !cached()){
   const meta=join(base,'temurin.json')
   fetchFile('https://api.adoptium.net/v3/assets/latest/17/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse',meta)
   const pkg=JSON.parse(fs.readFileSync(meta,'utf8'))[0].binary.package
   if(!pkg.link.startsWith('https://github.com/adoptium/temurin17-binaries/')||!pkg.link.endsWith('.zip')||!pkg.checksum)throw Error('Unexpected Temurin package')
   extract(pkg.link,'jdk',javaRoot,pkg.checksum)
 }
 env.JAVA_HOME=env.JAVA_HOME||cached()
 env.PATH=join(env.JAVA_HOME,'bin')+';'+env.PATH
 env.ANDROID_HOME=sdk;env.ANDROID_SDK_ROOT=sdk
 const gradle=join(base,'gradle-8.9','bin','gradle.bat')
 if(!exists(gradle)){
   const url='https://services.gradle.org/distributions/gradle-8.9-bin.zip'
   const sum=join(base,'gradle.sha256')
   fetchFile(url+'.sha256',sum)
   extract(url,'gradle',base,fs.readFileSync(sum,'utf8'))
 }
 if(!exists(join(sdk,'platforms','android-35','android.jar'))||!exists(join(sdk,'build-tools','34.0.0','aapt2.exe'))||!exists(join(sdk,'platform-tools','adb.exe'))){
   let manager=join(sdk,'cmdline-tools','latest','bin','sdkmanager.bat')
   if(!exists(manager)){
     manager=join(base,'cmdline-tools','bin','sdkmanager.bat')
     if(!exists(manager))extract('https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip','tools',base)
   }
   console.log('Review the Android SDK license prompts before choosing whether to accept.')
   bat(manager,['--sdk_root='+sdk,'platforms;android-35','build-tools;34.0.0','platform-tools'])
 }
 bat(gradle,[':app:assembleDebug','--no-daemon'])
 const apk=join(__dirname,'DSH-Link-debug.apk')
 fs.copyFileSync('app/build/outputs/apk/debug/app-debug.apk',apk)
 console.log('Built',apk)
}
try{build()}catch(e){console.error(e.message);process.exitCode=1}

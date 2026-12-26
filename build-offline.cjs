const fs=require('fs'),p=require('path'),cp=require('child_process')
process.chdir(__dirname)
const jdk=process.env.JAVA_HOME,sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT
if(!jdk||!sdk)throw Error('Set JAVA_HOME and ANDROID_HOME before running the offline build.')
const bt=sdk+'/build-tools/36.0.0',android=sdk+'/platforms/android-36/android.jar'
const out=fs.mkdtempSync('offline-'), apk='DSH-Link-debug.apk'
function run(file,...args){cp.execFileSync(file,args,{stdio:'inherit'})}
const src='app/src/main/java/local/dsh/link/'
const xml=fs.readFileSync('app/src/main/AndroidManifest.xml','utf8').replace('<manifest ','<manifest package="local.dsh.link" ')
fs.writeFileSync(out+'/AndroidManifest.xml',xml)
run(bt+'/aapt2.exe','link','-I',android,'--manifest',out+'/AndroidManifest.xml','--min-sdk-version','26','--target-sdk-version','35','--version-code','1','--version-name','0.1.0','-o',out+'/base.apk')
run(jdk+'/bin/javac.exe','-encoding','UTF-8','--release','8','-classpath',android,'-d',out+'/classes',src+'MainActivity.java',src+'Mirror.java')
const jar=jdk+'/bin/jar.exe',java=jdk+'/bin/java.exe'
run(jar,'cf',out+'/classes.jar','-C',out+'/classes','.')
run(java,'-cp',bt+'/lib/d8.jar','com.android.tools.r8.D8','--lib',android,'--min-api','26','--output',out,out+'/classes.jar')
run(jar,'uf',out+'/base.apk','-C',out,'classes.dex')
run(bt+'/zipalign.exe','4',out+'/base.apk',out+'/aligned.apk')
const sign=(...a)=>run(java,'-jar',bt+'/lib/apksigner.jar',...a)
sign('sign','--ks',p.join(require('os').homedir(),'.android/debug.keystore'),'--ks-pass','pass:android','--out',apk,out+'/aligned.apk')
sign('verify','--verbose',apk)


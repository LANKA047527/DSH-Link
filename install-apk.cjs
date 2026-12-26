const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process')
const apk=path.resolve(process.argv[2]||path.join(__dirname,'DSH-Link-debug.apk'))
if(path.extname(apk).toLowerCase()!=='.apk'||!fs.existsSync(apk))throw Error('Build the APK first or drag a local APK onto install-apk.cmd')
const adb=[process.env.DSH_PHONE_SCREEN_ADB,
 path.join(os.homedir(),'AppData','Local','Android','Sdk','platform-tools','adb.exe'),
 ...[process.env.ANDROID_HOME,process.env.ANDROID_SDK_ROOT,path.join(os.homedir(),'.dsh-link-build','sdk')].filter(Boolean).map(p=>path.join(p,'platform-tools','adb.exe'))].find(x=>x&&fs.existsSync(x))||'adb.exe'
const devices=cp.execFileSync(adb,['devices','-l'],{encoding:'utf8',timeout:15000}).split(/\r?\n/).filter(l=>/^\S+\s+device\b/.test(l)&&!l.split(/\s+/)[0].includes(':')&&!l.startsWith('emulator-'))
if(devices.length!==1)throw Error('Connect exactly one authorized USB phone.')
console.log('Device:',devices[0],'\nAPK:',apk)
const rl=require('readline').createInterface({input:process.stdin,output:process.stdout})
rl.question('Install or update this APK? [y/N] ',answer=>{
 rl.close()
 if(!/^y$/i.test(answer.trim()))return
 const result=cp.execFileSync(adb,['-s',devices[0].split(/\s+/)[0],'install','-r',apk],{encoding:'utf8',timeout:180000})
 console.log(result)
 if(!/\bSuccess\b/.test(result))process.exitCode=1
})

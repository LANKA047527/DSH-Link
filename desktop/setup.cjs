const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto')
const dir=path.join(require('node:os').homedir(),'.dsh','profiles','desktop','node_modules','@local','dsh-phone-screen')
const hash=b=>crypto.createHash('sha256').update(b).digest('hex').toUpperCase()
const originals={ 'client.js':'CB010B814AD86A94FD295C9F7F15280B15BD81467BEFDBB82D23C8B3EACD40AB','index.js':'4A783620B573BD1E6BC84CAA26D32B554AFDA5070B9561F5D2A232FF1E380353' }
const restore=process.argv[2]==='restore'
const files=Object.keys(originals).map(name=>{
  const dest=path.join(dir,name),backup=dest+'.before-link-v1'
  const old=fs.readFileSync(dest),live=fs.readFileSync(path.join(__dirname,name))
  const current=hash(old)
  const prior={'client.js':'247498EEF4EFA4FC206C6AE0028C22874AA284DFE1A50CD9254473ED443D77B1','index.js':'7F350B6F48067A1AAE520B34F15D5D3B58AA91F33487C411C727E02999A694D4'}
  const link={'client.js':'F1BFCB36A67F2D782A18E7CC16B41064BAEDFBE9FA15C5EEE38FE13234B43283','index.js':'6F6B140B38D30C65691F92FC24A5C5CAE3A94D69DCC63322A852BD42A627ABA6'}
  const adb={'client.js':'A386E3042FF330F96A00987E7BC82772AA14349EE69ACBDF9C5AF42995D2C817','index.js':'8712EC8F41EFAB1077AE57B5A5617874E43437FACFEDB5D76B28BE7722C30898'}
  const latency={'client.js':'01D4BCC4B4DB41DACBB1EF6A6A0DFE0E650F3BD70F625562210F8D3F7E058110','index.js':'B1C5CFBBC03F34CB78C1DF04833D1E1183B46E3C4D3231076A048E39AD1C1B76'}
  const background={'client.js':latency['client.js'],'index.js':'3A94F0C420E76CD731638883D0750C3D404310F77B2F517E659B3642288A2B72'}
  const sidebar={'client.js':'BF645067D27BC38B4E0EB8C7D5964384E0B73E3AB7AF1A4AA2DCD8EE50D86675','index.js':background['index.js']}
  const supported=h=>[originals,prior,link,adb,latency,background,sidebar].some(v=>v[name]===h)
  if(!supported(current) && current!==hash(live)) throw Error('Different plugin version. No changes made: '+name)
  if(fs.existsSync(backup)&&!supported(hash(fs.readFileSync(backup)))) throw Error('Backup mismatch: '+name)
  const next=restore?fs.readFileSync(backup):live
  if(!restore && !supported(current)&&!fs.existsSync(backup)) throw Error('Missing original backup')
  return {dest,backup,next,old}
})
if(!restore)for(const f of files)if(!fs.existsSync(f.backup))fs.writeFileSync(f.backup,f.old,{flag:'wx'})
const changed=[]
try {
 for(const f of files)if(!f.old.equals(f.next)){
   changed.push(f)
   fs.writeFileSync(f.dest,f.next)
   if(!fs.readFileSync(f.dest).equals(f.next))throw Error('Write verification failed')
 }
} catch(e) {
 for (const f of changed.reverse())fs.writeFileSync(f.dest,f.old)
 throw e
}
console.log(restore?'Original version restored. Restart DSH.':'DSH Link installed. Restart DSH.')

const digests=new WeakMap<File,Promise<string>>();
export function videoDigest(file:File){
 const prior=digests.get(file);
 if(prior)return prior;
 const work=file.arrayBuffer().then(bytes=>crypto.subtle.digest('SHA-256',bytes))
  .then(hash=>Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''));
 digests.set(file,work);
 work.catch(()=>digests.delete(file));
 return work;
}

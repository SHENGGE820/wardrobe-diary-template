const CACHE='wardrobe-friends-mirror-v4';
const assets=['index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
const urls=assets.map(path=>new URL(path,self.registration.scope).href);
const vendorBase=new URL('vendor/',self.registration.scope).href;
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(urls.map(url=>
    new Request(url,{cache:'reload',redirect:'error'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>
    key.startsWith('wardrobe-friends-mirror-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  const canonical=url.origin+url.pathname;
  const key=canonical===self.registration.scope?urls[0]:canonical;
  // Detection files: cached after first use so photo heads work offline.
  if(canonical.startsWith(vendorBase)){
    event.respondWith(caches.open(CACHE).then(async cache=>{
      const hit=await cache.match(canonical);
      if(hit)return hit;
      const response=await fetch(event.request);
      if(response.ok)await cache.put(canonical,response.clone()).catch(()=>{});
      return response;
    }));
    return;
  }
  if(!urls.includes(key))return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    try{
      const response=await fetch(event.request);
      if(response.ok&&!response.redirected&&!url.search)await cache.put(key,response.clone()).catch(()=>{});
      return response;
    }catch(error){
      const offline=await cache.match(key);
      if(offline)return offline;
      throw error;
    }
  }));
});

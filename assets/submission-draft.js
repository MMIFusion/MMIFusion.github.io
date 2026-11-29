// Store source and attachment metadata separately from the image blobs so typing
// in a long manuscript does not rewrite all of its images on every keystroke.
(function () {
  'use strict';
  let db, revision = '', queue = Promise.resolve();
  let storedBlobs=new Map();
  function requestValue(request) {
    return new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  }
  async function open() {
    if(!window.indexedDB) throw Error('浏览器不支持本机草稿');
    const request=indexedDB.open('mmifusion-submission-v1',1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('draft');
      request.result.createObjectStore('files');
    };
    db=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('无法打开本机草稿')),3500);
      request.onsuccess=()=>{clearTimeout(timer);resolve(request.result);};
      request.onerror=()=>{clearTimeout(timer);reject(request.error);};
      request.onblocked=()=>{clearTimeout(timer);reject(Error('草稿库正被另一页面占用'));};
    });
    const tx=db.transaction(['draft','files']);
    const raw=await requestValue(tx.objectStore('draft').get('current'));
    if(!raw) return null;
    revision=raw.revision;
    const files=await Promise.all(raw.assets.map(async meta=>{
      const blob=await requestValue(tx.objectStore('files').get(meta.id));
      if(!(blob instanceof Blob)) throw Error('本机草稿的图片不完整');
      return {...meta,blob};
    }));
    storedBlobs=new Map(files.map(a=>[a.id,a.blob]));
    return {...raw,assets:files};
  }
  function save(snapshot) {
    if(!db) return Promise.reject(Error('本机保存不可用'));
    function write() {
      return new Promise((resolve,reject)=>{
        const tx=db.transaction(['draft','files'],'readwrite');
        const record=tx.objectStore('draft'), files=tx.objectStore('files');
        const get=record.get('current');
        let conflict=false;
        const next=crypto.randomUUID();
        get.onsuccess=()=>{
          if((get.result?.revision||'')!==revision){conflict=true;tx.abort();return;}
          const oldIDs=new Set((get.result?.assets||[]).map(a=>a.id));
          const metadata=snapshot.assets.map(({id,name,blob,path,wechatUrl,aliases})=>{
            oldIDs.delete(id);
            if(storedBlobs.get(id)!==blob) files.put(blob,id);
            return {id,name,path,wechatUrl,aliases};
          });
          for(const id of oldIDs) files.delete(id);
          record.put({...snapshot,assets:metadata,revision:next},'current');
        };
        tx.oncomplete=()=>{revision=next;storedBlobs=new Map(snapshot.assets.map(a=>[a.id,a.blob]));resolve();};
        tx.onabort=()=>reject(Error(conflict?'另一标签页已更新草稿，请先下载本页稿件。':'本机空间不足或存储受限，请下载投稿包。'));
        tx.onerror=()=>{};
      });
    }
    const current=queue.then(write);
    queue=current.catch(()=>{});
    return current;
  }
  window.SubmissionDraft={open,save};
})();

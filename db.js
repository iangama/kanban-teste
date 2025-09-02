// IndexedDB minimalista: armazena um único registro "state"
window.db = (function(){
  const DB_NAME = 'kanban-pro-db';
  const STORE = 'stateStore';
  const KEY = 'state';

  function openDB(){
    return new Promise((resolve, reject)=>{
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = ()=>{
        const db = req.result;
        if(!db.objectStoreNames.contains(STORE)){
          db.createObjectStore(STORE);
        }
      };
      req.onsuccess = ()=> resolve(req.result);
      req.onerror = ()=> reject(req.error);
    });
  }

  async function getState(){
    const db = await openDB();
    return new Promise((resolve, reject)=>{
      const tx = db.transaction(STORE, 'readonly');
      const store = tx.objectStore(STORE);
      const req = store.get(KEY);
      req.onsuccess = ()=> resolve(req.result || null);
      req.onerror = ()=> reject(req.error);
    });
  }

  async function setState(state){
    const db = await openDB();
    return new Promise((resolve, reject)=>{
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = ()=> resolve(true);
      tx.onerror = ()=> reject(tx.error);
      tx.objectStore(STORE).put(state, KEY);
    });
  }

  return { getState, setState };
})();

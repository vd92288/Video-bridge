// A deliberately narrow public publisher page, never a general media resolver.
export function canonicalUsgsPage(raw){
 if(typeof raw!=='string'||raw.length>240)return null;
 try{
  const u=new URL(raw.trim());
  if(u.protocol!=='https:'||u.hostname!=='www.usgs.gov'||u.username||u.password||u.port||u.search||u.hash||!/^\/media\/videos\/[a-z0-9-]{1,180}\/?$/.test(u.pathname))return null;
  // Reject encoded separators, traversal and alternate spellings before normalization.
  if(!/^https:\/\/www\.usgs\.gov\/media\/videos\/[a-z0-9-]{1,180}\/?$/.test(raw.trim()))return null;
  return 'https://www.usgs.gov'+u.pathname.replace(/\/$/,'');
 }catch{return null;}
}

// NASA Science publisher pages only, not arbitrary nasa.gov URLs or file hosts.
export function canonicalNasaPage(raw){
 if(typeof raw!=='string'||raw.length>240)return null;
 const s=raw.trim();
 if(!/^https:\/\/science\.nasa\.gov\/(?:resource|asset\/(?:webb|hubble))\/[a-z0-9-]{1,180}\/?$/.test(s))return null;
 try{const u=new URL(s);if(u.protocol!=='https:'||u.hostname!=='science.nasa.gov'||u.username||u.password||u.port||u.search||u.hash)return null;return u.href.replace(/\/?$/,'/');}catch{return null;}
}
export function canonicalPublisherPage(raw){return canonicalUsgsPage(raw)||canonicalNasaPage(raw);}

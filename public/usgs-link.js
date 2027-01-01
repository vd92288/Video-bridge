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

// Five reviewed public-domain silent historic USGS film pages only.
export function reviewedUsgsArchivePart(raw){
 const page=canonicalUsgsPage(raw);
 const m=page&&/^https:\/\/www\.usgs\.gov\/media\/videos\/mauna-loa-volcano-hawaii-1930s-eruption-part-([1-5])-5$/.exec(page);
 return m?Number(m[1]):null;
}

// One independently reviewed NASA Image and Video Library title. The approved
// Large publisher rendition is not the original master; the user must select it.
export const NASA_LIBRARY_EARTHRISE_ID='ART-SAW4_2022_325_1305_SHARED_art001m1203251305';
export const NASA_LIBRARY_EARTHRISE_PAGE='https://images.nasa.gov/details/'+NASA_LIBRARY_EARTHRISE_ID;
export function canonicalNasaLibraryPage(raw){
 if(typeof raw!=='string')return null;
 const s=raw.trim();
 return s===NASA_LIBRARY_EARTHRISE_PAGE||s===NASA_LIBRARY_EARTHRISE_PAGE+'/'?NASA_LIBRARY_EARTHRISE_PAGE:null;
}
// NASA Science publisher pages and the one reviewed library item only.
export function canonicalNasaPage(raw){
 if(typeof raw!=='string'||raw.length>240)return null;
 const reviewed=canonicalNasaLibraryPage(raw);if(reviewed)return reviewed;
 const s=raw.trim();
 if(!/^https:\/\/science\.nasa\.gov\/(?:resource|asset\/(?:webb|hubble))\/[a-z0-9-]{1,180}\/?$/.test(s))return null;
 try{const u=new URL(s);if(u.protocol!=='https:'||u.hostname!=='science.nasa.gov'||u.username||u.password||u.port||u.search||u.hash)return null;return u.href.replace(/\/?$/,'/');}catch{return null;}
}
export function canonicalPublisherPage(raw){return canonicalUsgsPage(raw)||canonicalNasaPage(raw);}

// Only public Commons file-description pages; no generic remote URL resolver.
export function canonicalCommonsPage(raw){
 if(typeof raw!=='string'||raw.length>300)return null;
 const s=raw.trim();
 if(!/^https:\/\/commons\.wikimedia\.org\/wiki\/File(?::|%3[Aa])[^?#]+$/.test(s))return null;
 try{
  const u=new URL(s);if(u.username||u.password||u.port||u.search||u.hash||u.hostname!=='commons.wikimedia.org')return null;
  const path=decodeURIComponent(u.pathname);
  const filename=path.slice('/wiki/File:'.length).replace(/ /g,'_');
  if(!path.startsWith('/wiki/File:')||! /^[A-Za-z0-9][A-Za-z0-9_.()\-]{0,170}\.webm$/.test(filename)||filename.includes('..'))return null;
  return 'https://commons.wikimedia.org/wiki/File:'+filename;
 }catch{return null;}
}

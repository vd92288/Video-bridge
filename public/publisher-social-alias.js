// Reviewed public publisher file, independently published by NASA.
// This association does not retrieve or claim to inspect a YouTube player.
// NASA's educational/informational media-use permissions apply to this
// credited scientific clip; do not use as advertising or imply endorsement.
const herbig=Object.freeze({
 id:'hPDyMO1wiPE',
 title:'Herbig-Haro 49/50 Fade (Spitzer, Webb)',
 page:'https://science.nasa.gov/asset/webb/herbig-haro-4950-fade-spitzer-webb/',
 source:'https://assets.science.nasa.gov/content/dam/science/missions/webb/outreach/migrated/2025/STScI-01JQRS98SV4HMXN7S4W7EF84NS.mp4',
 provider:'NASA Science publisher',
 credit:'NASA, ESA, CSA, STScI, NASA-JPL, SSC',
 policy:'https://www.nasa.gov/nasa-brand-center/images-and-media/',
 expectedTag:'"87241-63c5fe488e380"',
 expectedBytes:553537,
 sha256:'74618f4443640c9026036d23454155a10935f9781328c255195f1a29a8ec455c',
 kind:'publisher-parallel'
});
// A distinct reviewed portrait and fractional-rate publisher counterpart.
// Official NASA article embeds this exact YouTube ID and separately provides
// a 1080 x 1920 silent MP4, credited to the listed science institutions.
const arp142=Object.freeze({
 id:'jS9889YfsPs',
 title:'Arp 142 Hubble to Webb Fade',
 page:'https://science.nasa.gov/asset/webb/arp-142-hubble-to-webb-fade/',
 source:'https://assets.science.nasa.gov/content/dam/science/missions/webb/science/2024/07/STScI-01J1WK04EVEAB565KQW988R3PN.mp4',
 provider:'NASA Science publisher',
 credit:'NASA, ESA, CSA, STScI, Joseph DePasquale (STScI)',
 policy:'https://www.nasa.gov/nasa-brand-center/images-and-media/',
 expectedTag:'"57df22-63c58ea4d7f80"',
 expectedBytes:5758754,
 sha256:'82c85c156c421063236ec7239e097897bc19d49669eb85c1dcb3d99dd135d56e',
 kind:'publisher-parallel'
});
const reviewed=new Map([[herbig.id,herbig],[arp142.id,arp142]]);
export function publisherSocialAlias(post){
 return post?.provider==='youtube'?reviewed.get(post.id)||null:null;
}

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
export function publisherSocialAlias(post){
 return post?.provider==='youtube'&&post.id===herbig.id?herbig:null;
}

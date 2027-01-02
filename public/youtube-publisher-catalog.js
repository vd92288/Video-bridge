// Reviewed publisher counterparts, not copies of YouTube streams. Each NASA
// page embeds the exact video ID and offers the explicitly silent MP4 listed.
// NASA/STScI media use policies permit this informational test with credit:
// https://www.nasa.gov/nasa-brand-center/images-and-media/
// https://www.stsci.edu/copyright
// The file is checksum-pinned; never discover arbitrary social CDN files.
export const YOUTUBE_PUBLISHER_CATALOG=Object.freeze(Object.fromEntries([
 ['jfmXknX3t_4',{
  title:'Cassiopeia A Light Echoes Time-lapse', reference:'https://science.nasa.gov/asset/webb/cassiopeia-a-light-echoes-time-lapse/',
  source:'https://assets.science.nasa.gov/content/dam/science/missions/webb/science/2025/01/STScI-01JFGAB9GTKKMHABVSP6NC30E5.mp4',
  sha256:'ac426a2417dddcdc7f39f5a31d87a2613a8747cccb92712352106f6d40df0321',bytes:2491004,etag:'"26027c-63c594a25a180"',modified:'Thu, 14 Aug 2025 20:40:54 GMT', width:1280,height:720,frames:317,
  credit:'NASA, ESA, CSA, STScI, Jacob Jencson (Caltech/IPAC), Joseph DePasquale (STScI)'}],
 ['hPDyMO1wiPE',{
  title:'Herbig-Haro 49/50 Fade (Spitzer, Webb)',reference:'https://science.nasa.gov/asset/webb/herbig-haro-4950-fade-spitzer-webb/',
  source:'https://assets.science.nasa.gov/content/dam/science/missions/webb/outreach/migrated/2025/STScI-01JQRS98SV4HMXN7S4W7EF84NS.mp4',
  sha256:'74618f4443640c9026036d23454155a10935f9781328c255195f1a29a8ec455c',bytes:553537,etag:'"87241-63c5fe488e380"',modified:'Fri, 15 Aug 2025 04:33:34 GMT',width:1080,height:1080,frames:450,
  credit:'NASA, ESA, CSA, STScI, NASA-JPL, SSC'}],
 ['jS9889YfsPs',{
  title:'Arp 142 Hubble to Webb Fade',reference:'https://science.nasa.gov/asset/webb/arp-142-hubble-to-webb-fade/',
  source:'https://assets.science.nasa.gov/content/dam/science/missions/webb/science/2024/07/STScI-01J1WK04EVEAB565KQW988R3PN.mp4',
  sha256:'82c85c156c421063236ec7239e097897bc19d49669eb85c1dcb3d99dd135d56e',bytes:5758754,etag:'"57df22-63c58ea4d7f80"',modified:'Thu, 14 Aug 2025 20:14:06 GMT',width:1080,height:1920,frames:720,
  credit:'NASA, ESA, CSA, STScI, Joseph DePasquale (STScI)'}]
].map(([id,entry])=>[id,Object.freeze(entry)])));
export function reviewedYouTubeCounterpart(post){
 return post?.provider==='youtube'&&Object.hasOwn(YOUTUBE_PUBLISHER_CATALOG,post.id)?YOUTUBE_PUBLISHER_CATALOG[post.id]:null;
}

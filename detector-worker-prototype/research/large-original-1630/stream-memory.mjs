import {exactBodyChunks} from '../vb-1630/usgs-original.js';
import {createReadStream,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Writable} from 'node:stream';
const p=new URL('./sunset-original.mp4',import.meta.url),total=statSync(p).size,hash=createHash('sha256');
let count=0,peak=process.memoryUsage().rss,initial=peak;
await pipeline(exactBodyChunks(createReadStream(p),total),new Writable({write(chunk,_,cb){count+=chunk.length;hash.update(chunk);peak=Math.max(peak,process.memoryUsage().rss);cb();}}));
console.log(JSON.stringify({total,count,sha256:hash.digest('hex'),initialMiB:initial/1048576,peakMiB:peak/1048576,maxRssMiB:process.resourceUsage().maxRSS/1024}));

import { redis } from '../lib/redis';
export default async function handler(req:any,res:any){
 if(req.method!=='GET')return res.status(405).end();
 const key='miniaventura:astro:v1:'+new Date().toISOString().slice(0,10);
 try{const cached=await redis.get(key);if(cached)return res.json(cached)}catch{}
 const token=process.env.NASA_API_KEY||'DEMO_KEY';
 const fetchJSON=async(url:string)=>{const r=await fetch(url,{signal:AbortSignal.timeout(8500)});if(!r.ok)throw Error('NASA unavailable');return r.json()};
 const topics=['Mercury planet','Venus planet','Mars planet','Jupiter planet','Saturn planet','Uranus planet','Neptune planet','Earth planet','Andromeda galaxy','Orion nebula','Crab nebula','Pillars of Creation','Apollo 11','Hubble telescope','James Webb telescope','International Space Station','Bennu asteroid','Halley comet','Sun solar flare','Moon lunar surface'];
 const jobs=await Promise.allSettled([fetchJSON('https://api.nasa.gov/planetary/apod?api_key='+encodeURIComponent(token)),fetchJSON('https://api.nasa.gov/neo/rest/v1/feed?api_key='+encodeURIComponent(token)),fetchJSON('https://api.nasa.gov/DONKI/FLR?api_key='+encodeURIComponent(token)),fetchJSON('https://api.nasa.gov/EPIC/api/natural?api_key='+encodeURIComponent(token)),fetchJSON('https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query='+encodeURIComponent("select top 150 pl_name,hostname,discoverymethod,disc_year from pscomppars where disc_year is not null and discoverymethod is not null")+'&format=json'),...topics.map(q=>fetchJSON('https://images-api.nasa.gov/search?media_type=image&page_size=5&q='+encodeURIComponent(q)))]);
 const val=(i:number):any=>jobs[i].status==='fulfilled'?(jobs[i] as PromiseFulfilledResult<any>).value:null;
 const images=topics.map((topic,i)=>({topic,items:(val(i+5)?.collection?.items||[]).map((x:any)=>({title:x.data?.[0]?.title,url:x.links?.[0]?.href})).filter((x:any)=>x.url?.startsWith('https://'))}));
 const result={apod:val(0),asteroids:Object.values(val(1)?.near_earth_objects||{}).flat().map((x:any)=>({name:x.name,hazard:x.is_potentially_hazardous_asteroid,diameter:x.estimated_diameter?.meters?.estimated_diameter_max,velocity:Number(x.close_approach_data?.[0]?.relative_velocity?.kilometers_per_hour)})),flares:val(2)||[],earth:val(3)||[],exoplanets:val(4)||[],images};
 try{if(result.apod||result.exoplanets.length||images.some(x=>x.items.length))await redis.set(key,result,{ex:3600})}catch{}
 res.setHeader('Cache-Control','public, s-maxage=600, stale-while-revalidate=3600');return res.json(result)
}
import { redis } from '../lib/redis';
import { limiter } from '../lib/ratelimit';
const games=['poke','dino','obj','pet','geo','sim','astro','zoo','food','mix','dragon','movie','english'];
const prefix='miniaventura:rank:v1:';
const script=`
if redis.call('EXISTS',KEYS[1])==1 then return 0 end
for i=1,#ARGV,3 do
 local name=ARGV[i]; local score=tonumber(ARGV[i+1]); local alias=ARGV[i+2]
 for j=2,#KEYS,3 do
 redis.call('ZINCRBY',KEYS[j],score,name)
 redis.call('HINCRBY',KEYS[j+1],name,1)
 redis.call('HSET',KEYS[j+2],name,alias)
 end
end
redis.call('SET',KEYS[1],'1')
return 1
`;
function keys(scope:string){return [prefix+scope+':score',prefix+scope+':count',prefix+scope+':alias']}
export default async function handler(req:any,res:any){
res.setHeader('Cache-Control','no-store');
try{
 const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim();
 if(!(await limiter.limit(ip)).success)return res.status(429).json({error:'Demasiadas solicitudes'});
 if(req.method==='GET'){
 const game=String(req.query.game||'all'),level=String(req.query.level||'all');
 if((game!=='all'&&!games.includes(game))||!['all','1','5','10','20','45','50','100'].includes(level))return res.status(400).json({error:'Filtro inválido'});
 const [z,c,a]=keys(game+':'+level);
 const top=await redis.zrange<string[]>(z,0,99,{rev:true,withScores:true});
 const ids=top.filter((_,i)=>i%2===0).map(String);
 if(!ids.length)return res.status(200).json({rows:[]});
 const [counts,aliases]=await Promise.all([redis.hmget<Record<string,number>>(c,...ids),redis.hmget<Record<string,string>>(a,...ids)]);
 return res.status(200).json({rows:ids.map((id,i)=>({name:aliases?.[id]||id,score:Number(top[i*2+1]),games:Number(counts?.[id]||0)})).filter(row=>!/^(jugador|player)\s*\d*$/i.test(row.name.trim()))});
 }
 if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).end()}
 const b=typeof req.body==='string'?JSON.parse(req.body):req.body;
 if(!b||typeof b.match!=='string'||!/^[a-zA-Z0-9-]{16,80}$/.test(b.match)||!games.includes(b.game)||!(b.game==='astro'?[1,5,10,20,50,100]:[5,10,20,45,50]).includes(b.total)||!Array.isArray(b.players)||b.players.length<1||b.players.length>20)return res.status(400).json({error:'Partida inválida'});
 let sum=0;const args:string[]=[];
 for(const p of b.players){if(!p||typeof p.name!=='string'||!p.name.trim()||/^(jugador|player)\s*\d*$/i.test(p.name.trim())||p.name.trim().length>25||!Number.isInteger(p.score)||p.score<0||p.score%100!==0)return res.status(400).json({error:'Jugador inválido'});sum+=p.score;const name=p.name.trim();args.push(name.normalize('NFKC').toLocaleLowerCase('es'),String(p.score),name)}
 if(sum>b.total*100)return res.status(400).json({error:'Puntaje inválido'});
 const scopes=['all:all',b.game+':all','all:'+b.total,b.game+':'+b.total];
 const inserted=await redis.eval(script,[prefix+'match:'+b.match,...scopes.flatMap(keys)],args);
 return res.status(200).json({ok:true,duplicate:inserted===0});
}catch(e){console.error('Leaderboard request failed');return res.status(503).json({error:'Clasificación temporalmente no disponible'})}
}

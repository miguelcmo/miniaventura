import {redis} from '../lib/redis';
const base='miniaventura:presence:v1:',active=base+'active';
export default async function handler(req:any,res:any){
res.setHeader('Cache-Control','no-store');
if(req.method!=='POST')return res.status(405).end();
try{
const b=typeof req.body==='string'?JSON.parse(req.body):req.body;
if(!b||typeof b.id!=='string'||!/^[a-zA-Z0-9-]{20,80}$/.test(b.id)||typeof b.name!=='string'||!b.name.trim()||b.name.length>25||/^(jugador|player)\s*\d*$/i.test(b.name.trim()))return res.status(400).json({error:'Perfil inválido'});
const now=Date.now(),name=b.name.trim(),status=String(b.status||'Disponible').slice(0,80);
await redis.set(base+'user:'+b.id,{id:b.id,name,status},{ex:100});
await redis.zadd(active,{score:now,member:b.id});
await redis.zremrangebyscore(active,0,now-90000);
if(b.invite&&typeof b.invite.to==='string'&&/^[a-zA-Z0-9-]{20,80}$/.test(b.invite.to)&&/^[a-z0-9]{4}$/.test(b.invite.code)){
const target=await redis.get(base+'user:'+b.invite.to);
if(target){const gate=await redis.set(base+'gate:'+b.id+':'+b.invite.to,'1',{nx:true,ex:20});if(gate){const key=base+'inbox:'+b.invite.to;await redis.lpush(key,JSON.stringify({id:b.id+'-'+now,name,code:b.invite.code,time:now}));await redis.ltrim(key,0,19);await redis.expire(key,300)}}}
const ids=await redis.zrange<string[]>(active,0,99,{rev:true});
const users=ids.length?await redis.mget(...ids.map(id=>base+'user:'+id)):[];
const inbox=await redis.lrange(base+'inbox:'+b.id,0,19);
return res.json({users:users.filter(Boolean),invites:inbox.map((x:any)=>typeof x==='string'?JSON.parse(x):x).filter((x:any)=>now-x.time<300000)});
}catch{return res.status(503).json({error:'Presencia no disponible'})}
}
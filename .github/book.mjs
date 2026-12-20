import fs from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
const site='https://between-the-lines-tau.vercel.app/?page=journal';
const group='https://www.goodreads.com/group/show/1275094-ya-readers';
const file=fs.readFileSync('index.html','utf8');
const get=async url=>{
 const response=await fetch(url,{signal:AbortSignal.timeout(20000),headers:{'User-Agent':'BetweenTheLines/1.0 (+https://between-the-lines-tau.vercel.app/)'}});
 if(response.status!==200)throw Error('Request failed: '+response.status);
 return response.text();
};
const raw=s=>s.split('const pages = ')[1].split(';\n(function extend')[0];
const journal=s=>JSON.parse(raw(s)).journal.content;
if(process.argv[2]==='verify'){
 for(let i=0;i<20;i++){
  await wait(10000);
  try{if(journal(await get(site+'&check='+Date.now()))===journal(file))process.exit(0)}catch{}
 }
 throw Error('Vercel did not publish the updated feature.');
}
const source=process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):await get(group);
const entities={amp:'&',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
const decode=s=>s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(_,k)=>k.startsWith('#')?String.fromCodePoint(Number(k.slice(1).replace(/^x/,'0x'))):entities[k]??_);
const text=decode(source.replace(/<(script|style)\b[^>]*>[^]*?<\/\1>/gi,'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'')).replace(/\r/g,'');
const months='January February March April May June July August September October November December'.split(' ');
const pick=text.match(/(?:The\s+)?([A-Za-z]+)\s+(?:BOTM|book of the month)\s+is\s+([^\n]+?)\s+by\s+([^\n!]+?)(?:!\s*([^\n]*))?\n\s*[“"]([^]*?)[”"](?=\s*[-–—])/i);
if(!pick||!months.includes(pick[1]))throw Error('No clear monthly book and quote. Keeping existing page.');
const [,month,title,author,emoji='',words]=pick;
if([title,author,emoji].some(v=>v.length>150||/[<>]/.test(v))||words.length>1500)throw Error('Unexpected announcement format');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const clean=s=>s.replace(/[\s\uFE0F]/g,'');
const old=journal(file);
const prev=old.match(/YA Readers ♡ · (\w+) (\d{4})/);
const year=Number(prev[2])+(prev[1]==='December'&&month==='January'?1:0);
if(months.indexOf(month)<months.indexOf(prev[1])&&year===Number(prev[2]))throw Error('Older month detected');
const quote=words.trim().split(/\s+/);
const excerpt=quote.slice(0,25).join(' ')+(quote.length>25?'…':'');
const same=old.includes('<h2>'+escape(title)+'</h2>')&&old.includes('<p>by '+escape(author)+'</p>');
let updated=old.replace(prev[0],'YA Readers ♡ · '+month+' '+year);
const previousEmoji=old.match(/<div><span aria-hidden="true">([^<]*)<\/span>/)[1];
if(clean(previousEmoji)!==clean(emoji))updated=updated.replace(/(<div><span aria-hidden="true">)[^<]*/,(_,prefix)=>prefix+escape(emoji));
updated=updated.replace(/<blockquote>[^]*?<\/blockquote>/,()=>'<blockquote>“'+escape(excerpt)+'”</blockquote>');
if(!same){
 const q=new URLSearchParams({title,author,fields:'title,author_name,cover_i',limit:8});
 const norm=v=>v.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 let cover='';
 try{
  const docs=JSON.parse(await get('https://openlibrary.org/search.json?'+q)).docs;
  const match=docs.find(b=>norm(b.title)===norm(title)&&b.author_name?.some(a=>norm(a)===norm(author))&&Number.isInteger(b.cover_i));
  if(match)cover='https://covers.openlibrary.org/b/id/'+match.cover_i+'-L.jpg';
 }catch{console.log('Cover lookup unavailable');}
 const art=cover?'<img src="'+cover+'" alt="'+escape(title)+'" width="240" height="360">':'<div style="text-align:center;font-size:4rem" aria-hidden="true">📚</div>';
 updated=updated.replace(/(<article class="monthly-pick">)[^]*?(?=<div><span aria-hidden)/,(_,prefix)=>prefix+'\n'+art+'\n')
 .replace(/<h2>[^]*?(?=<figure>)/,()=>'<h2>'+escape(title)+'</h2><p>by '+escape(author)+'</p>\n<p>Join YA Readers for this month’s group read. Which scene would you bring to the discussion?</p>\n')
 .replace(/<figcaption>[^]*?<\/figcaption>/,()=>'<figcaption>— '+escape(author)+', <cite>'+escape(title)+'</cite></figcaption>');
}
if(updated===old){console.log('Book feature is current.');process.exit(0)}
const encode=v=>JSON.stringify(v).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
const original=JSON.stringify(old).replaceAll('<','\\u003c');
const next=file.replace(original,()=>encode(updated).replaceAll('\\u003e','>').replaceAll('\\u0026','&'));
if(journal(next)!==updated)throw Error('Journal validation failed');
fs.writeFileSync('index.html',next);

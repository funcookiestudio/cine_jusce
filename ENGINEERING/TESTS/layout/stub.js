/* PRÉVIA: API simulada na memória (sem TMDB, sem D1). Os filmes são inventados. */
(function(){
const BASE='https://cine-jusce.funcookiestudio.workers.dev';
const pal=[['#8a1c3a','#2a0f18'],['#1c6a8a','#0f1f2a'],['#8a6a1c','#2a200f'],['#3a8a1c','#14240f'],['#6a1c8a','#1f0f2a'],['#8a3a1c','#2a150f'],['#1c8a6a','#0f2a22'],['#8a1c6a','#2a0f20']];
function poster(i,t){const [a,b]=pal[i%pal.length];const w=t.split(' ').slice(0,3).join(' ');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="200" height="300" fill="url(#g)"/><circle cx="100" cy="110" r="46" fill="none" stroke="#f2e3c6" stroke-opacity=".5" stroke-width="3"/><text x="100" y="125" font-size="44" text-anchor="middle" fill="#f2e3c6" fill-opacity=".8" font-family="Georgia">${t[0]}</text><text x="100" y="230" font-size="15" text-anchor="middle" fill="#f2e3c6" font-family="Georgia">${w.replace(/&/g,'')}</text></svg>`;
 return 'data:image/svg+xml;utf8,'+encodeURIComponent(svg);}
const CAT=[
 ['A Noite dos Aspiradores Vivos',1987,84,'Terror, Comédia','Hilda Prado','Carlos Zanon, Mira Lopes, Teo Barreto','Em uma cidade pacata, os eletrodomésticos ganham vida na noite de faxina geral. Só uma zeladora e um entregador de gás podem impedir o caos.','a1'],
 ['Pizzaria do Além',1993,91,'Fantasia, Comédia','Otávio Ribas','Júlia Meneses, Dino Alvarenga, Lu Campos','O novo entregador descobre que metade dos clientes já morreu e a outra metade não paga a gorjeta.','b2'],
 ['O Retorno do Homem-Ventilador',1979,97,'Ação, Ficção científica','Sérgio Fontes','Rui Maranhão, Bela Vidal','Um herói de bairro volta do exílio para enfrentar a onda de calor que ameaça a vizinhança.','c3'],
 ['Zumbis no Supermercado',1990,88,'Terror','Neide Cavalcanti','Paulo Ventura, Ada Siqueira, Gil Torres','Presos no hortifrúti, os clientes descobrem que o verdadeiro perigo está na seção de congelados.','d4'],
 ['Dr. Sombra e o Mistério da Bolsa',1984,102,'Mistério','Ivo Brandão','Dr. Sombra, Cléo Fagundes','O detetive mais desatento da cidade tenta achar uma bolsa que está o tempo todo no seu ombro.','e5'],
 ['Carnaval Radioativo',1996,95,'Ficção científica, Musical','Marta Quintela','Beto Dias, Fabi Ornelas','Uma escola de samba nuclear precisa desfilar antes que o reator esfrie.','f6'],
 ['A Vingança do Pastel de Feira',1991,79,'Comédia','Lauro Pacheco','Nina Barros, Edu Cardoso','Um pastel injustiçado jura vingança contra a fila do caldo de cana.','g7'],
 ['Operação Chinelo Voador',1985,93,'Ação','Pedro Calado','Vera Lins, Hugo Maia','Mães de todo o país se unem em uma missão secreta que começa com um grito da cozinha.','h8'],
 ['O Fantasma do Cinema Fechado',1982,86,'Terror, Drama','Zélia Aranha','Marcos Pita, Dora Leal','Toda sexta-feira o projetor liga sozinho e exibe o filme que ninguém lembra de ter feito.','i9'],
];
const full=(i)=>{const c=CAT[i];return {tmdb_id:100+i,title:c[0],original_title:c[0],year:String(c[1]),poster:poster(i,c[0]),backdrop:null,overview:c[6],runtime:c[2],genres:c[3],director:c[4],cast:c[5],trailer:"dQw4w9WgXcQ"};};
const db={lists:{}};
function mk(code,name,members){db.lists[code]={code,name,members,movies:[],rooms:[],votes:{}};return db.lists[code];}
const L=mk('DEMO2345','Turma do Juscelino',[{id:'m1',name:'Cris'},{id:'m2',name:'Ana'},{id:'m3',name:'Beto'}]);
const now=Date.now();
[[0,'m1',0,5],[1,'m2',0,4],[2,'m3',1,20],[3,'m1',0,3],[4,'m2',0,2],[5,'m3',0,1]].forEach(([i,by,w,ago])=>{
 L.movies.push({...full(i),added_by:by,added_at:now-ago*3600e3,watched:w,watched_at:w?now-2*86400e3:null});});
L.votes={101:['m1','m3'],103:['m2'],100:['m2']};
L.rooms.push({room_code:'PIZZA7',tmdb_id:101,host_id:'m2',people:3,name:'Sessão trash de sexta',updated:Date.now()});
L.rooms.push({room_code:'NOITE3',tmdb_id:102,host_id:'m3',people:2,name:null,updated:Date.now()});
L.rooms.push({room_code:'CINE88',tmdb_id:103,host_id:'m1',people:1,name:'Maratona',updated:Date.now()});
const own=window.fetch.bind(window);
const res=(b,s)=>new Response(JSON.stringify(b),{status:s||200,headers:{'content-type':'application/json'}});
function who(opts){const a=(opts&&opts.headers&&opts.headers.Authorization)||'';const m=/Bearer ([^.]+)/.exec(a);return m?m[1]:null;}
window.fetch=async function(url,opts){
 url=String(url);
 if(!url.startsWith(BASE+'/api/')) return own(url,opts);
 await new Promise(r=>setTimeout(r,120));
 const u=new URL(url);const p=u.pathname;const method=(opts&&opts.method)||'GET';
 const body=opts&&opts.body?JSON.parse(opts.body):{};
 if(p==='/api/search'){const q=(u.searchParams.get('q')||'').toLowerCase();
  return res(CAT.map((c,i)=>full(i)).filter(m=>m.title.toLowerCase().includes(q)).map(m=>({tmdb_id:m.tmdb_id,title:m.title,year:m.year,poster:m.poster,overview:m.overview})));}
 let rmm=/^\/api\/rooms\/([A-Za-z0-9]+)$/.exec(p); if(rmm){for(const k in db.lists){const r=db.lists[k].rooms.find(x=>x.room_code===rmm[1].toUpperCase());if(r)return res({tmdb_id:r.tmdb_id,name:r.name||null,host_name:'Ana'});}return res({error:'Sala não encontrada.'},404);}
 let m=/^\/api\/movie\/(\d+)$/.exec(p); if(m){const i=+m[1]-100;return CAT[i]?res(full(i)):res({error:'Não encontrado.'},404);}
 if(p==='/api/lists'&&method==='POST'){let code;do{code=Array.from({length:8},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*32)]).join('')}while(db.lists[code]);
  const l=mk(code,body.name,[{id:'me'+code,name:body.member_name}]);l.owner='me'+code;l.req=1;l.inv={};return res({code,owner:true,name:l.name,member:{id:'me'+code,name:body.member_name,token:'me'+code+'.x'}},201);}
 m=/^\/api\/lists\/([A-Z0-9]{8})(?:\/(preview|join|movies|rooms|invites|members)(?:\/([A-Za-z0-9]+)(?:\/(vote))?)?)?$/.exec(p);
 if(!m) return res({error:'não encontrado'},404);
 const l=db.lists[m[1]]; if(!l) return res({error:'Lista não encontrada.'},404);
 const [,,sub,seg,act]=m;
 l.inv=l.inv||{};
 if(sub==='preview'){const iv=(new URLSearchParams((p.split('?')[1]||''))).get('invite');return res({code:l.code,name:l.name,members:l.members.length,invite_required:!!l.req,invite_ok:!!(iv&&l.inv[iv]===0)});}
 if(sub==='join'){if(l.req){if(!(body.invite&&l.inv[body.invite]===0))return res({error:'Essa lista é só por convite.'},403);l.inv[body.invite]=1;}const id='u'+Math.random().toString(36).slice(2,8);l.members.push({id,name:body.name});return res({code:l.code,name:l.name,member:{id,name:body.name,token:id+'.x'}},201);}
 let me=who(opts); if(!me&&!l.members.some(x=>x.id===me)) { if(l.code==='DEMO2345') me='m1'; }
 if(l.code==='DEMO2345'&&me==='me') me='m1';
 const mem=l.members.find(x=>x.id===me)||l.members.find(x=>('me'+l.code)===me)||null;
 const meId=mem?mem.id:null; if(!meId) return res({error:'Entre na lista primeiro.'},401);
 const nm=id=>(l.members.find(x=>x.id===id)||{}).name;
 const owner=l.owner||(l.members[0]&&l.members[0].id);
 if(sub==='invites'&&method==='POST'){if(meId!==owner)return res({error:'Só o dono convida.'},403);const t=Math.random().toString(36).slice(2,12)+Math.random().toString(36).slice(2,12);l.inv[t]=0;return res({invite:t,expires_at:Date.now()+864e5},201);}
 if(sub==='members'&&method==='DELETE'){if(meId!==owner)return res({error:'Só o dono remove.'},403);l.members=l.members.filter(x=>x.id!==seg);return res({ok:true,blocked:!!body.block});}
 if(!sub&&method==='PATCH'&&typeof body.require_invite==='boolean'){if(meId!==owner)return res({error:'Só o dono.'},403);l.req=body.require_invite?1:0;return res({ok:true});}
 if(!sub&&method==='PATCH'){l.name=String(body.name||'').trim()||l.name;return res({ok:true,name:l.name});}
 if(!sub){const live=l.rooms.filter(r=>Date.now()-r.updated<60000);
  return res({code:l.code,name:l.name,me:{id:meId,name:mem.name},owner_id:owner,require_invite:l.req?1:0,members:l.members,
   movies:l.movies.map(x=>({...x,added_by_name:nm(x.added_by),votes:(l.votes[x.tmdb_id]||[]).length,my_vote:(l.votes[x.tmdb_id]||[]).includes(meId)?1:0})).sort((a,b)=>b.added_at-a.added_at),
   rooms:live.map(r=>{const mv=l.movies.find(x=>x.tmdb_id===r.tmdb_id);return {room_code:r.room_code,tmdb_id:r.tmdb_id,people:r.people,host_id:r.host_id,title:mv.title,year:mv.year,poster:mv.poster,host_name:nm(r.host_id),name:r.name||null};})});}
 if(sub==='movies'&&!seg&&method==='POST'){const i=body.tmdb_id-100;if(!CAT[i])return res({error:'Não encontrado.'},404);
  if(l.movies.some(x=>x.tmdb_id===body.tmdb_id))return res({error:'Esse filme já está na lista.'},409);
  const mv={...full(i),added_by:meId,added_at:Date.now(),watched:0,watched_at:null};l.movies.push(mv);return res({...mv,added_by_name:mem.name,votes:0,my_vote:0},201);}
 const id=+seg;
 if(sub==='movies'&&act==='vote'){const a=l.votes[id]||(l.votes[id]=[]);const k=a.indexOf(meId);if(body.on&&k<0)a.push(meId);if(!body.on&&k>=0)a.splice(k,1);return res({votes:a.length,my_vote:body.on?1:0});}
 if(sub==='movies'&&method==='PATCH'){const x=l.movies.find(v=>v.tmdb_id===id);x.watched=body.watched?1:0;x.watched_at=body.watched?Date.now():null;return res({ok:true});}
 if(sub==='movies'&&method==='DELETE'){const x=l.movies.find(v=>v.tmdb_id===id);if(x.added_by!==meId)return res({error:'Só quem adicionou pode remover.'},403);l.movies=l.movies.filter(v=>v!==x);return res({ok:true});}
 if(sub==='rooms'&&method==='PUT'){const r=l.rooms.find(x=>x.room_code===seg);if(r){r.people=body.people;r.updated=Date.now();if(typeof body.name==='string')r.name=body.name.trim()||null;}else l.rooms.push({room_code:seg,tmdb_id:body.tmdb_id,host_id:meId,people:body.people||1,name:null,updated:Date.now()});return res({ok:true});}
 if(sub==='rooms'&&method==='DELETE'){l.rooms=l.rooms.filter(x=>x.room_code!==seg);return res({ok:true});}
 return res({error:'método não permitido'},405);
};
// Na prévia não há voz nem vídeo: "abrir a sala" só registra a sala e volta para a lista
try{ if(!localStorage.getItem('cine-listas')) localStorage.setItem('cine-listas',JSON.stringify([{code:'DEMO2345',name:'Turma do Juscelino',token:'m1.x'}])); if(!localStorage.getItem('sessao-nome')) localStorage.setItem('sessao-nome','Cris'); }catch(e){}
window.__previewRoom=function(kind){
  setTimeout(function(){
    const code=document.getElementById('codeIn').value||'ABC123';
    role=kind; document.getElementById('home').classList.add('hidden'); document.getElementById('room').classList.remove('hidden');
    setCurtain('open'); document.getElementById('roomCode').textContent=code;
    showEmpty(kind==='host'?'Sala pronta':'Você está na sala', kind==='host'?'Envie o link da sala e toque em “Compartilhar”. Escolha a aba do filme e marque “Compartilhar áudio da guia”.':'');
    setStatus('1 pessoa',false);
    CineCatalog.onRoomShown(code);
  },200);
};
})();

// Verificação estática da divisão da sala (Fase 5). Somente leitura. Uso: node room_static_check.js [--orig]
// Confere: (1) os 115 nomes de topo continuam existindo, sem duplicata; (2) cada linha do script original está nos
// arquivos novos (só movida, na mesma ordem relativa dentro de cada arquivo); (3) nenhuma instrução de topo usa um
// nome declarado depois dela na ordem de carga (zona morta); (4) ordem das tags <script>.
const fs=require('fs'),path=require('path');
const ACORN=process.env.ACORN||['/opt/npm-tools/node_modules/acorn','/opt/node-tools/node_modules/acorn'].find(p=>fs.existsSync(p));
const acorn=require(ACORN);
const ROOT=path.resolve(__dirname,'..','..');
const orig=fs.readFileSync(path.join(ROOT,'ENGINEERING/TESTS/baseline/room_orig_5_0.js'),'utf8');
const base=JSON.parse(fs.readFileSync(path.join(ROOT,'ENGINEERING/TESTS/baseline/room_globals.json'),'utf8'));
let parts=[];
if(process.argv.includes('--orig')) parts=[{id:'(original)',src:orig}];
else{
  const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  const re=/<script([^>]*)>([\s\S]*?)<\/script>/g;let m;
  while((m=re.exec(html))){
    const src=(/src="([^"]+)"/.exec(m[1])||[])[1];
    if(src&&/^room-.*\.js$/.test(src))parts.push({id:src,src:fs.readFileSync(path.join(ROOT,src),'utf8')});
    else if(!src&&m[2].length>5000)parts.push({id:'index.html(inline)',src:m[2]});
  }
}
let bad=0;const err=s=>{bad++;console.log('ERRO',s)};
// (1) nomes
const decl=[];// {name,part,idx}
const asts=parts.map(p=>acorn.parse(p.src,{ecmaVersion:2022,locations:true}));
const order=[];// ordem global de declaração
asts.forEach((ast,pi)=>ast.body.forEach((n,si)=>{
  const add=nm=>{decl.push({name:nm,pi,si});};
  if(n.type==='FunctionDeclaration')add(n.id.name);
  else if(n.type==='VariableDeclaration')n.declarations.forEach(d=>(function pn(p){if(p.type==='Identifier')add(p.name);else if(p.type==='ArrayPattern')p.elements.forEach(e=>e&&pn(e));else if(p.type==='ObjectPattern')p.properties.forEach(x=>pn(x.value||x.argument));})(d.id));
}));
const seen=new Map();decl.forEach(d=>{if(seen.has(d.name))err('declarado duas vezes: '+d.name);seen.set(d.name,d);});
const want=new Set(base.names.map(n=>n.name));
for(const n of want)if(!seen.has(n))err('nome ausente: '+n);
for(const n of seen.keys())if(!want.has(n))err('nome novo não previsto: '+n);
// (2) linhas
const norm=s=>s.split('\n').map(l=>l.replace(/\s+$/,'')).filter(l=>l.trim()&&!l.startsWith('// [F5]'));
const ol=norm(orig),nl=[].concat(...parts.map(p=>norm(p.src)));
const cnt=a=>{const m=new Map();a.forEach(l=>m.set(l,(m.get(l)||0)+1));return m};
let known=[];try{known=JSON.parse(fs.readFileSync(path.join(ROOT,'ENGINEERING/TESTS/baseline/room_known_edits.json'),'utf8')).edits}catch(_){}
const kmap=new Map(known.map(e=>[e.from,e.to]));
const ol2=ol.map(l=>kmap.has(l)?kmap.get(l):l);
const co=cnt(ol2),cn=cnt(nl);
for(const[k,v]of co)if((cn.get(k)||0)!==v)err('linha perdida/duplicada ('+(cn.get(k)||0)+' vs '+v+'): '+k.slice(0,90));
for(const[k,v]of cn)if(!co.has(k))err('linha nova (não existia no original): '+k.slice(0,90));
for(const p of parts){ // cada arquivo é subsequência do original
  const L=norm(p.src);let j=0;for(const l of ol2){if(j<L.length&&l===L[j])j++;}
  if(j!==L.length)err(p.id+': ordem interna diferente do original (parou na linha '+j+': '+(L[j]||'').slice(0,60)+')');
}
// (3) zona morta: referência de topo (fora de função) a nome declarado depois
const pos=new Map();decl.forEach(d=>pos.set(d.name,[d.pi,d.si]));
const later=(a,b)=>a[0]>b[0]||(a[0]===b[0]&&a[1]>=b[1]); // a declarado depois-ou-igual b
asts.forEach((ast,pi)=>ast.body.forEach((n,si)=>{
  (function w(x,parent,key,top){
    if(!x||typeof x.type!=='string')return;
    if(/Function/.test(x.type))return;
    if(x.type==='Identifier'&&pos.has(x.name)){
      if(parent&&((parent.type==='MemberExpression'&&key==='property'&&!parent.computed)||(parent.type==='Property'&&key==='key'&&!parent.computed)))return;
      const d=pos.get(x.name),isFnDecl=false;
      const declStmt=asts[d[0]].body[d[1]];
      const hoisted=declStmt.type==='FunctionDeclaration';
      if(!hoisted&&later(d,[pi,si])&&!(d[0]===pi&&d[1]===si&&parent&&parent.type==='VariableDeclarator'&&key==='id')&&!(d[0]===pi&&d[1]===si))err('uso na carga antes da declaração: '+x.name+' (arquivo '+parts[pi].id+', linha '+x.loc.start.line+')');
      if(hoisted&&d[0]>pi)err('função usada na carga antes do arquivo que a declara: '+x.name+' ('+parts[pi].id+' l.'+x.loc.start.line+')');
    }
    for(const k in x){if(k==='loc')continue;const v=x[k];if(Array.isArray(v))v.forEach(c=>w(c,x,k));else if(v&&typeof v.type==='string')w(v,x,k);}
  })(n,null,null);
}));
console.log('arquivos da sala (ordem de carga):',parts.map(p=>p.id).join(' → '));
console.log('nomes de topo:',seen.size,'(esperado',want.size+')');
console.log(bad?('FALHOU: '+bad+' problema(s)'):'room_static_check OK');
process.exit(bad?1:0);

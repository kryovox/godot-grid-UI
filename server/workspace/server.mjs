import express from 'express';
import multer from 'multer';
import {WebSocketServer,WebSocket} from 'ws';
import net from 'node:net';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {promises as fs} from 'node:fs';
import {fileURLToPath} from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const data=path.resolve(process.env.GRID_DATA||path.join(here,'data'));
const editor=process.env.GRID_EDITOR||'/opt/godot-grid/editor/Godot_Grid';
const feed=process.env.GRID_PACKAGES||'/opt/godot-grid/editor/packages';
const port=Number(process.env.PORT||18770);
const display=process.env.DISPLAY||':77';
const archiveScript=path.join(here,'archive.py');
const projects=path.join(data,'projects'),uploads=path.join(data,'uploads');
await fs.mkdir(projects,{recursive:true}); await fs.mkdir(uploads,{recursive:true});
let active=null,building=null;
const jobs=new Map();
const app=express(); app.disable('x-powered-by');
// The service is loopback-only and is published through the owner's authenticated
// Termalin gateway. Origin checks also apply to multipart and WebSocket requests.
function originAllowed(req){
  const origin=req.headers.origin;if(!origin)return true;
  let host;try{host=new URL(origin).host;}catch{return false;}
  const allowed=[req.headers.host,req.headers['x-forwarded-host'],process.env.GRID_PUBLIC_HOST].filter(Boolean).map(x=>String(x).split(',')[0].trim());
  return allowed.includes(host);
}
app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');if(!originAllowed(req))return res.status(403).json({error:'Недопустимый источник запроса'});next();});
app.use(express.json({limit:'2mb'}));
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
function fail(message,status=400){const error=new Error(message);error.status=status;throw error;}
async function project(id){
  if(!/^[a-f0-9-]{36}$/.test(id))fail('Проект не найден',404);
  let info;try{info=JSON.parse(await fs.readFile(path.join(projects,id,'meta.json'),'utf8'));}catch{fail('Проект не найден',404);}
  const directory=path.resolve(projects,id,info.relative||'project');
  if(!directory.startsWith(path.join(projects,id)+path.sep))fail('Некорректный путь проекта');
  return {...info,directory};
}
async function list(){const result=[];for(const id of await fs.readdir(projects)){try{const p=await project(id);delete p.directory;result.push(p);}catch{}}return result.sort((a,b)=>b.updated.localeCompare(a.updated));}
async function save(info){await fs.writeFile(path.join(projects,info.id,'meta.json'),JSON.stringify(info,null,2));}
function run(binary,args,{cwd,timeout=120000}={}){return new Promise((resolve,reject)=>{
  const p=spawn(binary,args,{cwd,env:process.env,stdio:['ignore','pipe','pipe']});let output='';let timed=false;
  const collect=b=>{output=(output+b.toString()).slice(-400000);};p.stdout.on('data',collect);p.stderr.on('data',collect);
  const timer=setTimeout(()=>{timed=true;p.kill('SIGTERM');},timeout);
  p.on('error',e=>{clearTimeout(timer);reject(e);});p.on('close',code=>{clearTimeout(timer);code===0&&!timed?resolve(output):reject(Object.assign(new Error(output||'Команда завершилась с ошибкой'),{status:400}));});
});}
async function sdkVersion(){let files;try{files=await fs.readdir(feed);}catch{fail('Пакеты Godot .NET не установлены',503);}const pkg=files.find(n=>n.startsWith('Godot.NET.Sdk.')&&n.endsWith('.nupkg'));if(!pkg)fail('SDK Godot .NET отсутствует',503);return pkg.slice(14,-6);}
let nugetInit;
async function attachNuget(){
  if(nugetInit)return nugetInit;
  nugetInit=(async()=>{
    const escape=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
    const config=path.join(process.env.DOTNET_CLI_HOME||os.homedir(),'.nuget','NuGet','NuGet.Config');
    await fs.mkdir(path.dirname(config),{recursive:true});
    try{await fs.writeFile(config,`<?xml version="1.0"?><configuration><packageSources><add key="grid-local" value="${escape(feed)}"/><add key="nuget" value="https://api.nuget.org/v3/index.json"/></packageSources></configuration>`,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
    // The .NET first-run setup may already have created a default configuration.
    // Merge our feed with the existing configuration using NuGet's own parser.
    if(!(await fs.readFile(config,'utf8')).includes(escape(feed)))await run('dotnet',['nuget','add','source',feed,'--name','grid-local','--configfile',config],{timeout:30000});
  })().catch(error=>{nugetInit=null;throw error;});
  return nugetInit;
}
// Keep the starter lightweight for software-rendered VPS sessions.
function starterScene3D(extension){
  return `[gd_scene load_steps=7 format=3]

[ext_resource type="Script" path="res://Main.${extension}" id="1"]

[sub_resource type="StandardMaterial3D" id="FloorMaterial"]
albedo_color = Color(0.19, 0.22, 0.30, 1)
roughness = 0.9

[sub_resource type="PlaneMesh" id="FloorMesh"]
material = SubResource("FloorMaterial")
size = Vector2(12, 12)

[sub_resource type="StandardMaterial3D" id="CubeMaterial"]
albedo_color = Color(0.20, 0.80, 0.92, 1)
roughness = 0.65

[sub_resource type="BoxMesh" id="CubeMesh"]
material = SubResource("CubeMaterial")
size = Vector3(1.7, 1.7, 1.7)

[sub_resource type="Environment" id="StudioEnvironment"]
background_mode = 1
background_color = Color(0.07, 0.10, 0.17, 1)
ambient_light_source = 3
ambient_light_color = Color(0.62, 0.72, 0.88, 1)
ambient_light_energy = 0.45

[node name="Main" type="Node3D"]
script = ExtResource("1")

[node name="Environment" type="WorldEnvironment" parent="."]
environment = SubResource("StudioEnvironment")

[node name="Floor" type="MeshInstance3D" parent="."]
mesh = SubResource("FloorMesh")

[node name="Cube" type="MeshInstance3D" parent="."]
position = Vector3(0, 0.85, 0)
rotation = Vector3(0, 0.35, 0)
mesh = SubResource("CubeMesh")

[node name="Sun" type="DirectionalLight3D" parent="."]
rotation = Vector3(-0.95, -0.5, 0)
light_energy = 1.1

[node name="Camera" type="Camera3D" parent="."]
position = Vector3(5, 4, 7)
rotation = Vector3(-0.37, 0.62, 0)
current = true
fov = 49.0
`;
}
async function create(name,kind,dimension='2d'){
  if(typeof name!=='string'||!name.trim()||name.length>100)fail('Введите название проекта до 100 символов');
  if(!['gdscript','csharp'].includes(kind))fail('Выберите язык проекта');
  if(!['2d','3d'].includes(dimension))fail('Выберите шаблон 2D или 3D');
  const spatial=dimension==='3d',nodeType=spatial?'Node3D':'Node2D',extension=kind==='csharp'?'cs':'gd';
  const version=kind==='csharp'?await sdkVersion():null;
  const id=crypto.randomUUID();const directory=path.join(projects,id,'project');await fs.mkdir(directory,{recursive:true});
  const quoted=JSON.stringify(name.trim());
  const config=`config_version=5\n[application]\nconfig/name=${quoted}\nrun/main_scene="res://Main.tscn"\n${spatial?'run/max_fps=30\n':''}${kind==='csharp'?'config/features=PackedStringArray("C#")\n[dotnet]\nproject/assembly_name="GridProject"\n':''}[rendering]\nrenderer/rendering_method="gl_compatibility"\n`;
  await fs.writeFile(path.join(directory,'project.godot'),config);
  await fs.writeFile(path.join(directory,'Main.tscn'),spatial?starterScene3D(extension):`[gd_scene load_steps=2 format=3]\n[ext_resource type="Script" path="res://Main.${kind==='csharp'?'cs':'gd'}" id="1"]\n[node name="Main" type="Node2D"]\nscript = ExtResource("1")\n[node name="Shape" type="Polygon2D" parent="."]\nposition = Vector2(280, 180)\npolygon = PackedVector2Array(-48, -48, 48, -48, 48, 48, -48, 48)\ncolor = Color(0.337, 0.851, 0.961, 1)\n[node name="Title" type="Label" parent="."]\noffset_left = 40.0\noffset_top = 30.0\ntext = ${quoted}\ntheme_override_font_sizes/font_size = 30\n`);
  if(kind==='csharp'){
    await attachNuget();
    await fs.writeFile(path.join(directory,'GridProject.csproj'),`<Project Sdk="Godot.NET.Sdk/${version}"><PropertyGroup><TargetFramework>net10.0</TargetFramework><EnableDynamicLoading>true</EnableDynamicLoading></PropertyGroup></Project>\n`);
    await fs.writeFile(path.join(directory,'Main.cs'),`using Godot;\npublic partial class Main : ${nodeType} { public override void _Ready() { GD.Print("Grid Studio: C# готов"); } }\n`);
  }else await fs.writeFile(path.join(directory,'Main.gd'),`extends ${nodeType}\n\nfunc _ready() -> void:\n\tprint("Grid Studio: проект готов")\n`);
  const info={id,name:name.trim(),kind,dimension,relative:'project',created:new Date().toISOString(),updated:new Date().toISOString()};await save(info);return info;
}
app.get('/api/status',wrap(async(req,res)=>{
  let installed=true;try{await fs.access(editor,fs.constants.X_OK);}catch{installed=false;}
  res.json({name:'Grid Studio',editorReady:installed,session:active?{id:active.id,project:active.project,started:active.started}:null,building:building?.id||null,storage:'VPS',languages:['gdscript','csharp'],gateway:'Termalin',memoryFree:os.freemem(),renderer:'Compatibility / программный рендеринг'});
}));
app.get('/api/projects',wrap(async(req,res)=>res.json(await list())));
app.post('/api/projects',wrap(async(req,res)=>res.status(201).json(await create(req.body.name,req.body.kind||'gdscript',req.body.dimension))));
const upload=multer({dest:uploads,limits:{fileSize:250*1024*1024,files:1}});
app.post('/api/projects/import',upload.single('archive'),wrap(async(req,res)=>{
  if(!req.file)fail('Выберите ZIP-архив');const id=crypto.randomUUID(),root=path.join(projects,id,'imported');await fs.mkdir(root,{recursive:true});
  try{const parsed=JSON.parse(await run('python3',[archiveScript,'import',root,req.file.path]));const directory=path.join(root,parsed.relative);const text=await fs.readFile(path.join(directory,'project.godot'),'utf8');const kind=(await fs.readdir(directory)).some(n=>n.endsWith('.csproj'))?'csharp':'gdscript';
    const info={id,name:(req.body.name||'').trim().slice(0,100)||text.match(/config\/name="([^"]+)"/)?.[1]||'Импортированный проект',kind,relative:path.join('imported',parsed.relative),created:new Date().toISOString(),updated:new Date().toISOString()};await save(info);if(kind==='csharp')await attachNuget();res.status(201).json(info);
  }catch(error){await fs.rm(path.join(projects,id),{recursive:true,force:true});throw error;}finally{await fs.unlink(req.file.path).catch(()=>{});}
}));
app.get('/api/projects/:id/download',wrap(async(req,res)=>{
  const p=await project(req.params.id);res.setHeader('Content-Type','application/zip');res.setHeader('Content-Disposition',`attachment; filename="grid-project-${p.id}.zip"`);
  const child=spawn('python3',[archiveScript,'export',p.directory],{stdio:['ignore','pipe','pipe']});child.stdout.pipe(res);child.on('error',()=>res.destroy());res.on('close',()=>{if(child.exitCode===null)child.kill();});
}));
async function safeFile(p,relative){
  if(typeof relative!=='string'||relative.includes('\0'))fail('Некорректный путь');
  const file=path.resolve(p.directory,relative);if(!file.startsWith(p.directory+path.sep))fail('Выход за папку проекта запрещён',403);
  const real=await fs.realpath(file);if(!real.startsWith(p.directory+path.sep))fail('Ссылки за пределы проекта запрещены',403);return real;
}
app.get('/api/projects/:id/files',wrap(async(req,res)=>{
  const p=await project(req.params.id),files=[];
  async function walk(dir,depth=0){if(depth>12||files.length>=1000)return;for(const entry of await fs.readdir(dir,{withFileTypes:true})){if(files.length>=1000)break;if(['.godot','.git','node_modules'].includes(entry.name)||entry.isSymbolicLink())continue;const full=path.join(dir,entry.name);if(entry.isDirectory())await walk(full,depth+1);else files.push({path:path.relative(p.directory,full),size:(await fs.stat(full)).size});}}
  await walk(p.directory);res.json(files);
}));
const textExtensions=new Set(['.gd','.cs','.csproj','.godot','.tscn','.tres','.json','.md','.txt','.cfg','.shader','.gdshader','.xml','.sln','.config']);
app.get('/api/projects/:id/file',wrap(async(req,res)=>{
  const p=await project(req.params.id),file=await safeFile(p,req.query.path);if(!textExtensions.has(path.extname(file).toLowerCase()))fail('Предпросмотр доступен для текстовых файлов');if((await fs.stat(file)).size>1024*1024)fail('Файл больше 1 МБ');const content=await fs.readFile(file,'utf8');res.json({path:req.query.path,content,sha:crypto.createHash('sha256').update(content).digest('hex')});
}));
app.put('/api/projects/:id/file',wrap(async(req,res)=>{
  const p=await project(req.params.id),file=await safeFile(p,req.body.path);if(!textExtensions.has(path.extname(file).toLowerCase())||typeof req.body.content!=='string')fail('Недопустимый файл');
  if(active?.project===p.id)fail('Остановите редактор перед изменением файла через портал',409);
  const current=await fs.readFile(file);const hash=crypto.createHash('sha256').update(current).digest('hex');if(req.body.sha!==hash)fail('Файл изменился. Откройте его заново перед сохранением',409);
  await fs.writeFile(file,req.body.content,'utf8');const {directory,...info}=p;info.updated=new Date().toISOString();await save(info);res.json({saved:true,sha:crypto.createHash('sha256').update(req.body.content).digest('hex')});
}));
app.post('/api/projects/:id/open',wrap(async(req,res)=>{
  const p=await project(req.params.id);if(active){if(active.project===p.id)return res.json({session:active.id});fail('Сначала завершите текущий сеанс редактора',409);}
  try{await fs.access(editor,fs.constants.X_OK);}catch{fail('Серверный редактор ещё устанавливается',503);}
  const log=await fs.open(path.join(data,'editor.log'),'a');
  if(active){await log.close();fail('Сеанс уже запускается',409);}
  const child=spawn(editor,['--editor','--maximized','--path',p.directory,'--rendering-method','gl_compatibility','--audio-driver','Dummy'],{cwd:p.directory,env:{...process.env,DISPLAY:display,LIBGL_ALWAYS_SOFTWARE:'1'},stdio:['ignore',log.fd,log.fd]});
  const session={id:crypto.randomUUID(),project:p.id,started:new Date().toISOString(),process:child};active=session;
  child.on('error',()=>{if(active===session)active=null;});child.on('close',()=>{if(active===session)active=null;log.close().catch(()=>{});});
  await new Promise(resolve=>setTimeout(resolve,700));if(active!==session)fail('Редактор не запустился; см. журнал',503);res.json({session:session.id});
}));
app.post('/api/session/stop',wrap(async(req,res)=>{
  if(!req.body.confirm)fail('Подтвердите завершение сеанса');
  // Explicit portal confirmation is required because unsaved editor work may exist.
  if(active)active.process.kill('SIGTERM');res.json({stopping:true});
}));
app.get('/api/editor/log',wrap(async(req,res)=>{let log='';try{log=(await fs.readFile(path.join(data,'editor.log'),'utf8')).slice(-50000);}catch{}res.json({log});}));
app.post('/api/projects/:id/build',wrap(async(req,res)=>{
  const p=await project(req.params.id);if(p.kind!=='csharp')fail('Проект использует GDScript');if(building)fail('Сборка уже выполняется',409);await attachNuget();
  const id=crypto.randomUUID(),job={id,status:'running',log:'',project:p.id};jobs.set(id,job);building=job;
  run('dotnet',['build','--configuration','Debug'],{cwd:p.directory,timeout:180000}).then(log=>Object.assign(job,{status:'success',log})).catch(e=>Object.assign(job,{status:'failed',log:e.message})).finally(()=>{building=null;if(jobs.size>20)jobs.delete(jobs.keys().next().value);});res.status(202).json({id});
}));
app.get('/api/builds/:id',(req,res)=>{const job=jobs.get(req.params.id);job?res.json(job):res.status(404).json({error:'Сборка не найдена'});});
// Bounded fallback for gateways without WebSocket forwarding.
const desktopChannels=new Map();
function closeChannel(channel){channel.closed=true;channel.tcp.destroy();channel.flush?.();}
const channelSweep=setInterval(()=>{for(const [id,c] of desktopChannels){if(Date.now()-c.touched>30000){closeChannel(c);desktopChannels.delete(id);}}},10000);channelSweep.unref();
app.post('/api/desktop-http',wrap(async(req,res)=>{
  if(desktopChannels.size>=4)fail('Слишком много подключений рабочего стола',429);
  const id=crypto.randomUUID(),tcp=net.createConnection({host:'127.0.0.1',port:Number(process.env.GRID_VNC_PORT||5908)});
  const c={tcp,queue:[],bytes:0,closed:false,touched:Date.now(),flush:null};desktopChannels.set(id,c);
  tcp.on('data',bytes=>{c.queue.push(bytes);c.bytes+=bytes.length;if(c.bytes>16*1024*1024)closeChannel(c);else c.flush?.();});
  tcp.on('error',()=>closeChannel(c));tcp.on('close',()=>{c.closed=true;c.flush?.();});
  res.status(201).json({id});
}));
function channel(id){const c=desktopChannels.get(id);if(!c)fail('Подключение завершено',410);c.touched=Date.now();return c;}
app.get('/api/desktop-http/:id',wrap(async(req,res)=>{
  const c=channel(req.params.id);if(c.flush)fail('Запрос уже выполняется',409);
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/octet-stream');
  let timer;
  const flush=()=>{clearTimeout(timer);c.flush=null;const data=Buffer.concat(c.queue);c.queue=[];c.bytes=0;if(!data.length&&c.closed)res.status(410);res.end(data);};
  if(c.bytes||c.closed)return flush();c.flush=flush;timer=setTimeout(flush,10000);
  res.on('close',()=>{clearTimeout(timer);if(c.flush===flush)c.flush=null;});
}));
app.post('/api/desktop-http/:id',express.raw({type:'application/octet-stream',limit:'1mb'}),wrap(async(req,res)=>{
  const c=channel(req.params.id);if(c.closed)fail('Подключение завершено',410);if(!Buffer.isBuffer(req.body))fail('Ожидаются бинарные данные');c.tcp.write(req.body);res.status(204).end();
}));
app.delete('/api/desktop-http/:id',wrap(async(req,res)=>{const c=channel(req.params.id);closeChannel(c);desktopChannels.delete(req.params.id);res.status(204).end();}));
app.use(express.static(path.join(here,'dist'),{index:'index.html'}));
app.use((req,res)=>res.status(404).json({error:'Страница не найдена'}));
app.use((error,req,res,next)=>{if(res.headersSent)return next(error);res.status(error.status||400).json({error:error.message?.slice(-4000)||'Ошибка запроса'});});
const server=http.createServer(app),wss=new WebSocketServer({noServer:true,maxPayload:4*1024*1024});
server.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/api/desktop'||!originAllowed(req)){socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');socket.destroy();return;}
  wss.handleUpgrade(req,socket,head,ws=>{
    const tcp=net.createConnection({host:'127.0.0.1',port:Number(process.env.GRID_VNC_PORT||5908)});
    tcp.on('data',data=>{if(ws.readyState===WebSocket.OPEN)ws.send(data,{binary:true});});
    ws.on('message',data=>{if(!tcp.destroyed)tcp.write(data);});tcp.on('error',()=>ws.close(1011,'Рабочий стол недоступен'));tcp.on('close',()=>ws.close());ws.on('close',()=>tcp.destroy());ws.on('error',()=>tcp.destroy());
  });
});
server.listen(port,'127.0.0.1',()=>console.log(`Grid Studio listening on 127.0.0.1:${port}`));
function shutdown(){if(active)active.process.kill('SIGTERM');server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),2000).unref();}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);

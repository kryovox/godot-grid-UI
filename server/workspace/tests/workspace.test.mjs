import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {HttpChannel} from '../src/http-channel.mjs';

const root=path.resolve(import.meta.dirname,'..');
async function unusedPort(){const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));return p;}
test('persistent workspace API, archive boundaries and desktop transport',async t=>{
  const data=await mkdtemp(path.join(tmpdir(),'grid-api-'));
  const feed=path.join(data,'packages'),profile=path.join(data,'profile'),bin=path.join(data,'bin');
  const nuget=path.join(profile,'.nuget','NuGet','NuGet.Config'),calls=path.join(data,'nuget.calls');
  await Promise.all([mkdir(feed),mkdir(bin),mkdir(path.dirname(nuget),{recursive:true})]);
  await writeFile(path.join(feed,'Godot.NET.Sdk.4.8.0.nupkg'),'synthetic metadata fixture');
  await writeFile(nuget,'<configuration><packageSources><add key="existing" value="https://existing.invalid/v3/index.json"/></packageSources></configuration>');
  await writeFile(path.join(bin,'dotnet'),String.raw`#!/usr/bin/env node
const fs=require('node:fs');
const [verb,add,source,feed,flag,name,opt,config]=process.argv.slice(2);
if(verb!=='nuget'||add!=='add'||source!=='source'||flag!=='--name'||name!=='grid-local'||opt!=='--configfile')process.exit(1);
fs.appendFileSync(process.env.QA_NUGET_CALLS,'add\n');
const current=fs.readFileSync(config,'utf8');
if(current.includes('key="grid-local"'))process.exit(2);
fs.writeFileSync(config,current.replace('</packageSources>', '<add key="grid-local" value="'+feed+'"/></packageSources>'));
`,{mode:0o755});
  const port=await unusedPort(),vncPort=await unusedPort(),base=`http://127.0.0.1:${port}`;
  let child;
  const vnc=net.createServer(s=>{s.write('RFB 003.008\n');s.on('data',bytes=>s.write(bytes));});
  vnc.listen(vncPort,'127.0.0.1');await once(vnc,'listening');
  async function start(){
    child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),GRID_DATA:data,GRID_EDITOR:'/missing/editor',GRID_VNC_PORT:String(vncPort),GRID_PACKAGES:feed,DOTNET_CLI_HOME:profile,QA_NUGET_CALLS:calls,PATH:bin+path.delimiter+process.env.PATH},stdio:['ignore','pipe','pipe']});
    let output='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
    for(let i=0;i<60;i++){try{if((await fetch(base+'/api/status')).ok)return;}catch{}await new Promise(r=>setTimeout(r,50));}
    throw new Error('API did not start: '+output);
  }
  async function stop(){child.kill('SIGTERM');await once(child,'exit');}
  async function request(url,method='GET',body){const response=await fetch(base+url,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:response.status,body:await response.json()};}
  try{
    await start();let project;
    await t.test('creates a project and rejects stale writes',async()=>{
      const created=await request('/api/projects','POST',{name:'Учебный проект',kind:'gdscript'});assert.equal(created.status,201);project=created.body;
      const document=await request(`/api/projects/${project.id}/file?path=Main.gd`);assert.equal(document.status,200);assert.match(document.body.content,/extends Node2D/);
      const saved=await request(`/api/projects/${project.id}/file`,'PUT',{...document.body,content:'extends Node2D\n# saved\n'});assert.equal(saved.status,200);
      assert.equal((await request(`/api/projects/${project.id}/file`,'PUT',document.body)).status,409);
      assert.equal((await request(`/api/projects/${project.id}/file?path=../../meta.json`)).status,403);
      assert.equal((await request(`/api/projects/${project.id}/open`,'POST',{})).status,503);
      assert.equal((await fetch(base+'/api/projects',{method:'POST',headers:{Origin:'https://foreign.example','Content-Type':'application/json'},body:'{}'})).status,403);
    });
    await t.test('ZIP export/import round trip and traversal rejection',async()=>{
      const bytes=Buffer.from(await (await fetch(`${base}/api/projects/${project.id}/download`)).arrayBuffer());assert.equal(bytes.subarray(0,2).toString(),'PK');
      const form=new FormData();form.append('archive',new Blob([bytes]),'project.zip');const imported=await fetch(base+'/api/projects/import',{method:'POST',body:form});assert.equal(imported.status,201);const p=await imported.json();assert.equal(p.name,project.name);
      const bad=path.join(data,'bad.zip');execFileSync('python3',['-c',"import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],'w'); z.writestr('../outside.txt','escape'); z.close()",bad]);
      const badForm=new FormData();badForm.append('archive',new Blob([await readFile(bad)]),'bad.zip');assert.equal((await fetch(base+'/api/projects/import',{method:'POST',body:badForm})).status,400);
      assert.equal((await request('/api/projects')).body.length,2);
    });
    await t.test('projects and saved source survive a service restart',async()=>{
      await stop();await start();assert.equal((await request('/api/projects')).body.length,2);
      assert.match((await request(`/api/projects/${project.id}/file?path=Main.gd`)).body.content,/# saved/);
    });
    await t.test('WebSocket bridge carries RFB and rejects a foreign origin',async()=>{
      const ws=new WebSocket(`ws://127.0.0.1:${port}/api/desktop`,{origin:base});const [data]=await once(ws,'message');assert.equal(data.toString(),'RFB 003.008\n');ws.close();
      const rejected=new WebSocket(`ws://127.0.0.1:${port}/api/desktop`,{origin:'https://foreign.example'});await assert.rejects(once(rejected,'open'),/403/);
    });
    await t.test('HTTP fallback carries ordered binary input and closes its socket',async()=>{
      const channel=new HttpChannel(base+'/api/desktop-http');
      const received=[];
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(new Error('HTTP RFB timed out')),5000);
        channel.onerror=reject;
        channel.onmessage=({data})=>{
          received.push(Buffer.from(data));
          if(received.length===1){const bytes=Uint8Array.from([1,2,3,4]);channel.send(bytes);bytes.fill(9);}
          else{clearTimeout(timer);resolve();}
        };
      });
      assert.equal(received[0].toString(),'RFB 003.008\n');assert.deepEqual([...received[1]],[1,2,3,4]);
      const id=channel.id;channel.close();assert.equal(channel.readyState,3);
      for(let i=0;i<20;i++){if((await fetch(base+'/api/desktop-http/'+id)).status===410)return;await new Promise(r=>setTimeout(r,20));}
      assert.fail('HTTP desktop channel was not released');
    });
    await t.test('creates a lightweight starter 3D scene in GDScript and C#',async()=>{
      assert.equal((await request('/api/projects','POST',{name:'Invalid',dimension:'4d'})).status,400);
      for(const [kind,extension,rootType] of [['gdscript','gd',/extends Node3D/],['csharp','cs',/Main : Node3D/]]){
        const {status,body}=await request('/api/projects','POST',{name:'Studio 3D',kind,dimension:'3d'});
        assert.equal(status,201,body.error);assert.equal(body.dimension,'3d');
        const project=await request(`/api/projects/${body.id}/file?path=project.godot`);
        assert.match(project.body.content,/run\/max_fps=30/);
        assert.match(project.body.content,/renderer\/rendering_method="gl_compatibility"/);
        const scene=await request(`/api/projects/${body.id}/file?path=Main.tscn`);
        for(const node of ['Node3D','Camera3D','DirectionalLight3D','MeshInstance3D'])assert.match(scene.body.content,new RegExp(`type="${node}"`));
        const script=await request(`/api/projects/${body.id}/file?path=Main.${extension}`);
        assert.match(script.body.content,rootType);
      }
    });
    await t.test('adds the bundled Godot feed to existing NuGet settings exactly once',async()=>{
      const results=await Promise.all(['C# QA one','C# QA two'].map(name=>request('/api/projects','POST',{name,kind:'csharp'})));
      for(const result of results){
        assert.equal(result.status,201,result.body.error);
        const file=await request(`/api/projects/${result.body.id}/file?path=GridProject.csproj`);
        assert.equal(file.status,200);assert.match(file.body.content,/Godot\.NET\.Sdk\/4\.8\.0/);
      }
      const config=await readFile(nuget,'utf8');
      assert.match(config,/key="existing"/);assert.match(config,/key="grid-local"/);
      assert.equal(await readFile(calls,'utf8'),'add\n');
    });
  }finally{if(child?.exitCode===null)await stop();await new Promise(r=>vnc.close(r));await rm(data,{recursive:true,force:true});}
});

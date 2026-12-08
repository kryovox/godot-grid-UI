import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {App,Button,Card,ConfigProvider,Drawer,Empty,Input,Layout,Modal,Radio,Select,Space,Spin,Tag,Typography,Upload,theme as antTheme} from 'antd';
import RFB from '@novnc/novnc';
import {HttpChannel} from './http-channel.mjs';
import {workspaceURL} from './workspace-url.mjs';
import './style.css';

const {Header,Sider,Content}=Layout;
const {Title,Text,Paragraph}=Typography;
async function api(url,options={}){
  const headers={...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),...options.headers};
  const response=await fetch(workspaceURL(url),{...options,headers});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'Ошибка соединения');return result;
}
function Desktop({spatial}){
  const element=useRef(null),rfb=useRef(null);const [connected,setConnected]=useState(false),[error,setError]=useState(''),[fit,setFit]=useState(true),[attempt,setAttempt]=useState(0),[transport,setTransport]=useState('websocket');
  const fitRef=useRef(true),qualityRef=useRef('detail');
  const [quality,setQuality]=useState('detail');
  const [full,setFull]=useState(false),[fullError,setFullError]=useState('');
  useEffect(()=>{
    const sync=()=>setFull(document.fullscreenElement===element.current);
    document.addEventListener('fullscreenchange',sync);
    return()=>document.removeEventListener('fullscreenchange',sync);
  },[]);
  const changeFit=()=>{fitRef.current=!fitRef.current;if(rfb.current)rfb.current.scaleViewport=fitRef.current;setFit(fitRef.current);};
  const changeQuality=value=>{qualityRef.current=value; if(rfb.current)rfb.current.qualityLevel=value==='smooth'?3:7;setQuality(value);};
  const toggleFull=async()=>{
    setFullError('');
    try{
      if(document.fullscreenElement===element.current){await document.exitFullscreen();}
      else if(element.current?.requestFullscreen){await element.current.requestFullscreen();rfb.current?.focus();}
      else setFullError('Полноэкранный режим недоступен в этом браузере.');
    }catch{setFullError('Не удалось войти в полноэкранный режим.');}
  };
  useEffect(()=>{
    let alive=true,everConnected=false;setConnected(false);setError('');
    const url=workspaceURL('/api/desktop');url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const client=new RFB(element.current,transport==='http'?new HttpChannel(workspaceURL('/api/desktop-http').href):url.href,{shared:true});rfb.current=client;client.scaleViewport=true;client.resizeSession=false;client.background='#080A0F';
    client.qualityLevel=qualityRef.current==='smooth'?3:7;
    client.compressionLevel=2;
    client.scaleViewport=fitRef.current;
    client.addEventListener('connect',()=>{if(alive){everConnected=true;setConnected(true);setError('');}});
    client.addEventListener('disconnect',()=>{if(alive){setConnected(false);if(!everConnected&&transport==='websocket')setTransport('http');else setError('Соединение с редактором прервано.');}});
    client.addEventListener('securityfailure',()=>setError('Подключение отклонено сервером'));
    return()=>{alive=false;rfb.current=null;client.disconnect();};
  },[attempt,transport]);
  return <section className="remote-wrap"><div className="remote-toolbar"><Space><span className={'signal '+(connected?'online':'')}/><Text>{connected?'Редактор подключён':'Подключение к редактору…'}</Text></Space><Space wrap><Select aria-label="Качество изображения" size="small" value={quality} onChange={changeQuality} options={[{value:'detail',label:'Чётче'},{value:'smooth',label:'Меньше трафика'}]}/><Button size="small" onClick={()=>rfb.current?.focus()} disabled={!connected}>Фокус в Godot</Button><Button size="small" onClick={changeFit}>{fit?'Масштаб 100%':'Вписать в окно'}</Button><Button size="small" aria-pressed={full} onClick={toggleFull}>{full?'Выйти из полноэкранного':'Полный экран'}</Button></Space></div>{spatial&&<div className="remote-hint">3D: средняя кнопка — орбита · Shift + средняя кнопка — сдвиг · колесо — приближение.</div>}{fullError&&<div className="connection-error" role="status">{fullError}</div>}{error&&<div className="connection-error">{error}<Button onClick={()=>setAttempt(attempt+1)}>Подключиться повторно</Button></div>}<div className="remote-screen" ref={element}/></section>;
}
function Workspace({palettes}){
  const {message,modal}=App.useApp();
  const [themeId,setThemeId]=useState(localStorage.getItem('grid-studio-theme')||'mirage');
  const palette=palettes[themeId]||palettes.mirage;
  const [items,setItems]=useState([]),[status,setStatus]=useState(null),[selected,setSelected]=useState(null),[page,setPage]=useState('projects');
  const [createOpen,setCreateOpen]=useState(false),[name,setName]=useState(''),[kind,setKind]=useState('gdscript'),[dimension,setDimension]=useState('2d'),[busy,setBusy]=useState(false),[connectionError,setConnectionError]=useState('');
  const [files,setFiles]=useState(null),[document,setDocument]=useState(null),[log,setLog]=useState(null);
  const active=items.find(p=>p.id===status?.session?.project),selectedItem=items.find(p=>p.id===selected);
  const refresh=async()=>{try{const [projects,info]=await Promise.all([api('/api/projects'),api('/api/status')]);setItems(projects);setStatus(info);setConnectionError('');}catch(e){setConnectionError(e.message);}};
  useEffect(()=>{refresh();const id=setInterval(refresh,3500);return()=>clearInterval(id);},[]);
  useEffect(()=>{localStorage.setItem('grid-studio-theme',themeId);},[themeId]);
  const act=async fn=>{setBusy(true);try{await fn();await refresh();}catch(e){message.error(e.message);}finally{setBusy(false);}};
  const open=project=>act(async()=>{await api(`/api/projects/${project.id}/open`,{method:'POST',body:'{}'});setSelected(project.id);setPage('editor');});
  const stop=()=>modal.confirm({title:'Завершить сеанс редактора?',content:'Сначала сохраните изменения в Godot. Несохранённые изменения могут быть потеряны.',okText:'Завершить сеанс',cancelText:'Продолжить работу',onOk:()=>act(()=>api('/api/session/stop',{method:'POST',body:'{"confirm":true}'}))});
  const browse=project=>act(async()=>{setSelected(project.id);setFiles(await api(`/api/projects/${project.id}/files`));});
  const build=project=>act(async()=>{const {id}=await api(`/api/projects/${project.id}/build`,{method:'POST',body:'{}'});setLog({title:`Сборка: ${project.name}`,text:'Выполняется сборка C#…'});let result;
    for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,2000));result=await api(`/api/builds/${id}`);if(result.status!=='running')break;}
    setLog({title:`Сборка: ${project.name}`,text:result?.log||'Сборка продолжается. Результат доступен после завершения.'});if(result?.status==='success')message.success('Проект C# собран');else if(result?.status==='failed')message.error('Сборка завершилась с ошибкой');
  });
  const createProject=()=>act(async()=>{const project=await api('/api/projects',{method:'POST',body:JSON.stringify({name,kind,dimension})});setSelected(project.id);setCreateOpen(false);setName('');setDimension('2d');message.success('Проект создан на сервере');});
  const importProject=async({file,onSuccess,onError})=>{const form=new FormData();form.append('archive',file);try{const result=await api('/api/projects/import',{method:'POST',body:form});await refresh();setSelected(result.id);message.success('Проект загружен');onSuccess(result);}catch(e){message.error(e.message);onError(e);}};
  const tokens={colorPrimary:palette.accent,colorLink:palette.accent,colorBgBase:palette.bg,colorBgLayout:palette.bg,colorBgContainer:palette.surface,colorBgElevated:palette.surface,colorText:palette.text,colorTextSecondary:palette.muted,colorBorder:palette.border,colorSuccess:palette.success,colorWarning:palette.warning,colorError:palette.error,fontFamily:'Golos Text, sans-serif',borderRadius:8,controlHeight:36};
  return <ConfigProvider theme={{algorithm:palette.dark?antTheme.darkAlgorithm:antTheme.defaultAlgorithm,token:tokens}}><div className="studio" style={{'--bg':palette.bg,'--surface':palette.surface,'--accent':palette.accent,'--border':palette.border,'--text':palette.text,'--muted':palette.muted,'--editor':palette.editor}}><Layout>
    <Header className="header"><div className="brand"><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">{[[2,2],[19,2],[2,19],[19,19]].map(([x,y])=><rect key={x+','+y} x={x} y={y} width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2"/>)}</svg><div><strong>GRID STUDIO</strong><small>СЕРВЕРНАЯ МАСТЕРСКАЯ</small></div></div><Space wrap><Tag color={status?.editorReady?'success':'processing'}>{status?.editorReady?'Godot .NET готов':'Подготовка редактора'}</Tag><Radio.Group size="small" optionType="button" value={themeId} onChange={e=>setThemeId(e.target.value)} options={[{label:'Light',value:'light'},{label:'Mirage',value:'mirage'},{label:'Dark',value:'dark'}]}/></Space></Header>
    <Layout className="body"><Sider width={230} className="sidebar"><div className="nav-caption">РАБОЧЕЕ ПРОСТРАНСТВО</div><Button type={page==='projects'?'primary':'text'} block onClick={()=>setPage('projects')}>Мои проекты <span className="count">{items.length}</span></Button><Button type={page==='editor'?'primary':'text'} block onClick={()=>setPage('editor')}>Редактор {active&&<span className="signal online"/>}</Button><Button type="text" block onClick={()=>act(async()=>setLog({title:'Журнал редактора',text:(await api('/api/editor/log')).log||'Журнал пока пуст'}))}>Журнал</Button><div className="sidebar-foot"><span className="nav-caption">ХРАНЕНИЕ НА VPS</span><p>Проекты сохраняются на сервере и доступны при следующем подключении.</p><Tag>GDScript</Tag><Tag>C# / .NET 10</Tag><p className="gateway">Личный доступ</p></div></Sider>
    <Content className={'content '+(page==='editor'?'editor-content':'')}>
      {connectionError&&<div className="connection-error">{connectionError}<Button size="small" onClick={refresh}>Повторить</Button></div>}
      {page==='projects'?<><div className="page-head"><div><Text className="eyebrow">ПРОЕКТЫ НА СЕРВЕРЕ</Text><Title level={2}>Твоя мастерская</Title><Paragraph type="secondary">Создай проект или загрузи ZIP из Godot. Продолжить работу можно с любого компьютера.</Paragraph></div><Space wrap><Upload accept=".zip" showUploadList={false} customRequest={importProject}><Button>Загрузить ZIP</Button></Upload><Button type="primary" onClick={()=>setCreateOpen(true)}>Создать проект</Button></Space></div>
      {!status?<Spin/>:!items.length?<div className="welcome"><Empty description="Здесь появятся твои проекты"/><Button type="primary" onClick={()=>setCreateOpen(true)}>Создать первый проект</Button><div className="welcome-facts"><Card size="small" title="Знакомый Godot">Сцены, инспектор, анимации и запуск игры — в одном окне.</Card><Card size="small" title="Код на выбор">Проекты на GDScript и C# с серверной сборкой.</Card><Card size="small" title="Три темы Grid">Light, Mirage и Dark для веб-портала и редактора.</Card></div></div>:<div className="project-grid">{items.map(project=><Card key={project.id} className={'project-card '+(active?.id===project.id?'active':'')}><div className="card-top"><Tag color={project.kind==='csharp'?'purple':'cyan'}>{project.kind==='csharp'?'C# / .NET':'GDScript'}</Tag>{project.dimension&&<Tag>{project.dimension.toUpperCase()}</Tag>}{active?.id===project.id&&<Tag color="success">Сеанс открыт</Tag>}</div><Title level={4}>{project.name}</Title><Text type="secondary">Создан {new Date(project.created).toLocaleDateString('ru-RU')}</Text><div className="project-actions"><Button type="primary" loading={busy&&selected===project.id} disabled={!status.editorReady||!!active&&active.id!==project.id} onClick={()=>open(project)}>{active?.id===project.id?'Продолжить':'Открыть редактор'}</Button><Button onClick={()=>browse(project)}>Файлы</Button><Button href={workspaceURL(`/api/projects/${project.id}/download`).href}>Скачать ZIP</Button>{project.kind==='csharp'&&<Button disabled={busy||!!status.building} onClick={()=>build(project)}>Собрать C#</Button>}</div></Card>)}</div>}
      <footer>GRID STUDIO <span>Godot Grid UI · проекты и выполнение на VPS · <a href={workspaceURL("/third-party/NOTICES.txt").href} target="_blank" rel="noreferrer">Лицензии</a></span></footer></>:<><div className="editor-head"><div><Text className="eyebrow">СЕРВЕРНЫЙ РЕДАКТОР</Text><Title level={4}>{active?.name||'Редактор готов к работе'}</Title></div><Space>{active&&<><Button onClick={()=>browse(active)}>Файлы проекта</Button><Button danger onClick={stop}>Завершить сеанс</Button></>}</Space></div>{status?.session?<Desktop key={status.session.id} spatial={active?.dimension==='3d'}/>:<div className="welcome"><Empty description="Выбери проект, чтобы открыть редактор"/><Button type="primary" onClick={()=>setPage('projects')}>К проектам</Button></div>}<Text type="secondary" className="editor-note">Для сохранения проекта используй команды Godot. Закрытие вкладки браузера сохраняет текущий сеанс на сервере.</Text></>}
    </Content></Layout></Layout>
    <Modal title="Новый проект" open={createOpen} onCancel={()=>setCreateOpen(false)} onOk={createProject} okText="Создать" cancelText="Отмена" confirmLoading={busy} okButtonProps={{disabled:!name.trim()}}><div className="form-field"><Text>Название</Text><Input maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Мой первый проект" onPressEnter={()=>name.trim()&&createProject()}/></div><div className="form-field"><Text>Сцена</Text><Select aria-label="Шаблон сцены" value={dimension} onChange={setDimension} options={[{value:'2d',label:'2D — спрайты и интерфейсы'},{value:'3d',label:'3D — камера, свет и объекты'}]}/></div><div className="form-field"><Text>Язык</Text><Select value={kind} onChange={setKind} options={[{value:'gdscript',label:'GDScript'},{value:'csharp',label:'C# / .NET 10'}]}/></div></Modal>
    <Drawer title={`Файлы: ${selectedItem?.name||''}`} open={files!==null} onClose={()=>{setFiles(null);setDocument(null);}} width={Math.min(innerWidth,850)}><div className="file-layout"><div className="file-list">{files?.map(file=><button key={file.path} className={document?.path===file.path?'selected':''} onClick={()=>act(async()=>setDocument(await api(`/api/projects/${selected}/file?path=${encodeURIComponent(file.path)}`)))}>{file.path}<small>{Math.round(file.size/1024)||1} КБ</small></button>)}</div><div className="file-editor">{document?<><Text code>{document.path}</Text><Input.TextArea value={document.content} onChange={e=>setDocument({...document,content:e.target.value})} spellCheck={false} className="code" autoSize={false} readOnly={active?.id===selected}/><Button type="primary" disabled={active?.id===selected} onClick={()=>act(async()=>{const result=await api(`/api/projects/${selected}/file`,{method:'PUT',body:JSON.stringify(document)});setDocument(current=>({...current,sha:result.sha}));message.success('Файл сохранён');})}>Сохранить файл</Button>{active?.id===selected&&<Paragraph type="secondary">Для изменения файлов здесь сначала сохрани работу в Godot и заверши сеанс.</Paragraph>}</>:<Empty description="Выбери текстовый файл"/>}</div></div></Drawer>
    <Modal title={log?.title} open={!!log} onCancel={()=>setLog(null)} footer={<Button onClick={()=>setLog(null)}>Закрыть</Button>} width={900}><pre className="log">{log?.text}</pre></Modal>
  </div></ConfigProvider>;
}
fetch(workspaceURL('/palette.json')).then(r=>r.json()).then(palettes=>createRoot(document.getElementById('root')).render(<App><Workspace palettes={palettes}/></App>)).catch(()=>{document.getElementById('root').textContent='Не удалось загрузить оформление. Обновите страницу.';});

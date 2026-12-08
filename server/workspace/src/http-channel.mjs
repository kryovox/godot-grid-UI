// noVNC accepts a raw channel. This fallback works through HTTP-only gateways.
export class HttpChannel {
  constructor(base='/api/desktop-http') {
    this.base=base;this.readyState=0;this.protocol='';this.binaryType='arraybuffer';
    this.onopen=null;this.onmessage=null;this.onclose=null;this.onerror=null;
    this.abort=new AbortController();this.pending=Promise.resolve();this.id=null;
    this.connect();
  }
  async request(suffix,options={}) {
    const response=await fetch(this.base+suffix,{...options,signal:this.abort.signal,cache:'no-store'});
    if(!response.ok)throw new Error(`Desktop transport: ${response.status}`);
    return response;
  }
  async connect() {
    try {
      const {id}=await (await this.request('',{method:'POST'})).json();this.id=id;
      if(this.readyState===3){fetch(this.base+'/'+id,{method:'DELETE'}).catch(()=>{});return;}
      this.readyState=1;this.onopen?.({});
      while(this.readyState===1) {
        const response=await this.request('/'+id);const data=await response.arrayBuffer();
        if(data.byteLength&&this.readyState===1)this.onmessage?.({data});
      }
    }catch(error){if(this.readyState!==3){this.onerror?.(error);this.close();}}
  }
  send(value) {
    // noVNC reuses its send buffer immediately after this call.
    const bytes=new Uint8Array(value instanceof ArrayBuffer?value.slice(0):value.slice());
    this.pending=this.pending.then(()=>this.request('/'+this.id,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:bytes})).catch(error=>{if(this.readyState!==3){this.onerror?.(error);this.close();}});
  }
  close() {
    if(this.readyState===3)return;this.readyState=3;this.abort.abort();
    if(this.id)fetch(this.base+'/'+this.id,{method:'DELETE',keepalive:true}).catch(()=>{});
    this.onclose?.({code:1000,reason:'',wasClean:true});
  }
}

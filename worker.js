const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});

async function sameSecret(a,b){
  const enc=new TextEncoder();
  const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a||'')),crypto.subtle.digest('SHA-256',enc.encode(b||''))]);
  return crypto.subtle.timingSafeEqual?crypto.subtle.timingSafeEqual(x,y):new Uint8Array(x).every((v,i)=>v===new Uint8Array(y)[i]);
}

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==='/api/data'){
      if(request.method==='GET'){
        const row=await env.DB.prepare("SELECT payload, updated_at FROM shared_data WHERE id='current'").first();
        return json({data:row?JSON.parse(row.payload):{},updatedAt:row?.updated_at||null});
      }
      if(request.method==='PUT'){
        if(!await sameSecret(request.headers.get('x-edit-pin'),env.EDIT_PIN))return json({error:'PINが違います'},401);
        let body;try{body=await request.json()}catch{return json({error:'データ形式が不正です'},400)}
        if(body?.section!=='cost'||!body.data||typeof body.data!=='object'||Array.isArray(body.data))return json({error:'保存データが不正です'},400);
        const old=await env.DB.prepare("SELECT payload FROM shared_data WHERE id='current'").first();
        const payload=old?JSON.parse(old.payload):{};
        payload.cost=body.merge?{...(payload.cost||{}),...body.data}:body.data;
        const updatedAt=new Date().toISOString();
        await env.DB.prepare("INSERT INTO shared_data (id,payload,updated_at) VALUES ('current',?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at").bind(JSON.stringify(payload),updatedAt).run();
        return json({ok:true,updatedAt});
      }
      return json({error:'Method Not Allowed'},405);
    }
    return env.ASSETS.fetch(request);
  }
};

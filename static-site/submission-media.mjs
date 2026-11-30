// Shared attachment controller. All requests use the existing authenticated client.
import { stormwaterAdminClient } from './inspection-backend.mjs';
export const TYPES = Object.freeze({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/heic':'heic','image/heif':'heif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'});
const LIMITS = {image:20000000,video:50000000};
const settings = {inspection:{root:'inspection-media',preview:'media-previews',status:'media-status',clear:'clear-media',view:'inspection_attachments'},feedback:{root:'feedback-media',preview:'feedback-media-previews',status:'feedback-media-status',clear:'feedback-clear-media',view:'feedback_attachments'}};
const controllers = new Map();
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const uuid=()=>crypto.randomUUID();
export function validatedType(file,kind){
  let type=file.type.toLowerCase();
  if(!type){const ext=file.name.split('.').at(-1).toLowerCase();type=Object.keys(TYPES).find(k=>TYPES[k]===ext||(k==='image/jpeg'&&ext==='jpeg'))||'';}
  return Object.hasOwn(TYPES,type)&&type.startsWith(kind+'/')&&file.size>0&&file.size<=LIMITS[kind]?type:null;
}
export function safeFileName(name,type,id){const stem=name.replace(/\.[^.]*$/,'').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,100)||'attachment';return `${id}-${stem}.${TYPES[type]}`;}
export function getMedia(kind){
  if(controllers.has(kind))return controllers.get(kind);
  const cfg=settings[kind],root=document.getElementById(cfg.root);if(!root)throw Error('Attachment controls are missing. Reinstall the media update.');
  const photos=document.getElementById(`${kind}-photos`),videos=document.getElementById(`${kind}-videos`),preview=document.getElementById(cfg.preview),status=document.getElementById(cfg.status),clearButton=document.getElementById(cfg.clear);
  let items=[],busy=false,savedId=null,ownerId=null;
  function render(message){
    preview.replaceChildren();photos.disabled=videos.disabled=clearButton.disabled=busy;
    clearButton.textContent=savedId?'Remove remaining unsent files':'Remove all attachments';
    const uploaded=items.filter(x=>x.done).length;
    status.textContent=message??(items.length?`${items.length} attachment(s) · ${uploaded} uploaded${savedId?' · report already saved':''}.`:'No attachments selected.');
    for(const item of items){const card=el('div',null,'media-card'),media=el(item.type.startsWith('image/')?'img':'video');media.src=item.url;
      if(media.tagName==='IMG'){media.alt=item.file.name;media.loading='lazy';}else{media.controls=true;media.preload='metadata';media.playsInline=true;}
      const label=el('p',`${item.file.name} · ${(item.file.size/1000000).toFixed(1)} MB · ${item.done?'Uploaded':item.error?'Upload failed — retry':'Ready'}`);
      card.append(media,label);if(!item.done){const b=el('button','Remove','btn btn-muted');b.type='button';b.disabled=busy;b.onclick=()=>{if(busy)return;URL.revokeObjectURL(item.url);items=items.filter(x=>x!==item);render();};card.append(b);}preview.append(card);
    }
  }
  function add(input,type){console.log("[Media] Files selected:", kind, input.files.length);if(busy)return;let rejected=0;for(const file of input.files){const mime=validatedType(file,type);if(!mime||items.length>=12){rejected++;continue;}items.push({file,type:mime,url:URL.createObjectURL(file),name:safeFileName(file.name,mime,uuid()),done:false,error:false});}input.value='';render();if(rejected)status.textContent+=` ${rejected} file(s) rejected. Maximum 12 files, 20 MB/photo, 50 MB/video; use supported image/video formats.`;}
  function reset(){console.trace("[Media] Reset requested:", kind, items.length);if(busy)return;items.forEach(x=>URL.revokeObjectURL(x.url));items=[];savedId=null;ownerId=null;photos.value=videos.value='';render();}
  photos.addEventListener('change',()=>add(photos,'image'));videos.addEventListener('change',()=>add(videos,'video'));
  clearButton.addEventListener('click',()=>{if(busy)return;if(savedId){if(!confirm('Remove remaining unsent attachments? Uploaded files and the saved report will remain. Press Save/Submit to finish.'))return;items.filter(x=>!x.done).forEach(x=>URL.revokeObjectURL(x.url));items=items.filter(x=>x.done);render();}else reset();});
  // Do not clear a saved, incomplete submission merely because a form reset event fired.
  root.closest('form').addEventListener('reset',()=>{if(!busy&&!savedId)reset();});
  const controller={get pending(){return Boolean(savedId);},get hasFiles(){return items.length>0;},get busy(){return busy;},setBusy(v){busy=v;render();},reset,
    async upload(recordId){
console.log("[Media] Upload started:", kind, recordId, items.length);

      if(savedId&&savedId!==recordId)throw Error('Attachment retry does not match the saved report.');
      savedId=recordId;if(!items.some(x=>!x.done))return {ok:true,count:items.filter(x=>x.done).length};
      const db=stormwaterAdminClient();if(!db)throw Error('Storage is unavailable.');
      const {data,error}=await db.auth.getUser();const user=data?.user;if(error||!user)throw Error('Sign in again before retrying attachments.');
      if(ownerId&&ownerId!==user.id)throw Error('The signed-in account changed. Return to the original account.');
      let remaining=items.filter(x=>!x.done);let completed=0;
      for(const item of remaining){const path=`${user.id}/${savedId}/${item.name}`;item.error=false;render(`Uploading attachment ${completed+1} of ${remaining.length}…`);
        try{const {error:uploadError}=await db.storage.from(cfg.root).upload(path,item.file,{contentType:item.type,upsert:false,cacheControl:'60'});
          if(uploadError){ // A lost response may mean the upload succeeded. Check our immutable path before retrying.
            const {data:existing,error:readError}=await db.from(cfg.view).select('storage_path,size_bytes').eq('storage_path',path).maybeSingle();
            if(readError||!existing||Number(existing.size_bytes)!==item.file.size)throw uploadError;
          }
          item.done=true;ownerId=user.id;
        }catch(error){console.error("[Media] Upload failed:", error);item.error=true;}completed++;
      }
      const count=items.filter(x=>x.done).length;const ok=items.every(x=>x.done);render(ok?`${count} attachment(s) uploaded.`:`${count} uploaded · ${items.length-count} failed. Retry to upload remaining files.`);return {ok,count};
    }
  };
  controllers.set(kind,controller);render();return controller;
}
// Prevent accidentally discarding in-memory pending files while saving/retrying.
if(typeof window!=='undefined'){
  window.addEventListener('beforeunload',event=>{if([...controllers.values()].some(c=>c.busy||c.hasFiles)){event.preventDefault();event.returnValue='';}});
  for(const kind of Object.keys(settings))if(document.getElementById(settings[kind].root))getMedia(kind);
}
export async function verifiedAccountId(){
  const db=stormwaterAdminClient();if(!db)throw Error('Supabase is not configured.');
  const {data,error}=await db.auth.getUser();if(error||!data?.user?.id)throw Error('Sign in with your UMBC account.');return data.user.id;
}
export async function saveFeedbackOnce(id,category,message){
  const db=stormwaterAdminClient();if(!db)throw Error('Supabase is not configured.');
  const {data,error}=await db.rpc('submit_feedback_once',{p_id:id,p_category:category,p_message:message});
  if(error||data!==id)throw Error('Feedback save was not confirmed.');return id;
}

(()=>{'use strict';
const form=document.getElementById('stormwater-feedback-form');if(!form)return;
const category=form.elements.namedItem('category'),message=form.elements.namedItem('message'),author=document.getElementById('feedback-author'),account=document.getElementById('account-email'),count=document.getElementById('feedback-count'),status=document.getElementById('feedback-status'),submitButton=form.querySelector('[type="submit"]');
let busy=false,pending=null;
const syncAuthor=()=>{const v=account?.textContent.trim()||'';author.value=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)?v:'Current signed-in user';};
const updateCount=()=>{count.textContent=`${message.value.length} / 4000 characters`;};
const setStatus=(text,tone='')=>{status.textContent=text;status.dataset.tone=tone;};
const syncLock=()=>{category.disabled=message.disabled=busy||!!pending;form.querySelectorAll('[type="reset"]').forEach(b=>b.disabled=busy||!!pending);if(submitButton){submitButton.disabled=busy;submitButton.textContent=pending?'Retry / finish feedback':'Submit feedback';}};
syncAuthor();updateCount();if(account)new MutationObserver(syncAuthor).observe(account,{childList:true,characterData:true,subtree:true});
message.addEventListener('input',()=>{message.setCustomValidity('');updateCount();});
form.addEventListener('reset',e=>{if(busy||pending){e.preventDefault();return;}queueMicrotask(()=>{message.setCustomValidity('');syncAuthor();updateCount();setStatus('Ready to submit feedback.');});});
form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;
  if(!pending){if(!message.value.trim()){message.setCustomValidity('Enter a feedback message.');message.reportValidity();return;}if(!form.reportValidity())return;if(!['Suggestion','Bug report','Usability issue','Feature request','Other'].includes(category.value.trim())){setStatus('Please select a feedback category.','error');return;}if([...message.value.trim()].length>4000){setStatus('Feedback must contain between 1 and 4000 characters.','error');return;}}
  busy=true;let media;syncLock();setStatus('Submitting feedback…');
  try{const {getMedia,saveFeedbackOnce,verifiedAccountId}=await import('./submission-media.mjs');media=getMedia('feedback');media.setBusy(true);
    const owner=await verifiedAccountId();
    if(pending&&pending.owner!==owner){setStatus('Return to the original signed-in account to finish this feedback.','error');return;}
    if(!pending)pending={id:crypto.randomUUID(),owner,category:category.value.trim(),message:message.value.trim(),confirmed:false};
    if(!pending.confirmed){await saveFeedbackOnce(pending.id,pending.category,pending.message);pending.confirmed=true;}
    setStatus('Feedback saved. Uploading selected attachments…');
    const uploaded=await media.upload(pending.id);
    if(!uploaded.ok){setStatus('Feedback saved, but some attachments failed. Retry / finish feedback to upload the remaining files; the report will not be duplicated.','error');return;}
    pending=null;media.setBusy(false);media.reset();message.value='';updateCount();setStatus(`Feedback submitted successfully!${uploaded.count?` ${uploaded.count} attachment(s) uploaded.`:''}`,'ok');
  }catch{setStatus(pending?.confirmed?'Feedback saved. Attachments not fully uploaded. Retry / finish feedback to continue.':pending?'Feedback save was not confirmed. Retry / finish feedback to safely send the same report.':'Could not start feedback submission. Check your connection and sign-in, then try again.','error');}
  finally{media?.setBusy(false);busy=false;syncLock();}
});
})();

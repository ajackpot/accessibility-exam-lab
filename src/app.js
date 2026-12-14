import {INSPECTION_FIELDS,inspectionDisplayInstructions,inspectionDisplayPrompt,isIssueAnswer,toIssueAnswer,inspectionAnswerText,inspectionReferenceGroups,inspectionReferenceRemainder,setInspectionDraft,commitInspectionDraft,cancelInspectionDraft,deleteInspectionIssue,restoreInspectionIssue,moveInspectionIssue,manualPartAnswered,isUnscoredPractical,isUnscoredPracticalSession,hasHistoricalPractical,practicalProgress,practicalStatistics,createPracticalContinuation,APP_VERSION,materialType,questionMaterialLabel,sequenceEvidenceLabel,sequenceMaterialText,textMaterialText,sourceLines,setPracticalView,materialsFor,questionPresentation,questionInstructionText,hasUnclassifiedMaterials,optionExplanationParagraphs,itemJudgement,canShowExplanation,SUBJECTS,copy,validateBank,isPublishedQuestion,isNewSessionQuestion,eligibleQuestions,prepareSession,startSession,setAnswer,confirmAnswer,revealExplanation,finalize,extendTime,convertToUntimed,timeState,grade,selectedChoiceTexts,isAnswered,sessionResult,statistics,createPrompt,adjustedResult,FREEZE_AT} from './domain.js?v=0.2.13&pool=priority-001&scope=e09-001&materials=m01-001&levels=m02-placement-001&issues=p02-001&concepts=ce03-20261110&placement=mp01-20261111&comparison=wk18-20261118c&research=iat26-20261214';
import {openStore,updateBank,acquireEditor} from './storage.js?v=0.2.12&materials=m01-001&levels=m02-placement-001&issues=p02-001&concepts=ce03-20261110&placement=mp01-20261111&comparison=wk18-20261118c&research=iat26-20261214';
import {practiceConfig,quickConfig,defaultSetupMinutes,availableCount,practiceSelection,sessionContentSummary,mockAvailability,reviewEntries,reviewPlan,historyClassification,typeLabel,submitSelectedAnswers,sessionNavigation} from './workflows.js?v=0.2.13&pool=priority-001&scope=e09-001&materials=m01-001&levels=m02-placement-001&issues=p02-001&concepts=ce03-20261110&placement=mp01-20261111&comparison=wk18-20261118c&research=iat26-20261214';
import {hasRetiredPractical,serviceBank} from './service-visibility.js?v=0.2.12';
import {exportBackup,partitionBackups,parseBackup,MAX_BACKUP_BYTES} from './backup.js?v=0.2.12&materials=m01-001&levels=m02-placement-001&issues=p02-001&concepts=ce03-20261110&placement=mp01-20261111&comparison=wk18-20261118c&research=iat26-20261214';
import {MAJOR_SITE_GROUPS} from './major-sites.js?v=2026.10.27';
import {WRITTEN_LEVEL_OPTIONS,writtenLevelDescription,writtenLevelLabel,isWrittenLevel} from './written-levels.js?v=m02-placement-001&concepts=ce03-20261110&placement=mp01-20261111&comparison=wk18-20261118c&research=iat26-20261214';
const $=id=>document.getElementById(id);
const state={bankLoading:true,noticeGeneration:0,starting:false,section:'home',route:null,restoring:false,openGeneration:0,store:null,bank:null,bundle:null,sessions:[],session:null,editor:null,view:'home',queue:Promise.resolve(),storageFailed:false,unsaved:null,anchor:null,warningKeys:new Set(),settings:{timerWarnings:true,writtenDifficultyLevel:'all'}};
const subjectName=id=>SUBJECTS.find(s=>s.id===id)?.name||'웹접근성 실기중급';
const statusName={active:'진행 중',prepared:'시작 전',submitted:'최종 제출',expired:'시간 만료',abandoned:'중단',converted:'무제한 전환'};
const outcomeName={unconfirmed:'미확정',ungraded:'미채점 응답',correct:'정답 / 만점',wrong:'오답 / 0점',partial:'부분점수',unanswered:'미응답'};
const fmt=n=>n===null||n===undefined?'계산할 응답 없음':`${(n*100).toFixed(1)}%`;
const date=n=>new Date(n).toLocaleString('ko-KR');
function node(tag,attrs={},...children){const el=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(k==='class')el.className=v;else if(k==='on')for(const[event,fn]of Object.entries(v))el.addEventListener(event,fn);else if(k==='text')el.textContent=v;else if(k==='value')el.value=v;else if(k==='checked'||k==='disabled'||k==='readOnly'||k==='hidden')el[k]=v;else if(v!==undefined&&v!==null)el.setAttribute(k,String(v));}for(const child of children.flat(Infinity))if(child!==null&&child!==undefined)el.append(child instanceof Node?child:document.createTextNode(String(child)));if(tag==='textarea'&&el.readOnly)el.addEventListener('keydown',navigateReadOnlyText);return el;}
function navigateReadOnlyText(event){
  const area=event.currentTarget,doc=area.ownerDocument;
  if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey||!area.readOnly||area.disabled||doc.activeElement!==area)return;
  const movement={ArrowLeft:['left','character'],ArrowRight:['right','character'],ArrowUp:['backward','line'],ArrowDown:['forward','line'],Home:['backward','lineboundary'],End:['forward','lineboundary']}[event.key];
  if(!movement)return;
  const selection=doc.getSelection(),parent=area.parentNode,index=Array.prototype.indexOf.call(parent.childNodes,area);
  // Chromium exposes a textarea's shadow selection at this parent boundary.
  // Leave engines with a separate text-control selection to their native keys.
  const inControl=()=>selection.anchorNode===parent&&selection.focusNode===parent&&selection.anchorOffset===index&&selection.focusOffset===index;
  if(typeof selection?.modify!=='function'||!inControl())return;
  const before=[area.selectionStart,area.selectionEnd,area.selectionDirection];
  // Retain native readonly semantics. The browser handles visual lines,
  // grapheme clusters and bidirectional text; no editing is enabled.
  selection.modify(event.shiftKey?'extend':'move',...movement);
  event.preventDefault();
  const anchor=before[2]==='backward'?before[1]:before[0],focus=before[2]==='backward'?before[0]:before[1];
  const nextFocus=area.selectionDirection==='backward'?area.selectionStart:area.selectionEnd;
  if(!inControl()||movement[0]==='forward'&&nextFocus<focus||movement[0]==='backward'&&nextFocus>focus){
    const target=movement[1]==='character'?focus:movement[0]==='forward'?area.value.length:0;
    area.setSelectionRange(0,area.value.length);
    area.setSelectionRange(event.shiftKey?Math.min(anchor,target):target,event.shiftKey?Math.max(anchor,target):target,event.shiftKey&&target<anchor?'backward':'forward');
  }else if(area.selectionStart===before[0]&&area.selectionEnd===before[1]){
    // At an edge the shadow selection can escape while its public offsets
    // stay unchanged. Re-establish the original selection inside the field.
    const reset=before[0]===0&&before[1]===0?area.value.length:0;
    area.setSelectionRange(reset,reset);
    area.setSelectionRange(...before);
  }
  revealReadOnlyCaret(area);
}
function revealReadOnlyCaret(area){
  if(area.scrollWidth<=area.clientWidth)return;
  const doc=area.ownerDocument,style=doc.defaultView.getComputedStyle(area);
  const caret=area.selectionDirection==='backward'?area.selectionStart:area.selectionEnd;
  const start=caret===0?0:area.value.lastIndexOf('\n',caret-1)+1,end=area.value.indexOf('\n',caret);
  // Measure just the active source line with browser text layout, including
  // tabs, proportional glyphs and bidi runs. No code is parsed or executed.
  const mirror=doc.createElement('span');mirror.setAttribute('aria-hidden','true');
  Object.assign(mirror.style,{position:'fixed',visibility:'hidden',whiteSpace:'pre',left:'0',top:'0',padding:'0',margin:'0',border:'0',width:'max-content'});
  for(const property of ['font','fontKerning','fontFeatureSettings','fontVariationSettings','letterSpacing','wordSpacing','tabSize','direction','unicodeBidi','textTransform'])mirror.style[property]=style[property];
  const text=doc.createTextNode(area.value.slice(start,end<0?area.value.length:end));mirror.append(text);doc.body.append(mirror);
  try{
    const range=doc.createRange();range.setStart(text,caret-start);range.collapse(true);
    const left=parseFloat(style.paddingLeft)||0,right=parseFloat(style.paddingRight)||0;
    const x=range.getBoundingClientRect().left-mirror.getBoundingClientRect().left+left;
    if(x<area.scrollLeft+left)area.scrollLeft=Math.max(0,x-left);
    else if(x>area.scrollLeft+area.clientWidth-right-1)area.scrollLeft=x-area.clientWidth+right+1;
  }finally{mirror.remove();}
}
function button(text,fn,opts={}){return node('button',{type:'button',...opts,on:{click:async event=>{if(state.inspectionRecovery&&!opts['data-inspection-recovery']){announce('저장하지 못한 이슈 입력을 먼저 복사하거나 내려받고, 복구 안내에서 돌아가세요.');return;}state.routeRequest=(state.routeRequest||0)+1;state.restoring=false;try{await fn(event);}catch(error){if(state.reportedError!==error)showError(error);}}}},text);}
function actions(...children){return node('div',{class:'actions'},...children);}
// The persistent polite region reports actions, never routine successful writes.
function announce(message,{isCurrent=null}={}){state.contextualNotice=!!isCurrent;const generation=++state.noticeGeneration;$('status').textContent='';requestAnimationFrame(()=>{if(generation===state.noticeGeneration&&(!isCurrent||isCurrent()))$('status').textContent=message;});}
function showError(error){state.reportedError=error;state.noticeGeneration++;$('status').textContent='';$('alert').replaceChildren(node('p',{},error.message||String(error)));if(error.code==='CONFLICT'&&state.session)$('alert').append(button('최신 저장 기록 다시 열기',()=>openSession(state.session.sessionId)));if(state.storageFailed){$('alert').append(node('p',{},'입력 변경을 잠시 막았습니다. 화면의 최신 입력을 긴급 백업한 뒤 저장을 다시 시도하세요.'),actions(button('미저장 입력 포함 긴급 백업',()=>emergencyBackup()),button('저장 다시 시도',retrySave)));$('alert').querySelector('button').textContent='미저장 입력 포함 긴급 백업';}}
function clearError(){state.reportedError=null;if($('alert').childNodes.length)$('alert').replaceChildren();}
function focusTitle(){const title=$('view-title');queueMicrotask(()=>{if(title?.isConnected&&$('view-title')===title)title.focus();});}
function screen(title,...children){state.openGeneration++;if(state.contextualNotice){state.contextualNotice=false;state.noticeGeneration++;$('status').textContent='';}for(const item of $('navigation').querySelectorAll('button')){if(item.dataset.section===state.section)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');}state.view=title;const pageTitle=`${title} · 웹접근성 2급 연습실`;if(document.title!==pageTitle)document.title=pageTitle;$('main').replaceChildren(node('h2',{id:'view-title',tabindex:'-1'},title),...children.filter(child=>child!==null&&child!==undefined));focusTitle();}
function labelInput(label,input,help){const wrap=node('div',{},node('label',{for:input.id},label),input);if(help){wrap.append(node('p',{class:'muted',id:`${input.id}-help`},help));input.setAttribute('aria-describedby',[input.getAttribute('aria-describedby'),`${input.id}-help`].filter(Boolean).join(' '));}return wrap;}
function select(id,values,value){const el=node('select',{id});for(const [v,t]of values)el.append(node('option',{value:v},t));el.value=value;return el;}
// Keep download Blob URLs alive for this document; browsers release them on unload.
// A timer cannot prove the browser has consumed the URL or completed the download.
function download(filename,text,type='text/plain;charset=utf-8'){const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=node('a',{href:url,download:filename});document.body.append(a);a.click();a.remove();announce('파일 다운로드를 요청했습니다. 브라우저의 다운로드 목록을 확인하세요.');}
async function copyText(text,textarea=null,back=undefined){try{if(!navigator.clipboard?.writeText)throw new Error('clipboard unavailable');await navigator.clipboard.writeText(text);announce('클립보드에 복사했습니다.');}catch{announce('자동 복사가 되지 않았습니다. 텍스트를 선택한 뒤 Ctrl+C로 복사하거나 파일로 내려받으세요.');if(textarea){textarea.focus();textarea.select();}else showTextExport('수동 복사',text,back);}}
function showTextExport(title,text,back=()=>state.session?.status==='active'?renderSession():renderManage()){const area=node('textarea',{id:'export-text',readOnly:true,rows:14},text);screen(title,node('p',{},'선택 가능한 전체 원문입니다. 줄바꿈과 특수문자를 보존하며 코드를 실행하지 않습니다.'),labelInput('전체 텍스트',area),actions(button('전체 선택',()=>{area.focus();area.select();}),button('복사',()=>copyText(text,area)),button('UTF-8 텍스트 내려받기',()=>download('접근성-연습-자료.txt',text)),button('돌아가기',back,{class:'secondary'})));}
async function refreshSessions(){state.sessions=await state.store.sessions();return state.sessions;}
function nowState(s=state.session){return timeState(s,Date.now(),state.anchor?{...state.anchor,monoNow:performance.now()}:null);}
function edit(mutator,{render=false}={}){
  if(state.leaving||state.opening||state.transitioning||state.converting)return Promise.reject(new Error('화면을 이동하고 있습니다. 저장을 마칠 때까지 잠시 기다려 주세요.'));
  const task=async()=>{if(state.storageFailed)throw new Error('먼저 미저장 입력을 백업하거나 저장을 다시 시도하세요.');if(!state.session||state.session.status!=='active')throw new Error('진행 중 세션이 없습니다.');if(hasRetiredPractical(state.session)||hasHistoricalPractical(state.session))throw new Error('이전 실기 기록은 원문 보관 전용입니다.');if(state.editor&&!state.editor.acquired)throw new Error('다른 탭에서 이 세션을 편집 중입니다. 다른 탭을 닫고 다시 열어 주세요.');clearError();const previous=state.session;let candidate;
    try{state.session=await state.store.update(previous.sessionId,previous.revision,s=>{const t=nowState(s);if(!t.trusted)s.clockTrusted=false;candidate=mutator(s,t.now);return candidate;});state.unsaved=null;if(state.session.status==='expired')announce('제한 시간이 끝나 저장된 답안으로 종료했습니다.');if(state.session.status!=='active'){await refreshSessions();releaseEditor();renderResult(state.session);}else if(render)renderSession();}
    catch(error){if(error.name==='DomainError'){showError(error);}else if(error.code==='CONFLICT'){state.editor?.release();state.editor={acquired:false,release:()=>{}};showError(error);}else{state.storageFailed=true;state.unsaved=collectVisibleDraft(candidate||previous,previous);freezeAnswerInputs();showError(error);}throw error;}
  };const promise=state.queue.then(task);state.queue=promise.catch(()=>{});return promise;
}
function collectVisibleDraft(draft,previous){const originalAnswers=copy(draft.answers);const s=copy(draft),item=previous.items[previous.currentIndex];if(!item||!document.getElementById('view-title')?.textContent.startsWith('문항 '))return s;if(previous.attempts.some(a=>a.instanceId===item.instanceId))return s;if(item.type==='written'){const selected=document.querySelector('input[name="written-answer"]:checked');if(selected)s.answers[item.instanceId]=selected.value;}else{const answer={...(s.answers[item.instanceId]||{})};for(const p of item.parts){if(p.kind==='text'||p.kind==='code'){const input=$(`part-${p.partId}`);if(input)answer[p.partId]=input.value;}else if(p.kind==='inspection'){const current=toIssueAnswer(answer[p.partId]);const draft={...(current.draft||{})};let found=false;for(const {key}of INSPECTION_FIELDS){const input=$(`part-${p.partId}-${key}`);if(input){draft[key]=input.value;found=true;}}if(found)answer[p.partId]=setInspectionDraft(current,draft);}else{const selected=[...document.querySelectorAll('input')].filter(el=>el.name===p.partId&&el.checked).map(el=>el.value);if(p.kind==='multi')answer[p.partId]=selected;else if(selected.length)answer[p.partId]=selected[0];}}if($('free-response'))answer.freeResponse=$('free-response').value;s.answers[item.instanceId]=answer;}if(s.status!=='active'||s.attempts.some(a=>a.instanceId===item.instanceId)){s.recoveryDraft={answers:copy(s.answers),observedAt:Date.now(),reason:'저장 실패 중 화면에 남은 입력',excludedFromGrade:true};s.answers=originalAnswers;}return s;}
function freezeAnswerInputs(){for(const el of $('main').querySelectorAll('input,textarea:not([readonly]),select'))el.disabled=true;}
async function retrySave(){
  if(!state.unsaved||state.retrying)return;state.retrying=true;
  const previous=state.session,generation=state.openGeneration;
  try{
    let expired=false;state.session=await state.store.update(previous.sessionId,previous.revision,current=>{const t=nowState(current);expired=current.config.mode==='timed'&&t.expired;if(!expired)return state.unsaved;const result=finalize(current,'expired',t.now);result.recoveryDraft={answers:copy(state.unsaved.recoveryDraft?.answers||state.unsaved.answers),observedAt:Date.now(),reason:'마감 전 저장에 성공하지 못한 입력. 채점에서 제외하고 복구 자료로만 보존.',excludedFromGrade:true};return result;});
    state.storageFailed=false;state.unsaved=null;
    const s=state.session,item=s.items[s.currentIndex],control=$('grade-answer');
    const isCurrent=()=>generation===state.openGeneration&&!state.leaving&&state.session?.sessionId===s.sessionId&&state.session.status==='active'&&state.session.items[state.session.currentIndex]?.instanceId===item?.instanceId&&control?.isConnected;
    const newGrade=item&&!previous.attempts.some(a=>a.instanceId===item.instanceId)&&s.attempts.some(a=>a.instanceId===item.instanceId);
    const restoreFocus=$('alert').contains(document.activeElement);clearError();
    if(newGrade&&isCurrent()){
      for(const el of $('main').querySelectorAll('input,textarea:not([readonly]),select'))el.disabled=false;
      updateGradedQuestion(item,control);if(restoreFocus)control.focus();
      announce(`미저장 입력을 저장했습니다. ${gradeOutcomeMessage(s,item)}`,{isCurrent});
    }else{
      announce(expired?(isUnscoredPracticalSession(s)?'제한 시간이 지나 마지막 저장 답안만으로 종료했습니다. 미저장 입력은 별도의 복구 초안으로 보존했습니다.':'제한 시간이 지나 마지막 저장 답안만으로 종료했습니다. 미저장 입력은 점수와 별도의 복구 초안으로 보존했습니다.'):'미저장 입력을 저장했습니다.');
      if(generation===state.openGeneration)renderSession();
    }
  }catch(error){showError(error);}finally{state.retrying=false;}
}
async function emergencyBackup(){const sessions=await state.store.sessions();if(state.unsaved){const i=sessions.findIndex(s=>s.sessionId===state.unsaved.sessionId);if(i<0)sessions.push(state.unsaved);else sessions[i]=state.unsaved;}showBackupDownloads(sessions,'긴급 백업 내보내기');}
function releaseEditor(){state.editor?.release();state.editor=null;state.anchor=null;}
async function leave(fn){
  if(state.inspectionRecovery){announce('저장하지 못한 이슈 입력의 복구 안내를 먼저 확인하세요.');return false;}
  if(state.leaving)return false;state.leaving=true;
  try{
    await state.queue;
    if(state.storageFailed){showError(new Error('저장이 실패한 입력이 있습니다. 긴급 백업하거나 저장을 다시 시도한 후 이동하세요.'));return false;}
    if(state.starting){announce('연습을 저장하는 중입니다. 잠시 기다려 주세요.');return false;}
    if(state.session?.status==='active'&&state.session.config.mode==='timed'&&!window.confirm('이 화면을 나가도 제한 시간은 계속 흐릅니다. 답안은 저장되며 홈에서 이어 풀 수 있습니다. 나갈까요?'))return false;
    state.openGeneration++;releaseEditor();state.session=null;state.noticeGeneration++;$('status').textContent='';clearError();await fn();return true;
  }finally{state.leaving=false;}
}
async function saveAndLeave(){const timed=state.session?.config.mode==='timed';if(await leave(renderHome))announce(timed?'진행 상태를 저장했습니다. 홈에서 이어 풀 수 있으며 제한 시간은 계속 흐릅니다.':'진행 상태를 저장했습니다. 홈에서 이어 풀 수 있습니다.');}
function rememberRoute(name,args={}){
  const route={name,args};state.route=route;
  if(!state.restoring){const previous=history.state?.examRoute;if(JSON.stringify(previous)!==JSON.stringify(route))history.pushState({examRoute:route},'',`#${name}`);}
}
async function restoreRoute(route){
  if(state.inspectionRecovery){history.replaceState({examRoute:state.route},'', location.href);announce('저장하지 못한 이슈 입력의 복구 안내를 먼저 확인하세요.');return;}

  const r=route||{name:'home',args:{}};const detailReturn=['reference','prompt-full'].includes(state.route?.args?.view)&&!['reference','prompt-full'].includes(r.args?.view)?state.practicalDetailReturn:null;const request=(state.routeRequest||0)+1;state.routeRequest=request;state.restoring=true;
  try{const sameSession=r.name==='session'&&state.session?.sessionId===r.args.id;const visit=async()=>{
    if(r.name==='setup')renderSetup(r.args.type,r.args.config||{},r.args.minutesEdited,r.args.minutesValue);
    else if(r.name==='review')await renderWrong(r.args.sessionId||null);
    else if(r.name==='history')await renderHistory();
    else if(r.name==='bank')renderBank();
    else if(r.name==='manage')await renderManage();
    else if(r.name==='major-sites')renderMajorSites();
    else if(r.name==='session'&&r.args.id){const opened=await openSession(r.args.id);if(request===state.routeRequest&&opened&&state.session?.sessionId===r.args.id&&(state.session.status!=='active'||state.editor?.acquired)){if(r.args.view==='finish'&&state.session.status==='active')await renderFinish();else if(r.args.view==='list'&&state.session.status==='active')await renderQuestionList();else if(r.args.view==='extend'&&state.session.status==='active')renderExtend();else if(r.args.view==='convert'&&state.session.status==='active')renderConvert();else if(['review','prompt','reference','prompt-full'].includes(r.args.view)){const item=state.session.items.find(i=>i.instanceId===r.args.item);if(item){if(r.args.view==='review')await renderReview(state.session,item);else if(r.args.view==='prompt')await renderPrompt(item,r.args);else await renderPracticalDetail(item,r.args.view,r.args);}}}}
    else await renderHome();
  };const moved=sameSession?(await visit(),true):await leave(visit);if(!moved)history.pushState({examRoute:state.route},'',`#${state.route?.name||'home'}`);else if(detailReturn&&request===state.routeRequest&&r.name==='session'&&r.args.id===detailReturn.sessionId){queueMicrotask(()=>{const target=document.getElementById(detailReturn.openerId)||document.getElementById('view-title');target?.focus({preventScroll:true});window.scrollTo(0,detailReturn.scrollY||0);});}
  }finally{if(request===state.routeRequest)state.restoring=false;}
}
window.addEventListener('popstate',event=>{restoreRoute(event.state?.examRoute).catch(showError);});
// A skip link changes focus within this screen, not the SPA route or history.
function skipToMain(event){
  if(event.defaultPrevented||event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  event.preventDefault();$('main').focus();
}
document.querySelector('a.skip[href="#main"]')?.addEventListener('click',skipToMain);
function installNavigation(){const nav=$('navigation');nav.replaceChildren(...[['home','홈',renderHome],['review','오답 복습',renderWrong],['history','학습 기록',renderHistory],['bank','문제 은행',renderBank],['manage','백업 · 설정',renderManage],['major-sites','주요 사이트',renderMajorSites]].map(([section,title,render])=>button(title,()=>leave(()=>render()),{'data-section':section})));}
function renderMajorSites(){
  state.section='major-sites';rememberRoute('major-sites');
  screen('주요 사이트',
    node('p',{},'문제 출제와 해설에 사용한 주요 출처입니다. 문항마다 적용하는 판본과 조항이 다를 수 있으므로 개별 해설의 출처도 함께 확인하세요.'),
    ...MAJOR_SITE_GROUPS.map(group=>node('section',{'aria-labelledby':`major-sites-${group.id}`},
      node('h3',{id:`major-sites-${group.id}`},group.title),
      node('ul',{},group.sites.map(site=>node('li',{},
        node('a',{href:site.url},site.name),node('p',{},site.description)))))),
    actions(homeLink()));
}
function updateContentNotice(){const target=$('content-context');if(!target||!state.bank)return;const published=state.bank.questions.filter(q=>isNewSessionQuestion(state.bank,q)),tests=published.filter(q=>q.testOnly).length,learning=published.length-tests;target.replaceChildren(node('strong',{},learning?`새 연습 일반 학습 ${learning}문항 · 체험용 테스트 ${tests}문항`:`체험용 테스트 문항 ${tests}개`),document.createTextNode(learning?' · 비공식 학습 자료입니다. 체험용 결과는 일반 학습 통계와 분리합니다.':' · 비공식 미리보기입니다. 일반 학습 통계와 분리되며 실제 시험 대비 분량은 아직 준비 중입니다.'));}
function homeLink(){return button('홈으로',()=>leave(renderHome),{class:'secondary'});}
function helpDetails(title,...content){return node('details',{},node('summary',{},title),...content);}
function sessionLabel(s,navigation=sessionNavigation(s)){if(isUnscoredPracticalSession(s)){const progress=practicalProgress(s);return `실기 · ${sessionContentSummary(s).label} · ${progress.tasks}과제 중 답안 있음 ${progress.answeredTasks}개 · ${s.config.mode==='timed'?(s.status==='prepared'?`시간제 ${s.config.minutes}분 · 아직 시작하지 않음`:`시간제, ${date(s.expiresAt)}까지`):'시간 제한 없음'} · ${navigation.status==='prepared'?'시작 대기':navigation.status==='expired'?'시간 만료':`${s.currentIndex+1}번 과제부터`}`;}const confirmed=s.attempts.length;return `${typeLabel(s.config.type)} · ${sessionContentSummary(s).label} · ${s.items.length}문항 중 ${confirmed}문항 확정 · ${s.config.mode==='timed'?(s.status==='prepared'?`시간제 ${s.config.minutes}분 · 아직 시작하지 않음`:`시간제, ${date(s.expiresAt)}까지`):'시간 제한 없음'} · ${navigation.status==='prepared'?'시작 대기':navigation.status==='expired'?'시간 만료':`${s.currentIndex+1}번 문항부터`}`;}
function sessionLinkText(s,home=false){const navigation=sessionNavigation(s);if(hasHistoricalPractical(s))return `이전 실기 원본 보기${['prepared','active'].includes(s.status)?' · 무채점 연습으로 이어하기':''} · ${s.items.length}과제 · ${statusName[s.status]} · ${date(s.createdAt)}`;if(navigation.retired)return `보관 기록 정보 · 이전 실기 포함 ${s.items.length}문항 · 저장 상태 ${statusName[s.status]} · ${date(s.createdAt)}`;return home?`${navigation.action}: ${sessionLabel(s,navigation)}`:`${navigation.action} · ${typeLabel(s.config.type)} ${s.items.length}문항 · ${statusName[navigation.status]} · ${sessionContentSummary(s).label} · ${s.config.mode==='timed'?'시간제':'시간 제한 없음'} · ${date(s.startedAt||s.createdAt)}`;}
function sessionLink(s,home=false){return button(sessionLinkText(s,home),()=>openSession(s.sessionId),{'data-session-link':s.sessionId,'data-home-link':String(home),class:home?'':'secondary'});}
function refreshSessionLinkLabels(){for(const link of document.querySelectorAll('[data-session-link]')){const session=state.sessions.find(s=>s.sessionId===link.getAttribute('data-session-link'));if(session){const text=sessionLinkText(session,link.getAttribute('data-home-link')==='true');if(link.textContent!==text)link.textContent=text;}}}
async function renderHome(){
  const generation=++state.openGeneration;state.section='home';rememberRoute('home');await refreshSessions();if(generation!==state.openGeneration)return;const bank=state.bank,active=state.sessions.filter(s=>!hasRetiredPractical(s)&&['active','prepared'].includes(s.status)).sort((a,b)=>b.createdAt-a.createdAt);
  const children=[node('p',{class:'lead'},'바로 풀거나, 과목과 시간을 골라 시작하세요. 답안은 이 브라우저에 자동 저장됩니다.')];
  if(active.length)children.push(node('section',{class:'resume-panel'},node('h3',{},'저장된 연습'),node('p',{},'시작한 시간제는 화면을 닫은 동안에도 제한 시간이 흐릅니다. 시작 대기 기록은 아직 시간이 흐르지 않습니다.'),node('ul',{class:'list-buttons'},active.map(s=>node('li',{},sessionLink(s,true))))));
  const cards=['written','practical'].map(type=>{const config=quickConfig(bank,type,state.sessions,type==='written'?{difficultyLevel:isWrittenLevel(state.settings?.writtenDifficultyLevel)?state.settings.writtenDifficultyLevel:'all'}:{}),selection=practiceSelection(bank,config,state.sessions),name=typeLabel(type);return node('section',{class:'card task-card'},node('h3',{},`${name} 연습`),node('p',{},type==='written'?'5과목을 섞어 한 문제씩 풀고 해설을 확인합니다.':'구현·점검 과제를 풀고 기준 답안을 비교합니다.'),node('p',{class:'task-summary'},`${config.count}문항 · ${selection.testOnly?'체험용 테스트':'일반 학습'} · 시간 제한 없음${type==='written'?` · ${config.optionCount}지선다 · ${writtenLevelLabel(config.difficultyLevel)}`:''}`),...(selection.testOnly?[node('p',{class:'muted'},'선택한 범위에 일반 학습 문항이 없어 체험용 테스트로 시작합니다.')]:[]),actions(button(config.count?`${name} ${config.count}문항 바로 시작`:`${name} 문항 준비 중`,()=>startPractice(config),{disabled:!config.count,'data-start':'home'}),button(`${name} 과목·시간 직접 선택`,()=>renderSetup(type),{class:'secondary',disabled:!bank})));});
  children.push(node('div',{class:'grid'},cards));const review=reviewEntries(state.sessions);
  children.push(node('section',{class:'card'},node('h3',{},'오답 복습'),node('p',{},review.length?`오답·부분점수 ${review.length}개를 다시 확인할 수 있습니다.`:'아직 복습할 오답이 없습니다. 연습을 마치면 이곳에 모입니다.'),button(review.length?'오답 목록 보고 복습':'오답 복습 안내',()=>renderWrong(),{class:'secondary'})));
  if(bank){const published=bank.questions.filter(q=>isNewSessionQuestion(bank,q)),tests=published.filter(q=>q.testOnly).length;children.push(node('p',{class:'muted'},`현재 새 연습 일반 학습 ${published.length-tests}문항 · 체험용 테스트 문항 ${tests}개. 테스트 결과는 일반 학습 통계에 포함되지 않습니다.`),helpDetails('100문항 모의시험과 자료 안내',node('p',{},'모의시험은 과목별 일반 학습 문항 20개가 준비되면 열립니다. 현재 자료만으로 전체 시험 범위를 대비할 수 없습니다.'),button('문제 은행 자세히 보기',renderBank,{class:'secondary'})));}
  else children.push(node('section',{class:'notice'},node('h3',{},state.bankLoading?'문항을 준비하고 있습니다':'문항을 불러오지 못했습니다'),node('p',{},state.bankLoading?'검증된 문제 은행을 확인하면 시작 버튼이 열립니다.':'이전 학습 기록과 백업은 계속 사용할 수 있습니다.'),button(state.bankLoading?'문항 확인 중…':'문항 다시 불러오기',async()=>{const generation=state.openGeneration;await checkUpdate(false);if(generation===state.openGeneration)await renderHome();},{disabled:state.bankLoading})));
  screen('무엇을 연습할까요?',...children);
}
async function startPractice(config,bank=null){
  if(state.starting)return;const generation=state.openGeneration;state.starting=true;clearError();
  const starts=[...document.querySelectorAll('[data-start], [data-cancel-start]')];starts.forEach(el=>el.disabled=true);
  try{await refreshSessions();const source=serviceBank(bank)||practiceSelection(state.bank,config,state.sessions).bank;const prepared=prepareSession(source,config,state.sessions);await state.store.insert(prepared);const active=await state.store.update(prepared.sessionId,0,s=>startSession(s,Date.now()));if(generation===state.openGeneration){await openSession(active.sessionId);}else announce('새 연습이 저장되었습니다. 홈에서 이어 풀 수 있습니다.');}
  catch(error){showError(new Error(`${error.message} 연습 시작을 완료하지 못했습니다. 저장된 시작 대기 기록은 홈에서 다시 열 수 있습니다.`));}
  finally{state.starting=false;starts.forEach(el=>el.disabled=false);}
}
async function renderWrong(sessionId=null){
  const generation=++state.openGeneration;state.section='review';await refreshSessions();if(generation!==state.openGeneration)return;const source=sessionId?state.sessions.find(s=>s.sessionId===sessionId):null;
  if(sessionId&&!source){screen('연습 기록을 찾을 수 없습니다',node('p',{},'이 기록이 삭제되었거나 다른 백업으로 교체되었습니다. 다른 세트의 오답으로 바꾸지 않습니다.'),homeLink());return;}if(source&&hasRetiredPractical(source))return renderRetiredSession(source);if(source&&hasHistoricalPractical(source))return renderHistoricalPractical(source);rememberRoute('review',source?{sessionId:source.sessionId}:{});const history=source?[source]:state.sessions,entries=reviewEntries(history);
  const children=[node('p',{},'오답 복습은 필기 기록을 대상으로 합니다. 이전 실기 답안과 당시 결과는 학습 기록에 보존됩니다.'),node('p',{},source?'이번 결과에서 채점된 오답·부분점수만 다시 풉니다. 다른 세트와 미응답·미확정 문항은 섞지 않습니다.':'학습 목표별 최근에 채점한 답이 오답 또는 부분점수인 문항입니다. 다시 맞히면 목록에서 빠집니다. 미응답·미확정은 포함하지 않으며 원래 학습 기록에서 확인할 수 있습니다.'),node('p',{class:'muted'},'새 복습은 시간 제한 없이 진행됩니다. 기존 결과와 답안은 그대로 보존합니다.')];
  if(!entries.length)children.push(node('section',{class:'empty-state'},node('h3',{},source?'이번 세트에 복습할 오답이 없습니다':'아직 복습할 오답이 없습니다'),node('p',{},'답을 확정하거나 연습을 마치면 결과에 따라 복습할 문항이 모입니다.'),actions(button('필기 연습 고르기',()=>renderSetup('written'),{disabled:!state.bank}),button('실기 연습 고르기',()=>renderSetup('practical'),{class:'secondary',disabled:!state.bank}))));
  else for(const type of ['written']){const plan=reviewPlan(state.bank,history,type);if(!plan.entries.length)continue;const card=node('section',{class:'card'},node('h3',{},`${typeLabel(type)} 오답·부분점수 ${plan.entries.length}개`),node('p',{},`현재 다시 출제 가능한 문항 ${plan.available}개 · 시간 제한 없음`),...(plan.groups.length?plan.groups.map(group=>button(`${typeLabel(type)} 오답·부분점수 ${group.count}문항 복습 시작${type==='written'?` (${group.config.optionCount}지선다)`:''}`,()=>startPractice(group.config,group.bank),{'data-start':'review'})):[button('현재 다시 출제할 수 없습니다',()=>{}, {disabled:true})]));if(plan.groups.length>1)card.append(node('p',{class:'muted'},'문항마다 지원하는 선택지 수가 달라 5지선다와 4지선다로 나눴습니다. 각 묶음은 서로 다른 문항입니다.'));if(plan.unavailable.length)card.append(node('p',{class:'notice'},`${plan.unavailable.length}개는 현재 은행에서 같은 학습 목표 개정판으로 출제할 수 없습니다. 아래에서 당시 답안과 해설을 확인하세요.`));card.append(node('ul',{class:'review-list'},plan.entries.map(entry=>node('li',{},node('p',{},`${subjectName(entry.item.subjectId)} · ${outcomeName[entry.status]}${entry.item.testOnly?' · 체험 문항':''}`),node('p',{class:'answer-text'},entry.item.stem),button('저장된 답안·해설 보기',async()=>{state.reviewReturn=sessionId||'all';await openSavedReview(entry.session.sessionId,entry.item.instanceId);},{class:'secondary'})))));children.push(card);}
  children.push(actions(...(source?[button('이번 결과로 돌아가기',()=>openSession(source.sessionId),{class:'secondary'}),button('전체 오답 목록',()=>renderWrong(),{class:'secondary'})]:[]),homeLink()));screen(source?'이번 세트 오답 복습':'오답 복습',...children);
}
async function openSavedReview(sessionId,instanceId){await openSession(sessionId);const s=state.session;if(!s||hasRetiredPractical(s)||s.sessionId!==sessionId||(s.status==='active'&&!state.editor?.acquired))return;const item=s.items.find(q=>q.instanceId===instanceId);if(!item)throw new Error('문항을 찾을 수 없습니다.');state.section='review';await renderReview(s,item);}
function renderSetup(type,overrides={},minutesEdited=Object.hasOwn(overrides,'minutes'),minutesValue){
  if(!state.bank){showError(new Error('출제할 문제 은행이 없습니다. 문제 은행에서 다시 불러와 주세요.'));return;}
  // Remember the level only for fresh setup. Saved/retry configs without it still mean all.
  const practical=type==='practical',freshLevel=!practical&&!Object.keys(overrides).length&&isWrittenLevel(state.settings?.writtenDifficultyLevel)?{difficultyLevel:state.settings.writtenDifficultyLevel}:{};
  state.section='home';clearError();const defaults=quickConfig(state.bank,type,state.sessions,{...freshLevel,...overrides});rememberRoute('setup',{type,config:defaults,minutesEdited,minutesValue:minutesValue??String(defaults.minutes)});
  const subject=select('subject',practical?[['practical','웹접근성 실기중급']]:[['all','전체 5과목 혼합'],...SUBJECTS.map(s=>[s.id,s.name])],defaults.subjectId);
  const kind=select('kind',[['practice','짧은 연습'],...(!practical?[['mock','100문항 모의시험']]:[])],defaults.kind);
  const difficulty=practical?null:select('difficulty-level',WRITTEN_LEVEL_OPTIONS,defaults.difficultyLevel||'all'),levelHelp=practical?null:node('p',{id:'difficulty-level-help',class:'muted',hidden:true});
  const family=select('family',[['all','구현 + 점검 종합'],['implementation','웹페이지 구현'],['inspection','웹페이지 점검']],defaults.family),mode=select('mode',[['untimed','시간 제한 없음'],['timed','시간제 연습']],defaults.mode);
  const count=node('input',{id:'count',type:'number',min:1,max:500,step:1,value:defaults.count||1,required:true,'aria-describedby':'setup-error availability'}),minutes=node('input',{id:'minutes',type:'number',min:1,max:1440,step:1,value:minutesValue??defaults.minutes,'aria-describedby':'setup-error'}),optionCount=select('option-count',[['5','5개'],['4','4개']],String(defaults.optionCount));
  const pool=select('pool',[['all','전체 문항'],['new',practical?'아직 답안을 작성하지 않은 학습 목표':'아직 확정하지 않은 학습 목표']],defaults.pool==='wrong'?'all':defaults.pool),feedback=select('feedback',[['confirm','답 확정 후 해설 열기'],['end','연습 종료 후 해설 열기']],defaults.feedbackAfter);
  const availability=node('p',{id:'availability'}),error=node('p',{id:'setup-error',class:'error-help',role:'status','aria-atomic':'true'}),summary=node('p',{id:'setup-summary',class:'task-summary'}),notice=node('p',{id:'mode-help'});
  const timeWrap=labelInput('제한 시간 (분)',minutes,'1~1440분. 필요한 추가 시간도 여기에 포함하세요.');let countEdited=false;
  const read=()=>({type,subjectId:subject.value,kind:kind.value,mode:mode.value,count:Number(count.value),minutes:Number(minutes.value),optionCount:Number(optionCount.value),pool:pool.value,family:family.value,feedbackAfter:practical?'confirm':feedback.value,...(practical?{practicalScope:'reformed'}:{difficultyLevel:difficulty.value})});
  const topStart=node('button',{type:'submit','data-start':'setup'}),bottomStart=node('button',{type:'submit','data-start':'setup'});
  const reduce=button('가능한 문항 수로 바꾸기',()=>{count.value=availableCount(state.bank,read(),state.sessions);countEdited=false;update();announce(`${count.value}문항으로 바꿨습니다.`);},{class:'secondary'});
  function update(adjustDefault=false){
    const isMock=kind.value==='mock';if(isMock){subject.value='all';count.value=100;optionCount.value='5';}subject.disabled=isMock||practical;count.disabled=isMock;optionCount.disabled=isMock;timeWrap.hidden=mode.value!=='timed';minutes.disabled=mode.value!=='timed';feedback.disabled=mode.value==='timed';
    // Explicit input (including 30/150) wins across scopes and timed/untimed toggles.
    // Intent lives only in this form and its route; existing session configs stay intact.
    if(!minutesEdited)minutes.value=defaultSetupMinutes(read());
    const selection=practiceSelection(state.bank,read(),state.sessions),available=selection.count;if(adjustDefault&&!countEdited&&!isMock)count.value=Math.max(1,Math.min(type==='written'?5:1,available));
    const c=read(),mock=isMock?mockAvailability(selection.bank,c.difficultyLevel):null,shortages=mock?.counts.filter(subject=>subject.count<20)||[];
    if(difficulty){const description=c.subjectId!=='all'&&c.difficultyLevel!=='all'?writtenLevelDescription(c.subjectId,c.difficultyLevel):'';levelHelp.textContent=description;levelHelp.hidden=!description;if(description)difficulty.setAttribute('aria-describedby',levelHelp.id);else difficulty.removeAttribute('aria-describedby');}
    availability.textContent=isMock?`선택한 난이도 ${writtenLevelLabel(c.difficultyLevel)} · 모의시험은 과목별 일반 학습 20문항씩 총 100문항입니다.`:available?(selection.testOnly?`선택한 범위에 일반 학습 문항이 없어 체험용 테스트 ${available}문항을 출제할 수 있습니다. 체험 결과는 일반 학습 통계와 분리됩니다.`:`선택한 범위에서 일반 학습 ${available}문항을 출제할 수 있습니다. 체험용 테스트 문항을 섞지 않습니다.`):'선택한 범위에서 출제할 수 있는 문항이 없습니다. 범위나 과목을 바꿔 주세요.';reduce.hidden=isMock||c.count<=available||!available;
    const invalid=!!shortages.length||!Number.isInteger(c.count)||c.count<1||c.count>available||(c.mode==='timed'&&(!Number.isInteger(c.minutes)||c.minutes<1||c.minutes>1440));topStart.disabled=bottomStart.disabled=invalid;
    const label=`${typeLabel(type)} ${Number.isInteger(c.count)&&c.count>0?c.count+'문항 ':''}${c.mode==='timed'?'시간제 ':''}${isMock?'모의시험':'연습'} 시작`;topStart.textContent=bottomStart.textContent=label;
    summary.textContent=`${typeLabel(type)} · ${practical?family.selectedOptions[0].textContent:subject.selectedOptions[0].textContent} · ${c.count}문항 · ${selection.testOnly?'체험용 테스트':'일반 학습'} · ${c.mode==='timed'?`${c.minutes}분 시간제`:'시간 제한 없음'}${practical?'':` · ${c.optionCount}지선다 · ${writtenLevelLabel(c.difficultyLevel)}`}`;
    if(practical)availability.textContent+=' 같은 서비스의 평가·구현은 서로 풀이 단서가 될 수 있어 한 세트에는 한 종류만 포함합니다. 다른 과제군은 별도 세션에서 연습할 수 있습니다.';
    notice.textContent=practical?(c.mode==='timed'?'시작 후에는 화면을 나가거나 브라우저를 닫아도 시간이 흐릅니다. 연습 종료 전에는 모범 답안과 외부 AI용 자료를 열 수 없습니다.':'답안은 자동 저장되며 연습을 마칠 때까지 수정할 수 있습니다. 모범 답안과 외부 AI용 자료는 별도 화면에서 열 수 있습니다.'):(c.mode==='timed'?'시작 후에는 화면을 나가거나 브라우저를 닫아도 시간이 흐릅니다. 최종 제출 전에는 정답과 해설이 보이지 않습니다.':'답을 고르면 자동 저장됩니다. 답 확정 후에는 바꿀 수 없으며, 다시 풀기는 새 연습으로 시작합니다.');
    error.textContent=shortages.length?`선택한 난이도와 출제 범위에 모의시험 문항이 부족합니다. ${shortages.map(subject=>`${subject.name} ${subject.count}/20문항 (${20-subject.count}문항 부족)`).join(' · ')}. 난이도나 출제 범위를 직접 바꿔 주세요.`:c.count>available&&available?`문항 수를 ${available} 이하로 입력하거나 가능한 문항 수로 바꿔 주세요.`:(!Number.isInteger(c.count)||c.count<1?'문항 수는 1 이상의 정수로 입력하세요.':(c.mode==='timed'&&(!Number.isInteger(c.minutes)||c.minutes<1||c.minutes>1440)?'시간은 1~1440분의 정수로 입력하세요.':''));
    state.route={name:'setup',args:{type,config:c,minutesEdited,minutesValue:minutes.value}};history.replaceState({examRoute:state.route},'', '#setup');
  }
  for(const el of [subject,kind,family,mode,optionCount,pool,feedback])el.addEventListener('change',()=>update(true));count.addEventListener('input',()=>{countEdited=true;update();});minutes.addEventListener('input',()=>{minutesEdited=true;update();});
  difficulty?.addEventListener('change',async()=>{update(true);state.settings={...state.settings,writtenDifficultyLevel:difficulty.value};try{await state.store.putMeta('settings',state.settings);}catch(error){showError(error);}});
  const form=node('form',{on:{submit:async event=>{event.preventDefault();if(topStart.disabled)return;await startPractice(read());}}},node('section',{class:'start-panel'},summary,notice,actions(topStart,button('취소하고 홈으로',()=>{if(!state.starting)return renderHome();},{class:'secondary','data-cancel-start':'setup'}))),node('div',{class:'grid setup-grid'},...(!practical?[labelInput('연습 구성',kind),labelInput('과목',subject),node('div',{},labelInput('난이도',difficulty),levelHelp)]:[labelInput('실기 과제군',family)]),labelInput('문항 수',count),labelInput('시간 방식',mode),timeWrap),availability,reduce,error,helpDetails(practical?'출제 범위':'선택지 수·출제 범위·해설 설정',...(!practical?[labelInput('선택지 수',optionCount)]:[]),labelInput('출제 범위',pool),...(!practical?[labelInput('해설 공개 시점',feedback)]:[])),actions(bottomStart,button('취소하고 홈으로',()=>{if(!state.starting)return renderHome();},{class:'secondary','data-cancel-start':'setup'})));
  screen(`${typeLabel(type)} 연습 준비`,node('p',{},'기본값으로 바로 시작하거나 아래에서 바꾸세요. 별도의 안내 확인 단계는 없습니다.'),form,helpDetails(practical?'실기 학습 안내':'연습 자료와 채점 안내',node('p',{},'체험용 테스트 문항은 일반 학습 통계와 분리됩니다. 문항·선택지 순서·해설은 시작할 때 고정됩니다.'),node('p',{},practical?'코드와 점검 답안을 저장하는 무채점 연습입니다. 모범 답안과 직접 비교하거나 자료를 복사해 외부 AI에서 검토할 수 있습니다. 앱이 외부 AI에 자동 전송하지 않습니다.':'100문항 모의시험은 선택한 난이도와 출제 범위에서 과목별 일반 학습 문항 20개가 필요합니다.')));update();
}
function renderRetiredSession(session){
  releaseEditor();state.session=null;state.storageFailed=false;state.unsaved=null;state.practicalDetailReturn=null;state.section='history';
  rememberRoute('session',{id:session.sessionId,view:'archived'});
  screen('보관된 이전 실기 기록',node('p',{class:'notice'},'이전 실기 문항이 포함된 연습은 원문 보관 전용입니다. 문제·답안·해설·결과 상세와 이어하기는 제공하지 않습니다.'),node('p',{},`저장된 연습 ${session.items.length}문항 · 저장 상태 ${statusName[session.status]} · ${session.config.mode==='timed'?'시간제':'시간 제한 없음'}`),node('p',{},`문제 은행 ${session.bankVersion} · 생성 ${date(session.createdAt)}`),node('p',{},'답안·점수·문항 스냅샷은 그대로 보존됩니다. 백업과 설정에서 전체 기록을 내보내거나 가져올 수 있습니다.'),actions(button('학습 기록으로',()=>leave(renderHistory),{class:'secondary'}),button('백업과 설정',()=>leave(renderManage),{class:'secondary'}),homeLink()));
}
function renderHistoricalPractical(session){
  releaseEditor();state.session=null;state.storageFailed=false;state.unsaved=null;state.practicalDetailReturn=null;state.section='history';
  rememberRoute('session',{id:session.sessionId,view:'archived'});
  const children=[node('p',{class:'notice'},'이전 실기 원본입니다. 당시 답안과 결과를 읽기 전용으로 보존하며 현재 실기 학습 통계와 오답 복습에 합산하지 않습니다. 이전 선택형·단답형 질문과 채점 버튼은 제공하지 않습니다.'),node('p',{},`은행 ${session.bankVersion} · 생성 ${date(session.createdAt)} · 당시 상태 ${statusName[session.status]}`)];
  if(session.config.mode==='timed')children.push(node('p',{},session.status==='prepared'?`설정 시간 ${session.config.minutes}분 · 아직 시작하지 않음`:`원래 시작 ${date(session.startedAt)} · 원래 만료 ${date(session.expiresAt)}. 이어가는 연습에도 이 시간 제한을 그대로 적용합니다.`));
  for(const [index,item]of session.items.entries()){
    const answer=session.answers[item.instanceId]||{},saved=node('section',{class:'card'},node('h3',{},`${index+1}. ${item.practicalTask?.title||'이전 과제'}`));
    for(const [partIndex,part]of (item.parts||[]).entries())saved.append(node('h4',{},`저장 답안 ${partIndex+1} · ${part.kind==='code'?'코드':part.kind==='inspection'?'점검 서술':'이전 고정 답안'}`),node('pre',{class:'answer-text'},practicalPartText(part,answer[part.partId])));
    if(answer.freeResponse)saved.append(node('h4',{},'저장된 자유 서술'),node('pre',{class:'answer-text'},answer.freeResponse));
    children.push(saved);
  }
  if(session.result||session.attempts.length)children.push(helpDetails('당시 저장된 결과 · 역사 자료',node('p',{},'아래 값은 당시 저장된 원본입니다. 현재 답안을 다시 채점하거나 현재 학습 통계에 반영하지 않습니다.'),node('pre',{class:'answer-text'},JSON.stringify({result:session.result??null,attempts:session.attempts.map(a=>({confirmedAt:a.confirmedAt,grade:a.grade}))},null,2))));
  if(['prepared','active'].includes(session.status))children.push(node('p',{},'코드·점검 답안을 새 무채점 연습으로 이어갈 수 있습니다. 원본은 그대로 남고 별도의 학습 기록이 만들어집니다.'),button('무채점 연습으로 이어하기',()=>continueHistoricalPractical(session),{id:'continue-practical'}));
  children.push(actions(button('이 원본 기록 백업',()=>showBackupDownloads([session])),button('학습 기록으로',()=>leave(renderHistory),{class:'secondary'}),homeLink()));
  screen('이전 실기 원본과 저장 답안',...children);
}
async function continueHistoricalPractical(session){
  if(state.starting)return;const generation=state.openGeneration;state.starting=true;const control=$('continue-practical');if(control)control.disabled=true;
  try{const next=await state.store.continuePractical(session.sessionId,session.revision,original=>createPracticalContinuation(original,crypto.randomUUID(),Date.now()));await refreshSessions();if(generation===state.openGeneration)await openSession(next.sessionId);else announce('무채점 연습을 저장했습니다. 학습 기록에서 이어갈 수 있습니다.');}
  finally{state.starting=false;if(control?.isConnected)control.disabled=false;}
}
async function openSession(id){
  state.section='home';rememberRoute('session',{id});const generation=++state.openGeneration;state.opening=generation;
  try{
    await state.queue;if(generation!==state.openGeneration)return;
    releaseEditor();clearError();state.storageFailed=false;state.unsaved=null;
    const loaded=await state.store.session(id);if(generation!==state.openGeneration)return;
    if(!loaded)throw new Error('기록을 찾을 수 없습니다.');if(hasRetiredPractical(loaded)){renderRetiredSession(loaded);return false;}if(hasHistoricalPractical(loaded)){renderHistoricalPractical(loaded);return false;}state.session=loaded;
    if(loaded.status==='prepared'){
      screen('시작 대기 중인 연습',node('p',{},`${typeLabel(loaded.config.type)} · ${sessionContentSummary(loaded).label} · ${loaded.config.mode==='timed'?`${loaded.config.minutes}분 시간제`:'시간 제한 없음'}. 초기 준비가 저장되어 있습니다. 아직 시간은 흐르지 않습니다.`),actions(button('저장된 연습 시작',async()=>{if(state.starting)return;state.starting=true;try{await state.store.update(id,loaded.revision,s=>startSession(s,Date.now()));await openSession(id);}finally{state.starting=false;}}),homeLink()));return;
    }
    if(loaded.status!=='active'){await renderResult(loaded);return true;}
    const editor=await acquireEditor(id);if(generation!==state.openGeneration){editor.release();return;}state.editor=editor;
    if(!editor.acquired){screen('다른 탭에서 진행 중',node('p',{},'이 연습은 다른 탭이 편집하고 있습니다. 이 탭은 답을 덮어쓰지 않습니다. 기존 탭으로 돌아가거나 해당 탭을 닫은 뒤 다시 열어 주세요.'),actions(button('다시 열기',()=>openSession(id)),button('학습 기록',()=>leave(renderHistory),{class:'secondary'})));return;}
    const t=timeState(loaded,Date.now());
    if(!t.trusted||t.expired){
      const updated=await state.store.update(id,loaded.revision,s=>{s.clockTrusted=t.trusted;return t.expired?finalize(s,'expired',t.now):s;});
      if(generation!==state.openGeneration){editor.release();return;}state.session=updated;
      if(updated.status!=='active'){releaseEditor();await refreshSessions();if(generation!==state.openGeneration)return;await renderResult(updated);announce('제한 시간이 끝나 원래 만료 시각의 저장 답안으로 종료했습니다.');return true;}
    }
    state.anchor={wall:Date.now(),mono:performance.now()};state.warningKeys=new Set(state.session.warnings||[]);renderSession();if(!state.session.clockTrusted)announce('시계 변경 또는 비정상 복귀가 감지되어 시간 신뢰를 낮게 표시합니다.');return true;
  }finally{if(state.opening===generation)state.opening=false;}
}
function practicalProgressText(s){const p=practicalProgress(s);return `${p.tasks}과제 중 답안 있음 ${p.answeredTasks}개 · ${p.parts}항목 중 응답 있음 ${p.answeredParts}개`;}
function practicalLearningActions(s,item){return actions(button('전체 모범 답안 별도 화면에서 열기',()=>renderPracticalDetail(item,'reference',{returnView:state.route?.args?.view==='review'?'review':'session',openerId:'open-reference'}),{id:'open-reference',class:'secondary',disabled:!canShowExplanation(s,item)}),button('외부 AI용 자료 준비',()=>renderPrompt(item),{class:'secondary',disabled:s.status==='prepared'||s.config.mode==='timed'&&s.status==='active'}));}
function inputDisabled(item){return state.storageFailed||state.session.status!=='active'||(!isUnscoredPractical(item)&&state.session.attempts.some(a=>a.instanceId===item.instanceId));}
function renderQuestionStem(item){
  const display=questionPresentation(item);
  return node('div',{class:'question-stem'},node('p',{id:'question-stem',class:'answer-text'},display.stem),...(display.notes.length?[node('section',{class:'question-notes','aria-labelledby':'question-notes-heading'},node('h3',{id:'question-notes-heading'},'참고 사항'),node('ul',{},display.notes.map(note=>node('li',{},note))))]:[]),...(item.practicalTask?[node('section',{class:'practical-specification','aria-label':'공통 화면과 동작 명세'},node('h3',{},item.practicalTask.title||'대문항 화면·동작 명세'),node('p',{class:'answer-text'},item.practicalTask.screenDescription),node('p',{class:'answer-text'},item.practicalTask.behaviorDescription),node('ul',{},item.practicalTask.requirements.map(text=>node('li',{},text))),node('p',{class:'answer-text'},inspectionDisplayInstructions(item)))]:[]));
}
function practicalViewFor(item){
  const key=`${state.session?.sessionId}:${item.instanceId}`;
  return state.practicalViews?.[key]||state.session?.practicalView?.[item.instanceId]||{};
}
function savePracticalView(item,patch){
  if(item.type!=='practical'||!state.session)return;
  const key=`${state.session.sessionId}:${item.instanceId}`,before=practicalViewFor(item),next={...before,...patch};
  if(JSON.stringify(before)===JSON.stringify(next))return;
  (state.practicalViews??={})[key]=next;
  if(state.session.status==='active'&&!state.storageFailed&&!state.opening&&!state.leaving&&!state.transitioning){
    Promise.resolve(edit(current=>setPracticalView(current,item.instanceId,next))).catch(()=>{});
  }
}
function practicalPartText(part,value){
  if(part.kind==='inspection')return inspectionAnswerText(value);
  if(part.kind==='text'||part.kind==='code')return value||'미응답';
  return selectedChoiceTexts(part,value).join(' / ')||'미응답';
}
function practicalPartHasAnswer(part,value){
  return part.kind==='inspection'?manualPartAnswered(part,value):part.kind==='multi'?Array.isArray(value)&&value.length>0:typeof value==='string'&&value.trim()!=='';
}
function refreshPracticalProgress(item){
  if(typeof document==='undefined')return;
  const choose=document.getElementById('practical-part');if(!choose)return;
  const answer=state.session.answers[item.instanceId]||{};
  if(isUnscoredPracticalSession(state.session)&&$('session-progress'))$('session-progress').textContent=`실기 · ${state.session.config.mode==='timed'?'시간제':'시간 제한 없음'} · ${item.testOnly?'체험용 테스트 문항':'일반 학습 문항'} · ${practicalProgressText(state.session)}`;
  for(const [index,part]of item.parts.entries()){const option=Array.from(choose.children).find(option=>option.value===part.partId);if(option)option.textContent=`${index+1}. ${part.prompt} · ${practicalPartHasAnswer(part,answer[part.partId])?'응답 있음':'미응답'}`;}
  choose.value=practicalViewFor(item).activePartId||item.parts[0]?.partId;
}
function focusPracticalPart(item,partId){
  const part=item.parts.find(p=>p.partId===partId)||item.parts[0];if(!part)return;
  savePracticalView(item,{activePartId:part.partId});refreshPracticalProgress(item);
  const group=document.getElementById(`answer-part-${part.partId}`);
  (group?.querySelector('input:not(:disabled),textarea:not(:disabled)')||group)?.focus();
}
function renderPracticalNavigation(item){
  const current=practicalViewFor(item).activePartId||item.parts[0]?.partId;
  const choose=select('practical-part',item.parts.map((part,index)=>[part.partId,`${index+1}. ${part.prompt} · ${practicalPartHasAnswer(part,state.session.answers[item.instanceId]?.[part.partId])?'응답 있음':'미응답'}`]),current);
  return node('nav',{class:'practical-navigation','aria-label':'공통 자료와 세부 문항 이동'},labelInput('바로 이동할 세부 문항',choose),actions(button('선택한 세부 문항으로 이동',()=>focusPracticalPart(item,choose.value),{class:'secondary'}),button('공통 자료로 이동',()=>document.getElementById('source-code')?.focus(),{class:'secondary'})));
}
function renderTextMaterial(item,material,purpose,index,total){
  const question=purpose==='question',prefix=question?'':'explanation-',label=question&&total>1?questionMaterialLabel(index,total):undefined;
  const titleId=`${prefix}text-${index+1}-heading`,returnToItem=()=>state.session.status==='active'?renderSession():renderReview(state.session,item);
  return node('section',{class:'text-material','aria-labelledby':titleId},
    node(question?'h4':'h5',{id:titleId},`${label?label+' · ':''}${material.title}`),
    node('ul',{},material.items.map(text=>node('li',{class:'answer-text'},text))),
    actions(button('자료 전체 복사',()=>copyText(textMaterialText(material,{label}),null,returnToItem)),button('자료 텍스트 열기',()=>showTextExport(`${label?label+' · ':''}자료: ${material.title}`,textMaterialText(material,{label}),returnToItem),{class:'secondary'})));
}
function renderWrittenMaterials(item,purpose='question'){
  const materials=materialsFor(item,purpose);if(!materials.length)return null;
  if(materials.every(material=>materialType(material)==='code'))return renderWrittenCodeMaterials(item,purpose);
  const question=purpose==='question',prefix=question?'':'explanation-',headingId=`${prefix}materials-heading`;
  const wrapper=node('section',{class:question?'question-stimulus':'explanation-material','aria-labelledby':headingId},node(question?'h3':'h4',{id:headingId},question?'보기':'해설 자료'));
  for(const [index,material] of materials.entries()) {
    if(materialType(material)==='code'){
      wrapper.append(renderWrittenCodeMaterials({...item,materials:[material]},purpose,`material-${index+1}-`,true,{index,total:materials.length}));
      continue;
    }
    if(materialType(material)==='text'){wrapper.append(renderTextMaterial(item,material,purpose,index,materials.length));continue;}
    const label=question&&materials.length>1?questionMaterialLabel(index,materials.length):undefined,titleId=`${prefix}sequence-${index+1}-heading`,returnToItem=()=>state.session.status==='active'?renderSession():renderReview(state.session,item);
    const fields=entries=>node('dl',{},entries.flatMap(([label,value])=>[node('dt',{},label),node('dd',{class:'answer-text'},value)]));
    wrapper.append(node('section',{class:'sequence-material','aria-labelledby':titleId},
      node(question?'h4':'h5',{id:titleId},`${label?label+' · ':''}순차 동작 기록: ${material.title} · ${material.steps.length}단계`),
      fields([['기록 구분',sequenceEvidenceLabel(material.evidenceType)],['환경',material.environment],['초기 상태',material.initialState]]),
      node('ol',{class:'sequence-steps'},material.steps.map(step=>node('li',{value:step.step},node('p',{},node('strong',{},`${step.step}단계`)),fields([['대상',step.target],['조작',step.action],['관찰/상태',step.observation]])))),
      actions(button('기록 전체 복사',()=>copyText(sequenceMaterialText(material,{label}),null,returnToItem)),button('기록 텍스트 열기',()=>showTextExport(`${label?label+' · ':''}순차 동작 기록: ${material.title}`,sequenceMaterialText(material,{label}),returnToItem),{class:'secondary'}))));
  }
  return wrapper;
}
function renderWrittenCodeMaterials(item,purpose='question',suffix='',embedded=false,numbering=null){
  const materials=materialsFor(item,purpose);if(!materials.length)return null;
  const question=purpose==='question',prefix=(question?'':'explanation-')+suffix,codeId=name=>`${prefix}${name}`,numberedQuestion=question&&(numbering?.total??materials.length)>1;
  const labelFor=index=>question?questionMaterialLabel(numbering?.index??index,numbering?.total??materials.length):'해설';
  const wrapper=node('section',{class:embedded?'code-material':question?'question-stimulus':'explanation-material','aria-labelledby':codeId('materials-heading')}),heading=node(embedded?(question?'h4':'h5'):(question?'h3':'h4'),{id:codeId('materials-heading')},embedded?(numberedQuestion?`${labelFor(0)} · 코드 자료`:'코드 자료'):question?'보기':'해설 코드 자료'),fileSelect=select(codeId('code-file'),materials.map((m,i)=>[String(i),numberedQuestion?`${labelFor(i)} · ${m.filename}`:m.filename]),'0'),title=node(embedded?(question?'h5':'h6'):(question?'h4':'h5'),{id:codeId('code-title')},''),area=node('textarea',{id:codeId('source-code'),class:'code',readOnly:true,spellcheck:'false',wrap:'off','aria-describedby':codeId('code-help'),rows:10}),help=node('p',{id:codeId('code-help'),class:'muted'},'코드는 안전한 텍스트로만 표시하며 실행하지 않습니다. 줄 번호는 복사되는 코드에 섞이지 않습니다.'),line=node('input',{id:codeId('line-number'),type:'number',min:1,value:1,'aria-describedby':codeId('line-info')}),lineInfo=node('p',{id:codeId('line-info')}),newline=node('input',{id:codeId('show-newlines'),type:'checkbox'}),numbered=node('textarea',{id:codeId('numbered-code'),class:'code',readOnly:true,hidden:true,rows:8});
  const chosen=()=>materials[Number(fileSelect.value)];function update(){const m=chosen();area.value=m.content;const total=m.content.split('\n').length;title.textContent=`${numberedQuestion&&!embedded?labelFor(Number(fileSelect.value))+' · ':''}코드: ${m.filename} · ${total}줄`;area.setAttribute('aria-label',`${labelFor(Number(fileSelect.value))} 원본 코드: ${m.filename} (읽기 전용)`);numbered.setAttribute('aria-label',`${labelFor(Number(fileSelect.value))} 줄 번호·줄바꿈 코드: ${m.filename} (읽기 전용)`);line.max=total;line.value=1;lineInfo.textContent='';numbered.value=m.content.split('\n').map((text,index)=>`${index+1}: ${text} ↵`).join('\n');}
  const jump=(n)=>{const lines=chosen().content.split('\n');if(!Number.isInteger(n)||n<1||n>lines.length){lineInfo.textContent=`1~${lines.length} 사이의 줄 번호를 입력하세요.`;line.setAttribute('aria-invalid','true');line.focus();return;}line.removeAttribute('aria-invalid');const start=lines.slice(0,n-1).reduce((a,x)=>a+x.length+1,0);area.focus();area.setSelectionRange(start,start+lines[n-1].length);lineInfo.textContent=`${n}번째 줄을 선택했습니다.`;};fileSelect.addEventListener('change',()=>{update();announce(`${chosen().filename} 원문을 표시했습니다.`);});newline.addEventListener('change',()=>{numbered.hidden=!newline.checked;});
  wrapper.append(heading,...(materials.length>1?[node('p',{class:'muted'},`코드 파일 ${materials.length}개가 있습니다. 지문에서 지정한 파일을 선택해 각각 읽으세요.`)]:[]),title,labelInput(question?'보기 코드 파일':'해설 코드 파일',fileSelect),labelInput(question?'보기 원본 코드 (읽기 전용)':'해설 원본 코드 (읽기 전용)',area),help,actions(button('원본 코드 전체 복사',()=>copyText(chosen().content,area)),button('현재 과제 지시문 복사',()=>copyText(questionInstructionText(item)))),labelInput('이동할 줄 번호',line),actions(button('줄로 이동',()=>jump(Number(line.value))),button('과제 관련 구간으로 이동',()=>jump(chosen().focusLine||1))),lineInfo,node('label',{for:codeId('show-newlines')},newline,'줄 번호와 줄바꿈 기호가 있는 별도 코드 표시'),labelInput('줄 번호·줄바꿈 코드 (원문 복사와 별도)',numbered));update();return wrapper;
}
function renderMaterials(item,purpose='question'){
  if(item.type==='written')return renderWrittenMaterials(item,purpose);
  const allMaterials=materialsFor(item,purpose);if(!allMaterials.length)return null;
  const materials=allMaterials.filter(m=>materialType(m)==='code');if(!materials.length)return renderWrittenMaterials(item,purpose);
  const hasText=allMaterials.some(m=>materialType(m)==='text'),question=purpose==='question',practical=item.type==='practical'&&question,prefix=question?'':'explanation-',codeId=name=>`${prefix}${name}`,view=practical?practicalViewFor(item):{};
  const labelFor=m=>question?questionMaterialLabel(allMaterials.indexOf(m),allMaterials.length):'해설';
  let materialSlots=null;
  const wrapper=node('section',{class:hasText?'practical-code-material':question?'question-stimulus':'explanation-material','aria-labelledby':codeId(hasText?'code-panel-heading':'materials-heading')}),heading=node(hasText?(question?'h5':'h6'):(question?'h3':'h4'),{id:codeId(hasText?'code-panel-heading':'materials-heading'),tabindex:'-1'},hasText?'선택한 코드 자료':question?'보기':'해설 코드 자료'),fileSelect=select(codeId('code-file'),materials.map((m,i)=>[String(i),question&&allMaterials.length>1?`${labelFor(m)} · ${m.filename}`:m.filename]),String(Math.max(0,materials.findIndex(m=>m.filename===view.selectedFile)))),title=node(hasText?'h6':question?'h4':'h5',{id:codeId('code-title')},''),area=node('textarea',{id:codeId('source-code'),class:'code',readOnly:true,spellcheck:'false',wrap:'off','aria-describedby':codeId('code-help'),rows:10}),help=node('p',{id:codeId('code-help'),class:'muted'},'코드는 안전한 텍스트로만 표시하며 실행하지 않습니다. 원본의 빈 줄도 한 줄로 셉니다. 줄 번호는 복사되는 코드에 섞이지 않습니다.'),line=node('input',{id:codeId('line-number'),type:'number',min:1,value:1,'aria-describedby':codeId('line-info')}),lineInfo=node('p',{id:codeId('line-info')}),newline=node('input',{id:codeId('show-newlines'),type:'checkbox',checked:!!view.showLineNumbers}),numbered=node('textarea',{id:codeId('numbered-code'),class:'code',readOnly:true,hidden:!view.showLineNumbers,rows:8});
  let currentFile=materials[Number(fileSelect.value)].filename,updating=false;
  const chosen=()=>materials[Number(fileSelect.value)];
  function remember(){if(!practical||updating)return;const stored=practicalViewFor(item);savePracticalView(item,{selectedFile:currentFile,showLineNumbers:newline.checked,files:{...(stored.files||{}),[currentFile]:{selectionStart:area.selectionStart||0,selectionEnd:area.selectionEnd||0,selectionDirection:area.selectionDirection||'none',scrollTop:area.scrollTop||0,scrollLeft:area.scrollLeft||0}}});}
  function update(restoreSelection=true){updating=true;const m=chosen(),lines=sourceLines(m.content),saved=restoreSelection?practicalViewFor(item).files?.[m.filename]:null;currentFile=m.filename;area.value=m.content;title.textContent=`${question&&allMaterials.length>1?labelFor(m)+' · ':''}코드: ${m.filename} · ${lines.length}줄`;area.setAttribute('aria-label',`${labelFor(m)} 원본 코드: ${m.filename} (읽기 전용)`);numbered.setAttribute('aria-label',`${labelFor(m)} 줄 번호·줄바꿈 코드: ${m.filename} (읽기 전용)`);line.max=lines.length;line.value=1;lineInfo.textContent='';numbered.value=lines.map((text,index)=>`${index+1}: ${text} ↵`).join('\n');if(saved){area.setSelectionRange(saved.selectionStart,saved.selectionEnd,saved.selectionDirection);area.scrollTop=saved.scrollTop;area.scrollLeft=saved.scrollLeft;if(typeof queueMicrotask==='function')queueMicrotask(()=>{if(area.isConnected&&currentFile===m.filename){updating=true;area.setSelectionRange(saved.selectionStart,saved.selectionEnd,saved.selectionDirection);area.scrollTop=saved.scrollTop;area.scrollLeft=saved.scrollLeft;updating=false;}});}if(materialSlots){const refocus=document.activeElement===fileSelect;materialSlots.get(m.filename).append(wrapper);if(refocus)fileSelect.focus();}updating=false;}
  const jump=(n)=>{const lines=sourceLines(chosen().content);if(!Number.isInteger(n)||n<1||n>lines.length){lineInfo.textContent=`1~${lines.length} 사이의 줄 번호를 입력하세요.`;line.setAttribute('aria-invalid','true');line.focus();return;}line.removeAttribute('aria-invalid');const start=lines.slice(0,n-1).reduce((a,x)=>a+x.length+1,0);area.focus();area.setSelectionRange(start,start+lines[n-1].length);if(typeof window!=='undefined'&&window.getComputedStyle){const height=parseFloat(window.getComputedStyle(area).lineHeight)||24;area.scrollTop=Math.max(0,(n-1)*height-area.clientHeight/3);area.scrollLeft=0;}line.value=n;lineInfo.textContent=`${chosen().filename} 원본 ${n}번째 줄을 선택했습니다.`;remember();};
  fileSelect.addEventListener('change',()=>{remember();update();remember();announce(`${chosen().filename} 원문을 표시했습니다.`);});newline.addEventListener('change',()=>{numbered.hidden=!newline.checked;remember();});
  if(practical){for(const event of ['select','keyup','pointerup','scroll','blur'])area.addEventListener(event,remember);state.practicalMaterialJump=(filename,n)=>{const index=materials.findIndex(m=>m.filename===filename);if(index<0)return;remember();fileSelect.value=String(index);update(false);jump(n);};}
  wrapper.append(heading,...(practical?[actions(button('마지막 세부 문항으로 돌아가기',()=>focusPracticalPart(item,practicalViewFor(item).activePartId),{class:'secondary'}))]:[]),...(materials.length>1?[node('p',{class:'muted'},`코드 파일 ${materials.length}개가 있습니다. 지문에서 지정한 파일을 선택해 각각 읽으세요.`)]:[]),title,labelInput(question?'보기 코드 파일':'해설 코드 파일',fileSelect),labelInput(question?'보기 원본 코드 (읽기 전용)':'해설 원본 코드 (읽기 전용)',area),help,actions(button('원본 코드 전체 복사',()=>copyText(chosen().content,area)),button('현재 과제 지시문 복사',()=>copyText(questionInstructionText(item)))),labelInput('이동할 줄 번호',line),actions(button('줄로 이동',()=>jump(Number(line.value))),button('과제 관련 구간으로 이동',()=>jump(chosen().focusLine||1))),lineInfo,node('label',{for:codeId('show-newlines')},newline,'줄 번호와 줄바꿈 기호가 있는 별도 코드 표시'),labelInput('줄 번호·줄바꿈 코드 (원문 복사와 별도)',numbered));
  if(hasText){
    const outer=node('section',{class:question?'question-stimulus':'explanation-material','aria-labelledby':codeId('materials-heading')},node(question?'h3':'h4',{id:codeId('materials-heading'),tabindex:'-1'},question?'보기':'해설 자료'));
    materialSlots=new Map();
    for(const [index,m]of allMaterials.entries()){
      if(materialType(m)==='text'){outer.append(renderTextMaterial(item,m,purpose,index,allMaterials.length));continue;}
      const id=codeId(`file-${index+1}-heading`),slot=node('section',{class:'practical-code-slot','aria-labelledby':id},node(question?'h4':'h5',{id},`${question&&allMaterials.length>1?labelFor(m)+' · ':''}${m.filename}`),button(`${labelFor(m)} 원본 코드 열기`,()=>{remember();fileSelect.value=String(materials.indexOf(m));update();remember();area.focus();},{class:'secondary'}));
      materialSlots.set(m.filename,slot);outer.append(slot);
    }
    update();return outer;
  }
  update();return wrapper;
}

function inspectionFieldsContent(value){
  return node('dl',{class:'issue-fields'},INSPECTION_FIELDS.flatMap(({key,label})=>[node('dt',{},label),node('dd',{class:'answer-text'},value?.[key]?.trim()?value[key]:'미작성')]));
}
function practicalReferenceContent(item){
  const remainder=item.family==='inspection'?inspectionReferenceRemainder(item):null;
  const children=remainder===null?[node('h3',{},'전체 과제 참고 답안'),node('p',{class:'answer-text'},item.referenceAnswer)]:[];
  for(const part of item.parts.filter(p=>['code','inspection'].includes(p.kind))){
    const groups=part.kind==='inspection'?inspectionReferenceGroups(part):null;
    children.push(node('section',{class:'reference-part'},node('h3',{},part.prompt),groups?node('ol',{class:'issue-list reference-issues'},groups.map((issue,index)=>node('li',{},node('h4',{},`이슈 ${index+1} · ${issue.id}`),inspectionFieldsContent(issue)))):node('p',{class:'answer-text'},practicalPartText(part,part.referenceAnswer)),node('p',{class:'answer-text'},part.explanation)));
  }
  if(remainder)children.push(node('h3',{},'추가 참고 사항'),node('p',{class:'answer-text'},remainder));
  return children;
}

function preserveRejectedInspectionDraft(draft,error){
  // Invalid oversized input cannot become a valid session backup. Keep its exact
  // visible text separately until the learner explicitly copies or discards it.
  const text=INSPECTION_FIELDS.map(({key,label})=>`${label}\n${draft[key]||''}`).join('\n\n');
  if(state.inspectionRecovery){state.inspectionRecovery.text=text;const previous=$('inspection-recovery-text');if(previous)previous.value=text;return;}
  state.inspectionRecovery={text};
  const area=node('textarea',{id:'inspection-recovery-text',readOnly:true,rows:12},text);
  const dialog=node('dialog',{'aria-labelledby':'inspection-recovery-title',class:'inspection-recovery'},
    node('h2',{id:'inspection-recovery-title'},'저장하지 못한 이슈 입력 보존'),
    node('p',{},`${error.message} 목록에 저장된 이슈는 유지했습니다. 아래 초과 입력은 아직 저장되지 않았습니다. 돌아가기 전에 필요한 원문을 복사하거나 텍스트 파일로 내려받으세요.`),
    labelInput('저장하지 못한 입력 원문',area),
    actions(button('입력 원문 복사',()=>copyText(state.inspectionRecovery.text,area),{'data-inspection-recovery':'true'}),
      button('입력 원문 내려받기',()=>download('실기-미저장-이슈.txt',state.inspectionRecovery.text),{'data-inspection-recovery':'true'}),
      button('저장된 답안으로 돌아가기',async()=>{await state.queue;if(!window.confirm('현재 초과 입력은 저장되지 않았습니다. 필요한 원문을 보존했다면 이전에 저장한 답안으로 돌아갈까요?'))return;state.inspectionRecovery=null;dialog.close();dialog.remove();clearError();if(state.session?.status==='active')renderSession();else if(state.session)renderResult(state.session);},{'data-inspection-recovery':'true',class:'secondary'})));
  dialog.addEventListener('cancel',event=>event.preventDefault());document.body.append(dialog);dialog.showModal();area.focus();
}

function renderInspectionEditor(item,part,disabled){
  const wrapper=node('div',{class:'inspection-editor'}),sessionId=state.session.sessionId,prefix=`issue-${part.partId}`;
  let busy=false;
  const value=()=>toIssueAnswer(state.session.answers[item.instanceId]?.[part.partId]);
  const current=()=>wrapper.isConnected&&state.session?.sessionId===sessionId&&state.session?.items[state.session.currentIndex]?.instanceId===item.instanceId;
  const focus=id=>queueMicrotask(()=>{if(current())$(id)?.focus();});
  const hasDraft=v=>!!v.draft&&(!!v.draft.id||INSPECTION_FIELDS.some(({key})=>v.draft[key]?.trim()));
  const persist=transform=>edit((session,now)=>{
    const answer=session.answers[item.instanceId]||{};
    return setAnswer(session,item.instanceId,{...answer,[part.partId]:transform(answer[part.partId])},now);
  });
  async function action(transform,message,focusId){
    if(busy||disabled||inputDisabled(item)||state.inspectionRecovery)return;
    // Reject invalid UI actions before entering the storage-failure recovery path.
    busy=true;await state.queue;if(!current()){busy=false;return;}try{transform(value());}catch(error){busy=false;throw error;}
    for(const control of wrapper.querySelectorAll('button,input,textarea'))control.disabled=true;
    try{await persist(transform);if(current()){render();refreshPracticalProgress(item);focus(focusId);announce(typeof message==='function'?message(value()):message,{isCurrent:current});}}
    finally{busy=false;}
  }
  function render(){
    const v=value(),draft=v.draft||{},editing=v.issues.findIndex(issue=>issue.id===draft.id);
    const listTitle=node('h4',{id:`${prefix}-list-title`,tabindex:'-1'},`저장한 이슈 ${v.issues.length}개`);
    const list=node('ol',{class:'issue-list', 'aria-labelledby':listTitle.id},v.issues.map((issue,index)=>{
      const headingId=`${prefix}-${issue.id}-heading`,editId=`${prefix}-${issue.id}-edit`;
      const editIssue=()=>{
        const pending=value();if(pending.draft?.id===issue.id){focus(`part-${part.partId}-guidelines`);announce('현재 수정 중인 이슈입니다. 입력한 초안은 유지했습니다.');return;}if(hasDraft(pending)&&pending.draft.id!==issue.id&&!window.confirm('작성 중인 초안은 취소하고 이 이슈를 수정할까요? 이미 저장한 이슈는 유지됩니다.'))return;
        return action(before=>setInspectionDraft(cancelInspectionDraft(before),{...issue}),`이슈 ${index+1}을 수정합니다. 저장 전에는 기존 이슈가 유지됩니다.`,`part-${part.partId}-guidelines`);
      };
      const remove=()=>{
        if(value().draft?.id===issue.id){announce('이 이슈의 수정을 먼저 저장하거나 취소한 뒤 삭제하세요.');focus(`${prefix}-save`);return;}
        if(!window.confirm(`이슈 ${index+1}을 목록에서 삭제할까요? 이 화면의 삭제한 이슈에서 복구할 수 있습니다.`))return;
        return action(before=>deleteInspectionIssue(before,issue.id),`이슈 ${index+1}을 삭제했습니다. 삭제한 이슈에서 복구할 수 있습니다.`,listTitle.id);
      };
      return node('li',{'data-issue-id':issue.id},node('h5',{id:headingId,tabindex:'-1'},`이슈 ${index+1}`),inspectionFieldsContent(issue),actions(
        button(`이슈 ${index+1} 수정`,editIssue,{id:editId,class:'secondary',disabled}),
        button(`이슈 ${index+1} 위로`,()=>action(before=>moveInspectionIssue(before,issue.id,index-1),'이슈 순서를 변경했습니다.',headingId),{class:'secondary',disabled:disabled||index===0}),
        button(`이슈 ${index+1} 아래로`,()=>action(before=>moveInspectionIssue(before,issue.id,index+1),'이슈 순서를 변경했습니다.',headingId),{class:'secondary',disabled:disabled||index===v.issues.length-1}),
        button(`이슈 ${index+1} 삭제`,remove,{class:'danger',disabled})));
    }));
    const legend=editing>=0?`이슈 ${editing+1} 수정`:'새 이슈 작성';
    const editor=node('fieldset',{class:'issue-draft'},node('legend',{},legend));
    const draftHelp=node('p',{id:`${prefix}-draft-help`,class:'muted'},'한 이슈의 지침·위치·원인·개선안을 이 입력란 세트에 적으세요. 작성 중인 초안도 자동 보존되며, 저장 버튼을 눌러 이슈 목록에 반영합니다.');
    editor.append(draftHelp);
    const controls={};
    for(const {key,label}of INSPECTION_FIELDS){
      const input=node('textarea',{id:`part-${part.partId}-${key}`,rows:3,maxlength:100000,disabled,'aria-describedby':draftHelp.id},draft[key]||'');controls[key]=input;
      input.addEventListener('input',()=>{
        const next={...(draft.id?{id:draft.id}:{}),...Object.fromEntries(INSPECTION_FIELDS.map(({key})=>[key,controls[key].value]))};
        persist(before=>setInspectionDraft(before,next)).then(()=>refreshPracticalProgress(item)).catch(error=>{if(error.name==='DomainError')preserveRejectedInspectionDraft(next,error);});
      });
      editor.append(labelInput(label,input));
    }
    const save=async()=>{
      await state.queue;if(!current())return;
      if(!INSPECTION_FIELDS.some(({key})=>value().draft?.[key]?.trim())){announce('이슈 내용을 한 항목 이상 입력하세요.');focus(`part-${part.partId}-guidelines`);return;}
      const id=draft.id||`issue-${crypto.randomUUID()}`;
      return action(before=>commitInspectionDraft(before,{id}),after=>`이슈 ${after.issues.findIndex(issue=>issue.id===id)+1}을 저장했습니다.`,`${prefix}-${id}-heading`);
    };
    const cancel=()=>{
      if(hasDraft(value())&&!window.confirm('작성 중인 입력을 취소할까요? 목록에 저장한 이슈와 이전 답안 원문은 유지됩니다.'))return;
      return action(cancelInspectionDraft,'작성 중인 입력을 취소했습니다. 저장한 이슈는 유지됩니다.',`part-${part.partId}-guidelines`);
    };
    editor.append(actions(button(editing>=0?'이슈 수정 저장':'이슈 저장',save,{id:`${prefix}-save`,disabled}),button(editing>=0?'수정 취소':'작성 취소',cancel,{class:'secondary',disabled})));
    const legacy=[];
    if(v.legacy&&INSPECTION_FIELDS.some(({key})=>v.legacy[key]!==undefined)){
      legacy.push(node('section',{class:'legacy-inspection'},node('h4',{},'이전 답안 원문'),node('p',{},'이전 답안은 이슈를 자동으로 나누거나 연결하지 않고 그대로 보존했습니다. 내용을 확인하여 아래에서 이슈별로 작성할 수 있습니다.'),...INSPECTION_FIELDS.map(({key,label})=>labelInput(`이전 답안 · ${label}`,node('textarea',{id:`${prefix}-legacy-${key}`,readOnly:true,rows:3},v.legacy[key]||'')))));
    }
    const deleted=(v.deleted||[]).length?[node('section',{},node('h4',{},'삭제한 이슈'),node('p',{class:'muted'},'삭제한 이슈는 AI용 답안에 포함하지 않습니다. 복구하면 삭제 당시의 순번 위치에 다시 넣습니다. 여러 이슈를 복구한 뒤에는 위·아래 버튼으로 순서를 확인하세요.'),node('ul',{},v.deleted.map(({issue,index})=>node('li',{},node('p',{class:'answer-text'},`삭제 전 이슈 ${index+1}: ${issue.cause||issue.guidelines||issue.locations||issue.improvement}`),button(`삭제 전 이슈 ${index+1} 복구`,()=>action(before=>restoreInspectionIssue(before,issue.id),'삭제한 이슈를 복구했습니다.',`${prefix}-${issue.id}-heading`),{class:'secondary',disabled})))))] : [];
    wrapper.replaceChildren(...legacy,listTitle,v.issues.length?list:node('p',{},'저장한 이슈가 없습니다.'),editor,...deleted);
  }
  render();return wrapper;
}

function renderSession(){if(!state.session)return renderHome();if(hasRetiredPractical(state.session))return renderRetiredSession(state.session);if(hasHistoricalPractical(state.session))return renderHistoricalPractical(state.session);if(state.session.status!=='active')return renderResult(state.session);rememberRoute('session',{id:state.session.sessionId});const s=state.session,item=s.items[s.currentIndex],disabled=inputDisabled(item),attempt=s.attempts.find(a=>a.instanceId===item.instanceId);
  const heading=`문항 ${s.currentIndex+1} / ${s.items.length}: ${item.practicalTask?.title||subjectName(item.subjectId)}`;const meta=node('p',{id:'session-progress',class:'progress'},`${typeLabel(s.config.type)} · ${s.config.mode==='timed'?'시간제':'시간 제한 없음'} · ${item.testOnly?'체험용 테스트 문항':'일반 학습 문항'} · ${isUnscoredPracticalSession(s)?practicalProgressText(s):`${s.attempts.length}/${s.items.length}문항 채점 완료`}`);
  const children=[meta,node('p',{class:'muted'},'답안과 진행 상태는 이 브라우저에 자동 저장됩니다.')];if(item.practicalTask)children.push(node('p',{class:'task-summary'},`대문항 1개 · 답안 항목 ${item.parts.length}개 · 코드·평가 서술은 자동 채점하지 않습니다.`));if(hasUnclassifiedMaterials(item))children.push(node('section',{class:'notice'},node('p',{},'이전 버전의 코드 자료는 용도가 확인되지 않아 해설 공개 전까지 표시하지 않습니다. 코드가 필요한 문항이면 건너뛰거나 새 문제 은행으로 연습을 준비하세요. 기존 답안과 기록은 보존됩니다.'),button('새 문제 은행으로 연습 준비',()=>leave(()=>renderSetup(item.type,{...s.config})),{class:'secondary',disabled:!state.bank})));if(s.config.mode==='timed'){const remaining=node('p',{id:'remaining',class:'badge','aria-live':'off'},remainingText(nowState(s).remaining));children.push(remaining,actions(button('남은 시간 확인',()=>announce(remainingText(nowState().remaining))),button('시간 연장',()=>renderExtend(),{class:'secondary'}),button('무제한으로 전환',()=>renderConvert(),{class:'secondary'})),node('p',{class:'muted'},'시간제 진행 중에는 정답·해설·AI 평가용 자료를 공개하지 않습니다.'));}
  if(item.type==='practical')children.push(renderPracticalNavigation(item));
  children.push(renderQuestionStem(item),renderMaterials(item));
  const fieldset=node('fieldset',{class:'answer-options'},node('legend',{},'선택지'));if(item.type==='written'){for(const[o,index]of item.options.map((o,i)=>[o,i])){const input=node('input',{id:`choice-${index}`,name:'written-answer',type:'radio',value:o.optionId,checked:s.answers[item.instanceId]===o.optionId,disabled});input.addEventListener('change',()=>{if(input.checked)edit((current,now)=>setAnswer(current,item.instanceId,o.optionId,now)).catch(()=>{});});fieldset.append(node('label',{class:'choice',for:input.id},input,node('span',{},`${index+1}. ${o.content}`)));}children.push(fieldset);}
  else {children.push(node('h3',{},'실기 답안'),node('p',{class:'muted'},'코드와 점검 답안을 원문 그대로 저장합니다. 연습을 마칠 때까지 수정할 수 있으며 모범 답안과 직접 비교할 수 있습니다.'));
    for(const part of item.parts){const fs=node('fieldset',{class:'answer-part',id:`answer-part-${part.partId}`,tabindex:'-1'},node('legend',{},inspectionDisplayPrompt(part))),answer=s.answers[item.instanceId]?.[part.partId];
      fs.addEventListener('focusin',()=>{savePracticalView(item,{activePartId:part.partId});refreshPracticalProgress(item);});
      if(part.references?.length)fs.append(node('p',{class:'muted'},'대상 자료의 원본 위치'),actions(...part.references.map(ref=>button(`${ref.filename} 원본 ${ref.startLine}${ref.endLine&&ref.endLine!==ref.startLine?'~'+ref.endLine:''}줄${ref.blankId?' · '+ref.blankId:''}로 이동`,()=>{savePracticalView(item,{activePartId:part.partId});state.practicalMaterialJump?.(ref.filename,ref.startLine);},{class:'secondary'}))));
      const save=(value,field)=>edit((current,now)=>setAnswer(current,item.instanceId,{...(current.answers[item.instanceId]||{}),[part.partId]:field?{...(current.answers[item.instanceId]?.[part.partId]||{}),[field]:value}:value},now)).then(()=>refreshPracticalProgress(item)).catch(()=>{});
      if(part.kind==='code'){const input=node('textarea',{id:`part-${part.partId}`,class:'code',rows:7,spellcheck:'false',disabled,maxlength:1000000},answer||'');input.addEventListener('input',()=>save(input.value));fs.append(labelInput('빈칸 코드 · 여러 줄 입력',input,'줄바꿈과 들여쓰기를 그대로 저장합니다. 작성 사유는 요구하지 않으며 자동 채점하지 않습니다.'));}
      else if(part.kind==='inspection')fs.append(renderInspectionEditor(item,part,disabled));
      children.push(fs);
    }
    children.push(practicalLearningActions(s,item));
  }
  if(item.type==='written'&&s.config.mode==='untimed')children.push(node('p',{class:'muted'},'지금 채점하거나 마지막에 한꺼번에 채점할 수 있습니다. 채점한 답은 이 연습에서 바꿀 수 없습니다.'),actions(button(attempt?(item.practicalTask?'답안 확정 완료':'채점 완료'):item.practicalTask?(s.config.feedbackAfter==='end'?'이 답안 확정':'답안 확정하고 해설 보기'):s.config.feedbackAfter==='end'?'이 답 채점':'채점하고 해설 보기',event=>gradeCurrentAnswer(item,event.currentTarget),{id:'grade-answer','aria-disabled':String(!!attempt)})),node('div',{id:'grading-feedback'},...gradingFeedback(item)));
  const flag=node('input',{id:'flag-question',type:'checkbox',disabled:state.storageFailed,checked:!!s.flags[item.instanceId]});flag.addEventListener('change',()=>edit(current=>{current.flags[item.instanceId]=flag.checked;return current;}).catch(()=>{}));children.push(node('label',{for:'flag-question'},flag,'나중에 다시 보기 표시'),actions(button('이전 문항',()=>moveQuestion(s.currentIndex-1),{disabled:s.currentIndex===0,class:'secondary'}),s.currentIndex===s.items.length-1?button('풀이 마치기',renderFinish):button('다음 문항',()=>moveQuestion(s.currentIndex+1)),button('문제 목록',renderQuestionList,{class:'secondary'})),actions(button('제출·종료',()=>renderFinish(),{class:'secondary'}),button(s.config.mode==='timed'?'저장하고 나가기 (시간은 계속 흐름)':'저장하고 나중에 이어 풀기',saveAndLeave,{class:'secondary'})));
  screen(heading,...children.filter(Boolean));
}
// Grade feedback is an action event, not a render side effect. Keep the invoking
// button attached and focusable; neither document title nor view heading changes.
function gradingFeedback(item){
  const s=state.session,attempt=s.attempts.find(a=>a.instanceId===item.instanceId);if(!attempt)return [];
  const content=[node('p',{class:'badge'},item.practicalTask?'답안 확정 · 코드·평가 서술 미채점 · 답 변경 불가':'채점 완료 · 답 변경 불가')];
  if(!canShowExplanation(s,item))content.push(node('p',{},'해설은 연습을 종료한 뒤 확인할 수 있습니다.'));
  else if(s.revealed[item.instanceId])content.push(renderExplanation(item,s.answers[item.instanceId]));
  else content.push(button('해설 보기',()=>edit(current=>revealExplanation(current,item.instanceId),{render:true}),{class:'secondary'}));
  return content;
}
function updateGradedQuestion(item,control){
  control.textContent=item.practicalTask?'답안 확정 완료':'채점 완료';control.setAttribute('aria-disabled','true');
  for(const el of $('main').querySelectorAll('.answer-options input, .answer-part input, .answer-part textarea, #free-response'))el.disabled=true;
  const s=state.session;$('session-progress').textContent=`${typeLabel(s.config.type)} · 시간 제한 없음 · ${item.testOnly?'체험용 테스트 문항':'일반 학습 문항'} · ${s.attempts.length}/${s.items.length}문항 채점 완료`;
  $('grading-feedback').replaceChildren(...gradingFeedback(item));
}
function gradeOutcomeMessage(s,item){
  const attempt=s.attempts.find(a=>a.instanceId===item.instanceId);if(!attempt)return '';
  const number=s.items.findIndex(q=>q.instanceId===item.instanceId)+1;
  return canShowExplanation(s,item)?`${number}번 문항. ${itemJudgement(attempt.grade.status)}${attempt.grade.status==='partial'?` ${attempt.grade.maxPoints}점 중 ${attempt.grade.points}점입니다.`:''}`:`${number}번 문항 채점을 마쳤습니다. 정답과 해설은 연습 종료 후 확인할 수 있습니다.`;
}
async function gradeCurrentAnswer(item,control){
  const initial=state.session;if(item.type!=='written')return;if(state.grading||initial?.status!=='active'||initial.config.mode!=='untimed'||initial.items[initial.currentIndex]?.instanceId!==item.instanceId||!control?.isConnected||initial.attempts.some(a=>a.instanceId===item.instanceId))return;
  const generation=state.openGeneration,sessionId=initial.sessionId;
  const isCurrent=()=>state.openGeneration===generation&&!state.leaving&&!state.opening&&!state.transitioning&&state.session?.sessionId===sessionId&&state.session.status==='active'&&state.session.items[state.session.currentIndex]?.instanceId===item.instanceId&&control.isConnected;
  state.grading=true;control.setAttribute('aria-disabled','true');
  const answerInputs=[...$('main').querySelectorAll('.answer-options input, .answer-part input, .answer-part textarea, #free-response')];for(const input of answerInputs)input.disabled=true;
  try{
    await edit((current,now)=>{const confirmed=confirmAnswer(current,item.instanceId,now);return canShowExplanation(confirmed,item)?revealExplanation(confirmed,item.instanceId,now):confirmed;});
    if(!isCurrent())return;
    updateGradedQuestion(item,control);
    const s=state.session,attempt=s.attempts.find(a=>a.instanceId===item.instanceId);
    if(attempt)announce(gradeOutcomeMessage(s,item),{isCurrent});
  }finally{state.grading=false;if(isCurrent()&&!state.session.attempts.some(a=>a.instanceId===item.instanceId)){control.setAttribute('aria-disabled','false');if(!state.storageFailed)for(const input of answerInputs)input.disabled=false;}}
}
async function moveQuestion(index){await edit(current=>{if(index>=0&&index<current.items.length)current.currentIndex=index;return current;},{render:true});}
async function withSavedAnswers(render){
  if(hasRetiredPractical(state.session))return renderRetiredSession(state.session);if(hasHistoricalPractical(state.session))return renderHistoricalPractical(state.session);
  const generation=++state.openGeneration;state.transitioning=generation;
  try{await state.queue;if(generation!==state.openGeneration)return;if(state.storageFailed){showError(new Error('최신 답안을 저장하지 못했습니다. 먼저 저장을 재시도하거나 긴급 백업하세요.'));return;}if(state.session?.status!=='active')return;return render();}
  finally{if(state.transitioning===generation)state.transitioning=false;}
}
async function renderQuestionList(){return withSavedAnswers(()=>{const s=state.session;rememberRoute('session',{id:s.sessionId,view:'list'});screen('문제 목록',node('p',{},isUnscoredPracticalSession(s)?'답은 자동 저장됩니다. 과제를 골라 확인하거나 저장한 답안으로 연습을 마치세요.':'답은 자동 저장됩니다. 문항을 골라 확인하거나 선택한 답을 채점하고 연습을 마치세요.'),node('ol',{class:'list-buttons'},s.items.map((item,i)=>node('li',{},button(`${i+1}. ${subjectName(item.subjectId)} · ${s.attempts.some(a=>a.instanceId===item.instanceId)?'확정':isAnswered(item,s.answers[item.instanceId])?'응답 있음':'미응답'}${s.flags[item.instanceId]?' · 다시 보기 표시':''}`,()=>moveQuestion(i),{class:'secondary'})))),actions(button('현재 문항으로 돌아가기',renderSession),button('풀이 마치기',renderFinish,{class:'secondary'})));});}
function renderExplanation(item,answer){if(isUnscoredPractical(item))return node('section',{'aria-label':'실기 학습 안내'},node('p',{},item.explanation),practicalLearningActions(state.session,item));const result=grade(item,answer);const box=node('section',{class:'feedback','aria-label':'문항 해설'},node('h3',{},itemJudgement(result.status)),node('p',{},item.explanation));if(item.type==='written'){
  box.append(node('p',{},`정답: ${item.options.find(o=>o.optionId===item.correctOptionId)?.content}`));
  if(item.explanationMode==='components') {
    box.append(node('h4',{},'구성 항목별 해설'),node('ol',{class:'component-explanations'},item.explanationItems.map(part=>node('li',{},node('strong',{class:'answer-text'},part.label),node('p',{class:'answer-text'},`결과: ${part.result}`),node('p',{class:'answer-text'},part.explanation)))));
  } else {
    box.append(node('ol',{},item.options.map(o=>node('li',{},node('strong',{},`${o.content} · ${o.optionId===item.correctOptionId?'정답 선택지':'오답 선택지'}`),optionExplanationParagraphs(o,item).map(p=>node('p',{},p.label?`${p.label}: ${p.text}`:p.text))))));
  }
}else{box.append(node('p',{},result.maxPoints?`고정 답안 점수 ${result.points} / ${result.maxPoints}점. 코드와 평가 서술은 미채점입니다.`:'자동 채점 항목이 없습니다. 코드와 평가 서술은 미채점이며 참고 답안과 직접 비교할 수 있습니다.'),node('ul',{},item.parts.filter(p=>!['code','inspection'].includes(p.kind)).map(p=>node('li',{},node('strong',{},`${p.prompt} · ${result.parts.find(g=>g.partId===p.partId).points}/${p.points}점`),node('p',{},`허용 답: ${p.kind==='text'?p.accepted.map(x=>JSON.stringify(x)).join(' 또는 '):selectedChoiceTexts(p,p.correct).join(' / ')}`),node('p',{},p.explanation)))),button('전체 모범 답안 별도 화면에서 열기',()=>renderPracticalDetail(item,'reference',{returnView:state.route?.args?.view==='review'?'review':'session',openerId:'open-reference'}),{id:'open-reference',class:'secondary'}));}
  const explanationCode=item.type==='written'?renderMaterials(item,'explanation'):null;if(explanationCode)box.append(explanationCode);
  box.append(node('p',{class:'muted'},`적용 기준: ${item.standardVersion} · 예상 난도: ${item.difficulty}`),node('h4',{},'근거'),node('ul',{},item.sources.map(source=>node('li',{},node('a',{href:source.url,target:'_blank',rel:'noopener noreferrer'},`${source.title} (새 탭)`),node('p',{},`${source.version} · ${source.location} · 확인 ${source.checkedAt}`),node('p',{},source.evidence)))));return box;
}
async function finishPractice(){
  if(state.finishing||state.session?.status!=='active')return;state.finishing=true;
  try{await edit((current,now)=>submitSelectedAnswers(current,now));}finally{state.finishing=false;}
}
async function renderFinish(){return withSavedAnswers(()=>{rememberRoute('session',{id:state.session.sessionId,view:'finish'});const s=state.session;if(isUnscoredPracticalSession(s))return renderPracticalFinish(s);const answered=s.items.filter(item=>isAnswered(item,s.answers[item.instanceId])).length,confirmed=s.attempts.length,remaining=s.items.filter(item=>!s.attempts.some(a=>a.instanceId===item.instanceId)&&isAnswered(item,s.answers[item.instanceId])).length;
  screen('연습을 마칠까요?',node('section',{class:'start-panel'},node('h3',{},'제출 전 확인'),node('p',{},`전체 ${s.items.length}문항 · 답 입력 ${answered}개 · 미응답 ${s.items.length-answered}개${s.config.mode==='untimed'?` · 이미 채점 ${confirmed}개 · 이번에 채점할 답 ${remaining}개`:''}`),node('p',{},s.config.mode==='timed'?'제출하면 미응답을 포함해 최종 채점합니다. 확인하는 동안에도 제한 시간은 계속 흐릅니다.':'제출하면 아직 채점하지 않은 선택·입력 답안을 한꺼번에 채점합니다. 이미 채점한 답은 유지됩니다. 미응답은 결과에서 별도로 표시합니다.'),actions(button(s.config.mode==='timed'?'최종 제출하고 결과 보기':'선택한 답 채점하고 종료',()=>finishPractice()),button('취소하고 계속 풀기',renderSession,{class:'secondary'}))),actions(button('문제 목록에서 답 확인',renderQuestionList,{class:'secondary'}),button(s.config.mode==='timed'?'저장하고 나가기 (시간은 계속 흐름)':'저장하고 나중에 이어 풀기',saveAndLeave,{class:'secondary'})),helpDetails('채점하지 않고 연습 종료',node('p',{},'선택한 임시 답은 보존하지만 완료 성적을 만들지 않습니다. 종료하면 이 연습을 이어서 풀 수 없습니다.'),button('연습 종료 (이어서 풀 수 없음)',()=>{if(!window.confirm('완료 성적 없이 이 연습을 종료합니다. 답안은 보존되지만 이어서 풀 수 없습니다. 종료할까요?'))return;return edit((current,now)=>finalize(current,'abandoned',now));},{class:'danger'})));
});}
function renderExtend(){if(hasRetiredPractical(state.session))return renderRetiredSession(state.session);if(hasHistoricalPractical(state.session))return renderHistoricalPractical(state.session);rememberRoute('session',{id:state.session.sessionId,view:'extend'});const input=node('input',{id:'extend-minutes',type:'number',min:1,max:1440,value:10});screen('제한 시간 연장',node('p',{},'진행 중에도 시간은 계속 흐릅니다. 연장 사실을 기록하고 공식 구성 모의 기준과 구분합니다.'),labelInput('추가할 시간 (분)',input),actions(button('연장 적용',async()=>{await edit((s,now)=>extendTime(s,Number(input.value),now),{render:true});if(state.session?.status==='active')announce(`제한 시간을 ${Number(input.value)}분 연장했습니다.`);}),button('취소',renderSession,{class:'secondary'})));}
async function convertPractice(){
  if(state.converting||state.leaving||state.opening||state.transitioning)return;
  const generation=state.openGeneration;state.converting=true;const controls=[$('convert-apply'),$('convert-cancel')].filter(Boolean);controls.forEach(el=>el.disabled=true);
  try{
    const operation=state.queue.then(async()=>{const previous=state.session;if(!previous||previous.status!=='active')throw new Error('전환할 시간제 연습이 없습니다.');const converted=await state.store.convert(previous.sessionId,previous.revision,s=>convertToUntimed(s,crypto.randomUUID(),nowState(s).now));if(state.session?.sessionId===previous.sessionId)state.session=converted.old;return converted;});
    state.queue=operation.catch(()=>{});const converted=await operation;
    if(generation===state.openGeneration&&!state.leaving)await openSession(converted.next.sessionId);
    announce('답안을 보존하고 무제한 연습으로 전환했습니다. 홈에서도 이어 풀 수 있습니다.');
  }finally{state.converting=false;controls.forEach(el=>el.disabled=false);}
}
function renderConvert(){if(hasRetiredPractical(state.session))return renderRetiredSession(state.session);if(hasHistoricalPractical(state.session))return renderHistoricalPractical(state.session);rememberRoute('session',{id:state.session.sessionId,view:'convert'});screen('무제한 학습으로 전환',node('p',{},isUnscoredPracticalSession(state.session)?'현재 시간제는 전환 상태로 종료하고 저장한 답안을 새 무제한 연습으로 넘깁니다. 원래 시간 기록과 답안은 보존합니다.':'현재 시간제는 전환 상태로 종료하며 시간제 성적을 만들지 않습니다. 임시 답안을 새 무제한 연습으로 넘깁니다. 이후 채점한 답은 도움 허용 연습으로 분리됩니다.'),actions(button('전환하고 계속 풀기',convertPractice,{id:'convert-apply'}),button('취소',()=>{if(!state.converting)renderSession();},{id:'convert-cancel',class:'secondary'})));}
function answerSummary(item,answer){if(item.type==='written')return item.options.find(o=>o.optionId===answer)?.content||'미응답';return item.parts.map(p=>`${p.prompt}: ${practicalPartText(p,answer?.[p.partId])}`).join('\n');}
function renderPracticalFinish(s){
  screen('연습을 마칠까요?',node('section',{class:'start-panel'},node('h3',{},'저장한 답안 확인'),node('p',{},practicalProgressText(s)),node('p',{},s.config.mode==='timed'?'저장한 답안으로 연습을 마칩니다. 확인하는 동안에도 제한 시간은 계속 흐릅니다.':'저장한 답안으로 연습을 마칩니다. 종료한 답안은 기록에서 읽고 모범 답안과 비교할 수 있습니다.'),actions(button('답안 저장하고 연습 마치기',()=>finishPractice()),button('취소하고 계속 풀기',renderSession,{class:'secondary'}))),actions(button('문제 목록에서 답 확인',renderQuestionList,{class:'secondary'}),button(s.config.mode==='timed'?'저장하고 나가기 (시간은 계속 흐름)':'저장하고 나중에 이어 풀기',saveAndLeave,{class:'secondary'})));
}
function renderPracticalResult(s){
  state.section='history';state.session=s;rememberRoute('session',{id:s.sessionId});
  const children=[node('p',{},`실기 · ${s.config.mode==='timed'?'시간제':'시간 제한 없음'} · ${sessionContentSummary(s).label} · ${statusName[s.status]}`),node('p',{},`문제 은행 ${s.bankVersion} · 시작 ${date(s.startedAt||s.createdAt)}`),node('h3',{},'답안과 학습 진행'),node('p',{},practicalProgressText(s)),node('p',{},'코드와 점검 답안을 보존했습니다. 항목의 응답 여부는 내용의 완성도나 정확성을 뜻하지 않습니다.')];
  if(s.config.mode==='timed')children.push(node('p',{},`설정 제한 시간 ${s.config.minutes}분 · 수행 시간 ${Math.round((s.elapsedMs||0)/1000)}초 · 종료 이유 ${statusName[s.status]}`),...(s.status==='expired'?[node('p',{},`만료 시각 ${date(s.expiresAt)} · 실제 확인 시각 ${date(s.observedAt)}`)]:[]),node('p',{class:'muted'},s.clockTrusted?'시간 기록 신뢰: 정상 범위. 브라우저 시계 기반입니다.':'시계 이상 감지: 시간 신뢰 낮음.'));
  if(s.recoveryDraft)children.push(node('p',{class:'notice'},'마감 전에 저장하지 못한 입력을 별도 복구 초안으로 보존했습니다.'),button('복구 초안 내려받기',()=>download('접근성-실기-복구초안.json',JSON.stringify(s.recoveryDraft,null,2),'application/json')));
  children.push(node('h3',{},'과제별 저장 답안과 모범 답안'),node('ol',{class:'list-buttons'},s.items.map((item,index)=>node('li',{},button(`${index+1}. ${item.practicalTask?.title||'실기 과제'} · ${isAnswered(item,s.answers[item.instanceId])?'응답 있음':'미응답'}`,()=>renderReview(s,item),{class:'secondary'})))));
  const retry=state.bank?quickConfig(state.bank,'practical',state.sessions,{...s.config,pool:'all',kind:'practice'}):null;
  children.push(actions(button('같은 범위로 새 실기 연습',()=>leave(()=>startPractice(retry)),{disabled:!retry?.count}),button('실기 연습 조건 바꾸기',()=>leave(()=>renderSetup('practical',{...s.config,pool:'all',kind:'practice'})),{class:'secondary',disabled:!state.bank}),button('학습 기록으로',()=>leave(renderHistory),{class:'secondary'}),homeLink()));
  screen('실기 학습 기록',...children);
}
function renderPracticalReview(s,item){
  if(!canShowExplanation(s,item))return renderSession();state.session=s;rememberRoute('session',{id:s.sessionId,view:'review',item:item.instanceId});
  screen(`저장된 실기 답안: ${item.practicalTask?.title||item.questionId}`,node('p',{},`개정판 ${item.revision} · 은행 ${s.bankVersion}`),renderQuestionStem(item),renderMaterials(item),node('h3',{},'저장된 사용자 답안'),node('pre',{class:'answer-text'},answerSummary(item,s.answers[item.instanceId])),practicalLearningActions(s,item),actions(button(s.status==='active'?'풀이로 돌아가기':'학습 기록으로 돌아가기',()=>s.status==='active'?renderSession():renderResult(state.session),{class:'secondary'})));
}
async function renderResult(s){if(hasRetiredPractical(s))return renderRetiredSession(s);if(hasHistoricalPractical(s))return renderHistoricalPractical(s);if(isUnscoredPracticalSession(s))return renderPracticalResult(s);state.section='history';state.session=s;rememberRoute('session',{id:s.sessionId});const result=s.result||sessionResult(s),completed=['submitted','expired'].includes(s.status);const children=[node('p',{},`${s.config.type==='written'?'필기':'실기'} · ${s.config.mode==='timed'?'시간제':'무제한'} · ${sessionContentSummary(s).label} · 종료: ${statusName[s.status]}`),node('p',{},`문제 은행 ${s.bankVersion} · 시작 ${date(s.startedAt||s.createdAt)}`)];
  if(s.recoveryDraft)children.push(node('p',{class:'notice'},'저장 실패 당시 입력을 별도 복구 초안으로 보존했습니다. 이 초안은 마감 전에 저장되지 않아 점수에 포함하지 않았습니다.'),button('미채점 복구 초안 내려받기',()=>download('접근성-미채점-복구초안.json',JSON.stringify(s.recoveryDraft,null,2),'application/json')));
  const content=sessionContentSummary(s);if(content.notice)children.push(node('p',{class:'notice'},content.notice));
  if(!completed)children.push(node('p',{},s.status==='converted'?'이 시간제는 무제한으로 전환했습니다. 시간제 성적을 만들지 않았습니다.':'이 연습은 종료되어 이어서 풀 수 없습니다. 답안과 이미 채점한 풀이를 보존했으며 완료 성적은 만들지 않았습니다.'));
  else {children.push(node('h3',{},'결과 요약'),node('p',{},`전체 ${result.total}문항 · 정답/만점 ${result.correct} · 오답/0점 ${result.wrong} · 부분점수 ${result.partial} · 미응답 ${result.unanswered}${result.ungraded?' · 미채점 응답 '+result.ungraded:''}`));if(s.config.mode==='untimed')children.push(node('p',{},`채점한 풀이 ${s.attempts.length}개, 미응답·이전 미확정 ${result.unconfirmed}개. 답을 내지 않은 문항과 이전 버전에서 확정하지 않은 답은 학습 시도 통계에 넣지 않습니다.`));children.push(node('p',{},result.ungraded?`자동 채점 문항의 정답률 ${fmt(result.accuracy)}. 미채점 코드·평가 응답 ${result.ungraded}개는 정답률에서 제외합니다.`:`응답한 문항의 정답률 ${fmt(result.accuracy)} (정답 ${result.correct} / 실제 응답 ${result.answered})`),node('p',{},result.score===null&&s.items.some(item=>item.practicalTask)?'자동 채점할 답안이 없어 점수를 계산하지 않습니다. 저장된 코드·평가 응답은 아래에서 확인할 수 있습니다.':`전체 채점 대상 기준 점수 ${fmt(result.score)} (${result.points} / ${result.maxPoints}점)`));if(s.config.type==='practical')children.push(node('p',{},'자유 서술 답안은 모두 미채점입니다. 고정 답안형의 점수로 실제 서술 능력이나 공식 합격을 판단하지 않습니다.'));children.push(node('h3',{},'과목별 결과'),node('ul',{},Object.entries(result.bySubject).map(([id,r])=>node('li',{},`${subjectName(id)}: 정답/만점 ${r.correct}, 오답/0점 ${r.wrong}, 부분점수 ${r.partial}, 미응답 ${r.unanswered}${r.ungraded?' · 미채점 '+r.ungraded:''}${r.maxPoints?' · '+r.points+'/'+r.maxPoints+'점':r.ungraded?' · 자동 점수 없음':' · 0/0점'}`))));if(result.mockEligible)children.push(node('p',{class:'notice'},`앱 모의 기준 ${result.mockMet?'충족':'미충족'}: 과목별 40점 이상과 평균 60점 이상을 함께 확인합니다. 공식 합격 판정은 아닙니다.`));}
  if(s.config.mode==='timed')children.push(node('p',{},`설정 제한 시간 ${s.config.minutes}분 · 수행 시간 ${Math.round((s.elapsedMs||0)/1000)}초 · 종료 이유 ${statusName[s.status]}`),node('p',{class:'muted'},s.status==='expired'?`만료 시각 ${date(s.expiresAt)} · 실제 확인 시각 ${date(s.observedAt)}`:''),node('p',{class:'muted'},s.clockTrusted?'시간 기록 신뢰: 정상 범위. 브라우저 시계 기반이며 공식 시험 시계가 아닙니다.':'시계 이상 감지: 시간 신뢰 낮음. 속도 통계에서 제외합니다.'),...(s.timingChanges.length?[node('p',{},'연습 도중 시간 설정을 변경했습니다. 공식 구성 모의 기준과 구분합니다.')]:[]));
  const retry=state.bank?quickConfig(state.bank,s.config.type,state.sessions,{...s.config,pool:'all',kind:'practice'}):null,retrySelection=retry?practiceSelection(state.bank,retry,state.sessions):null,wrong=reviewEntries([s]);
  children.push(node('section',{class:'next-steps'},node('h3',{},'다음 학습'),actions(button(wrong.length?`이번 세트 오답·부분점수 ${wrong.length}개 복습`:'이번 세트 복습 대상 확인',()=>leave(()=>renderWrong(s.sessionId)),{disabled:!wrong.length}),button(retry?.count?`같은 범위 ${retry.count}문항 다시 시작${retry.mode==='timed'?` (${retry.minutes}분 시간제)`:''} · ${retrySelection.testOnly?'체험용 테스트':'일반 학습'}`:'같은 범위 문항 준비 중',()=>leave(()=>startPractice(retry)),{class:'secondary',disabled:!retry?.count}),button('연습 조건 바꾸기',()=>leave(()=>renderSetup(s.config.type,{...s.config,pool:'all',kind:'practice'})),{class:'secondary',disabled:!state.bank}))),node('h3',{},'문항별 답안과 해설'),node('ol',{class:'list-buttons'},s.items.map((item,i)=>{const a=s.attempts.find(a=>a.instanceId===item.instanceId);return node('li',{},button(`${i+1}. ${subjectName(item.subjectId)} · ${item.testOnly?'체험용 테스트':'일반 학습'} · ${a?outcomeName[a.grade.status]:'미응답 / 이전 미확정'}${s.revealed[item.instanceId]?' · 해설 열람':''}`,()=>{state.reviewReturn=null;return renderReview(s,item);},{class:'secondary'}));})),actions(button('전체 오답 목록',()=>leave(()=>renderWrong()),{class:'secondary'}),button('학습 기록으로',()=>leave(renderHistory),{class:'secondary'}),homeLink()));
  screen('학습 결과',...children);const corrections=state.bank?.corrections||[];if(corrections.length){const adjusted=await adjustedResult(s,corrections);if(state.session?.sessionId===s.sessionId&&state.view==='학습 결과'&&adjusted.changes.length)$('main').append(node('section',{class:'notice'},node('h3',{},'현재 기준 조정 결과'),node('p',{},`당시 결과는 위에 보존했습니다. 현재 기준에서 ${adjusted.excluded}문항 제외, ${adjusted.result.points}/${adjusted.result.maxPoints}점입니다.`),node('ul',{},adjusted.changes.map(c=>node('li',{},c.reason)))));}
}
async function renderReview(s,item){if(hasRetiredPractical(s))return renderRetiredSession(s);if(hasHistoricalPractical(s))return renderHistoricalPractical(s);if(isUnscoredPractical(item))return renderPracticalReview(s,item);const generation=++state.openGeneration;if(!canShowExplanation(s,item))return renderSession();rememberRoute('session',{id:s.sessionId,view:'review',item:item.instanceId});if(!s.revealed[item.instanceId]){if(s.status==='active'){await edit(current=>revealExplanation(current,item.instanceId));if(generation!==state.openGeneration)return;s=state.session;}else s=await state.store.update(s.sessionId,s.revision,current=>revealExplanation(current,item.instanceId));}if(generation!==state.openGeneration)return;state.session=s;await refreshSessions();if(generation!==state.openGeneration)return;const answer=s.answers[item.instanceId];screen(`문항 해설: ${item.questionId}`,node('p',{},`${item.testOnly?'테스트 시드':'학습 문항'} · 당시 개정판 ${item.revision} · 은행 ${s.bankVersion}`),renderQuestionStem(item),renderMaterials(item),node('h3',{},'저장된 사용자 답안'),node('p',{class:'answer-text'},answerSummary(item,answer)),...(item.type==='practical'&&!item.practicalTask?[node('h3',{},'자유 서술 답안 · 미채점'),node('p',{class:'answer-text'},answer?.freeResponse||'작성하지 않았습니다.')]:[]),renderExplanation(item,answer),...(item.type==='practical'?[button('외부 AI용 자료 미리보기',()=>renderPrompt(item))]:[]),actions(button(state.reviewReturn?'오답 목록으로 돌아가기':s.status==='active'?'풀이로 돌아가기':'결과로 돌아가기',()=>state.reviewReturn?leave(()=>renderWrong(state.reviewReturn==='all'?null:state.reviewReturn)):s.status==='active'?renderSession():renderResult(state.session),{class:'secondary'})));}
async function renderPrompt(item,options={}){
  const generation=++state.openGeneration;await state.queue;if(generation!==state.openGeneration)return;
  const s=state.session;if(hasRetiredPractical(s))return renderRetiredSession(s);if(hasHistoricalPractical(s))return renderHistoricalPractical(s);if(s.status==='prepared'||s.config.mode==='timed'&&s.status==='active')throw new Error('연습 시작 전이나 시간제 종료 전에는 사용할 수 없습니다.');
  if(s.status==='active'&&!s.exported[item.instanceId])await edit(current=>{current.exported[item.instanceId]=true;current.exposureEvents??=[];current.exposureEvents.push({key:`${item.templateId}@${item.learningGoalRevision}`,kind:'prompt',at:Date.now()});return current;});if(generation!==state.openGeneration)return;
  const referenceAllowed=canShowExplanation(state.session,item),saved=state.promptOptions?.[item.instanceId]||{},settings={...saved,...options};
  const format=select('prompt-format',[['independent','독립 평가용: 참고 정답·평가 기준 미포함'],...(referenceAllowed?[['reference','기준 비교용: 참고 정답과 평가 기준 포함']]:[])],referenceAllowed?(settings.format||'reference'):'independent'),blank=node('input',{id:'blank-answer',type:'checkbox',checked:!!settings.blank});
  const read=()=>({format:format.value,blank:blank.checked});
  const update=()=>{(state.promptOptions??={})[item.instanceId]=read();state.route={name:'session',args:{id:state.session.sessionId,view:'prompt',item:item.instanceId,...read()}};history.replaceState({examRoute:state.route},'', '#session');};
  const prompt=()=>createPrompt(state.session,item,{includeReference:format.value==='reference',blank:blank.checked});
  const open=()=>renderPracticalDetail(item,'prompt-full',{...read(),returnView:'prompt',openerId:'open-prompt-full'});
  const copyPrompt=async()=>{const text=prompt();try{if(!navigator.clipboard?.writeText)throw new Error('clipboard unavailable');await navigator.clipboard.writeText(text);announce('클립보드에 복사했습니다.');}catch{await open();const area=$('practical-detail-text');if(area){area.focus();area.select();announce('자동 복사가 되지 않았습니다. 전체 프롬프트를 선택했습니다. Ctrl+C로 복사하거나 파일로 내려받으세요.');}}};
  format.addEventListener('change',update);blank.addEventListener('change',update);
  rememberRoute('session',{id:s.sessionId,view:'prompt',item:item.instanceId,...read()});
  screen('외부 AI용 자료 준비',node('p',{},'자료 구성을 고른 뒤 전체 프롬프트를 별도 화면에서 확인하거나 복사·내려받으세요. 긴 공통 자료와 사용자 답안을 생략하지 않습니다.'),node('p',{class:'notice'},'앱은 AI에 전송하지 않습니다. 외부 서비스에 붙여 넣기 전에 개인정보·회사 정보·비밀키·비공개 코드를 제거하세요. AI의 판단은 참고이며 답안에 대한 질적 검토를 돕습니다.'),...(!referenceAllowed?[node('p',{},'채점 전이나 해설 공개 전에는 문제 풀이용 자료만 포함합니다. 참고 정답·평가 기준·해설 코드는 해설 공개 시점부터 선택할 수 있습니다.')]:[]),node('p',{},'독립 평가가 필요하면 정답 미포함 버전을 별도 대화에서 먼저 사용하세요. 정답 포함 프롬프트 안의 지시만으로 블라인드 평가를 보장할 수 없습니다.'),labelInput('평가 자료 구성',format),node('label',{for:'blank-answer'},blank,'현재 답안 대신 빈 답안 영역 넣기'),actions(button('전체 프롬프트 별도 화면에서 열기',open,{id:'open-prompt-full'}),button('프롬프트 복사',copyPrompt),button('프롬프트 텍스트 내려받기',()=>download(`${item.questionId}-AI-연습.txt`,prompt())),button('돌아가기',()=>state.session.status==='active'?renderSession():renderReview(state.session,item),{class:'secondary'})));
}
async function renderPracticalDetail(item,view,options={}){
  const generation=++state.openGeneration;await state.queue;if(generation!==state.openGeneration)return;
  let s=state.session;if(hasRetiredPractical(s))return renderRetiredSession(s);if(hasHistoricalPractical(s))return renderHistoricalPractical(s);const fullReference=view==='reference'||options.format==='reference';
  if(item.type!=='practical'||s.status==='prepared'||s.config.mode==='timed'&&s.status==='active')throw new Error('연습 시작 전이나 시간제 종료 전에는 사용할 수 없습니다.');
  if(fullReference&&!canShowExplanation(s,item))throw new Error('전체 모범 답안은 해당 대문항의 해설 공개 시점부터 열 수 있습니다.');
  if(fullReference&&!s.revealed[item.instanceId]){
    if(s.status==='active')await edit(current=>revealExplanation(current,item.instanceId));
    else {const updated=await state.store.update(s.sessionId,s.revision,current=>revealExplanation(current,item.instanceId));if(generation!==state.openGeneration)return;state.session=updated;}
    if(generation!==state.openGeneration)return;s=state.session;
  }
  const origin={view:options.returnView||(s.status==='active'?'session':'review'),openerId:options.openerId||(view==='reference'?'open-reference':'open-prompt-full'),scrollY:options.scrollY??window.scrollY,...(options.format?{format:options.format,blank:!!options.blank}:{})};
  state.practicalDetailReturn={sessionId:s.sessionId,item:item.instanceId,...origin};
  rememberRoute('session',{id:s.sessionId,view,item:item.instanceId,...options,returnView:origin.view,openerId:origin.openerId,scrollY:origin.scrollY});
  const close=()=>closePracticalDetail(item,origin),title=`${view==='reference'?'전체 모범 답안':'전체 외부 AI 프롬프트'}: ${item.practicalTask?.title||item.questionId}`;
  const children=[node('p',{},`대문항 ${item.questionId} · 개정판 ${item.revision}. ${fullReference?'전체 모범 답안이 포함된 별도 화면입니다.':'참고 정답이 없는 독립 평가용 전문입니다.'} 닫으면 원래 화면으로 돌아갑니다.`),actions(button('닫기 · 원래 화면으로 돌아가기',close,{id:'close-practical-detail',class:'secondary'}))];
  if(view==='prompt-full'){
    const text=createPrompt(s,item,{includeReference:options.format==='reference',blank:!!options.blank}),area=node('textarea',{id:'practical-detail-text',readOnly:true,rows:22},text);
    children.push(labelInput('전체 프롬프트 · 원문',area),actions(button('프롬프트 복사',()=>copyText(text,area)),button('전체 선택 (수동 복사)',()=>{area.focus();area.select();}),button('프롬프트 텍스트 내려받기',()=>download(`${item.questionId}-AI-연습.txt`,text))));
  }else{
    children.push(node('h3',{},'문제 해설'),node('p',{class:'answer-text'},item.explanation),node('p',{class:'muted'},`적용 기준: ${item.standardVersion} · 예상 난도: ${item.difficulty}`),node('h3',{},'근거'),node('ul',{},item.sources.map(source=>node('li',{},node('a',{href:source.url,target:'_blank',rel:'noopener noreferrer'},`${source.title} (새 탭)`),node('p',{},`${source.version} · ${source.location} · 확인 ${source.checkedAt}`),node('p',{class:'answer-text'},source.evidence)))));
    children.push(...practicalReferenceContent(item),node('h3',{},'참고 기준'),isUnscoredPractical(item)?node('ul',{},item.rubric.map(row=>node('li',{},node('strong',{},row.criterion),node('p',{class:'answer-text'},row.description)))):node('pre',{class:'answer-text'},JSON.stringify(item.rubric,null,2)),renderMaterials(item,'explanation'));
  }
  children.push(actions(button('닫기 · 원래 화면으로 돌아가기',close,{class:'secondary'})));screen(title,...children);
}
async function closePracticalDetail(item,origin){
  // This route always follows its invoking screen, including browser Back/Forward.
  // The fallback also handles a route restored without a preceding history entry.
  if(history.state?.examRoute?.args?.view==='reference'||history.state?.examRoute?.args?.view==='prompt-full'){history.back();return;}
  await restoreRoute({name:'session',args:{id:state.session.sessionId,view:origin.view==='session'?undefined:origin.view,item:item.instanceId,format:origin.format,blank:origin.blank}});
}
async function renderHistory(){const generation=++state.openGeneration;state.section='history';rememberRoute('history');await refreshSessions();if(generation!==state.openGeneration)return;const latest=[...state.sessions].sort((a,b)=>b.createdAt-a.createdAt)[0];const chosen=state.historyFilters||{mode:latest?.config.mode||'untimed',type:latest?.config.type||'written',test:historyClassification(state.sessions)};const mode=select('stats-mode',[['untimed','시간 제한 없음'],['timed','시간제']],chosen.mode),type=select('stats-type',[['written','필기'],['practical','실기']],chosen.type),test=select('stats-test',[['false','일반 학습 기록'],['true','체험용 테스트 기록']],chosen.test),stats=node('section',{id:'statistics'});
  const update=()=>{state.historyFilters={mode:mode.value,type:type.value,test:test.value};if(type.value==='practical'){const p=practicalStatistics(state.sessions,{mode:mode.value,testOnly:test.value==='true'});stats.replaceChildren(node('h3',{},'실기 답안과 학습 진행'),node('p',{},`학습 기록 ${p.sessions}개 · 완료 ${p.completedSessions}개 · 진행 중 ${p.activeSessions}개`),node('p',{},`${p.tasks}과제 중 답안 있음 ${p.answeredTasks}개 · ${p.parts}항목 중 응답 있음 ${p.answeredParts}개`),node('p',{},'응답 여부는 내용의 완성도나 정확성을 뜻하지 않습니다. 이전 실기 답안과 당시 결과는 위의 원본 보관 기록에서 확인하며 현재 실기 통계에 합산하지 않습니다.'));return;}const retiredSessionIds=new Set(state.sessions.filter(hasRetiredPractical).map(s=>s.sessionId));const st=statistics(state.sessions,{mode:mode.value,type:type.value,testOnly:test.value==='true',corrections:state.bank?.corrections||[]});const recent=st.recent.filter(a=>!retiredSessionIds.has(a.sessionId));stats.replaceChildren(...(st.ungraded?[node('p',{class:'notice'},`코드·평가 응답 ${st.ungraded}건은 미채점으로 보존하며 자동 정답률과 최초 성과에서 제외합니다.`)]:[]),node('h3',{},'선택 범위의 최초 시도'),node('p',{},`${st.first.count}건 · 정답/만점 ${st.first.correct}, 오답/0점 ${st.first.wrong}, 부분점수 ${st.first.partial}, 미응답 ${st.first.unanswered} · 응답 정답률 ${fmt(st.first.accuracy)}`),node('p',{},`재시도 ${st.retries.count}건 · 재시도 정답률 ${fmt(st.retries.accuracy)}. 도움을 열었거나 무제한으로 전환한 기록 ${st.assisted}건은 최초 성과에서 제외합니다.`),node('p',{},`학습한 고유 문항 ${st.uniqueQuestions}개 · 고유 학습 목표 ${st.uniqueGoals}개. 무효 정정으로 제외한 풀이 ${st.invalidExcluded}개. 선택지 순서 변경은 새로운 지식 문항으로 세지 않습니다.`),node('h4',{},'과목별 최초 시도'),node('ul',{},Object.entries(st.bySubject).map(([id,r])=>node('li',{},`${subjectName(id)}: ${r.correct}/${r.answered} 응답 정답, 미응답 ${r.unanswered} · ${fmt(r.accuracy)}`))),node('h4',{},'주제별 최초 시도'),node('ul',{},Object.entries(st.byTopic).map(([topic,r])=>node('li',{},`${topic}: ${r.correct}/${r.answered} 응답 정답 · ${fmt(r.accuracy)}`))),node('h4',{},'최근 확정 풀이'),recent.length?node('ul',{},recent.map(a=>node('li',{},`${a.questionId} · ${outcomeName[a.grade.status]} · ${date(a.confirmedAt)}${a.exportedBefore?' · 확정 전 평가 자료 열람':''}`))):node('p',{},'선택한 범위에 채점한 풀이가 없습니다. 다른 시간 방식·유형을 고르거나 저장된 연습 목록에서 이어서 풀어 보세요.'));
  };for(const el of[mode,type,test])el.addEventListener('change',update);screen('학습 기록',node('p',{},'이 브라우저에 저장된 연습과 성과를 확인합니다. 체험용 테스트 기록도 아래에서 볼 수 있습니다.'),node('p',{},'필기는 최초 시도 성과를, 실기는 저장한 답안과 학습 진행을 확인합니다. 시간제와 무제한, 체험용 테스트와 일반 학습은 따로 집계합니다.'),node('h3',{},'저장된 모든 연습 (통계 필터와 별도)'),state.sessions.length?node('ul',{class:'list-buttons'},[...state.sessions].sort((a,b)=>b.createdAt-a.createdAt).map(s=>node('li',{},sessionLink(s)))):node('p',{},'아직 저장된 연습이 없습니다. 홈에서 필기나 실기를 시작해 보세요.'),node('h3',{},'학습 통계'),node('div',{class:'grid'},labelInput('시간 방식',mode),labelInput('문제 유형',type),labelInput('콘텐츠 분류',test)),stats,homeLink());update();
}
async function checkUpdate(show=true){if(state.updating)return;state.updating=true;clearError();if(show)announce('새 문항이 있는지 확인하고 있습니다. 기존 기록은 변경하지 않습니다.');const updateButton=$('check-update');if(updateButton){updateButton.disabled=true;updateButton.textContent='업데이트 확인 중…';}const generation=state.openGeneration;try{const previous=state.bank?.bankVersion;state.bundle=await updateBank(state.store,new URL('./',document.baseURI));state.bank=serviceBank(state.bundle.bank);updateContentNotice();$('version').textContent=`앱 ${APP_VERSION} · 문제 은행 ${state.bank.bankVersion}`;if(show)announce(previous===state.bank.bankVersion?'새 문항 업데이트가 없습니다. 현재 문제 은행이 최신입니다.':'검증된 문제 은행을 저장했습니다. 새 연습부터 적용되며 진행 중 답안과 기록은 그대로입니다.');if(show&&generation===state.openGeneration)renderBank();}catch(error){showError(new Error(state.bank?`업데이트하지 못했습니다. 기존 문제 은행 ${state.bank.bankVersion}과 학습 기록은 그대로 사용할 수 있습니다. ${error.message}`:`문항을 불러오지 못했습니다. 기존 기록과 백업은 사용할 수 있습니다. ${error.message}`));if(!state.bank&&show&&generation===state.openGeneration)renderBank();}finally{state.updating=false;state.bankLoading=false;const button=$('check-update');if(button){button.disabled=false;button.textContent='새 문항 업데이트 확인';}}}
function renderBank(){state.section='bank';rememberRoute('bank');const bank=state.bank;const children=[node('p',{},'문항 업데이트는 새 연습부터 적용됩니다. 진행 중인 문제·답안·과거 결과는 바뀌지 않습니다.'),button(state.updating?'업데이트 확인 중…':'새 문항 업데이트 확인',()=>checkUpdate(true),{id:'check-update',disabled:!!state.updating}),homeLink()];if(bank){const cumulativeRegular=bank.questions.filter(q=>isPublishedQuestion(bank,q)&&!q.testOnly).length,selectableRegular=bank.questions.filter(q=>isNewSessionQuestion(bank,q)&&!q.testOnly).length;const counts=SUBJECTS.map(s=>({name:s.name,all:bank.questions.filter(q=>q.subjectId===s.id&&isNewSessionQuestion(bank,q)).length,learning:bank.questions.filter(q=>q.subjectId===s.id&&isNewSessionQuestion(bank,q)&&!q.testOnly).length}));children.push(node('h3',{},`현재 문제 은행 ${bank.bankVersion}`),node('p',{},`콘텐츠 릴리스 준비 시각 ${bank.releasedAt} · 출제기준 ${bank.syllabusVersion}`),node('p',{},state.bundle?.manifest?.finalRelease?'최종 동결 버전입니다. 새 문항의 정기 누적은 종료되었으며 학습은 계속할 수 있습니다.':'문제 은행 누적 기간의 미리보기입니다.'),node('p',{},`마지막 업데이트 확인 ${state.bundle?.checkedAt?date(state.bundle.checkedAt):'확인 기록 없음'}`),node('p',{},bank.changeSummary),node('p',{},`일반 학습 누적 ${cumulativeRegular}문항 · 새 연습 출제 가능 ${selectableRegular}문항. 기존 문제·기록·채점 결과는 보존됩니다.`),node('ul',{},counts.map(c=>node('li',{},`${c.name}: 출제 가능 ${c.all}개, 일반 학습용 ${c.learning}개`))),node('p',{},`실기 출제 가능 ${bank.questions.filter(q=>q.type==='practical'&&isNewSessionQuestion(bank,q)).length}개`),node('p',{class:'notice'},'100문항 모의시험은 과목마다 서로 다른 검토 완료 일반 학습 문항 20개가 필요합니다. 테스트 시드와 보기 조합 수는 여기에 포함하지 않습니다.'),node('h3',{},'갱신 마감'),node('p',{},`2026년 10월 17일 00:00 (대한민국 표준시), ${new Date(FREEZE_AT).toISOString()}. 공개 직전 마감 검사를 통과해야 새 문항을 배포합니다. 마감 전에 공개된 최종 파일은 마감 후에도 내려받고 학습할 수 있습니다.`),node('p',{},'이 정적 앱 자체가 인터넷을 조사하거나 문항을 생성하지 않습니다. 외부의 조사·검토·배포 절차에서 검증된 파일만 받습니다.'),node('h3',{},'출처와 권리'),node('ul',{},bank.sources.map(s=>node('li',{},node('a',{href:s.url,target:'_blank',rel:'noopener noreferrer'},`${s.title} (새 탭)`),node('p',{},`${s.version} · ${s.location} · 확인 ${s.checkedAt}`),node('p',{class:'muted'},s.rights)))));}else children.push(node('p',{},'검증된 문제 은행이 없습니다. 네트워크와 배포 파일을 확인해 주세요.'));screen('문제 은행',...children);}
function showBackupDownloads(sessions,title='기록 백업 내보내기'){const parts=partitionBackups(sessions);if(parts.length===1&&parts[0].restorable){download(parts[0].filename,parts[0].content,'application/json');return;}screen(title,node('p',{},`전체 ${sessions.length}세션을 ${parts.length}개 파일로 나눴습니다. 각 버튼을 눌러 개별 파일을 내려받으세요. 자동으로 여러 다운로드를 시작하지 않습니다.`),node('p',{},'복원 가능한 파일은 각각 10MB 이하·1000세션 이하입니다. 모든 파일을 차례로 합치기 방식으로 가져오면 됩니다. 세션 ID를 보존하며 이미 가져온 기록은 중복 추가하지 않습니다.'),...parts.map((part,index)=>node('section',{class:part.restorable?'card':'notice'},node('h3',{},`파일 ${index+1} / ${parts.length}: ${part.restorable?'복원 가능한 백업':'원문 보존 전용 · 현재 앱으로 복원 불가'}`),node('p',{},`${part.sessionCount}세션 · ${(part.byteLength/1024/1024).toFixed(2)}MB`),node('p',{},part.reason),button(part.restorable?`${index+1}번 백업 내려받기`:`${index+1}번 원문 보존 파일 내려받기 (가져오기 불가)`,()=>download(part.filename,part.content,'application/json')))),actions(button(state.storageFailed?'미저장 문제로 돌아가기':'백업 설정으로 돌아가기',()=>state.storageFailed?renderSession():renderManage(),{class:'secondary'})));}

async function renderManage(){const generation=++state.openGeneration;state.section='manage';rememberRoute('manage');await refreshSessions();if(generation!==state.openGeneration)return;const file=node('input',{id:'backup-file',type:'file',accept:'.json,application/json'}),importMode=select('import-mode',[['merge','합치기: 중복·충돌 ID는 기존 기록 유지'],['replace','교체: 현재 세션 이력을 모두 대체']],'merge'),warnings=node('input',{id:'timer-warning-setting',type:'checkbox',checked:state.settings.timerWarnings});warnings.addEventListener('change',async()=>{state.settings.timerWarnings=warnings.checked;try{await state.store.putMeta('settings',state.settings);announce('타이머 알림 설정을 저장했습니다.');}catch(e){showError(e);}});
  const importButton=button('백업 파일 검사',async()=>{const generation=state.openGeneration;const selected=file.files[0];if(!selected)throw new Error('먼저 JSON 백업 파일을 선택하세요.');if(selected.size>MAX_BACKUP_BYTES)throw new Error('백업 파일은 최대 10MB입니다.');const raw=await selected.text();if(generation!==state.openGeneration)return;const parsed=parseBackup(raw),replace=importMode.value==='replace';
    screen('백업 가져오기 확인',node('p',{},`파일: ${selected.name} · 검사 통과 ${parsed.sessions.length}개 연습 · 현재 기록 ${state.sessions.length}개`),node('p',{},replace?'교체하면 현재 브라우저의 연습과 답안을 모두 지우고 파일의 기록으로 바꿉니다. 백업하지 않은 현재 기록은 복구할 수 없습니다.':'합치면 현재 기록을 유지하고 새 기록만 추가합니다. 동일 ID나 내용이 다른 중복 ID는 현재 기록을 유지합니다.'),actions(button(replace?'현재 기록을 교체하고 가져오기':'현재 기록과 합치기',async event=>{if(replace&&!window.confirm(`현재 ${state.sessions.length}개 연습을 삭제하고 파일의 ${parsed.sessions.length}개로 교체합니다. 백업하지 않은 기록은 복구할 수 없습니다. 교체할까요?`))return;event.currentTarget.disabled=true;const generation=state.openGeneration;try{const result=await state.store.importSessions(parsed.sessions,replace);if(generation===state.openGeneration)await renderManage();announce(`${result.imported}개 연습을 가져왔습니다. 동일 기록 ${result.duplicates}개, 내용이 다른 중복 ID ${result.conflicts}개는 기존 기록을 유지했습니다.`);}catch(error){event.currentTarget.disabled=false;throw error;}}),button('취소하고 백업 설정으로',renderManage,{class:'secondary'})));
  });
  screen('백업과 설정',node('p',{id:'saved-count'},`이 브라우저에 저장된 연습 ${state.sessions.length}개. 파일로 백업하면 다른 브라우저에서도 가져올 수 있습니다. 자동 동기화는 지원하지 않습니다.`),homeLink(),node('h3',{},'내보내기'),node('p',{},'기록 파일에는 사용자 답안과 서술 내용이 들어갑니다. 개인정보나 회사 자료가 있다면 다른 사람에게 공유하기 전에 확인하세요.'),actions(button('전체 기록 JSON 내려받기',async()=>{await refreshSessions();showBackupDownloads(state.sessions);},{disabled:!state.sessions.length})),node('h3',{},'가져오기'),node('p',{},'UTF-8 JSON, 최대 10MB·1000세션. 모든 문항 스냅샷과 채점 결과를 먼저 검증합니다. 잘못된 파일은 부분 적용하지 않습니다.'),labelInput('백업 파일',file),labelInput('가져오기 방식',importMode),actions(importButton),node('h3',{},'시간 알림'),node('label',{for:'timer-warning-setting'},warnings,'10분·5분·1분 남음 알림 사용'),node('p',{},'설정 시간보다 긴 경고는 생략하며 남은 시간을 매초 읽지 않습니다. 남은 시간 확인 버튼은 언제나 사용할 수 있습니다.'),node('h3',{},'로컬 기록 삭제'),node('p',{},'브라우저와 앱에는 휴지통이 없습니다. 삭제 전 JSON 백업을 권장합니다.'),button('전체 세션 이력 삭제',async()=>{if(!window.confirm('모든 학습 세션과 답안을 영구 삭제합니다. 내려받은 백업이 없으면 복구할 수 없습니다. 삭제할까요?'))return;await state.store.clearSessions();await renderManage();announce('이 브라우저의 연습과 답안을 삭제했습니다. 내려받은 백업 파일은 지우지 않았습니다.');},{class:'danger'}),node('h3',{},'접근성 확인'),node('p',{},'키보드와 자동 검사를 보조 수단으로 사용합니다. Windows NVDA 수동 검증은 미실시이며 이 버전은 개발자 점검용 미리보기입니다. 화면 낭독기 단축키를 재정의하지 않습니다.'),node('a',{href:'./docs/NVDA-CHECKLIST.md',target:'_blank',rel:'noopener noreferrer'},'NVDA 수동 점검 목록 (새 탭)'));
}
function remainingText(ms){const seconds=Math.ceil((ms||0)/1000);return `남은 시간 ${Math.floor(seconds/60)}분 ${seconds%60}초`;}
let ticking=false;async function timerTick(){refreshSessionLinkLabels();if(ticking||state.leaving||state.opening||state.transitioning||state.converting||!state.session||hasRetiredPractical(state.session)||hasHistoricalPractical(state.session)||state.session.status!=='active'||state.session.config.mode!=='timed'||!state.editor?.acquired)return;ticking=true;try{const s=state.session,t=nowState(s);if($('remaining'))$('remaining').textContent=remainingText(t.remaining);if(t.expired){if(!state.storageFailed)await edit((current)=>finalize(current,'expired',t.now));else if(!state.warningKeys.has('expired-storage-failed')){state.warningKeys.add('expired-storage-failed');announce('제한 시간이 끝났습니다. 저장 실패로 확정하지 못했습니다. 미저장 입력을 먼저 백업하고 저장을 다시 시도하세요.');}return;}const thresholds=[600000,300000,60000];for(const value of thresholds){const key=`remaining-${value}`;if(s.config.minutes*60000>value&&t.remaining<=value&&!state.warningKeys.has(key)){state.warningKeys.add(key);await edit(current=>{if(!current.warnings.includes(key))current.warnings.push(key);return current;});if(state.settings.timerWarnings)announce(`제한 시간이 ${value/60000}분 이내로 남았습니다.`);}}if(!t.trusted&&s.clockTrusted){await edit(current=>{current.clockTrusted=false;return current;});announce('시스템 시계 차이가 감지되었습니다. 현재 탭은 단조 증가 시계를 사용하며 시간 신뢰를 낮게 표시합니다.');}}catch(error){if(state.reportedError!==error)showError(error);}finally{ticking=false;}}
window.addEventListener('pagehide',releaseEditor);document.addEventListener('visibilitychange',()=>{if(!document.hidden)timerTick();});window.addEventListener('beforeunload',event=>{if(state.storageFailed||state.inspectionRecovery){event.preventDefault();event.returnValue='';}});
async function bootstrap(){history.replaceState({examRoute:{name:'home',args:{}}},'', '#home');installNavigation();try{state.store=await openStore();const savedSettings=await state.store.meta('settings');state.settings={...state.settings,...savedSettings,writtenDifficultyLevel:isWrittenLevel(savedSettings?.writtenDifficultyLevel)?savedSettings.writtenDifficultyLevel:'all'};const cached=await state.store.meta('bank');if(cached){try{validateBank(cached.bank);state.bundle=cached;state.bank=serviceBank(cached.bank);updateContentNotice();}catch(error){showError(new Error('저장된 문제 은행이 손상되었습니다. 세션 스냅샷은 보존하며 새 은행을 확인합니다.'));}}await refreshSessions();for(const s of state.sessions.filter(s=>!hasRetiredPractical(s)&&!hasHistoricalPractical(s)&&s.status==='active'&&s.config.mode==='timed')){const t=timeState(s,Date.now());if(t.expired)await state.store.update(s.sessionId,s.revision,current=>finalize(current,'expired',t.now));}await renderHome();await checkUpdate(false);if(state.view==='무엇을 연습할까요?')await renderHome();$('version').textContent=`앱 ${APP_VERSION} · 문제 은행 ${state.bank?.bankVersion||'불러오지 못함'}`;setInterval(timerTick,1000);}catch(error){showError(error);screen('저장소를 사용할 수 없습니다',node('p',{},'초기 저장을 보장할 수 없어 연습을 시작하지 않았습니다. 기존 브라우저 데이터를 지우지 말고 비공개 창·저장 공간·사이트 설정을 확인하세요.'),button('다시 시도',()=>location.reload()));}}
bootstrap();

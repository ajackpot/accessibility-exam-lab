/** UI task contracts. Domain grading, saved schemas and immutable snapshots stay unchanged. */
export {WRITTEN_LEVEL_OPTIONS,writtenLevelDescription,writtenLevelLabel,isWrittenLevel} from './written-levels.js?v=m02-placement-001&copy=ux-001&concepts=ce03-20261110&placement=mp01-20261111&comparison=wk18-20261118c&research=iat26-20261214';
import {isUnscoredPracticalSession,hasHistoricalPractical,eligibleQuestions,isNewSessionQuestion,selectionGroupKey,SUBJECTS,confirmAnswer,finalize,isAnswered,timeState} from './domain.js?v=0.2.13&pool=priority-001&scope=e09-001&materials=m01-001&levels=m02-placement-001&issues=p02-001&concepts=ce03-20261110&placement=mp01-20261111&comparison=wk18-20261118c&research=iat26-20261214';
import {hasRetiredPractical,serviceBank} from './service-visibility.js?v=0.2.12';
export const typeLabel=type=>type==='written'?'필기':'실기';
export function practiceConfig(type,overrides={}) {
  return {type,subjectId:type==='written'?'all':'practical',mode:'untimed',kind:'practice',optionCount:5,count:type==='written'?5:1,minutes:30,pool:'all',family:'all',feedbackAfter:'confirm',...(type==='written'?{difficultyLevel:'all'}:{}),...overrides,...(type==='practical'?{practicalScope:'reformed'}:{})};
}
/** Defaults for an unedited setup form, never a migration of saved/retry settings. */
export function defaultSetupMinutes(config) {
  return config.type==='written'&&(config.kind==='mock'||config.subjectId==='all')?150:30;
}
/** Fresh ordinary practice prefers eligible regular content, never topping up with seeds.
 * Retired practical content is excluded even when the bank came from an older cache. */
export function practiceSelection(bank,config,history=[]) {
  if(!bank)return {bank:null,count:0,testOnly:false};
  bank=serviceBank(bank);
  const eligible=eligibleQuestions(bank,config,history),regular=eligible.filter(q=>!q.testOnly);
  const questions=regular.length?regular:eligible;
  return {bank:{...bank,questions},count:new Set(questions.map(selectionGroupKey)).size,testOnly:questions.length>0&&!regular.length};
}
export function availableCount(bank,config,history=[]) {
  return practiceSelection(bank,config,history).count;
}
export function sessionContentSummary(session) {
  const tests=session.items.filter(q=>q.testOnly).length,regular=session.items.length-tests;
  const label=[regular?`일반 학습 ${regular}문항`:null,tests?`체험용 테스트 ${tests}문항`:null].filter(Boolean).join(' · ')||'문항 없음';
  const notice=tests?(regular?`${label}이 함께 포함된 결과입니다. 전체 점수는 이번 세트의 모든 문항 기준이며, 학습 기록에서는 일반 학습과 체험용 테스트를 문항별로 나누어 집계합니다.`:'체험용 테스트 문항의 결과입니다. 점수와 해설은 확인할 수 있으며 일반 학습 성과와 분리됩니다.'):null;
  return {regular,tests,label,notice};
}
export function quickConfig(bank,type,history=[],overrides={}) {
  const config=practiceConfig(type,overrides);
  if(type==='written'&&!Object.hasOwn(overrides,'optionCount')&&availableCount(bank,config,history)===0)config.optionCount=4;
  return {...config,count:Math.min(config.count,availableCount(bank,config,history))};
}
export function mockAvailability(bank,difficultyLevel='all') {
  const questions=bank?eligibleQuestions(bank,practiceConfig('written',{kind:'mock',subjectId:'all',count:100,optionCount:5,difficultyLevel})):[];
  const counts=SUBJECTS.map(s=>({id:s.id,name:s.name,count:new Set(questions.filter(q=>q.subjectId===s.id).map(q=>q.templateId)).size}));
  return {ready:counts.every(s=>s.count>=20),counts};
}
const goalKey=item=>`${item.templateId}@${item.learningGoalRevision}`;
/** Latest graded, answered outcome per goal. Blank/draft answers never erase a prior error. */
export function reviewEntries(sessions) {
  const latest=new Map();
  for(const session of sessions) {
    if(hasRetiredPractical(session))continue;
    if(session.config.mode==='timed'&&!['submitted','expired'].includes(session.status))continue;
    for(const item of session.items) {
      if(item.type!=='written')continue;
      const attempt=session.attempts.find(a=>a.instanceId===item.instanceId);
      if(!attempt||!['correct','wrong','partial'].includes(attempt.grade.status))continue;
      const at=attempt?.confirmedAt??session.endedAt??session.createdAt;
      const entry={key:goalKey(item),item,session,status:attempt?.grade.status||'unconfirmed',at};
      if(!latest.has(entry.key)||at>=latest.get(entry.key).at)latest.set(entry.key,entry);
    }
  }
  return [...latest.values()].filter(e=>e.status!=='correct').sort((a,b)=>b.at-a.at);
}
export function reviewBank(bank,entries,type) {
  if(!bank)return null;
  bank=serviceBank(bank);
  const keys=new Set(entries.filter(e=>!hasRetiredPractical(e.session)&&e.item.type===type).map(e=>e.key));
  return {...bank,questions:bank.questions.filter(q=>keys.has(goalKey(q))&&q.type===type)};
}
export function reviewPlan(bank,sessions,type) {
  const entries=reviewEntries(sessions).filter(e=>e.item.type===type),scoped=reviewBank(bank,entries,type);
  const groups=[],eligible=new Set();
  for(const optionCount of type==='written'?[5,4]:[5]){
    // Mixed banks retain every valid goal, split only when the saved schema needs a uniform option count.
    const groupBank=scoped?{...scoped,questions:scoped.questions.filter(q=>!eligible.has(goalKey(q)))}:null;
    const config=practiceConfig(type,{optionCount,count:500});
    const questions=groupBank?eligibleQuestions(groupBank,config):[];
    const count=new Set(questions.map(selectionGroupKey)).size;
    questions.forEach(q=>eligible.add(goalKey(q)));
    if(count){config.count=Math.min(500,count);groups.push({bank:groupBank,config,count:config.count});}
  }
  const first=groups[0]||{bank:scoped,config:practiceConfig(type,{count:0})};
  return {entries,bank:first.bank,config:first.config,groups,available:eligible.size,unavailable:entries.filter(e=>!eligible.has(e.key))};
}
export function historyClassification(sessions) {
  return sessions.some(s=>s.items.some(q=>!q.testOnly))?'false':sessions.some(s=>s.items.some(q=>q.testOnly))?'true':'false';
}

/** Confirm selected untimed drafts and finish in one storage transaction. */
export function submitSelectedAnswers(session,now=Date.now()) {
  let next=session;
  if(!isUnscoredPracticalSession(next)&&next.status==='active'&&next.config.mode==='untimed')for(const item of next.items) {
    if(!next.attempts.some(a=>a.instanceId===item.instanceId)&&isAnswered(item,next.answers[item.instanceId]))next=confirmAnswer(next,item.instanceId,now);
  }
  return finalize(next,'submitted',now);
}

/** Display the destination before opening; do not mutate/finalize stored history here. */
export function sessionNavigation(session,now=Date.now()) {
  if(hasRetiredPractical(session))return {action:'보관 기록 정보',status:session.status,retired:true};
  if(hasHistoricalPractical(session))return {action:'이전 실기 보관 기록',status:session.status,historical:true};
  if(session.status==='prepared')return {action:'시작 대기 확인',status:'prepared'};
  if(session.status==='active')return session.config.mode==='timed'&&timeState(session,now).expired?{action:'만료 결과 보기',status:'expired'}:{action:'이어서 풀기',status:'active'};
  return {action:'결과·답안 보기',status:session.status};
}

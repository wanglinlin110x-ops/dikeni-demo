(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeadConversion=api;})(typeof globalThis!=='undefined'?globalThis:this,function createEngine(options){
'use strict';
options=options||{};
const SNAPSHOT=options.snapshot||'2026-11-24', TODAY=options.today||'2026-11-25',observationDays=options.observationDays??14;
const BRANDS=['王朝海洋','腾势','方程豹','仰望'],REGIONS=['华东','华南','其他区域'];
const day=n=>new Date(n+'T00:00:00Z'),iso=d=>d.toISOString().slice(0,10),shift=(s,n)=>{const d=day(s);d.setUTCDate(d.getUTCDate()+n);return iso(d);};
const windows={mtd:{start:'2026-11-01',end:SNAPSHOT,label:'本月至今',default:true},week:{start:shift(SNAPSHOT,-6),end:SNAPSHOT,label:'近7天'},month:{start:shift(SNAPSHOT,-29),end:SNAPSHOT,label:'近30天'}};
const records=[];
for(let date='2026-05-01';date<=SNAPSHOT;date=shift(date,1))for(let b=0;b<4;b++)for(let z=0;z<3;z++){
 const d=day(date),m=d.getUTCMonth()+1,age=Math.round((day(SNAPSHOT)-d)/86400000),leads=[590,165,65,22][b]+((d.getUTCDate()*7+b*3)%17),split=[.45,.35,.2][z];
 const count=Math.round(leads*split),rate=[.084,.106,.112,.121][b]+(9-m)*.0015+((d.getUTCDate()%5)-2)*.001+(z-1)*.003;
 records.push({date,brand:BRANDS[b],region:REGIONS[z],leads:count,orders:Math.round(count*rate*(observationDays?Math.min(1,(age+2)/observationDays):1)),mature:age>=observationDays});
}
// Allocate reference snapshot totals across the same ledger; brand/region sums stay exact.
function allocate(total,rows,field){
 const sum=rows.reduce((n,row)=>n+row[field],0),parts=rows.map((row,index)=>{const value=total*row[field]/sum;return{index,count:Math.floor(value),remainder:value%1}});
 let remaining=total-parts.reduce((n,part)=>n+part.count,0);
 const ranked=[...parts].sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
 for(let i=0;i<remaining;i++)ranked[i].count++;
 parts.forEach(part=>rows[part.index][field]=part.count);
}
for(const fixture of options.fixtures||[]){const rows=records.filter(row=>row.date>=fixture.start&&row.date<=fixture.end);if(!rows.length)throw Error('Fixture has no ledger rows');allocate(fixture.leads,rows,'leads');allocate(fixture.orders,rows,'orders');}
function aggregate(q,period=q.period){const rows=records.filter(r=>r.date>=period.start&&r.date<=period.end&&(q.brand==='集团'||r.brand===q.brand)&&(!q.region||r.region===q.region));const leads=rows.reduce((s,r)=>s+r.leads,0),orders=rows.reduce((s,r)=>s+r.orders,0);return{leads,orders:q.scenario==='zero'?0:orders,rate:leads?(q.scenario==='zero'?0:orders/leads*100):null,mature:rows.every(r=>r.mature),count:rows.length};}
const fmt=v=>v==null?'暂无数据':v.toFixed(1)+'%',num=v=>v.toLocaleString('zh-CN');
function periodOf(t,prev){
 const result=(start,end,label)=>({start,end,label,default:false});let m;
 if((m=t.match(/(\d{4}-\d{2}-\d{2})\s*(?:到|至|~|—)\s*(\d{4}-\d{2}-\d{2})/)))return result(m[1],m[2],`${m[1]}至${m[2]}`);
 if((m=t.match(/(?:近|最近|过去)\s*(\d{1,3})\s*(?:天|日)/))){const n=Number(m[1]);return n>=1&&n<=366?result(shift(SNAPSHOT,1-n),SNAPSHOT,`近${n}天`):result('invalid','invalid','无效天数');}
 if(/本周|这周/.test(t))return result('2026-11-23',SNAPSHOT,'本周');
 if(/近\s*7\s*天|最近一周|近一周|过去一周|过去7天/.test(t))return{...windows.week,default:false};
 if(/近\s*30\s*天|过去一个月|近一个月|最近一个月|过去30天/.test(t))return{...windows.month,default:false};
 if(/昨天|昨日/.test(t))return result(SNAPSHOT,SNAPSHOT,'昨天');
 if(/今天|今日/.test(t))return result(TODAY,TODAY,'今天');
 if(/上周/.test(t))return result('2026-11-16','2026-11-22','上周');
 if(/上个?月|上月/.test(t))return result('2026-10-01','2026-10-31','2026年10月');
 if((m=t.match(/(?:(\d{4})年)?\s*(\d{1,2})月\s*(\d{1,2})[日号]?\s*(?:到|至|—|-)\s*(?:(\d{1,2})月)?\s*(\d{1,2})[日号]?/))){let y=m[1]||'2026',mo=m[2].padStart(2,'0'),mo2=(m[4]||m[2]).padStart(2,'0');return result(`${y}-${mo}-${m[3].padStart(2,'0')}`,`${y}-${mo2}-${m[5].padStart(2,'0')}`,`${mo}月${m[3]}日至${mo2}月${m[5]}日`);}
 if((m=t.match(/(?:(\d{4})年)?\s*(\d{1,2})月/))){const year=Number(m[1]||2026),month=Number(m[2]);if(month<1||month>12)return result('invalid','invalid','无效月份');const a=`${year}-${String(month).padStart(2,'0')}-01`,b=iso(new Date(Date.UTC(year,month,0)));return result(a,b,`${year}年${month}月`);}
 if(/本月|这个月|当月/.test(t))return{...windows.mtd,default:false};
 return prev?.period?{...prev.period}:{...windows.mtd};
}
function understand(text,previous){const t=String(text||'').trim().replace(/[？?！!，,。]/g,' ').replace(/三十天/g,'30天').replace(/七天/g,'7天'),prev=previous||{};
 let brand=prev.brand||'集团',region=prev.region||'';
 if(/集团|整体|全部品牌|所有品牌|各品牌|四品牌|四个品牌|分品牌|哪个品牌|比亚迪/.test(t)){brand='集团';if(!/华东|华南|其他区域/.test(t))region='';}
 for(const [name,rx]of [['王朝海洋',/王朝|海洋|比亚迪品牌/],['腾势',/腾势|腾式/],['方程豹',/方程豹|豹子|豹牌/],['仰望',/仰望/]])if(rx.test(t))brand=name;
 for(const z of REGIONS)if(t.includes(z))region=z;
 if(/全部区域|所有区域|回到集团|集团整体/.test(t))region='';
 const q={brand,region,period:periodOf(t.replace(/模拟近7天缺失|演示辅助缺失/g,''),prev),mode:'number',scenario:''};
 const follow=!!previous&&(/^(帮我)?查一下$/.test(t)||/^(那|她|它|这个|那个|换|看|只看|改|再|上|本|近|为什么|怎么|具体|分|和|比|第|还有|腾势|仰望|方程豹|王朝|华东|华南|集团|口径|来源|算|订单|线索|转定|转订|转化|数据)/.test(t));
 if(!t)return{...q,mode:'clarify',reason:'请输入想查询的指标或问题。'};
 if(/宝马|奔驰|特斯拉|小米汽车/.test(t))return{...q,mode:'unsupported',reason:'此页仅有王朝海洋、腾势、方程豹、仰望的模拟数据，未接入您指定的品牌。'};
 if(/到店率|试驾率|销售额|天气|冠军|销量|股价|交付率/.test(t)&&!/线索转|转订|转定/.test(t))return{...q,mode:'unsupported',reason:'本页专门演示线索转订率。该指标暂未接入此独立页面。'};
 if(/到底哪个指标|指标不明确|转化是指什么|查一下$|帮我查$/.test(t)&&!previous)return{...q,mode:'clarify',reason:'您想查询集团线索转订率，还是查看四品牌明细？'};
 if(!/线索|转化|转订|转定|下订|下定|成单|订单|订率|定率|品牌|腾势|方程豹|仰望|王朝|海洋|近[\s\d]|趋势|走势|分析|口径|来源|怎么算|排名|目标|模拟|演示/.test(t)&&!follow)return{...q,mode:'unsupported',reason:'还没能确定查询条件。可以告诉我时间、品牌，或直接问“集团线索转订率多少”。'};
 if(/来源|出处|证据|怎么算|如何计算|计算规则|公式|口径|数从哪|哪里来/.test(t))q.mode='explain';
 else if(/为什么|原因|为何|怎么改善|怎么办|建议|诊断|分析|做什么/.test(t))q.mode='analysis';
 else if(/趋势|走势|几个月|一直下降|连续下降|最近表现/.test(t))q.mode='trend';
 else if(/近7天.*近30天|近30天.*近7天/.test(t))q.mode='windows';
 else if(/同比|目标|达标|完成率|比上|和上|与上|环比|变差|变好|升了|降了|下降了|降低|上涨|少了|多了|下降多少|提升多少|比较|对比/.test(t))q.mode='compare';
 else if(/排名|最高|最低|第一|第二|哪个品牌|谁最好/.test(t)){q.mode='ranking';q.desc=!/最低/.test(t);q.ordinal=/第二/.test(t)?2:1;}
 else if(/各品牌|四个品牌|四品牌|所有品牌|分品牌|品牌明细|分别/.test(t))q.mode='brands';
 else if(/各区域|分区域|区域明细/.test(t))q.mode='regions';
 if(q.mode==='number'&&['trend','compare','analysis'].includes(prev.mode)&&(/^(那|换|只看|改为|看上|看本)/.test(t)||/^(腾势|仰望|方程豹|王朝海洋)呢?$/.test(t))){q.mode=prev.mode;q.target=prev.target;q.yoy=prev.yoy;}
 if(/集团.*(?:多少|情况).*(?:各品牌|四品牌)|(?:各品牌|四品牌).*集团/.test(t))q.mode='mixed';
 if(/多少.*为什么|多少.*原因/.test(t))q.mode='mixedAnalysis';
 if(/目标|达标|完成率/.test(t))q.target=true;
 if(/同比/.test(t))q.yoy=true;
 if((q.mode==='compare'||q.mode==='analysis')&&/本月.*上月|这个月.*上个?月/.test(t))q.period={...windows.mtd,default:false};
 const monthRefs=[...t.matchAll(/(?:(\d{4})年)?(\d{1,2})月/g)];
 if(q.mode==='compare'&&monthRefs.length>=2){const ref=monthRefs[1],year=Number(ref[1]||2026),month=Number(ref[2]);q.compareReference={start:`${year}-${String(month).padStart(2,'0')}-01`,end:iso(new Date(Date.UTC(year,month,0))),label:`${year}年${month}月`};}
 if(q.mode==='compare'||q.mode==='analysis'||q.mode==='mixedAnalysis'){
  // “和上月比” changes comparison reference, not the primary current period.
  if(/和上|比上|与上|环比|同比/.test(t)&&!/本月|这个月|\d月/.test(t))q.period=prev.period?{...prev.period}:{...windows.mtd};
 }
 if(/演示.*辅助缺失|模拟.*近7天缺失/.test(t))q.scenario='missing';
 if(/演示.*失败|模拟.*失败/.test(t))q.scenario='failure';
 if(/演示.*无数据|模拟.*无数据/.test(t))q.scenario='empty';
 if(/演示.*分母为零|模拟.*无法计算/.test(t))q.scenario='zeroDenominator';
 if(/演示.*真实零|模拟.*零转订/.test(t))q.scenario='zero';
 if(/演示.*权限|客户明细|客户名单|手机号|客户电话/.test(t))q.scenario='permission';
 if(/演示.*部分缺失|模拟.*品牌缺失/.test(t))q.scenario='partial';
 if(/演示.*不可比/.test(t))q.scenario='incomparable';
 if(/演示.*延迟|模拟.*慢加载/.test(t))q.scenario='slow';
 return q;
}
function reply(text,previous,override={}){const q=understand(text,previous);if(override.scenario!==undefined)q.scenario=override.scenario;
 const r={query:q,mode:q.mode,context:{brand:q.brand,region:q.region,period:q.period,mode:q.mode,target:q.target,yoy:q.yoy},scope:[q.brand,q.region].filter(Boolean).join(' · '),period:q.period.label,cutoff:SNAPSHOT,paragraphs:[],warnings:[],followups:[],sources:true};
 if(q.mode==='clarify'){r.paragraphs=[q.reason];r.followups=['集团线索转订率多少？','各品牌线索转订率分别多少？'];r.sources=false;return r;}
 if(q.mode==='unsupported'){r.paragraphs=[q.reason];r.followups=['集团线索转订率多少？','查看四品牌转订率'];r.sources=false;return r;}
 if(q.period.start==='invalid'||q.period.start>q.period.end||!/^\d{4}-\d\d-\d\d$/.test(q.period.start)||!Number.isFinite(day(q.period.start).getTime())||iso(day(q.period.start))!==q.period.start||!Number.isFinite(day(q.period.end).getTime())||iso(day(q.period.end))!==q.period.end){r.mode='clarify';r.paragraphs=['时间区间无效，请确认起止日期。'];r.followups=['本月线索转订率','上个月线索转订率'];r.sources=false;return r;}
 if(q.scenario==='failure'){r.mode='failure';r.paragraphs=['查询暂未成功，请重试。'];r.warnings=['查询条件已保留；这是模拟服务失败，不是暂无数据。'];r.retry=true;r.sources=false;return r;}
 if(q.scenario==='permission'){r.mode='permission';r.paragraphs=['当前演示账号可查看集团汇总，暂无法查看客户个人明细。'];r.warnings=['不展示客户身份、手机号或明细记录。'];r.followups=['查看集团汇总','查看各品牌数值'];r.sources=false;return r;}
 let main=aggregate(q);if(q.scenario==='empty')main={leads:0,orders:0,rate:null,count:0,mature:true};if(q.scenario==='zeroDenominator')main={leads:0,orders:0,rate:null,count:1,mature:true};if(q.scenario==='zero')main={...main,orders:0,rate:0};r.main=main;
 if(!main.count||!main.leads){r.mode='empty';r.paragraphs=[`${q.period.label}，${r.scope}${main.count?'无有效线索，无法计算线索转订率。':'线索转订率暂无数据。'}`];r.warnings=[main.count?'分母为0不表示转订率为0%。':`演示数据覆盖2026年5月1日至${SNAPSHOT}，不使用0替代缺失。`];r.followups=['本月线索转订率多少？','查看统计口径'];return r;}
 const grouped=(key,items)=>items.map(name=>({name,...aggregate({...q,[key]:name})}));
 r.brandRows=grouped('brand',BRANDS);r.regionRows=REGIONS.map(name=>({name,...aggregate({...q,region:name})}));
 if(!main.mature)r.warnings.push('阶段数据，部分线索仍在持续转订；不同时间窗不能直接判断经营改善或下降。');
 if(q.mode==='brands'||q.mode==='mixed'||q.mode==='ranking'){r.rows=(q.mode==='ranking'&&q.brand!=='集团'?r.regionRows:r.brandRows).map(row=>({...row}));if(q.scenario==='partial'){r.rows[3]={name:'仰望',rate:null,leads:null,orders:null};r.warnings.push('仰望数据模拟缺失，保留该行，不提供完整集团合计或排名判断。');r.partial=true;}if(q.mode==='ranking'&&!r.partial){r.rows.sort((a,b)=>q.desc?b.rate-a.rate:a.rate-b.rate);r.paragraphs=[`${q.period.label}，${r.scope}范围内${q.desc?'由高到低':'由低到高'}排列；第${q.ordinal}位为${r.rows[q.ordinal-1].name}（${fmt(r.rows[q.ordinal-1].rate)}）。样本量见表格，不等同于经营能力排名。`];}else r.paragraphs=[`${q.period.label}，四品牌线索转订率如下。`];if(q.mode==='mixed')r.paragraphs=[`${q.period.label}，${r.scope}线索转订率为${fmt(main.rate)}；四品牌明细如下。`];r.followups=['那腾势呢？','分区域看','查看统计口径'];}
 else if(q.mode==='regions'){r.rows=r.regionRows;r.paragraphs=[`${q.period.label}，${q.brand}各区域线索转订率如下。`];r.followups=['那华东呢？','那华南呢？','查看统计口径'];}
 else if(q.mode==='trend'){
  const explicit=!q.period.default;let points;
  if(explicit){const dates=[...new Set(records.filter(x=>x.date>=q.period.start&&x.date<=q.period.end).map(x=>x.date))];points=dates.map(date=>({label:date.slice(5),...aggregate(q,{start:date,end:date})}));r.chartNote='按每日新增线索归属，阶段点使用空心点；转化时长不同，仅作阶段进展参考，不据此判断业务原因。';}
  else{points=[5,6,7,8,9,10].map(m=>({label:`${m}月`,...aggregate(q,{start:`2026-${String(m).padStart(2,'0')}-01`,end:iso(new Date(Date.UTC(2026,m,0)))})}));r.chartNote='2026年5—10月新增线索的14日内转订率；观察已完成。14日为演示假设，正式业务沿用现有口径。';}
  r.points=points.filter(p=>p.rate!==null);if(!explicit){r.period='2026年5—10月 · 已完成观察';r.sourcePeriods=[{label:'趋势期间',period:{start:'2026-05-01',end:'2026-10-31'}}];}r.paragraphs=[r.points.length>1?`${r.scope}线索转订率走势如下。图中直接标各期数值，不要求额外变化值。`:'当前可用数据不足以形成连续趋势。'];r.followups=['查看原始数值','那腾势呢？','各品牌线索转订率多少？'];
 }
 else if(q.mode==='compare'||q.mode==='analysis'||q.mode==='mixedAnalysis'){
  const start=day(q.period.start),end=day(q.period.end),y=q.yoy?start.getUTCFullYear()-1:start.getUTCFullYear(),m=q.yoy?start.getUTCMonth():start.getUTCMonth()-1;
  const endDay=q.period.default?end.getUTCDate():Math.min(end.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate());
  const comparePeriod=q.compareReference||{start:iso(new Date(Date.UTC(y,m,start.getUTCDate()))),end:iso(new Date(Date.UTC(y,m,endDay))),label:q.yoy?'去年同期':'上月可比期间'};
  r.comparison={...aggregate(q,comparePeriod),period:comparePeriod};r.comparable=main.mature&&r.comparison.mature&&q.scenario!=='incomparable';
  if(q.target){r.paragraphs=[`当前${r.scope}线索转订率为${fmt(main.rate)}。演示中未配置正式转订率目标，暂不判断是否达标。`];r.targetMissing=true;}
  else if(!r.comparison.count){r.paragraphs=[`当前为${fmt(main.rate)}，${comparePeriod.label}暂无数据，暂不计算变化。`];}
  else if(q.mode==='analysis'||q.mode==='mixedAnalysis'){
   r.paragraphs=['现有数据可以核对数值差异，但尚不能确认业务原因。'];r.analysis=[{title:'已确认的数据',text:`当前${fmt(main.rate)}，${comparePeriod.label}${fmt(r.comparison.rate)}。${r.comparable?'比较条件一致。':'当前仍有线索在转订，不直接判断可比变化。'}`},{title:'还缺少的依据',text:'可比品牌构成、线索跟进、到店及失单原因记录。本页未模拟这些证据，不将差异归因为顾问或渠道。'},{title:'建议核查',text:'先核对相同观察条件下的品牌明细，再查看业务记录。此为核查建议，不是已确认原因。'}];
  }else if(r.comparable){r.delta=main.rate-r.comparison.rate;r.paragraphs=[`${q.period.label}为${fmt(main.rate)}，较${comparePeriod.label}${r.delta>=0?'高':'低'}${Math.abs(r.delta).toFixed(1)}个百分点。`];}
  else{r.paragraphs=[`当前为${fmt(main.rate)}，${comparePeriod.label}为${fmt(r.comparison.rate)}。观察条件尚未对齐，暂不计算升降。`];r.warnings.push('两期值可查看，但阶段与完整观察数据不能直接计算经营变化。');}
  r.followups=['分品牌看','查看比较口径','查看近期趋势'];
 }
 else if(q.mode==='explain'){r.paragraphs=['线索转订率按公司现行定义取数；本演示采用独立模拟口径，不代表已接入正式经营系统。'];r.formula=`${num(main.orders)} ÷ ${num(main.leads)} × 100% = ${fmt(main.rate)}`;r.followups=['返回当前数值','查看各品牌数值'];}
 else{r.paragraphs=[`${q.period.label}，${r.scope}线索转订率为${fmt(main.rate)}。`];r.followups=['各品牌分别多少？','查看近期趋势','这个数怎么算？'];}
 if(q.mode==='windows'||(q.mode==='number'&&q.period.default)){
  r.aux=[['近7天',windows.week],['近30天',windows.month]].filter(([,p])=>q.mode==='windows'||p.start!==q.period.start||p.end!==q.period.end).map(([label,period])=>({label,period,...aggregate(q,period)}));if(q.scenario==='missing'){r.aux[0]={...r.aux[0],rate:null,missing:true};r.warnings.push('近7天数据模拟缺失，保留主结果，不用0补齐。');}if(q.mode==='windows'){r.paragraphs=[`${r.scope}近7天与近30天的同指标数值如下；两个窗口重叠，不作为前后两期比较。`];}
 }
 return r;
}
return{reply,understand,aggregate,BRANDS,REGIONS,SNAPSHOT,TODAY,windows,fmt,num,create:createEngine};
});

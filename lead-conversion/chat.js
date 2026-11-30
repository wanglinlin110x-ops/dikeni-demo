// Adapt the existing simulated ledger to the shared conversation reply components.
window.LeadConversionChat=(()=>{
  let snapshot;
  const engine=()=>snapshot||(snapshot=(window.LeadConversion||globalThis.LeadConversion)?.create({
    snapshot:'2026-11-25',today:'2026-11-26',observationDays:0,
    fixtures:[
      {start:'2026-10-27',end:'2026-10-31',leads:20000,orders:1800},
      {start:'2026-11-01',end:'2026-11-18',leads:80000,orders:8540},
      {start:'2026-11-19',end:'2026-11-25',leads:20000,orders:2260},
    ],
  }));
  const dateLabel=date=>`${Number(date.slice(5,7))}月${Number(date.slice(8))}日`;
  const metric=/线索.*转[订定化]|转[订定]率/;
  const continuation=/^(?:那|再看|只看|看|换成|改为)?(?:全国|全品牌|全部品牌|华东|华南|其他区域|腾势|腾式|仰望|方程豹|王朝海洋|王朝|海洋|本月|这个月|上月|上个月|(?:\d{4}年)?\d{1,2}月|近\d+天)(?:呢|的呢|多少|怎么样)?[？?。！!\s]*$/;
  const commands=/^(?:各品牌分别多少|各品牌转订率多少|分品牌看|分区域看|查看统计口径|这个数怎么算|查看各品牌数值|返回当前数值)[？?。！!\s]*$/;
  function reply(text,previous={}){
    const E=engine(),raw=String(text).trim();
    if(!E||!metric.test(raw)&&!(previous.leadConversion&&(continuation.test(raw)||commands.test(raw))))return null;
    if(/华北|华中|东北|西南|西北|北京|天津|上海|重庆|广东|深圳|江苏|浙江|山东|河南|河北|湖北|湖南|四川|福建/.test(raw))return{
      kind:'answer',leadConversionReply:true,leadConversionVersion:2,title:'该区域暂无模拟数据',paragraphs:['当前模拟台账支持全国、华东、华南和其他区域汇总，无法单独计算您指定区域的线索转订率。'],
      context:{...previous,pending:null},sources:[],followups:['全国线索转订率多少？','华东线索转订率多少？','华南线索转订率多少？']};
    const inherit=previous.leadConversion&&(!metric.test(raw)||/^(那|再|只看|换|改|看)/.test(raw));
    const prior=inherit?previous.leadConversion:null;
    let query=raw.replace(/全国/g,'全部区域').replace(/全品牌/g,'全部品牌');
    if(/全部区域/.test(query)&&!metric.test(query))query+=' 线索转订率';
    // Brand follow-ups keep the selected region; an explicit national query clears it.
    if(prior?.region&&!/全国|全部区域|所有区域|华东|华南|其他区域/.test(raw)&&/品牌/.test(raw))query=prior.region+' '+query;
    const result=E.reply(query,prior),q=result.query;
    const brand=q.brand==='集团'?'全品牌':q.brand,region=q.region||'全国';
    const response={kind:'answer',leadConversionReply:true,leadConversionVersion:2,title:'线索转订率',paragraphs:[...result.paragraphs],
      context:{pending:null,lastIntent:'lead-conversion',leadConversion:result.context},
      contextLabel:`${q.period.label} · ${region} · ${brand} · 模拟数据截至${E.SNAPSHOT}`,
      sources:result.sources?[{kind:'simulated',title:'模拟线索与转订台账',updated:E.SNAPSHOT,
        description:`范围：${region}、${brand}。主统计期：${q.period.start}至${q.period.end>E.SNAPSHOT?E.SNAPSHOT:q.period.end}。数据来源：线索系统、订单系统（本地模拟，未连接真实系统）。转订率＝大订订单数÷有效线索数×100%。全渠道、有效线索去重；各时间窗分别计算，窗口重叠，不相加。` }]:[],
      followups:['那腾势呢？','只看华东呢？','这个数怎么算？']};
    if(['clarify','unsupported','permission','failure','empty'].includes(result.mode)){
      response.paragraphs=result.paragraphs.map(line=>line.replace(/集团/g,'全品牌'));
      response.followups=['本月全国全品牌线索转订率多少？'];
      return response;
    }
    const tableRow=(label,period,data)=>[`${label}\n${period.start.slice(5).replace('-','/')}—${(period.end>E.SNAPSHOT?E.SNAPSHOT:period.end).slice(5).replace('-','/')}`,E.num(data.leads),E.num(data.orders),E.fmt(data.rate)];
    if(['number','windows'].includes(result.mode)){
      response.paragraphs=[`${q.period.label}，${region}、${brand}线索转订率为${E.fmt(result.main.rate)}。`];
      response.metrics=[[E.fmt(result.main.rate),'线索转订率'],[E.num(result.main.leads),'有效线索'],[E.num(result.main.orders),'大订订单']];
      const monthToDate=q.period.start===E.windows.mtd.start&&q.period.end===E.windows.mtd.end;
      const auxiliary=monthToDate&&q.brand==='集团'?[[E.windows.week,E.aggregate(q,E.windows.week)],[E.windows.month,E.aggregate(q,E.windows.month)]]:[];
      response.headers=['统计周期','有效线索（条）','大订订单（笔）','转订率'];
      response.rows=[tableRow(monthToDate?'本月':q.period.label,q.period,result.main),...auxiliary.map(([period,data])=>tableRow(period.label,period,data))];
      if(result.mode==='windows')response.rows=[tableRow('近7天',E.windows.week,E.aggregate(q,E.windows.week)),tableRow('近30天',E.windows.month,E.aggregate(q,E.windows.month))];
      if(result.mode==='number'){
        const owner=[q.region,q.brand==='集团'?'':q.brand].filter(Boolean).join(' · ')||'比亚迪集团';
        const periodEnd=q.period.end>E.SNAPSHOT?E.SNAPSHOT:q.period.end;
        const periodName=monthToDate?'本月':q.period.label;
        response.leadSummary={
          summary:`一句话总结：截至${dateLabel(periodEnd)}，${owner}${periodName}线索转订率为${E.fmt(result.main.rate)}。`,
          heading:`${owner==='比亚迪集团'?'集团':owner}线索转订率`,rate:E.fmt(result.main.rate),
          period:`${dateLabel(q.period.start)}—${dateLabel(periodEnd)}${periodEnd===E.SNAPSHOT?' 12:00':''}`,
          formula:'转订率＝大订订单数 ÷ 有效线索数',
          recent:monthToDate&&q.brand==='集团'?auxiliary.map(([period,data])=>({label:`${period.label}转订率`,rate:E.fmt(data.rate),dates:`${dateLabel(period.start)}—${dateLabel(period.end)}`,leads:data.leads,orders:data.orders})):[],
          defaults:'未指定对象时，以比亚迪集团（全国、全品牌）为主结果，覆盖五网四品牌；未指定时间时默认本月至今。',
          conditions:'全渠道、有效线索去重；品牌拆解只展示本月至今，不叠加辅助时间窗。',
          source:'线索系统、订单系统（模拟）',
        };
      }
    }else if(result.rows){
      response.paragraphs=[`${q.period.label}，${region}、${brand}的线索转订明细如下。`];
      response.headers=[result.mode==='regions'?'区域':'品牌','有效线索（条）','大订订单（笔）','转订率'];
      response.rows=result.rows.map(row=>[row.name,row.leads==null?'暂无数据':E.num(row.leads),row.orders==null?'暂无数据':E.num(row.orders),E.fmt(row.rate)]);
    }else if(result.mode==='explain'){
      response.title='线索转订率统计口径';
      response.paragraphs=['转订率＝大订订单数÷有效线索数×100%。',`当前模拟查询：${result.formula}。`,`统计范围为${region}、${brand}，主统计期为${q.period.start}至${q.period.end>E.SNAPSHOT?E.SNAPSHOT:q.period.end}。`];
    }else if(result.points){
      response.headers=['统计期间','线索转订率'];response.rows=result.points.map(point=>[point.label,E.fmt(point.rate)]);
    }
    if(result.analysis)response.paragraphs.push(...result.analysis.map(item=>`${item.title}：${item.text}`));
    if(result.warnings.length)response.paragraphs.push(...result.warnings);
    return response;
  }
  function normalizeReply(response){
    if(response.leadConversionVersion===2)return response;
    const context=response.context?.leadConversion;
    if(!context)return response;
    const period=context.period?.default||context.period?.start==='2026-11-01'?'本月':context.period?.label||'本月';
    const brand=context.mode==='brands'?'各品牌':context.brand==='集团'?'全品牌':context.brand||'全品牌';
    return reply(`${period}${context.region||'全国'}${brand}线索转订率${context.mode==='explain'?'怎么算':''}`);
  }
  return{reply,engine,normalizeReply};
})();

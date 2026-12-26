'use strict';
// Shared header model for the visible daily table and both export formats.
function hospitalGroupedTableHead(groups,actionLabel=''){
 const nested=groups.some(g=>g.subgroup);
 const first=groups.map(g=>'<th scope="'+(g.subgroup?'colgroup':'col')+'" '+(g.subgroup?'colspan="'+g.columns.length+'"':'rowspan="'+(nested?2:1)+'"')+'>'+esc(g.label)+'</th>').join('');
 const action=actionLabel?'<th scope="col" rowspan="'+(nested?2:1)+'">'+esc(actionLabel)+'</th>':'';
 const second=nested?'<tr>'+groups.filter(g=>g.subgroup).flatMap(g=>g.columns).map(c=>'<th scope="col">'+esc(c.label)+'</th>').join('')+'</tr>':'';
 return '<thead><tr>'+first+action+'</tr>'+second+'</thead>';
}
function hospitalExcelHeaders(groups){
 const nested=groups.some(g=>g.subgroup),rows=[[]],merges=[];if(nested)rows.push([]);
 let col=0;
 for(const group of groups){
  rows[0][col]=group.label;
  if(group.subgroup){
   if(group.columns.length>1)merges.push({r1:0,c1:col,r2:0,c2:col+group.columns.length-1});
   group.columns.forEach((c,i)=>rows[1][col+i]=c.label);
  }else if(nested)merges.push({r1:0,c1:col,r2:1,c2:col});
  col+=group.columns.length;
 }
 return {rows,merges};
}
function hospitalExcelColumn(n){
 let name='';for(n++;n>0;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;return name;
}
function hospitalExportXml(value){
 return String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');
}
function makeHospitalStatisticsExcel(model){
 const groups=model.groups,columns=groups.flatMap(g=>g.columns),header=hospitalExcelHeaders(groups),count=columns.length;
 const matrix=[[model.title],[model.caption],...header.rows,...model.rows.map(row=>columns.map(c=>c.value(row)))];
 const merges=header.merges.map(m=>({...m,r1:m.r1+2,r2:m.r2+2}));
 if(count>1){merges.unshift({r1:0,c1:0,r2:0,c2:count-1},{r1:1,c1:0,r2:1,c2:count-1})}
 const cell=(value,r,c)=>{
  const ref=hospitalExcelColumn(c)+(r+1),style=r===0?2:r===1?3:r<2+header.rows.length?1:['department','total'].includes(columns[c]?.kind)?4:0;
  return typeof value==='number'&&Number.isFinite(value)?'<c r="'+ref+'" s="'+style+'"><v>'+value+'</v></c>':'<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+hospitalExportXml(value)+'</t></is></c>';
 };
 const sheet='\uFEFF<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="'+(2+header.rows.length)+'" topLeftCell="A'+(3+header.rows.length)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+columns.map((c,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(c.kind==='hospital'?36:c.kind==='date'?22:Math.min(38,Math.max(16,c.label.length+5)))+'" customWidth="1"/>').join('')+'</cols><sheetData>'+matrix.map((row,r)=>'<row r="'+(r+1)+'"'+(r<2+header.rows.length?' ht="29" customHeight="1"':'')+'>'+row.map((v,c)=>cell(v,r,c)).join('')+'</row>').join('')+'</sheetData>'+(merges.length?'<mergeCells count="'+merges.length+'">'+merges.map(m=>'<mergeCell ref="'+hospitalExcelColumn(m.c1)+(m.r1+1)+':'+hospitalExcelColumn(m.c2)+(m.r2+1)+'"/>').join('')+'</mergeCells>':'')+'</worksheet>';
 const styles='<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="13"/><color rgb="FFB91C2D"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC82032"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 return reportZip({
 '[Content_Types].xml':'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 '_rels/.rels':'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="إحصائيات المستشفيات" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':sheet,'xl/styles.xml':styles
 });
}
function downloadHospitalStatisticsExcel(model){
 const url=URL.createObjectURL(makeHospitalStatisticsExcel(model)),a=document.createElement('a');a.href=url;a.download=model.filename+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function hospitalPrintBands(groups,maxValues=9){
 const identities=groups.filter(g=>g.columns.every(c=>c.kind==='hospital'||c.kind==='date')),values=groups.filter(g=>!identities.includes(g));
 const bands=[];let band=[],used=0;
 for(const group of values){
  let rest=group.columns;
  while(rest.length){
   if(used===maxValues){bands.push([...identities,...band]);band=[];used=0}
   const chunk=rest.slice(0,maxValues-used);rest=rest.slice(chunk.length);
   band.push({...group,columns:chunk});used+=chunk.length;
  }
 }
 if(band.length||!bands.length)bands.push([...identities,...band]);
 return bands;
}
function hospitalStatisticsPrintMarkup(model){
 const bands=hospitalPrintBands(model.groups);
 return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>'+esc(model.title)+'</title><style>@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font-family:Tahoma,Arial,sans-serif;color:#172332;margin:0}h1{font-size:17px;margin:0 0 5px;color:#c82032}p{font-size:11px;margin:0 0 12px}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10px}th,td{border:1px solid #cbd2d9;text-align:center;padding:5px 4px;overflow-wrap:anywhere}th{background:#f2e8ea;color:#a91c2d;font-weight:700}td.identity{width:15%;text-align:right}thead{display:table-header-group}tr{break-inside:avoid}section+section{break-before:page}td.total{font-weight:bold}small{display:block;margin-bottom:8px;color:#667180}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>'+bands.map((groups,index)=>{
  const columns=groups.flatMap(g=>g.columns);
  return '<section><h1>'+esc(model.title)+'</h1><p>'+esc(model.caption)+'</p>'+(bands.length>1?'<small>مجموعة الأعمدة '+(index+1)+' من '+bands.length+'</small>':'')+'<table>'+hospitalGroupedTableHead(groups)+'<tbody>'+model.rows.map(row=>'<tr>'+columns.map(col=>{const v=col.value(row);return '<td class="'+(['hospital','date'].includes(col.kind)?'identity':['department','total'].includes(col.kind)?'total':'')+'">'+(typeof v==='number'?num(v):esc(v??'—'))+'</td>'}).join('')+'</tr>').join('')+'</tbody></table></section>';
 }).join('')+'</body></html>';
}
function printHospitalStatisticsPDF(model){
 const frame=document.createElement('iframe');frame.style.cssText='position:fixed;left:0;bottom:0;width:0;height:0;border:0';document.body.append(frame);
 const doc=frame.contentDocument;doc.open();doc.write(hospitalStatisticsPrintMarkup(model));doc.close();
 setTimeout(()=>{const win=frame.contentWindow;if(!win){frame.remove();return}win.addEventListener('afterprint',()=>frame.remove(),{once:true});win.focus();win.print()},150);
}
async function exportHospitalStatistics(format,button){
 if(!['xlsx','pdf'].includes(format))return;
 const view=DBState.recordsView||'daily',hospital=DBState.hospital,from=DBState.from,to=DBState.to,search=DBState.search;
 const caption=['جمعية الهلال الأحمر الفلسطيني – قطاع غزة',hospital==='الكل'?'جميع المستشفيات':hospitalName(hospital),from?'من '+from:'',to?'إلى '+to:'',search?'بحث: '+search:''].filter(Boolean).join(' · ');
 button.disabled=true;
 try{
  let rows,groups;
  if(view==='daily'){
   if(!HospitalActivity.records||HospitalActivity.recordsError){toast('انتظر تحميل الإحصائيات اليومية ثم أعد المحاولة');return}
   rows=hospitalDailyGroupRecords(hospitalDailyFilteredRecords()).days;groups=hospitalDailyColumnGroups(hospitalDailyCatalog(rows),hospitalDailyColumnState());
  }else{
   groups=hospitalVisibleColumns().map(c=>({label:c.label,columns:[{...c,kind:c.key==='hospital'?'hospital':c.key==='period'?'date':c.key==='B'?'total':'archive'}]}));
   rows=[];for(let offset=0;;offset+=100){
    const q=new URLSearchParams({limit:'100',offset:String(offset)});if(hospital!=='الكل')q.set('hospital',hospital);if(from)q.set('from',from);if(to)q.set('to',to);if(search)q.set('search',search);
    const result=await api('records-page?'+q);rows.push(...result.rows);if(rows.length>=result.total||!result.rows.length)break;
   }
  }
  if(!rows.length){toast('لا توجد إحصائيات مطابقة للتصدير');return}
  const model={title:view==='daily'?'الإحصائيات اليومية للمستشفيات':'أرشيف إحصائيات المستشفيات',caption:caption+' · '+num(rows.length)+' صف',filename:view==='daily'?'hospital-daily-statistics':'hospital-statistics-archive',groups,rows};
  if(format==='xlsx')downloadHospitalStatisticsExcel(model);else printHospitalStatisticsPDF(model);
 }catch(error){toast(error.message||'تعذر تصدير الملف')}finally{button.disabled=false}
}

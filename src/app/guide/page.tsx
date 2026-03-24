 import React from 'react'; 
 import { BookOpen } from 'lucide-react'; 
 
 export default function GuidePage() { 
   return ( 
     <div className="min-h-screen bg-gray-50 py-10 px-4 sm:px-6 lg:px-8"> 
       <div className="max-w-4xl mx-auto bg-white p-10 shadow-lg rounded-lg border border-gray-100"> 
         <div className="border-b pb-5 mb-8 text-center"> 
           <BookOpen className="mx-auto h-12 w-12 text-blue-600 mb-4" /> 
           <h1 className="text-3xl font-bold text-gray-900">智能 BOM 报价工作台 - 内部操作指南</h1> 
           <p className="mt-2 text-gray-500">快速上手教程 · 建议收藏</p> 
         </div> 
 
         <div className="prose prose-blue max-w-none text-gray-700 space-y-6"> 
           <p>欢迎使用全新的「智能 BOM 报价工作台」！本系统依托顶尖的 AI 大模型能力，旨在彻底消灭“复制粘贴查库存”的繁琐工作。无论是杂乱的微信聊天记录，还是成百上千行的 Excel 表格，系统都能瞬间吞噬、解析，并一键生成专业报价单。</p> 
           
           <p>系统分为两大核心枢纽：<strong>右侧为「供给端（弹药库）」</strong>，<strong>左侧为「需求端（前线作战）」</strong>。建议先熟悉右侧的入库操作，再进行左侧的报价操作。</p> 
 
           <hr className="my-8" /> 
 
           <h2 className="text-xl font-bold text-gray-900 flex items-center"><span className="text-2xl mr-2">🛠️</span> 第一部分：充实弹药库 —— 快速入库/更新底价 (右侧面板)</h2> 
           <p className="font-semibold text-blue-600">核心目标：将供应商发来的杂乱报价，一秒转化为我们系统内的标准化数字资产。</p> 
           
           <div className="bg-blue-50 p-4 rounded-md"> 
             <h3 className="font-bold text-gray-900 mb-2">场景 1：微信零散报价录入（Tab: 粘贴报价）</h3> 
             <ol className="list-decimal list-inside space-y-1"> 
               <li><strong>复制</strong>供应商的原始话术。</li> 
               <li><strong>粘贴</strong>到右侧文本框。</li> 
               <li><strong>点击【AI 解析并入库】</strong>（绿色按钮）。</li> 
             </ol> 
             <p className="mt-2 text-sm text-gray-600">✨ <strong>AI 魔法：</strong> 系统会自动提炼出型号、数量、价格，并自动打上今天的系统时间戳，永久存入内部私有数据库。</p> 
           </div> 
 
           <div className="bg-blue-50 p-4 rounded-md"> 
             <h3 className="font-bold text-gray-900 mb-2">场景 2：供应商长表格录入（Tab: 上传库存表）</h3> 
             <ol className="list-decimal list-inside space-y-1"> 
               <li>切换到 <strong>【上传库存表】</strong> 选项卡。</li> 
               <li>将 Excel / CSV 文件 <strong>拖拽</strong> 至虚线框内。</li> 
             </ol> 
             <p className="mt-2 text-sm text-gray-600">✨ <strong>AI 魔法：</strong> 系统拥有百万级 Token 吞吐量和智能表头识别能力。哪怕供应商的表头千奇百怪，系统都能自动对应到标准数据库中。</p> 
           </div> 
 
           <hr className="my-8" /> 
 
           <h2 className="text-xl font-bold text-gray-900 flex items-center"><span className="text-2xl mr-2">🎯</span> 第二部分：秒级响应 —— 客户询价解析与报价 (左侧面板)</h2> 
           <p className="font-semibold text-blue-600">核心目标：极速解析客户需求，自动核对内部底价与平替，一键生成 PDF 报价单。</p> 
 
           <div className="grid grid-cols-1 md:grid-cols-2 gap-4"> 
             <div className="border border-gray-200 p-4 rounded-md"> 
               <h3 className="font-bold text-gray-900 mb-2">场景 1：散单极速报价</h3> 
               <ul className="list-disc list-inside space-y-1 text-sm"> 
                 <li>切换至 <strong>【粘贴文本】</strong> 选项卡。</li> 
                 <li>粘贴客户发来的长篇大论或多型号询价文本。</li> 
                 <li>点击 <strong>【开始解析】</strong>。</li> 
               </ul> 
             </div> 
             <div className="border border-gray-200 p-4 rounded-md"> 
               <h3 className="font-bold text-gray-900 mb-2">场景 2：BOM 单批量解析</h3> 
               <ul className="list-disc list-inside space-y-1 text-sm"> 
                 <li>切换至 <strong>【上传 BOM】</strong> 选项卡。</li> 
                 <li>将客户发来的 Excel BOM 询价单 <strong>直接拖拽</strong> 进去。</li> 
               </ul> 
             </div> 
           </div> 
 
           <div className="bg-green-50 p-5 rounded-md mt-6 border border-green-100"> 
             <h3 className="font-bold text-green-800 mb-3 flex items-center">⚡ 自动化报价流水线（解析后自动展开）</h3> 
             <ul className="space-y-3 text-sm text-gray-800"> 
               <li><strong>1. 智能解析与平替推荐：</strong> AI 在后台自动为海外料号匹配国内优质平替，并附带详细的替换理由。</li> 
               <li><strong>2. 内部底价雷达：</strong> 自动扫描刚才录入的数据库。若有现货，会高亮显示 <span className="text-red-500 font-bold">“🔥 本厂现货”</span>。</li> 
               <li><strong>3. 一键生成 PDF：</strong> 填入您的销售价和交期，点击生成，系统将输出排版精美的双语报价单。</li> 
             </ul> 
           </div> 
 
         </div> 
       </div> 
     </div> 
   ); 
 }
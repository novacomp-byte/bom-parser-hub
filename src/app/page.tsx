"use client";

// 导入 React 的核心 Hooks
import { useState, useEffect } from 'react';
// 导入 Supabase 客户端，用于与数据库交互
import { supabase } from '@/lib/supabase';
// 导入 lucide-react 的图标，用于美化 UI
import { UploadCloud, X, CheckCircle, ArrowRight, Loader2, KeyRound, AlertTriangle, Database, FileText, FileUp, Sparkles, Archive, ExternalLink, Save } from 'lucide-react';
import * as XLSX from 'xlsx';

// 定义物料行的数据结构，增加替代推荐字段
interface BomItem {
  part_number: string;
  brand: string;
  quantity: number | null;
  target_price: number | null;
  currency: string;
  recommendation?: string; // 新增字段，用于存放替代推荐信息
  ai_recommendation?: string; // 新增字段，用于存放AI专家建议
}

// 定义 AI 解析结果的数据结构
interface ParsedData {
  customerInfo: {
    customer_name: string;
    customer_email: string;
    country: string;
    source: string;
  };
  items: BomItem[];
}

// 主页面组件
export default function Home() {
  // --- State 管理 ---
  const [activeTab, setActiveTab] = useState<'paste' | 'upload'>('paste');
  // 存储用户输入的原始文本
  const [rawText, setRawText] = useState('');
  // 存储 AI 解析后的结构化数据
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  // 标记 AI 是否正在解析中，用于显示 Loading 状态
  const [isParsing, setIsParsing] = useState(false);
  // 标记数据是否正在写入数据库
  const [isWriting, setIsWriting] = useState(false);
  // 存储操作过程中发生的错误信息
  const [error, setError] = useState<string | null>(null);
  // 存储数据成功写入数据库后的成功信息
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  // 标记用户是否已通过密码验证
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // 存储用户输入的密码
  const [password, setPassword] = useState('');
  // 标记密码是否错误
  const [passwordError, setPasswordError] = useState(false);
  // 标记是否正在获取替代推荐
  const [isFetchingRecommendations, setIsFetchingRecommendations] = useState(false);
  // 追踪正在保存到知识库的行
  const [savingToKnowledgeBase, setSavingToKnowledgeBase] = useState<Record<number, boolean>>({});
  // 追踪已保存到知识库的行索引
  const [savedRows, setSavedRows] = useState<Set<number>>(new Set());


  // --- 核心业务逻辑 ---

  // 1. 密码验证逻辑
  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // 从环境变量中获取预设的密码
    const correctPassword = process.env.NEXT_PUBLIC_INTERNAL_PASSCODE;
    if (password === correctPassword) {
      setIsAuthenticated(true);
      setPasswordError(false);
    } else {
      setPasswordError(true);
    }
  };

  // 2. 调用后端 API 解析文本
  const handleParse = async (textToParse: string) => {
    // 重置状态
    setError(null);
    setSuccessMessage(null);
    setParsedData(null);

    // 如果输入为空，则不执行
    if (!textToParse.trim()) {
      setError("输入内容不能为空。");
      return;
    }

    setIsParsing(true); // 开始解析，进入 Loading 状态
    try {
      const response = await fetch('/api/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: textToParse }),
      });

      if (!response.ok) {
        // 如果 API 返回非 2xx 状态码，则抛出错误
        const errData = await response.json();
        throw new Error(errData.error || 'AI 解析失败');
      }

      const data: ParsedData = await response.json();
      setParsedData(data); // 保存解析成功的数据

    } catch (e: any) {
      setError(e.message || '发生未知错误');
    } finally {
      setIsParsing(false); // 解析结束，退出 Loading 状态
    }
  };

  // 3. 文件上传处理
  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (typeof data === 'string' || data instanceof ArrayBuffer) {
          const workbook = XLSX.read(data, { type: 'binary' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          // AOA = array of arrays
          let csvData = XLSX.utils.sheet_to_csv(worksheet);
          
          // Limit to 100 rows to prevent excessive token usage
          const rows = csvData.split('\n');
          if (rows.length > 100) {
            csvData = rows.slice(0, 100).join('\n');
          }

          setRawText(csvData); // Display CSV in text area
          handleParse(csvData); // Send to backend for parsing
        }
      } catch (error) {
        console.error("Error reading file:", error);
        setError("文件读取或解析失败，请确保它是有效的 Excel/CSV 文件。");
      }
    };
    reader.onerror = (error) => {
      console.error("File reading error:", error);
      setError("读取文件时发生错误。");
    };
    reader.readAsArrayBuffer(file);
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  };


  // 4. 将数据写入 Supabase 数据库
  const handleWriteToSupabase = async () => {
    if (!parsedData) return;

    setIsWriting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      // --- 数据库事务开始 ---

      // a. 插入客户信息到 'inquiries' 表
      const { data: inquiryData, error: inquiryError } = await supabase
        .from('inquiries')
        .insert({
          ...parsedData.customerInfo,
          status: 'pending', // 默认状态
        })
        .select('id') // 插入后立即返回新生成的 id
        .single(); // 我们期望只插入一条记录

      if (inquiryError) throw inquiryError; // 如果插入失败，抛出错误
      if (!inquiryData) throw new Error("未能获取到询价记录的 ID。");

      const inquiryId = inquiryData.id;

      // b. 准备要插入的物料数据，并关联上一步获取的 inquiry_id
      const itemsToInsert = parsedData.items.map(item => ({
        ...item,
        inquiry_id: inquiryId,
        status: 'pending', // 默认状态
      }));

      // c. 批量插入物料信息到 'inquiry_items' 表
      const { error: itemsError } = await supabase
        .from('inquiry_items')
        .insert(itemsToInsert);

      if (itemsError) throw itemsError; // 如果插入失败，抛出错误

      // --- 数据库事务结束 ---

      setSuccessMessage('数据成功写入 Supabase！');
      // 操作成功后清空页面状态
      setRawText('');
      setParsedData(null);

    } catch (e: any) {
      console.error('Supabase write error:', e);
      setError(`数据库写入失败: ${e.message}`);
    } finally {
      setIsWriting(false);
    }
  };

  // 5. 当解析出新数据时，自动查询替代料
  useEffect(() => {
    // 确保有解析数据，有物料，并且还没有进行过推荐查询
    if (parsedData && parsedData.items.length > 0 && !parsedData.items[0].recommendation) {
      const fetchRecommendations = async () => {
        setIsFetchingRecommendations(true);
        try {
          const updatedItems = await Promise.all(
            parsedData.items.map(async (item) => {
              const { data, error } = await supabase
                .from('part_knowledge_base')
                .select('alternative_part, alternative_brand')
                .eq('part_number', item.part_number)
                .single();

              if (error || !data || !data.alternative_part) {
                return { ...item, recommendation: '暂无推荐' };
              }
              
              const recommendation = `推荐平替: ${data.alternative_part} (${data.alternative_brand || 'N/A'})`;
              return { ...item, recommendation };
            })
          );

          setParsedData(prevData => prevData ? { ...prevData, items: updatedItems } : null);

        } catch (e: any) {
          console.error('Error fetching recommendations:', e);
          const updatedItems = parsedData.items.map(item => ({ ...item, recommendation: '查询失败' }));
          setParsedData(prevData => prevData ? { ...prevData, items: updatedItems } : null);
        } finally {
          setIsFetchingRecommendations(false);
        }
      };

      fetchRecommendations();
    }
  }, [parsedData]); // 仅当 parsedData 对象本身发生变化时触发

  // 6. 解析AI建议的辅助函数
  const extractAlternativeInfo = (aiSuggestion: string): { alternative_part: string; alternative_brand: string } | null => {
    if (!aiSuggestion || aiSuggestion.includes('暂无')) return null;

    const match = aiSuggestion.match(/(?:推荐平替|Alternative):\s*([^\s(]+)\s*\(([^)]+)\)/);
    if (match && match[1] && match[2]) {
      return {
        alternative_part: match[1].trim(),
        alternative_brand: match[2].trim(),
      };
    }
    return null;
  };

  // 7. 将 AI 建议保存到知识库
  const handleSaveToKnowledgeBase = async (item: BomItem, index: number) => {
    const suggestion = item.ai_recommendation || item.recommendation;
    if (!suggestion) return;

    const alternativeInfo = extractAlternativeInfo(suggestion);
    if (!alternativeInfo) {
      console.error("无法从建议中提取有效信息：", suggestion);
      // 这里可以添加用户提示，例如一个短暂的toast
      return;
    }

    setSavingToKnowledgeBase(prev => ({ ...prev, [index]: true }));

    try {
      const { error } = await supabase
        .from('part_knowledge_base')
        .upsert({
          part_number: item.part_number,
          brand: item.brand,
          alternative_part: alternativeInfo.alternative_part,
          alternative_brand: alternativeInfo.alternative_brand,
          source: 'ai_suggestion',
        }, { onConflict: 'part_number' });

      if (error) {
        // 如果upsert因为权限等原因失败，则抛出错误
        throw error;
      }

      // 更新UI状态，标记为已保存
      setSavedRows(prev => new Set(prev).add(index));

    } catch (e: any) {
      console.error("写入知识库失败:", e.message);
      // 在这里设置一个错误提示给用户
    } finally {
      setSavingToKnowledgeBase(prev => ({ ...prev, [index]: false }));
    }
  };


  // --- UI 渲染 ---

  // 密码输入遮罩层
  if (!isAuthenticated) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-100">
        <div className="p-8 bg-white rounded-lg shadow-xl w-full max-w-sm text-center">
          <KeyRound className="mx-auto h-12 w-12 text-gray-400" />
          <h2 className="mt-4 text-2xl font-bold text-gray-800">内部访问</h2>
          <p className="mt-2 text-gray-600">请输入访问密码进入工作台</p>
          <form onSubmit={handlePasswordSubmit} className="mt-6">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="请输入密码..."
            />
            {passwordError && (
              <p className="mt-2 text-sm text-red-600">密码错误，请重试。</p>
            )}
            <button
              type="submit"
              className="mt-4 w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700 transition duration-300 flex items-center justify-center"
            >
              <ArrowRight className="mr-2 h-4 w-4" />
              进入
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 主工作台界面
  return (
    <div className="min-h-screen bg-gray-50 text-gray-800">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-gray-900">BOM Data Ingestion Hub</h1>
          <p className="text-sm text-gray-500">一个用于从非结构化文本中提取询价信息的内部工具</p>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

          {/* 左侧：输入区 */}
          <div className="bg-white p-6 rounded-lg shadow-md">
            <div className="flex border-b mb-4">
              <button
                onClick={() => setActiveTab('paste')}
                className={`flex items-center px-4 py-2 text-lg font-semibold transition-colors duration-200 ${activeTab === 'paste' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-blue-500'}`}>
                <FileText className="mr-2 h-5 w-5" />
                粘贴文本
              </button>
              <button
                onClick={() => setActiveTab('upload')}
                className={`flex items-center px-4 py-2 text-lg font-semibold transition-colors duration-200 ${activeTab === 'upload' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-blue-500'}`}>
                <FileUp className="mr-2 h-5 w-5" />
                上传BOM
              </button>
            </div>

            {activeTab === 'paste' && (
              <div>
                <h2 className="text-xl font-semibold mb-4 flex items-center">
                  <UploadCloud className="mr-2 h-6 w-6 text-blue-500" />
                  1. 粘贴询价内容
                </h2>
                <textarea
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="请在此处粘贴客户询价的聊天记录或邮件内容..."
                  className="w-full h-80 p-4 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
                <button
                  onClick={() => handleParse(rawText)}
                  disabled={isParsing}
                  className="mt-4 w-full bg-blue-600 text-white py-3 rounded-md hover:bg-blue-700 transition duration-300 disabled:bg-blue-300 flex items-center justify-center"
                >
                  {isParsing ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      AI 解析中...
                    </>
                  ) : (
                    '开始解析'
                  )}
                </button>
              </div>
            )}

            {activeTab === 'upload' && (
                <div>
                    <h2 className="text-xl font-semibold mb-4 flex items-center">
                        <UploadCloud className="mr-2 h-6 w-6 text-blue-500" />
                        1. 上传 BOM (Excel/CSV)
                    </h2>
                    <div
                        onDragOver={onDragOver}
                        onDrop={onDrop}
                        onClick={() => document.getElementById('file-input')?.click()}
                        className="w-full h-80 p-4 border-2 border-dashed border-gray-300 rounded-md flex flex-col items-center justify-center text-gray-500 hover:border-blue-500 hover:text-blue-500 transition cursor-pointer"
                    >
                        <input type="file" id="file-input" className="hidden" onChange={onFileChange} accept=".xlsx, .xls, .csv" />
                        <FileUp size={48} className="mb-4" />
                        <p className="font-semibold">拖拽文件到此处，或点击上传</p>
                        <p className="text-sm">支持 Excel (.xlsx, .xls) 和 .csv 文件</p>
                    </div>
                     <p className="mt-2 text-xs text-gray-500">* 文件内容会被转换成文本，并自动开始解析。如果行数超过100行，将只截取前100行。</p>
                </div>
            )}
          </div>

          {/* 右侧：校验与确认区 */}
          <div className="bg-white p-6 rounded-lg shadow-md">
            <h2 className="text-xl font-semibold mb-4 flex items-center">
              <CheckCircle className="mr-2 h-6 w-6 text-green-500" />
              2. 校验并存入数据库
            </h2>
            
            {/* 状态信息展示 */}
            {error && (
              <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-md flex items-center">
                <AlertTriangle className="h-5 w-5 mr-2"/>
                <strong>错误:</strong> {error}
              </div>
            )}
            {successMessage && (
              <div className="mb-4 p-3 bg-green-100 border border-green-400 text-green-700 rounded-md flex items-center">
                <CheckCircle className="h-5 w-5 mr-2"/>
                <strong>成功:</strong> {successMessage}
              </div>
            )}

            {/* 解析结果展示 */}
            {parsedData ? (
              <div className="space-y-6">
                {/* 客户信息卡片 */}
                <div>
                  <h3 className="font-semibold text-lg mb-2">客户信息</h3>
                  <div className="bg-gray-100 p-4 rounded-lg">
                    <p><strong>客户名称:</strong> {parsedData.customerInfo.customer_name || 'N/A'}</p>
                    <p><strong>邮箱:</strong> {parsedData.customerInfo.customer_email || 'N/A'}</p>
                    <p><strong>国家:</strong> {parsedData.customerInfo.country || 'N/A'}</p>
                    <p><strong>来源:</strong> {parsedData.customerInfo.source || 'N/A'}</p>
                  </div>
                </div>

                {/* 物料信息表格 */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="font-semibold text-lg">物料明细</h3>
                    <a 
                      href={`https://supabase.com/dashboard/project/${process.env.NEXT_PUBLIC_SUPABASE_PROJECT_ID}/editor/table/part_knowledge_base`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center text-sm text-blue-600 hover:text-blue-800 hover:underline"
                    >
                      <ExternalLink className="mr-1 h-4 w-4" />
                      查看公司知识库
                    </a>
                  </div>
                  <p className="text-sm text-gray-500 mb-2">录入时间: {new Date().toLocaleString()}</p>
                  <div className="overflow-x-auto border rounded-lg">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">物料型号</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">品牌</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">数量</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">目标价</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">货币</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">AI 推荐</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">AI 专家建议</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {parsedData.items.map((item, index) => (
                          <tr key={index}>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{item.part_number}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.brand || 'N/A'}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.quantity ?? 'N/A'}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.target_price ?? 'N/A'}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.currency || 'N/A'}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {isFetchingRecommendations ? (
                                <div className="flex items-center text-gray-400">
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  查询中...
                                </div>
                              ) : item.recommendation ? (
                                item.recommendation.startsWith('推荐') ? (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                    <Sparkles className="mr-1.5 h-3 w-3" />
                                    {item.recommendation}
                                  </span>
                                ) : (
                                  item.recommendation
                                )
                              ) : (
                                <span className="text-gray-400">暂无推荐</span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm">
                              <div className="flex items-center justify-between">
                                {
                                  item.ai_recommendation && item.ai_recommendation !== '暂无平替建议' ? (
                                    <span className="text-blue-600 font-semibold">{item.ai_recommendation}</span>
                                  ) : (
                                    <span className="text-gray-400">暂无平替建议</span>
                                  )
                                }
                                {extractAlternativeInfo(item.ai_recommendation || '') && (
                                    <button
                                        onClick={() => handleSaveToKnowledgeBase(item, index)}
                                        disabled={savingToKnowledgeBase[index] || savedRows.has(index)}
                                        className="ml-4 p-1.5 text-xs font-medium rounded-md transition-colors disabled:cursor-not-allowed flex items-center bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:bg-green-100 disabled:text-green-700"
                                    >
                                        {savingToKnowledgeBase[index] ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : savedRows.has(index) ? (
                                            <>
                                                <CheckCircle className="h-4 w-4" />
                                                <span className="ml-1.5">已收录</span>
                                            </>
                                        ) : (
                                            <>
                                                <Save className="h-4 w-4" />
                                                <span className="ml-1.5">收录</span>
                                            </>
                                        )}
                                    </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 确认写入按钮 */}
                <button
                  onClick={handleWriteToSupabase}
                  disabled={isWriting}
                  className="w-full bg-green-600 text-white py-3 rounded-md hover:bg-green-700 transition duration-300 disabled:bg-green-300 flex items-center justify-center"
                >
                  {isWriting ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      写入中...
                    </>
                  ) : (
                    <>
                      <Database className="mr-2 h-5 w-5" />
                      确认写入 Supabase
                    </>
                  )}
                </button>
              </div>
            ) : (
              // 等待解析的占位符
              <div className="text-center text-gray-500 py-16">
                <p>解析结果将在此处显示</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

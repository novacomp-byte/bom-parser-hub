"use client";

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { UploadCloud, CheckCircle, ArrowRight, Loader2, KeyRound, AlertTriangle, Database, FileText, FileUp, Sparkles, ExternalLink, Save, Printer, Mail, ClipboardCheck, MessageSquare, Upload, Edit } from 'lucide-react';
import * as XLSX from 'xlsx';

const formatBeijingTime = (utcString: string | null) => {
  if (!utcString) return '-';
  return new Date(utcString).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
};

interface BomItem {
  part_number: string;
  brand: string;
  quantity: number | null;
  target_price: number | null;
  currency: string;
  recommendation?: string;
  ai_recommendation?: string;
}

interface QuoteItem extends BomItem {
  our_quote: string;
  lead_time: string;
  use_replacement: boolean;
}

interface ParsedData {
  customerInfo: {
    customer_name: string;
    customer_email: string;
    country: string;
    source: string;
  };
  items: BomItem[];
}

export default function Home() {
  const [activeDemandTab, setActiveDemandTab] = useState<'text' | 'upload'>('text');
  const [rawText, setRawText] = useState('');
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isWriting, setIsWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const [isFetchingRecommendations, setIsFetchingRecommendations] = useState(false);
  const [savingToKnowledgeBase, setSavingToKnowledgeBase] = useState<Record<number, boolean>>({});
  const [savedRows, setSavedRows] = useState<Set<number>>(new Set());
  const [inquiryCreatedAt, setInquiryCreatedAt] = useState<string | null>(null);

  const [showQuotePanel, setShowQuotePanel] = useState(false);
  const [quoteItems, setQuoteItems] = useState<QuoteItem[]>([]);
  const [copySuccess, setCopySuccess] = useState(false);

  const [inventoryData, setInventoryData] = useState<Record<string, { stock: number | null; price: number | null }>>({});
  const [isCheckingInventory, setIsCheckingInventory] = useState(false);

  // 【新增】：用于存储平替型号的库存状态
  const [altInventoryData, setAltInventoryData] = useState<Record<string, { stock: number | null; price: number | null }>>({});

  const [inventoryTab, setInventoryTab] = useState<'ai' | 'excel' | 'manual'>('ai');
  const [inventoryAiText, setInventoryAiText] = useState('');
  const [isUploadingExcel, setIsUploadingExcel] = useState(false);
  const [excelUploadError, setExcelUploadError] = useState<string | null>(null);
  const [excelUploadSuccess, setExcelUploadSuccess] = useState<string | null>(null);
  const [isParsingSupply, setIsParsingSupply] = useState(false);
  const [supplyParseSuccess, setSupplyParseSuccess] = useState<string | null>(null);
  const [supplyParseError, setSupplyParseError] = useState<string | null>(null);
  const [supplyParsedItems, setSupplyParsedItems] = useState<any[] | null>(null); 
  const [progress, setProgress] = useState<string | null>(null);

  const [inventoryPartNumber, setInventoryPartNumber] = useState('');
  const [inventoryBrand, setInventoryBrand] = useState('');
  const [inventoryStock, setInventoryStock] = useState('');
  const [inventoryCostPrice, setInventoryCostPrice] = useState('');
  const [isSavingInventory, setIsSavingInventory] = useState(false);
  const [inventorySuccess, setInventorySuccess] = useState<string | null>(null);
  const [inventoryError, setInventoryError] = useState<string | null>(null);

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const correctPassword = process.env.NEXT_PUBLIC_INTERNAL_PASSCODE;
    if (password === correctPassword) {
      setIsAuthenticated(true);
      setPasswordError(false);
    } else {
      setPasswordError(true);
    }
  };

  const extractAlternativeInfo = (aiSuggestion: string): { alternative_part: string; alternative_brand: string } | null => {
    if (!aiSuggestion || aiSuggestion.includes('暂无')) return null;
    const match = aiSuggestion.match(/(?:平替型号|推荐平替|平替|Alternative)[：:]\s*([^\s(]+)\s*(?:\(([^)]+)\))?/);
    if (match && match[1]) {
      return {
        alternative_part: match[1].trim(),
        alternative_brand: match[2] ? match[2].trim() : 'N/A',
      };
    }
    return null;
  };

  // 修改：当报价项出现时，不仅查询原型号，还查询 AI 推荐的平替型号
  useEffect(() => {
    if (quoteItems.length > 0) {
      const checkInventory = async () => {
        setIsCheckingInventory(true);
        const newInventoryData: Record<string, { stock: number | null; price: number | null }> = {};
        const newAltInventoryData: Record<string, { stock: number | null; price: number | null }> = {};

        for (const item of quoteItems) {
          // 1. 查原型号
          const { data, error } = await supabase
            .schema('erp_private')
            .from('internal_inventory')
            .select('actual_stock, cost_price')
            .eq('part_number', item.part_number)
            .single();

          if (data) {
            newInventoryData[item.part_number] = {
              stock: data.actual_stock,
              price: data.cost_price,
            };
          }

          // 2. 查平替型号 (如果有推荐的话)
          const suggestionText = item.ai_recommendation || item.recommendation;
          const altInfo = extractAlternativeInfo(suggestionText || '');
          if (altInfo && altInfo.alternative_part) {
             const { data: altData } = await supabase
              .schema('erp_private')
              .from('internal_inventory')
              .select('actual_stock, cost_price')
              .eq('part_number', altInfo.alternative_part)
              .single();
              
              if(altData) {
                 // 用原型号作为 key 存储其平替的库存状态，方便渲染
                 newAltInventoryData[item.part_number] = {
                    stock: altData.actual_stock,
                    price: altData.cost_price
                 };
              }
          }
        }
        setInventoryData(newInventoryData);
        setAltInventoryData(newAltInventoryData);
        setIsCheckingInventory(false);
      };
      checkInventory();
    }
  }, [quoteItems]);

  const handleParse = async (textToParse: string) => {
    setError(null);
    setSuccessMessage(null);
    setParsedData(null);
    setShowQuotePanel(false); 
    setQuoteItems([]); 
    setSavedRows(new Set()); 
    setInquiryCreatedAt(null); 

    if (!textToParse.trim()) {
      setError("输入内容不能为空。");
      return;
    }

    setIsParsing(true);
    try {
      const response = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToParse }),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'AI 解析失败');
      }

      const data: ParsedData = await response.json();
      setParsedData(data);

    } catch (e: any) {
      setError(e.message || '发生未知错误');
    } finally {
      setIsParsing(false);
    }
  };

  const handleBOMFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = e.target?.result;
        if (!data) throw new Error("无法读取文件数据。");

        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        const dataRows = jsonData.filter(row => Array.isArray(row) && row.length > 0 && row.some(cell => cell != null && cell.toString().trim() !== ''));

        if (dataRows.length === 0) {
          setError("文件中未找到有效数据行。");
          return;
        }

        setError(null);
        setSuccessMessage(null);
        setParsedData({ customerInfo: { customer_name: '', customer_email: '', country: '', source: 'bom_upload' }, items: [] });
        setShowQuotePanel(false); 
        setQuoteItems([]); 
        setSavedRows(new Set()); 
        setInquiryCreatedAt(null);
        setIsParsing(true);
        setProgress(`🚀 智能解析中... (已完成: 0 / ${dataRows.length} 行)`);

        for (let i = 0; i < dataRows.length; i += 15) {
          const chunk = dataRows.slice(i, i + 15);
          const chunkText = chunk.map(row => JSON.stringify(row)).join('\n');

          try {
            const response = await fetch('/api/parse', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ text: chunkText })
            });

            if (!response.ok) {
              throw new Error(`API 异常，状态码: ${response.status}`);
            }

            const responseData = await response.json();
            
            if (responseData.items && Array.isArray(responseData.items)) {
              setParsedData(prev => {
                const prevItems = prev?.items || [];
                const customerInfo = prev?.customerInfo || responseData.customerInfo || { customer_name: '', customer_email: '', country: '', source: 'bom_upload' };
                return {
                    customerInfo: customerInfo,
                    items: [...prevItems, ...responseData.items]
                };
              });
            }

          } catch (error) {
            console.error("批次解析失败:", error);
          }

          const currentDone = Math.min(i + 15, dataRows.length);
          setProgress(`🚀 智能解析中... (已完成: ${currentDone} / ${dataRows.length} 行)`);

          await new Promise(resolve => setTimeout(resolve, 1500));
        }

      } catch (error: any) {
        console.error("文件读取或处理失败:", error);
        setError(`文件处理失败: ${error.message}`);
      } finally {
        setIsParsing(false); 
        setProgress(null); 
      }
    };

    reader.onerror = (error) => {
      console.error("文件读取错误:", error);
      setError("读取文件时发生未知错误。");
      setIsParsing(false);
      setProgress(null);
    };
    
    reader.readAsArrayBuffer(file);
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => e.preventDefault();
  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleBOMFileUpload(files[0]);
    }
  };
  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleBOMFileUpload(files[0]);
    }
  };

  const handleWriteToSupabase = async () => {
    if (!parsedData) return;
    setIsWriting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const { data: inquiryData, error: inquiryError } = await supabase
        .schema('erp_private')
        .from('inquiries')
        .insert({ ...parsedData.customerInfo, status: 'pending' })
        .select('id, created_at')
        .single();

      if (inquiryError) throw inquiryError;
      if (!inquiryData) throw new Error("未能获取到询价记录的 ID。");

      setInquiryCreatedAt(inquiryData.created_at);

      const inquiryId = inquiryData.id;
      const itemsToInsert = parsedData.items.map(item => ({
        part_number: item.part_number,
        brand: item.brand,
        quantity: item.quantity,
        target_price: item.target_price,
        currency: item.currency,
        inquiry_id: inquiryId,
        status: 'pending',
      }));

      const { error: itemsError } = await supabase.schema('erp_private').from('inquiry_items').insert(itemsToInsert);
      if (itemsError) throw itemsError;

      setSuccessMessage('数据成功写入 Supabase！现在可以开始核价。');
      
      const initialQuoteItems = parsedData.items.map(item => ({
        ...item,
        our_quote: '',
        lead_time: '',
        use_replacement: false,
      }));
      setQuoteItems(initialQuoteItems);
      setShowQuotePanel(true);
      
      setRawText('');

    } catch (e: any) {
      console.error('Supabase write error:', e);
      setError(`数据库写入失败: ${e.message}`);
    } finally {
      setIsWriting(false);
    }
  };
  
  useEffect(() => {
    if (parsedData && parsedData.items.length > 0 && !parsedData.items[0].recommendation) {
      const fetchRecommendations = async () => {
        setIsFetchingRecommendations(true);
        try {
          const updatedItems = await Promise.all(
            parsedData.items.map(async (item) => {
              const { data, error } = await supabase
                .schema('erp_private')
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
  }, [parsedData]);


  const handleSaveToKnowledgeBase = async (item: BomItem, index: number) => {
    const suggestion = item.ai_recommendation;
    if (!suggestion || suggestion.includes('暂无')) return;

    const alternativeInfo = extractAlternativeInfo(suggestion);
    if (!alternativeInfo) {
      console.error("无法从建议中提取有效信息：", suggestion);
      setError(`无法从建议中提取有效信息: ${suggestion}`);
      return;
    }

    setSavingToKnowledgeBase(prev => ({ ...prev, [index]: true }));
    try {
      const { error } = await supabase
        .schema('erp_private')
        .from('part_knowledge_base')
        .upsert({
          part_number: item.part_number,
          brand: item.brand,
          alternative_part: alternativeInfo.alternative_part,
          alternative_brand: alternativeInfo.alternative_brand,
          supplier_info: suggestion,
          source: 'ai_suggestion',
        }, { onConflict: 'part_number' });

      if (error) throw error;
      setSavedRows(prev => new Set(prev).add(index));
    } catch (e: any) {
      console.error("写入知识库失败:", e.message);
      setError(`收录失败: ${e.message}`);
    } finally {
      setSavingToKnowledgeBase(prev => ({ ...prev, [index]: false }));
    }
  };

  const handleInventorySubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setInventoryError(null);
      setInventorySuccess(null);
      setSupplyParsedItems(null);

      if (!inventoryPartNumber.trim() || !inventoryCostPrice.trim()) {
          setInventoryError("型号和成本底价不能为空。");
          return;
      }

      setIsSavingInventory(true);
      try {
          const { error } = await supabase
              .schema('erp_private')
              .from('internal_inventory')
              .upsert({
                  part_number: inventoryPartNumber,
                  brand: inventoryBrand,
                  actual_stock: inventoryStock ? parseInt(inventoryStock, 10) : null,
                  cost_price: parseFloat(inventoryCostPrice),
              }, { onConflict: 'part_number' });

          if (error) throw error;

          setInventorySuccess("✅ 已成功录入/更新私有库存！");
          setInventoryPartNumber('');
          setInventoryBrand('');
          setInventoryStock('');
          setInventoryCostPrice('');
          setTimeout(() => setInventorySuccess(null), 3000);

      } catch (e: any) {
          console.error("Inventory write error:", e);
          setInventoryError(`录入失败: ${e.message}`);
      } finally {
          setIsSavingInventory(false);
      }
  };

  const handleQuoteChange = (index: number, field: keyof QuoteItem, value: string | boolean) => {
    const updatedItems = [...quoteItems];
    (updatedItems[index] as any)[field] = value;
    setQuoteItems(updatedItems);
  };

  const handleCopyEmail = () => {
    if (!parsedData) return;
    
    const quoteBody = quoteItems.map(item => {
      const partNumber = item.use_replacement ? extractAlternativeInfo(item.ai_recommendation || item.recommendation || '')?.alternative_part || item.part_number : item.part_number;
      return `${partNumber} | ${item.our_quote} ${item.currency} | ${item.lead_time}`;
    }).join('\n');

    const emailText = `
Hi ${parsedData.customerInfo.customer_name || 'Team'},

Thanks for your inquiry. Please find our offer below:

Part Number | Price | Lead Time
--- | --- | ---
${quoteBody}

Feel free to let me know if you have any questions.

Best regards,
[Your Name]
    `.trim();

    navigator.clipboard.writeText(emailText).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const calculateTotal = () => {
    return quoteItems.reduce((acc, item) => {
      const unitPrice = parseFloat(item.our_quote) || 0;
      const quantity = item.quantity || 0;
      return acc + (unitPrice * quantity);
    }, 0).toFixed(2);
  };
  
  const handleInventoryExcelUpload = (file: File) => {
    setExcelUploadError(null);
    setExcelUploadSuccess(null);
    setIsUploadingExcel(true);
    setSupplyParsedItems(null);

    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const data = e.target?.result;
        if (!data) {
          throw new Error("无法读取文件。");
        }
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const json: any[] = XLSX.utils.sheet_to_json(worksheet);

        if (json.length === 0) {
          throw new Error("Excel 文件为空或格式不正确。");
        }

        const fieldAliases = {
          part_number: ['型号', 'part', 'pn', '料号'],
          brand: ['品牌', 'brand', 'mfg'],
          actual_stock: ['数量', '库存', 'qty', 'stock'],
          cost_price: ['价格', '底价', '单价', 'price', 'cost'],
        };

        const headers = Object.keys(json[0]);
        const headerMapping: { [key: string]: string } = {};

        for (const standardField in fieldAliases) {
          const aliases = fieldAliases[standardField as keyof typeof fieldAliases];
          const foundHeader = headers.find(header => 
            aliases.some(alias => header.toLowerCase().includes(alias))
          );
          if (foundHeader) {
            headerMapping[standardField] = foundHeader;
          }
        }
        
        if (!headerMapping.part_number) {
            throw new Error("文件表头必须包含‘型号', 'part', 'pn' 或 '料号'中的一个。");
        }

        const cleanNumber = (val: any): number | null => {
            if (val === null || val === undefined) return null;
            if (typeof val === 'number') return isNaN(val) ? null : val;
            let strVal = String(val).toLowerCase().trim();
            
            let multiplier = 1;
            if (strVal.endsWith('k')) {
                multiplier = 1000;
                strVal = strVal.slice(0, -1);
            }
            
            const num = parseFloat(strVal.replace(/[^0-9.-]/g, ''));
            return isNaN(num) ? null : num * multiplier;
        }

        const validItems = json.map(row => {
          const part_number = row[headerMapping.part_number]?.toString().trim();
          if (!part_number) return null;

          return {
            part_number,
            brand: row[headerMapping.brand]?.toString().trim() || 'Unknown',
            actual_stock: cleanNumber(row[headerMapping.actual_stock]),
            cost_price: cleanNumber(row[headerMapping.cost_price]),
          };
        }).filter((item): item is NonNullable<typeof item> => item !== null);

        if (validItems.length === 0) {
          throw new Error("在文件中未找到任何有效的物料行。");
        }

        const { error: upsertError } = await supabase
          .schema('erp_private')
          .from('internal_inventory')
          .upsert(validItems, { onConflict: 'part_number' });

        if (upsertError) {
          throw upsertError;
        }

        setExcelUploadSuccess(`✅ 成功批量入库 ${validItems.length} 条记录！`);
        setSupplyParsedItems(validItems.slice(0, 5)); 

      } catch (err: any) {
        setExcelUploadError(`处理失败: ${err.message}`);
      } finally {
        setIsUploadingExcel(false);
      }
    };

    reader.onerror = (error) => {
      console.error("File reading error:", error);
      setExcelUploadError("读取文件时发生错误。");
      setIsUploadingExcel(false);
    };

    reader.readAsArrayBuffer(file);
  };

  const handleAiSupplyParse = async () => {
    if (!inventoryAiText.trim()) {
      setSupplyParseError("粘贴内容不能为空。");
      return;
    }
    setSupplyParseError(null);
    setSupplyParseSuccess(null);
    setSupplyParsedItems(null); 
    setIsParsingSupply(true);

    try {
      const response = await fetch('/api/parse-supply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inventoryAiText }),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'AI 解析失败');
      }

      const data = await response.json();
      if (!data.items || data.items.length === 0) {
        throw new Error("AI 未能解析出有效物料。");
      }

      const { error: upsertError } = await supabase
        .schema('erp_private')
        .from('internal_inventory')
        .upsert(data.items, { onConflict: 'part_number' });

      if (upsertError) {
        throw upsertError;
      }
      
      setSupplyParsedItems(data.items); 
      setSupplyParseSuccess(`✅ 解析并入库成功！共处理 ${data.items.length} 条记录。`);
      setInventoryAiText('');

    } catch (err: any) {
      setSupplyParseError(`处理失败: ${err.message}`);
    } finally {
      setIsParsingSupply(false);
    }
  };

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

  return (
    <>
      <div className="min-h-screen bg-gray-50 text-gray-800 print:hidden">
        <header className="bg-white shadow-sm print:hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col items-center justify-center text-center">
            <h1 className="text-2xl font-bold text-gray-900">智能 BOM 报价工作台</h1>
            <p className="text-sm text-gray-500">一个用于从非结构化文本中提取询价信息的内部工具</p>
            <a href="/guide" target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500">
              📖 查看系统使用指南
            </a>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 print:hidden">
          <div className="space-y-8">

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              
              <div className={`bg-white p-6 rounded-lg shadow-md`}>
                <h2 className="text-xl font-semibold mb-4 flex items-center">
                  ☁️ 1. 客户询价解析 (Demand)
                </h2>
                 <div className="flex border-b mb-4">
                  <button onClick={() => setActiveDemandTab('text')} className={`flex items-center px-4 py-2 text-lg font-semibold transition-colors duration-200 ${activeDemandTab === 'text' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-blue-500'}`}>
                    <FileText className="mr-2 h-5 w-5" /> 粘贴文本
                  </button>
                  <button onClick={() => setActiveDemandTab('upload')} className={`flex items-center px-4 py-2 text-lg font-semibold transition-colors duration-200 ${activeDemandTab === 'upload' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-blue-500'}`}>
                    <FileUp className="mr-2 h-5 w-5" /> 上传BOM
                  </button>
                </div>

                {activeDemandTab === 'text' && (
                  <div>
                    <textarea
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      placeholder="请在此处粘贴客户询价的聊天记录或邮件内容..."
                      className="w-full h-80 p-4 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                    <button onClick={() => handleParse(rawText)} disabled={isParsing} className="mt-4 w-full bg-blue-600 text-white py-3 rounded-md hover:bg-blue-700 transition duration-300 disabled:bg-blue-300 flex items-center justify-center">
                      {isParsing ? (<><Loader2 className="mr-2 h-5 w-5 animate-spin" /> AI 解析中...</>) : '开始解析'}
                    </button>
                  </div>
                )}

                {activeDemandTab === 'upload' && (
                    <div>
                      {isParsing ? (
                        <div className="w-full h-80 p-4 border-2 border-dashed border-gray-300 rounded-md flex flex-col items-center justify-center text-blue-600 bg-gray-50">
                          <Loader2 size={48} className="mb-4 animate-spin" />
                          <p className="font-semibold text-lg">{progress || '🚀 智能解析中...'}</p>
                        </div>
                      ) : (
                        <div onDragOver={onDragOver} onDrop={onDrop} onClick={() => document.getElementById('file-input')?.click()} className="w-full h-80 p-4 border-2 border-dashed border-gray-300 rounded-md flex flex-col items-center justify-center text-gray-500 hover:border-blue-500 hover:text-blue-500 transition cursor-pointer">
                            <input type="file" id="file-input" className="hidden" onChange={onFileChange} accept=".xlsx, .xls, .csv" />
                            <FileUp size={48} className="mb-4" />
                            <p className="font-semibold">拖拽 BOM 文件到此处，或点击上传</p>
                            <p className="text-sm">(支持 Excel/CSV)</p>
                        </div>
                      )}
                    </div>
                )}
              </div>

               <div className="bg-white p-6 rounded-lg shadow-md">
                <h2 className="text-xl font-semibold mb-4 flex items-center">
                  🏭 快速入库/更新底价 (Supply)
                </h2>
                 <div className="flex border-b mb-4">
                    <button onClick={() => { setInventoryTab('ai'); setSupplyParsedItems(null); }} className={`flex items-center px-4 py-2 font-semibold transition-colors duration-200 ${inventoryTab === 'ai' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-blue-500'}`}>
                        <MessageSquare className="mr-2 h-5 w-5" /> 粘贴报价
                    </button>
                    <button onClick={() => { setInventoryTab('excel'); setSupplyParsedItems(null); }} className={`flex items-center px-4 py-2 font-semibold transition-colors duration-200 ${inventoryTab === 'excel' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-blue-500'}`}>
                        <Upload className="mr-2 h-5 w-5" /> 上传库存表
                    </button>
                    <button onClick={() => { setInventoryTab('manual'); setSupplyParsedItems(null); }} className={`flex items-center px-4 py-2 font-semibold transition-colors duration-200 ${inventoryTab === 'manual' ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-blue-500'}`}>
                        <Edit className="mr-2 h-5 w-5" /> 手动单条
                    </button>
                 </div>
                 
                {inventoryTab === 'ai' && (
                    <div className="space-y-4">
                         <textarea
                            value={inventoryAiText}
                            onChange={(e) => setInventoryAiText(e.target.value)}
                            placeholder="在此粘贴供应商的聊天记录或报价文本，AI 将自动识别型号、价格和库存..."
                            className="w-full h-48 p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button 
                            onClick={handleAiSupplyParse} 
                            disabled={isParsingSupply}
                            className="w-full bg-green-600 text-white py-2.5 rounded-md hover:bg-green-700 transition duration-300 flex items-center justify-center disabled:bg-green-300"
                        >
                            {isParsingSupply ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Sparkles className="mr-2 h-5 w-5" />} 
                            AI 解析并入库
                        </button>
                        {supplyParseError && (<p className="text-sm text-red-600 mt-2">{supplyParseError}</p>)}
                        {supplyParseSuccess && (<p className="text-sm text-green-600 mt-2">{supplyParseSuccess}</p>)}

                        {supplyParsedItems && supplyParsedItems.length > 0 && (
                          <div className="mt-4">
                            <p className="text-sm font-semibold text-gray-700 mb-2">AI 解析并入库结果:</p>
                            <div className="border border-gray-200 rounded-lg overflow-hidden">
                              <table className="w-full text-sm">
                                <thead className="bg-gray-50">
                                  <tr>
                                    <th className="p-2 text-left font-semibold text-gray-600">型号 (Part)</th>
                                    <th className="p-2 text-left font-semibold text-gray-600">品牌 (Brand)</th>
                                    <th className="p-2 text-left font-semibold text-gray-600">数量 (Stock)</th>
                                    <th className="p-2 text-left font-semibold text-gray-600">底价 (Cost)</th>
                                  </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                  {supplyParsedItems.map((item, index) => (
                                    <tr key={index} className="hover:bg-gray-50">
                                      <td className="p-2 whitespace-nowrap font-mono text-gray-800">{item.part_number}</td>
                                      <td className="p-2 whitespace-nowrap text-gray-600">{item.brand || 'N/A'}</td>
                                      <td className="p-2 whitespace-nowrap text-gray-600">{item.actual_stock?.toLocaleString() || 'N/A'}</td>
                                      <td className="p-2 whitespace-nowrap text-gray-800 font-medium">{item.cost_price ? `¥${item.cost_price}` : 'N/A'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                    </div>
                )}

                {inventoryTab === 'excel' && (
                    <div className="space-y-4">
                        <div 
                            onClick={() => document.getElementById('inventory-file-input')?.click()} 
                            className="w-full h-48 p-4 border-2 border-dashed border-gray-300 rounded-md flex flex-col items-center justify-center text-gray-500 hover:border-blue-500 hover:text-blue-500 transition cursor-pointer"
                        >
                            <input 
                                type="file" 
                                id="inventory-file-input" 
                                className="hidden" 
                                onChange={(e) => e.target.files && handleInventoryExcelUpload(e.target.files[0])} 
                                accept=".xlsx, .xls, .csv" 
                            />
                            <UploadCloud size={40} className="mb-2" />
                            <p className="font-semibold">点击或拖拽文件上传</p>
                            <p className="text-sm">支持 .xlsx, .xls, .csv 格式</p>
                        </div>
                        {isUploadingExcel && (
                            <div className="flex items-center justify-center text-blue-600">
                                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                                正在处理文件...
                            </div>
                        )}
                        {excelUploadError && (<p className="text-sm text-red-600">{excelUploadError}</p>)}
                        {excelUploadSuccess && (<p className="text-sm text-green-600">{excelUploadSuccess}</p>)}
                        {supplyParsedItems && supplyParsedItems.length > 0 && (
                          <div className="mt-4">
                            <p className="text-sm font-semibold text-gray-700 mb-2">上传数据预览 (前 5 条):</p>
                            <div className="border border-gray-200 rounded-lg overflow-hidden">
                              <table className="w-full text-sm">
                                <thead className="bg-gray-50">
                                  <tr>
                                    <th className="p-2 text-left font-semibold text-gray-600">型号 (Part)</th>
                                    <th className="p-2 text-left font-semibold text-gray-600">品牌 (Brand)</th>
                                    <th className="p-2 text-left font-semibold text-gray-600">数量 (Stock)</th>
                                    <th className="p-2 text-left font-semibold text-gray-600">底价 (Cost)</th>
                                  </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                  {supplyParsedItems.map((item, index) => (
                                    <tr key={index} className="hover:bg-gray-50">
                                      <td className="p-2 whitespace-nowrap font-mono text-gray-800">{item.part_number}</td>
                                      <td className="p-2 whitespace-nowrap text-gray-600">{item.brand || 'N/A'}</td>
                                      <td className="p-2 whitespace-nowrap text-gray-600">{item.actual_stock?.toLocaleString() || 'N/A'}</td>
                                      <td className="p-2 whitespace-nowrap text-gray-800 font-medium">{item.cost_price ? `¥${item.cost_price}` : 'N/A'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                         <p className="text-xs text-gray-500">
                            * 请确保 Excel 表头包含“型号”、“品牌”、“数量/库存”、“底价/成本”等关键字。
                        </p>
                    </div>
                )}

                {inventoryTab === 'manual' && (
                    <div>
                        <form onSubmit={handleInventorySubmit} className="space-y-4">
                            <div>
                                <label htmlFor="part-number" className="block text-sm font-medium text-gray-700">型号 (Part Number)</label>
                                <input type="text" id="part-number" value={inventoryPartNumber} onChange={(e) => setInventoryPartNumber(e.target.value)} className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="例如: STM32F103C8T6" />
                            </div>
                            <div>
                                <label htmlFor="brand" className="block text-sm font-medium text-gray-700">品牌 (Brand)</label>
                                <input type="text" id="brand" value={inventoryBrand} onChange={(e) => setInventoryBrand(e.target.value)} className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="例如: ST" />
                            </div>
                            <div>
                                <label htmlFor="stock" className="block text-sm font-medium text-gray-700">现货数量 (Stock)</label>
                                <input type="number" id="stock" value={inventoryStock} onChange={(e) => setInventoryStock(e.target.value)} className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="例如: 10000" />
                            </div>
                            <div>
                                <label htmlFor="cost-price" className="block text-sm font-medium text-gray-700">成本底价</label>
                                <div className="mt-1 relative rounded-md shadow-sm">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <span className="text-gray-500 sm:text-sm">¥</span>
                                    </div>
                                    <input type="number" id="cost-price" value={inventoryCostPrice} onChange={(e) => setInventoryCostPrice(e.target.value)} className="block w-full pl-7 pr-3 py-2 bg-white border border-gray-300 rounded-md placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="例如: 15.5" />
                                </div>
                            </div>
                            {inventoryError && (<p className="text-sm text-red-600">{inventoryError}</p>)}
                            {inventorySuccess && (<p className="text-sm text-green-600">{inventorySuccess}</p>)}
                            <button type="submit" disabled={isSavingInventory} className="w-full bg-indigo-600 text-white py-3 rounded-md hover:bg-indigo-700 transition duration-300 disabled:bg-indigo-300 flex items-center justify-center">
                                {isSavingInventory ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Save className="mr-2 h-5 w-5" />} 快捷入库/更新
                            </button>
                        </form>
                    </div>
                )}
               </div>
            </div>

            {/* --- Bottom Section: Full Width --- */}
            <div className="col-span-full space-y-8">
              {/* Section 2: 校验与确认区 */}
              {parsedData && !showQuotePanel && (
                <div className="bg-white p-6 rounded-lg shadow-md print:hidden">
                  <h2 className="text-xl font-semibold mb-4 flex items-center">
                    <CheckCircle className="mr-2 h-6 w-6 text-green-500" /> 2. 校验并存入数据库
                  </h2>
                  
                  {error && (<div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-md flex items-center"><AlertTriangle className="h-5 w-5 mr-2"/><strong>错误:</strong> {error}</div>)}
                  
                  <div className="space-y-6">
                    <div>
                      <h3 className="font-semibold text-lg mb-2">客户信息</h3>
                      <div className="bg-gray-100 p-4 rounded-lg">
                        <p><strong>客户名称:</strong> {parsedData.customerInfo.customer_name || 'N/A'}</p>
                        <p><strong>邮箱:</strong> {parsedData.customerInfo.customer_email || 'N/A'}</p>
                        <p><strong>国家:</strong> {parsedData.customerInfo.country || 'N/A'}</p>
                        <p><strong>来源:</strong> {parsedData.customerInfo.source === 'wechat' ? '微信' : parsedData.customerInfo.source === 'email' ? '邮件' : parsedData.customerInfo.source || 'N/A'}</p>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <h3 className="font-semibold text-lg">物料明细</h3>
                        <a href={`https://supabase.com/dashboard/project/${process.env.NEXT_PUBLIC_SUPABASE_PROJECT_ID}/editor/table/part_knowledge_base`} target="_blank" rel="noopener noreferrer" className="flex items-center text-sm text-blue-600 hover:text-blue-800 hover:underline">
                          <ExternalLink className="mr-1 h-4 w-4" />
                          📚 查看公司知识库
                        </a>
                      </div>
                      <p className="text-sm text-gray-500 mb-2">录入时间: {formatBeijingTime(inquiryCreatedAt)}</p>
                      <div className="overflow-x-auto border rounded-lg">
                        <table className="w-full divide-y divide-gray-200">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">物料型号</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">品牌</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">数量</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">目标价</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">货币</th>
                              {/* 【修改】：删除了 AI 专家建议的表头 */}
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">AI 推荐平替</th>
                              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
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
                                    <div className="flex items-center text-gray-400"><Loader2 className="mr-2 h-4 w-4 animate-spin" />查询中...</div>
                                  ) : (item.ai_recommendation || item.recommendation) ? (
                                    (item.ai_recommendation || item.recommendation) !== '暂无平替建议' && (item.ai_recommendation || item.recommendation) !== '暂无推荐' ? (
                                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                        <Sparkles className="mr-1.5 h-3 w-3" />
                                        {item.ai_recommendation || item.recommendation}
                                      </span>
                                    ) : ( <span className="text-gray-400">暂无平替</span> )
                                  ) : ( <span className="text-gray-400">暂无推荐</span> )}
                                </td>
                                {/* 【修改】：删除了 AI 专家建议的列数据 */}
                                <td className="px-6 py-4 text-center">
                                    <button
                                        onClick={() => handleSaveToKnowledgeBase(item, index)}
                                        disabled={!extractAlternativeInfo(item.ai_recommendation || item.recommendation || '') || savingToKnowledgeBase[index] || savedRows.has(index)}
                                        className="p-2 text-xs font-medium rounded-md transition-colors disabled:cursor-not-allowed flex items-center bg-blue-100 text-blue-700 hover:bg-blue-200 disabled:bg-green-100 disabled:text-green-800 disabled:opacity-50 mx-auto"
                                    >
                                        {savingToKnowledgeBase[index] ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : savedRows.has(index) ? (
                                            <><CheckCircle className="h-4 w-4" /><span className="ml-1.5">已收录</span></>
                                        ) : (
                                            <><Save className="h-4 w-4" /><span className="ml-1.5">💾 收录</span></>
                                        )}
                                    </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <button onClick={handleWriteToSupabase} disabled={isWriting} className="w-full bg-green-600 text-white py-3 rounded-md hover:bg-green-700 transition duration-300 disabled:bg-green-300 flex items-center justify-center">
                      {isWriting ? (<><Loader2 className="mr-2 h-5 w-5 animate-spin" /> 写入中...</>) : (<><Database className="mr-2 h-5 w-5" /> 确认写入 Supabase</>)}
                    </button>
                  </div>
                </div>
              )}
              
              {!parsedData && !isParsing && (
                  <div className="bg-white p-6 rounded-lg shadow-md text-center text-gray-500 py-16 print:hidden">
                      <p>解析结果将在此处显示</p>
                  </div>
              )}

              {showQuotePanel && parsedData && (
                <div className="bg-white p-6 rounded-lg shadow-md space-y-6 print:hidden">
                  <h2 className="text-xl font-semibold mb-4 flex items-center">
                    <CheckCircle className="mr-2 h-6 w-6 text-green-500" /> 3. 业务核价与生成报价单
                  </h2>
                  
                  {successMessage && (<div className="mb-4 p-3 bg-green-100 border border-green-400 text-green-700 rounded-md flex items-center"><CheckCircle className="h-5 w-5 mr-2"/><strong>成功:</strong> {successMessage}</div>)}

                  <div className="overflow-x-auto border rounded-lg">
                    <table className="w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">原型号 / AI平替</th>
                          <th className="w-24 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">目标价</th>
                          <th className="w-32 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">我方报价</th>
                          <th className="w-32 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">交期</th>
                          <th className="w-24 px-2 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">采用平替?</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {quoteItems.map((item, index) => (
                          <tr key={index}>
                            <td className="px-4 py-4 max-w-[300px] lg:max-w-md whitespace-normal break-words text-sm">
                              {/* 1. 原型号渲染 */}
                              <p className="font-medium text-gray-900">{item.part_number}</p>
                              {isCheckingInventory ? (
                                <p className="text-xs text-gray-400">库存查询中...</p>
                              ) : inventoryData[item.part_number] ? (
                                <p className="text-xs text-red-600 font-bold mb-2">
                                  🔥 本厂现货: {inventoryData[item.part_number].stock} | 成本: ¥{inventoryData[item.part_number].price}
                                </p>
                              ) : null}

                              {/* 2. 平替型号渲染及现货联动 */}
                              {(item.ai_recommendation || item.recommendation) && (item.ai_recommendation !== '暂无平替建议' && item.recommendation !== '暂无推荐') && (
                                <div className="mt-1">
                                  <p className="text-xs text-blue-600 inline-block bg-blue-50 px-2 py-1 rounded">
                                    {item.ai_recommendation || item.recommendation}
                                  </p>
                                  {/* 【核心新增】：平替有现货时的绿色亮灯 */}
                                  {!isCheckingInventory && altInventoryData[item.part_number] && (
                                      <p className="text-xs text-green-600 font-bold mt-1 inline-block ml-2 border border-green-200 bg-green-50 px-2 py-0.5 rounded shadow-sm">
                                        💎 平替有现货！库存: {altInventoryData[item.part_number].stock} | 成本: ¥{altInventoryData[item.part_number].price}
                                      </p>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="w-24 px-4 py-4 whitespace-nowrap text-sm text-gray-500">{item.target_price ?? 'N/A'} {item.currency}</td>
                            <td className="w-32 px-4 py-4">
                              <div className="flex items-center">
                                <span className="text-gray-500 mr-1">¥</span>
                                <input 
                                  type="text"
                                  className="w-20 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  value={item.our_quote}
                                  onChange={(e) => handleQuoteChange(index, 'our_quote', e.target.value)}
                                />
                              </div>
                            </td>
                            <td className="w-32 px-4 py-4">
                              <div className="flex items-center">
                                <input 
                                  type="text"
                                  className="w-20 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  value={item.lead_time}
                                  onChange={(e) => handleQuoteChange(index, 'lead_time', e.target.value)}
                                />
                                <span className="text-gray-500 ml-1">天</span>
                              </div>
                            </td>
                            <td className="w-24 px-2 py-4 text-center">
                              <input 
                                type="checkbox"
                                className="h-5 w-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                                checked={item.use_replacement}
                                onChange={(e) => handleQuoteChange(index, 'use_replacement', e.target.checked)}
                                disabled={!extractAlternativeInfo(item.ai_recommendation || item.recommendation || '')}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex space-x-4">
                    <button onClick={() => window.print()} className="w-full bg-indigo-600 text-white py-3 rounded-md hover:bg-indigo-700 transition duration-300 flex items-center justify-center">
                      <Printer className="mr-2 h-5 w-5" /> 预览并打印 PDF
                    </button>
                    <button onClick={handleCopyEmail} disabled={copySuccess} className="w-full bg-teal-600 text-white py-3 rounded-md hover:bg-teal-700 transition duration-300 flex items-center justify-center disabled:bg-teal-400">
                      {copySuccess ? <ClipboardCheck className="mr-2 h-5 w-5" /> : <Mail className="mr-2 h-5 w-5" />}
                      {copySuccess ? '已复制!' : '复制为邮件正文'}
                    </button>
                  </div>
                   <button onClick={() => { setParsedData(null); setShowQuotePanel(false); setSuccessMessage(null); setError(null); }} className="w-full text-sm text-gray-600 hover:text-blue-600 hover:underline mt-4">
                      + 发起一个新BOM的解析
                    </button>
                </div>
              )}
            </div>

          </div>
        </main>
      </div>
      
      <div className="hidden print:block w-full bg-white text-black p-8">
        <div className="flex justify-between items-start pb-4 border-b-2 border-black">
          <div>
            <h1 className="text-2xl font-bold">芯达电子科技有限公司</h1>
            <p className="text-sm">Xinda Electronics Technology Co., Ltd.</p>
          </div>
          <div className="text-right">
            <h2 className="text-4xl font-bold">QUOTATION</h2>
            <p className="text-lg font-semibold">报价单</p>
          </div>
        </div>

        <div className="flex justify-between items-center mt-6">
          <div className="text-sm">
            <p><strong>To:</strong> {parsedData?.customerInfo.customer_name || 'N/A'}</p>
          </div>
          <div className="text-sm text-right">
            <p><strong>报价单号 (Quote #):</strong> QTE-{new Date().toISOString().slice(0,10).replace(/-/g,"")}</p>
            <p><strong>报价日期 (Date):</strong> {new Date().toLocaleDateString('zh-CN')}</p>
          </div>
        </div>

        <div className="mt-8">
          <table className="w-full border-collapse border border-gray-400">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-300 px-2 py-2 text-sm font-semibold">序号</th>
                <th className="border border-gray-300 px-4 py-2 text-sm font-semibold text-left">型号 (Part Number)</th>
                <th className="border border-gray-300 px-4 py-2 text-sm font-semibold text-left">品牌 (Brand)</th>
                <th className="border border-gray-300 px-2 py-2 text-sm font-semibold">数量 (Qty)</th>
                <th className="border border-gray-300 px-4 py-2 text-sm font-semibold">单价 (Unit Price/RMB)</th>
                <th className="border border-gray-300 px-4 py-2 text-sm font-semibold">交期 (Lead Time)</th>
                <th className="border border-gray-300 px-4 py-2 text-sm font-semibold">金额小计 (Amount)</th>
              </tr>
            </thead>
            <tbody>
              {quoteItems.map((item, index) => {
                const useAlt = item.use_replacement && (item.ai_recommendation || item.recommendation);
                const altInfo = useAlt ? extractAlternativeInfo(item.ai_recommendation! || item.recommendation!) : null;
                const partNumber = altInfo ? `${altInfo.alternative_part} *` : item.part_number;
                const brand = altInfo ? altInfo.alternative_brand : item.brand;
                const unitPrice = parseFloat(item.our_quote) || 0;
                const subtotal = (item.quantity || 0) * unitPrice;

                return (
                  <tr key={index}>
                    <td className="border border-gray-300 px-2 py-2 text-center text-sm">{index + 1}</td>
                    <td className="border border-gray-300 px-4 py-2 text-sm font-mono">{partNumber}</td>
                    <td className="border border-gray-300 px-4 py-2 text-sm font-mono">{brand}</td>
                    <td className="border border-gray-300 px-2 py-2 text-center text-sm">{item.quantity}</td>
                    <td className="border border-gray-300 px-4 py-2 text-right text-sm">{unitPrice.toFixed(2)}</td>
                    <td className="border border-gray-300 px-4 py-2 text-center text-sm">{item.lead_time}</td>
                    <td className="border border-gray-300 px-4 py-2 text-right text-sm font-medium">{subtotal.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between items-start mt-8">
          <div className="text-xs text-gray-700 space-y-1">
            <p className="font-semibold">备注 (Terms):</p>
            <p>1. 本报价有效期为 30 天。</p>
            <p>2. 保证原厂原装正品。</p>
            <p className="text-gray-500">* 表示为推荐的平替型号。</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold">总金额 (Total Amount):</p>
            <p className="text-2xl font-bold">RMB {calculateTotal()}</p>
          </div>
        </div>

        <div className="mt-24 flex justify-end">
          <div className="w-64 text-center">
            <div className="border-b-2 border-black pb-1"></div>
            <p className="mt-2 text-sm font-semibold">Authorized Signature (授权签字)</p>
          </div>
        </div>
      </div>
    </>
  );
}
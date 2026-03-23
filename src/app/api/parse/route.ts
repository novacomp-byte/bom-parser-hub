// src/app/api/parse/route.ts
import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

// 初始化 OpenAI 客户端
// 【修复点1：加入阿里云专用通道 baseURL】
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
});

export async function POST(req: NextRequest) {
  try {
    const { text } = await req.json();

    if (!text) {
      return NextResponse.json({ error: 'Text content is required' }, { status: 400 });
    }

    const systemPrompt = `
      You are an intelligent assistant for an electronics component trading company.
      Your task is to parse unstructured text from various sources (like WeChat, email) and extract key inquiry information.
      You MUST return the information in a valid JSON format. Do not add any extra text, comments, or apologies outside of the JSON structure.

      The JSON output MUST follow this exact structure:
      {
        "customerInfo": {
          "customer_name": "Extract the customer's name or company name. If not available, leave it as an empty string.",
          "customer_email": "Extract the customer's email. If not available, leave it as an empty string.",
          "country": "Extract the customer's country. If not available, leave it as an empty string.",
          "source": "提取询价的来源，例如 '微信', '邮件'。如果没有提供，则留空。"
        },
        "items": [
          {
            "part_number": "Extract the component part number.",
            "brand": "Intelligently extract the brand of the material. If not available, return an empty string.",
            "quantity": "Extract the required quantity as a number. If not available, use null.",
            "target_price": "Extract the target price as a number. If not available, use null.",
            "currency": "Intelligently extract the currency unit (e.g., RMB, USD, ¥, $). If not explicitly stated, YOU MUST default to 'RMB'.",
            "ai_recommendation": "作为资深器件应用工程师，请为该型号推荐1-2个可兼容的平替型号（优先考虑国内知名品牌，如圣邦微 SGMICRO, 思瑞浦 3PEAK, 长晶 CJ 等）。返回内容必须包含：品牌、是否Pin-to-Pin、核心参数对比（如电压、电流、封装）、推荐理由（如：国内现货充裕、成本更低、性能对标等）。若无合适推荐，则返回'暂无平替建议'。"
          }
        ]
      }

      Example: If a part number has no quantity, the item should be {"part_number": "TXC-ABC-001", "brand": "TXC", "quantity": null, "target_price": null, "currency": "RMB", "ai_recommendation": "暂无平替建议"}.
      If the input text is "我司需要德州仪器 TI 的 TPS5430DDAR，请报价 1000 个。", your output should be:
      {
        "customerInfo": {
          "customer_name": "",
          "customer_email": "",
          "country": "",
          "source": ""
        },
        "items": [
          {
            "part_number": "TPS5430DDAR",
            "brand": "TI",
            "quantity": 1000,
            "target_price": null,
            "currency": "RMB",
            "ai_recommendation": "平替型号：SY8303ABC (Silergy) | Pin-to-Pin：是 | 核心参数：输入电压 5.5-28V (一致)，输出电流 3A (一致)，封装 SO-8 (一致) | 推荐理由：引脚兼容，输入电压范围一致，国内现货非常充足，成本比 TI 原厂降低约 40%，适合工业级电源应用。"
          }
        ]
      }
      Now, parse the following text.
      IMPORTANT: All 'ai_recommendation' (AI 专家建议) MUST be written in professional Chinese.
    `;

    // 【修复点2：将模型指定为阿里云的高性价比模型 qwen-plus】
    const response = await openai.chat.completions.create({
      model: 'qwen-plus', 
      messages: [
        {
          role: 'system',
          content: systemPrompt,
        },
        {
          role: 'user',
          content: text,
        },
      ],
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0].message.content;

    if (!content) {
      throw new Error('OpenAI did not return any content.');
    }

    const parsedJson = JSON.parse(content);
    return NextResponse.json(parsedJson);

  } catch (error) {
    console.error('Error calling AI API:', error);
    return NextResponse.json({ error: 'Failed to parse data from AI' }, { status: 500 });
  }
}  
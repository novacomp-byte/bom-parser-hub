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
          "source": "Extract the source of the inquiry, e.g., 'wechat', 'email'. If not available, leave it as an empty string."
        },
        "items": [
          {
            "part_number": "Extract the component part number.",
            "brand": "Intelligently extract the brand of the material. If not available, return an empty string.",
            "quantity": "Extract the required quantity as a number. If not available, use null.",
            "target_price": "Extract the target price as a number. If not available, use null.",
            "currency": "Intelligently extract the currency unit of the target price (e.g., USD, RMB, $, ¥). If not explicitly stated, but there is a target price, default to \"USD\".",
            "ai_recommendation": "As a senior component application engineer, recommend 1-2 compatible alternative models for this part number (prioritizing well-known domestic brands like 3PEAK, SGMICRO, CJ, etc.). Format: 'Alternative: [Model] ([Brand]) | Reason: [Brief one-sentence reason]'. If no suitable recommendation, return 'No alternative suggestion.'"
          }
        ]
      }

      Example: If a part number has no quantity, the item should be {"part_number": "TXC-ABC-001", "brand": "TXC", "quantity": null, "target_price": null, "currency": ""}.
      If the input text is "微信上张三询价: 物料 ABC-123, 1000个, 目标价$1.5", your output should be:
      {
        "customerInfo": {
          "customer_name": "张三",
          "customer_email": "",
          "country": "",
          "source": "wechat"
        },
        "items": [
          {
            "part_number": "ABC-123",
            "brand": "",
            "quantity": 1000,
            "target_price": 1.5,
            "currency": "USD"
          }
        ]
      }
      Now, parse the following text.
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
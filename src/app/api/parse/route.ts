// src/app/api/parse/route.ts
import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

// 初始化 OpenAI 客户端
// 使用环境变量中的 API Key，确保密钥的安全性
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// 定义 API 路由的处理函数
export async function POST(req: NextRequest) {
  try {
    // 从请求体中解析出非结构化的文本内容
    const { text } = await req.json();

    // 检查文本内容是否存在
    if (!text) {
      return NextResponse.json({ error: 'Text content is required' }, { status: 400 });
    }

    // 定义一个强有力的 System Prompt，强制要求 OpenAI 返回 JSON 格式
    // 这是确保数据结构一致性的关键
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
            "quantity": "Extract the required quantity as a number. If not available, use null.",
            "target_price": "Extract the target price as a number. If not available, use null."
          }
        ]
      }

      Example: If a part number has no quantity, the item should be {"part_number": "TXC-ABC-001", "quantity": null, "target_price": null}.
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
            "quantity": 1000,
            "target_price": 1.5
          }
        ]
      }
      Now, parse the following text.
    `;

    // 调用 OpenAI 的 Chat Completions API
    const response = await openai.chat.completions.create({
      model: 'gpt-4-turbo', // 或者使用其他你偏好的模型，如 gpt-3.5-turbo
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
      // 强制要求模型返回 JSON 对象
      response_format: { type: 'json_object' },
    });

    // 获取 AI 返回的内容
    const content = response.choices[0].message.content;

    if (!content) {
      throw new Error('OpenAI did not return any content.');
    }

    // 将 AI 返回的 JSON 字符串解析为对象
    const parsedJson = JSON.parse(content);

    // 将解析后的 JSON 数据作为响应返回给前端
    return NextResponse.json(parsedJson);

  } catch (error) {
    console.error('Error calling OpenAI API:', error);
    // 如果发生错误，返回一个错误信息
    return NextResponse.json({ error: 'Failed to parse data from AI' }, { status: 500 });
  }
}

// src/app/api/parse-supply/route.ts
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { text } = await req.json();

    if (!text) {
      return NextResponse.json({ error: 'Text content is required' }, { status: 400 });
    }

    const systemPrompt = `
      You are an expert in extracting data for electronics component inventory.
      Your task is to parse unstructured text from supplier quotes and extract an array of components.
      You MUST extract the following fields: 'part_number', 'brand', 'actual_stock', and 'cost_price'.
      - 'brand' should be 'Unknown' if not mentioned.
      - 'actual_stock' MUST be converted to a pure number (e.g., '50K' becomes 50000, '10000pcs' becomes 10000).
      - 'cost_price' MUST be a pure number.
      
      You MUST return the information in a strict JSON format. Do not add any extra text, comments, or apologies outside of the JSON structure.

      The JSON output MUST follow this exact structure:
      {
        "items": [
          {
            "part_number": "...",
            "brand": "...",
            "actual_stock": 10000, // number
            "cost_price": 15.5 // number
          }
        ]
      }

      Example: If the input is "STM32F103C8T6 ST, stock 10k, price 15.5", your output should be:
      {
        "items": [
          {
            "part_number": "STM32F103C8T6",
            "brand": "ST",
            "actual_stock": 10000,
            "cost_price": 15.5
          }
        ]
      }
      Now, parse the following text.
      IMPORTANT: You must output ONLY valid JSON. Do not include any markdown formatting or explanations.
    `;

    // 1. 获取环境变量中的 API Key (兼容之前的命名)
    const apiKey = process.env.OPENAI_API_KEY || process.env.DASHSCOPE_API_KEY;

    // 2. 原生 fetch 调用阿里云接口
    const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'qwen3.5-plus',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text }
        ],
        temperature: 0.1 // 保持较低温度以确保 JSON 输出稳定
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('DashScope API Error:', errorData);
      throw new Error(`API 请求失败，状态码: ${response.status}`);
    }

    const data = await response.json();
    let rawContent = data.choices[0].message.content || '';

    // 3. 终极防弹解析：剔除大模型喜欢加的 Markdown 标记
    rawContent = rawContent.replace(/```json\n?/g, '').replace(/```/g, '').trim();

    const parsedJson = JSON.parse(rawContent);
    return NextResponse.json(parsedJson);

  } catch (error) {
    console.error('Error calling AI API for supply parsing:', error);
    return NextResponse.json({ error: 'Failed to parse supply data from AI' }, { status: 500 });
  }
}

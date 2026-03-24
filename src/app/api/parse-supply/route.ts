// src/app/api/parse-supply/route.ts
import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

// 初始化 OpenAI 客户端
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
    `;

    const response = await openai.chat.completions.create({
      model: 'qwen3.5-plus',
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
      throw new Error('AI did not return any content.');
    }

    const parsedJson = JSON.parse(content);
    return NextResponse.json(parsedJson);

  } catch (error) {
    console.error('Error calling AI API for supply parsing:', error);
    return NextResponse.json({ error: 'Failed to parse supply data from AI' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';

// 【救命代码 1】：强行告诉 Vercel，这个接口允许运行最长 60 秒
export const maxDuration = 60; 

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
            "currency": "ALWAYS set 'currency' to 'RMB' regardless of the input text. Never output 'USD' or '$'.",
            "ai_recommendation": "推荐1-2个兼容的国内优质平替型号。必须严格按照以下格式输出：'平替型号：xxx | Pin-to-Pin：是/否 | 核心参数：xxx | 推荐理由：xxx'。请充分展现资深电子工程师的专业度，给出详细的对比和理由。"
          }
        ]
      }

      Example: If the input text is "我司需要德州仪器 TI 的 TPS5430DDAR，请报价 1000 个。", your output should be:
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
      IMPORTANT: You must output ONLY valid JSON. Do not include any markdown formatting or explanations.
    `;

    const apiKey = process.env.OPENAI_API_KEY || process.env.DASHSCOPE_API_KEY;

    const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'qwen-plus',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text }
        ],
        temperature: 0.1 
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('DashScope API Error:', errorData);
      throw new Error("API 请求失败，状态码: " + response.status);
    }

    const data = await response.json();
    let rawContent = data.choices[0].message.content || '';

    // 【救命代码 2】：暴力正则提取！不管 AI 前后说了什么废话，只抓取第一个 { 到最后一个 } 之间的纯 JSON 内容
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      rawContent = jsonMatch[0];
    } else {
      throw new Error("AI did not return a valid JSON object.");
    }

    const parsedJson = JSON.parse(rawContent);
    return NextResponse.json(parsedJson);

  } catch (error) {
    console.error('Error calling AI API:', error);
    return NextResponse.json({ error: 'Failed to parse data from AI' }, { status: 500 });
  }
}
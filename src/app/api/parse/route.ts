// src/app/api/parse/route.ts
import { NextRequest, NextResponse } from 'next/server';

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
            "ai_recommendation": "推荐1个兼容的平替型号和品牌（如：SGM8049 (SGMICRO)），若无合适推荐，返回'暂无'。不要写任何解释、对比或理由，字数严格限制在15个字以内。"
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
    console.error('Error calling AI API:', error);
    return NextResponse.json({ error: 'Failed to parse data from AI' }, { status: 500 });
  }
}  
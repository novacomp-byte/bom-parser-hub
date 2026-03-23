// src/lib/supabase.ts
import { createClient } from '@supabase/supabase-js';

// 从环境变量中获取 Supabase 的 URL 和匿名密钥
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// 校验环境变量是否存在
if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase URL and anonymous key are required.');
}

// 创建并导出一个 Supabase 客户端实例
// 这个客户端实例是与 Supabase 后端进行交互的入口点
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

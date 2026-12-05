import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  agentRules: false,
  // 開發模式左下角的 Next.js 工具按鈕會蓋住店家面板，關掉（只影響 pnpm dev，正式網站本來就沒有）
  devIndicators: false,
};

export default nextConfig;

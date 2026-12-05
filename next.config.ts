import type { NextConfig } from "next";

// GitHub Pages 建置（GITHUB_PAGES=true）：輸出純靜態檔到 out/，網址前綴是 repo 名稱 /store-map。
// 其他情況（本機、Docker）維持 standalone 伺服器。
const isGitHubPages = process.env.GITHUB_PAGES === "true";
const basePath = isGitHubPages ? "/store-map" : "";

const nextConfig: NextConfig = {
  output: isGitHubPages ? "export" : "standalone",
  basePath,
  // 讓 public/ 底下的原生 JS 也知道網址前綴（StoremapApp 會傳給 app.js）
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  agentRules: false,
  // 開發模式左下角的 Next.js 工具按鈕會蓋住店家面板，關掉（只影響 pnpm dev，正式網站本來就沒有）
  devIndicators: false,
};

export default nextConfig;

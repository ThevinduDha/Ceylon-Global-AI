(async () => {
  const { readFile, writeFile, mkdir } = await import("node:fs/promises");
  const { chromium } = await import("playwright");
  if (process.platform !== "linux") throw new Error("Run this bundled-browser check in the documented Linux container.");
  const { default: serverless } = await import("@sparticuz/chromium");
  const fonts = [
    ["Geist", "geist", "geist-latin-wght-normal.woff2"],
    ["Sinhala", "noto-sans-sinhala", "noto-sans-sinhala-sinhala-wght-normal.woff2"],
    ["Tamil", "noto-sans-tamil", "noto-sans-tamil-tamil-wght-normal.woff2"],
  ];
  const css = await Promise.all(fonts.map(async ([family, pack, file]) => {
    const bytes = await readFile(`node_modules/@fontsource-variable/${pack}/files/${file}`);
    return `@font-face{font-family:${family};src:url(data:font/woff2;base64,${bytes.toString("base64")}) format('woff2');font-weight:100 900}`;
  }));
  const browser = await chromium.launch({ executablePath: await serverless.executablePath(), args: serverless.args, timeout: 15000 });
  try {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.route("**/*", route => route.abort());
    await page.setContent(`<html><head><meta charset="utf-8"><style>${css.join("")}body{font:16px Geist,Sinhala,Tamil,sans-serif;color:#192438;padding:20px}h1{color:#080f1e}</style></head><body><h1>Ceylon Global AI</h1><p>Serverless Chromium verification</p><p lang="si">අත්කම් වාර්තාව</p><p lang="ta">கைவினை அறிக்கை</p><p>Synthetic fixture · LKR 2500.00</p></body></html>`);
    await page.evaluate(() => document.fonts.ready);
    const bytes = await page.pdf({ format: "A4", printBackground: true });
    const output = process.env.PDF_OUTPUT || "/output";
    await mkdir(output, { recursive: true });
    await writeFile(output + "/serverless-fonts.pdf", bytes);
    process.stdout.write(JSON.stringify({ runtime: process.version, browser: browser.version(), bytes: bytes.length, fonts: fonts.length }) + "\n");
  } finally { await browser.close(); }
})().catch(() => { process.stderr.write("Serverless bundled-browser smoke check failed.\n"); process.exitCode = 1; });

import { test, expect, type BrowserContext, type Page } from "@playwright/test";

// o vídeo é a segunda tela, depois da abertura
async function irAoVideo(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  await page.evaluate(() => scrollTo(0, document.querySelector<HTMLElement>("#topo")!.offsetTop));
  await page.waitForTimeout(700);
}

const medidas = (page: Page) =>
  page.evaluate(() => {
    const h = document.querySelector<HTMLElement>("#topo")!;
    return { ini: h.offsetTop, fim: h.offsetHeight - innerHeight, y: scrollY };
  });

async function dedo(page: Page, context: BrowserContext) {
  const cdp = await context.newCDPSession(page);
  return async (de: number, ate: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 190, y: de }] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 190, y: de + ((ate - de) * i) / 12 }] });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(1500);
  };
}

test("todas as imagens existem", async ({ page, request }) => {
  await page.goto("/");
  const srcs = await page.locator("img").evaluateAll((els) => els.map((e) => (e as HTMLImageElement).getAttribute("src")!));
  for (const s of new Set(srcs)) {
    const r = await request.get(s);
    expect(r.status(), s).toBe(200);
  }
});

test("cada gesto no vídeo para numa frase inteira", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator("#topo")).toHaveClass(/is-ready/, { timeout: 15000 });
  await irAoVideo(page);

  if (info.project.name !== "desktop") {
    const botao = page.locator(".hero__avancar");
    await expect(botao).toBeVisible();
    // botão inteiro dentro da tela e nada por cima dele
    const livre = await page.evaluate(() => {
      const r = document.querySelector(".hero__avancar")!.getBoundingClientRect();
      const pontos = [r.left + 12, r.left + r.width / 2, r.right - 12];
      return r.bottom <= innerHeight && pontos.every((x) => document.elementFromPoint(x, r.top + r.height / 2)?.closest(".hero__avancar"));
    });
    expect(livre).toBe(true);
    await expect(botao).toContainText("1 / 5");
    for (let i = 1; i <= 5; i++) {
      await page.screenshot({ path: `test-results/botao-${info.project.name}-${i}.png` });
      if (i === 5) break;
      await botao.click();
      await page.waitForTimeout(1600);
    }
    await expect(botao).toContainText("Conhecer o Dr. Rafael");
    await expect(page.locator(".beat--cta")).toHaveCSS("opacity", "1");
    return;
  }

  const paradas = [0.25, 0.48, 0.695, 1];
  const posicao = async () => {
    const { ini, fim, y } = await medidas(page);
    return (y - ini) / fim;
  };
  await page.mouse.move(700, 450);
  for (const esperado of paradas) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(1700);
    expect(Math.abs((await posicao()) - esperado)).toBeLessThan(0.02);
    await page.screenshot({ path: `test-results/passo-desktop-${Math.round(esperado * 100)}.png` });
  }
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(1700);
  expect(Math.abs((await posicao()) - paradas[paradas.length - 2])).toBeLessThan(0.02);

  // largada entre duas frases, a página completa até a mais próxima
  const { ini, fim } = await medidas(page);
  await page.evaluate((v) => window.scrollTo(0, v), Math.round(ini + fim * (paradas[1] - 0.06)));
  await page.waitForTimeout(2200);
  expect(Math.abs((await posicao()) - paradas[1])).toBeLessThan(0.02);
});

test("abertura: a profissional é a primeira tela, com nome, provas e botão de agendar", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(2200);
  const alturaTela = await page.evaluate(() => innerHeight);
  const secao = (await page.locator("#inicio").boundingBox())!;
  expect(secao.y).toBe(0);
  expect(Math.abs(secao.height - alturaTela)).toBeLessThan(2);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toBeInViewport();
  await expect(page.locator(".abertura__provas li")).toHaveCount(4);
  for (const li of await page.locator(".abertura__provas li").all()) await expect(li).toBeInViewport({ ratio: 1 });
  const botao = page.locator(".abertura__chamada .btn");
  await expect(botao).toBeInViewport({ ratio: 1 });
  expect(await page.locator(".abertura__foto").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  // nada se sobrepõe: nome, frase, botão e bolinha
  const base = (await page.locator(".abertura__base").boundingBox())!;
  const nome = (await page.locator("h1").boundingBox())!;
  expect(nome.y + nome.height).toBeLessThanOrEqual(base.y + 1);
  const b = (await botao.boundingBox())!;
  const bolinha = (await page.locator(".wa-float").boundingBox())!;
  expect(b.x + b.width).toBeLessThanOrEqual(bolinha.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("desktop: um gesto leva da abertura ao vídeo e outro volta", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await page.waitForTimeout(1500);
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(1500);
  const { ini, y } = await medidas(page);
  expect(Math.abs(y - ini)).toBeLessThan(2);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(1500);
  expect((await medidas(page)).y).toBeLessThan(2);
});

test("desktop: girar a roda sem parar sai do vídeo em poucos segundos", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await expect(page.locator("#topo")).toHaveClass(/is-ready/, { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  const { ini, fim } = await medidas(page);
  await page.mouse.move(700, 450);
  const inicio = Date.now();
  let saiu = 0;
  while (Date.now() - inicio < 8000) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(70);
    if ((await page.evaluate(() => scrollY)) > ini + fim + 50) {
      saiu = Date.now() - inicio;
      break;
    }
  }
  expect(saiu, "não saiu do vídeo em 8 s").toBeGreaterThan(0);
  expect(saiu).toBeLessThan(5600);
});

test("desktop: um gesto de trackpad com inércia avança só uma frase", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await expect(page.locator("#topo")).toHaveClass(/is-ready/, { timeout: 15000 });
  await irAoVideo(page);
  await page.mouse.move(700, 450);
  // ritmo real de trackpad: um evento a cada 16 ms, o dedo deslizando e depois a inércia perdendo força
  await page.evaluate(async () => {
    const forcas = [6, 14, 26, 38, 44, 44, 43, ...Array.from({ length: 70 }, (_, k) => Math.max(1, Math.round(42 * Math.pow(0.95, k))))];
    for (const f of forcas) {
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: f, clientX: 700, clientY: 450, bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 16));
    }
  });
  await page.waitForTimeout(1500);
  const { ini, fim, y } = await medidas(page);
  expect(Math.abs((y - ini) / fim - 0.25)).toBeLessThan(0.02);
});

test("celular: o dedo troca da abertura para o vídeo e passa as frases", async ({ page, context }, info) => {
  test.skip(info.project.name !== "celular");
  await page.goto("/");
  await expect(page.locator("#topo")).toHaveClass(/is-ready/, { timeout: 15000 });
  await page.waitForTimeout(3200);
  const { ini } = await medidas(page);
  const deslizar = await dedo(page, context);
  const y = () => page.evaluate(() => scrollY);
  const conta = page.locator(".hero__avancar-conta");
  await deslizar(500, 250);
  expect(await y()).toBe(ini);
  await deslizar(250, 500);
  expect(await y()).toBeLessThan(2);
  // parada entre as duas telas, encaixa na mais próxima
  await page.evaluate((v) => scrollTo(0, v), Math.round(ini * 0.7));
  await page.waitForTimeout(2000);
  expect(await y()).toBe(ini);
  await deslizar(520, 260);
  await expect(conta).toHaveText("2 / 5");
  expect(await y()).toBe(ini);
  for (let k = 0; k < 3; k++) await deslizar(520, 260);
  await expect(page.locator(".hero__avancar-texto")).toHaveText("Conhecer o Dr. Rafael");
  expect(await y()).toBe(ini);
  // para baixo volta uma frase
  await deslizar(260, 520);
  await expect(conta).toHaveText("4 / 5");
  await page.locator(".hero__avancar").click();
  await page.waitForTimeout(1500);
  // na última frase o deslize rola a página
  await deslizar(520, 200);
  expect(await y()).toBeGreaterThan(ini + 100);
});

for (const [caso, alturaInicial] of [["alta", 820], ["baixa", 560]] as const) {
  test(`celular: as duas telas se acertam quando a página abre com a tela ${caso} demais`, async ({ page }, info) => {
    test.skip(info.project.name !== "celular");
    const { width, height } = page.viewportSize()!;
    await page.setViewportSize({ width, height: alturaInicial });
    await page.goto("/");
    await expect(page.locator("#topo")).toHaveClass(/is-ready/, { timeout: 15000 });
    const alturaHero = () => page.evaluate(() => Math.round(document.querySelector("#topo")!.getBoundingClientRect().height));
    expect(await alturaHero()).toBe(alturaInicial);
    await page.setViewportSize({ width, height });
    await expect.poll(alturaHero).toBe(height);
    await expect(page.locator(".abertura__chamada .btn")).toBeInViewport({ ratio: 1 });
    // com a página rolada, a barra do navegador recolhendo não pode mexer no topo
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight / 2));
    await page.waitForTimeout(300);
    await page.setViewportSize({ width, height: height + 80 });
    await page.waitForTimeout(800);
    expect(await alturaHero()).toBe(height);
    await page.evaluate(() => scrollTo(0, 0));
    await expect.poll(alturaHero).toBe(height + 80);
  });
}

test("o vídeo não guarda todos os quadros descompactados", async ({ page }, info) => {
  await page.goto("/");
  await page.waitForFunction(() => (window as unknown as { __carregadas?: boolean }).__carregadas === true, null, { timeout: 50000 });
  if (info.project.name === "desktop") {
    const { ini, fim } = await medidas(page);
    for (let y = ini; y <= ini + fim; y += 150) {
      await page.evaluate((v) => scrollTo(0, v), y);
      await page.waitForTimeout(40);
    }
  } else {
    await irAoVideo(page);
    for (let k = 1; k < 5; k++) {
      await page.locator(".hero__avancar").click();
      await page.waitForTimeout(1400);
    }
  }
  await page.waitForTimeout(800);
  const total = await page.evaluate(() => (window as unknown as { __quadros: () => number[] }).__quadros().reduce((a, b) => Math.max(a, b)));
  expect(total).toBeGreaterThan(0);
  expect(total).toBeLessThanOrEqual((info.project.name === "desktop" ? 24 : 16) + 4);
});

test("celular: o nome fica parado e as seções deslizam na pílula", async ({ page }, info) => {
  test.skip(info.project.name !== "celular");
  await page.goto("/");
  await page.waitForTimeout(1500);
  const pilula = page.locator("[data-topbar]");
  const trilho = pilula.locator(".topbar__trilho");
  const nome = pilula.locator(".topbar__brand");
  const antes = (await nome.boundingBox())!;
  const caixa = (await pilula.boundingBox())!;
  expect(caixa.height).toBeLessThan(70);
  expect(await trilho.evaluate((m) => m.scrollWidth > m.clientWidth + 100)).toBe(true);
  await trilho.evaluate((m) => m.scrollTo({ left: m.scrollWidth }));
  await expect(pilula.locator(".btn")).toBeInViewport({ ratio: 0.95 });
  expect((await nome.boundingBox())!.x).toBe(antes.x);
  // tocar numa seção leva até ela e deixa o item à vista na pílula
  await pilula.locator('.topbar__nav a[href="#duvidas"]').click();
  await page.waitForTimeout(2500);
  await expect(page.locator("#duvidas")).toBeInViewport();
  await expect(pilula.locator('.topbar__nav a[href="#duvidas"]')).toHaveClass(/is-ativo/);
  await expect(pilula.locator('.topbar__nav a[href="#duvidas"]')).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".hero__avancar")).toHaveCSS("opacity", "0");
});

test("a pílula mantém o fundo e a bolinha continua à vista até o fim da página", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".wa-float")).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(1500);
  await expect(page.locator("[data-topbar]")).toHaveClass(/is-solido/);
  await expect(page.locator(".wa-float")).toBeInViewport({ ratio: 1 });
});

test("dúvidas frequentes abrem e os links internos têm destino", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#duvidas details")).toHaveCount(5);
  await page.locator("#duvidas summary").first().click();
  await expect(page.locator("#duvidas details p").first()).toBeVisible();
  const internos = await page.locator('a[href^="#"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  for (const h of internos) expect(await page.locator(h).count(), h).toBe(1);
});

test("a prévia do link tem endereço completo, imagem que existe e robôs liberados", async ({ page, request }) => {
  await page.goto("/");
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toMatch(/^https:\/\//);
  const r = await request.get(new URL(og!).pathname);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toBe("image/jpeg");
  const robots = await (await request.get("/robots.txt")).text();
  for (const robo of ["facebookexternalhit", "WhatsApp", "Twitterbot"]) expect(robots).toContain(robo);
});

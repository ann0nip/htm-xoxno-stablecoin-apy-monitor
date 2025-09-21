// Install: npm install playwright
const { chromium } = require("playwright");

const XOXNO_API = "https://api.xoxno.com";
const USDC_ID = "USDC-c76f1f";
const USDT_ID = "USDT-f8c08c";

const CHECK_INTERVAL = 15 * 60 * 1000; // 15 minutes in milliseconds
const isRunning = { value: true };

const apyHistory = {
    xoxno: { usdc: [], usdt: [] },
    hatom: { usdc: [], usdt: [] }
};

async function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function calculateAverageAPY(history, protocol, asset, type) {
    const data = history[protocol][asset];
    if (data.length === 0) return 0;

    const values = data.map(entry => entry[type]);
    const sum = values.reduce((acc, val) => acc + val, 0);
    return sum / values.length;
}

function formatTimestamp(timestamp) {
    return new Date(timestamp).toLocaleString('es-ES', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
}

function analyzeArbitrageOpportunities(xoxnoData, hatomData) {
    const opportunities = [];
    const profitMargin = 0.5; // Minimum margin to cover gas and slippage

    ['usdc', 'usdt'].forEach(asset => {
        const xoxno = xoxnoData[asset];
        const hatom = hatomData[asset];

        // Opportunity 1: Borrow HATOM → Supply XOXNO
        const profit1 = xoxno.supplyApy - hatom.borrow;
        if (profit1 > profitMargin) {
            opportunities.push({
                asset: asset.toUpperCase(),
                strategy: `Borrow HATOM → Supply XOXNO`,
                profit: profit1,
                details: `HATOM Borrow: ${hatom.borrow.toFixed(2)}% → XOXNO Supply: ${xoxno.supplyApy.toFixed(2)}%`
            });
        }

        // Opportunity 2: Borrow XOXNO → Supply HATOM
        const profit2 = hatom.supply - xoxno.borrowApy;
        if (profit2 > profitMargin) {
            opportunities.push({
                asset: asset.toUpperCase(),
                strategy: `Borrow XOXNO → Supply HATOM`,
                profit: profit2,
                details: `XOXNO Borrow: ${xoxno.borrowApy.toFixed(2)}% → HATOM Supply: ${hatom.supply.toFixed(2)}%`
            });
        }
    });

    return opportunities;
}

function findBestDelegationProtocol(xoxnoData, hatomData) {
    const delegationRates = [];

    ['usdc', 'usdt'].forEach(asset => {
        const xoxno = xoxnoData[asset];
        const hatom = hatomData[asset];

        const isXoxnoBetter = xoxno.supplyApy > hatom.supply;
        const winner = isXoxnoBetter ? 'XOXNO' : 'HATOM';
        const winnerRate = isXoxnoBetter ? xoxno.supplyApy : hatom.supply;
        const loserRate = isXoxnoBetter ? hatom.supply : xoxno.supplyApy;
        const difference = Math.abs(xoxno.supplyApy - hatom.supply);

        const percentageBetter = ((winnerRate - loserRate) / loserRate) * 100;

        delegationRates.push({
            asset: asset.toUpperCase(),
            xoxno: xoxno.supplyApy,
            hatom: hatom.supply,
            best: winner,
            difference: difference,
            percentageBetter: percentageBetter
        });
    });

    return delegationRates;
}

function findBestTokenToDelegate(xoxnoData, hatomData) {
    const tokenAnalysis = [];

    ['usdc', 'usdt'].forEach(asset => {
        const xoxno = xoxnoData[asset];
        const hatom = hatomData[asset];

        const bestProtocol = xoxno.supplyApy > hatom.supply ? 'XOXNO' : 'HATOM';
        const bestRate = xoxno.supplyApy > hatom.supply ? xoxno.supplyApy : hatom.supply;

        tokenAnalysis.push({
            asset: asset.toUpperCase(),
            bestProtocol: bestProtocol,
            bestRate: bestRate,
            xoxnoRate: xoxno.supplyApy,
            hatomRate: hatom.supply
        });
    });

    const bestToken = tokenAnalysis.reduce((best, current) =>
        current.bestRate > best.bestRate ? current : best
    );

    return {
        bestToken: bestToken.asset,
        bestProtocol: bestToken.bestProtocol,
        bestRate: bestToken.bestRate,
        allTokens: tokenAnalysis
    };
}


function displayAPYTable(xoxnoData, hatomData) {
    const timestamp = new Date();
    const timestampStr = formatTimestamp(timestamp);

    console.log(`\n${'='.repeat(80)}`);
    console.log(`📊 APY COMPARISON - ${timestampStr}`);
    console.log('='.repeat(80));

    const delegationAnalysis = findBestDelegationProtocol(xoxnoData, hatomData);
    const tokenAnalysis = findBestTokenToDelegate(xoxnoData, hatomData);

    console.log('\n💰 LENDING (Supply):');
    console.log('| Asset | XOXNO | HATOM | Winner | Difference | XOXNO Avg | HATOM Avg |');
    console.log('|-------|-------|-------|--------|------------|-----------|-----------|');

    ['usdc', 'usdt'].forEach(asset => {
        const xoxnoRate = xoxnoData[asset].supplyApy;
        const hatomRate = hatomData[asset].supply;
        const delegationInfo = delegationAnalysis.find(d => d.asset === asset.toUpperCase());

        const winner = delegationInfo?.best === 'XOXNO' ? 'XOXNO' : 'HATOM';
        const diff = Math.abs(xoxnoRate - hatomRate);

        const xoxnoAvg = calculateAverageAPY(apyHistory, 'xoxno', asset, 'supplyApy');
        const hatomAvg = calculateAverageAPY(apyHistory, 'hatom', asset, 'supply');

        console.log(`| ${asset.toUpperCase().padEnd(5)} | ${xoxnoRate.toFixed(2).padStart(5)}% | ${hatomRate.toFixed(2).padStart(5)}% | ${winner.padEnd(6)} | +${diff.toFixed(2)}% | ${xoxnoAvg.toFixed(2).padStart(9)}% | ${hatomAvg.toFixed(2).padStart(9)}% |`);
    });

    console.log('\n💸 BORROWING:');
    console.log('| Asset | XOXNO | HATOM | Winner | Difference | XOXNO Avg | HATOM Avg |');
    console.log('|-------|-------|-------|--------|------------|-----------|-----------|');

    ['usdc', 'usdt'].forEach(asset => {
        const xoxnoRate = xoxnoData[asset].borrowApy;
        const hatomRate = hatomData[asset].borrow;

        const winner = xoxnoRate < hatomRate ? 'XOXNO' : 'HATOM'; // Lower rate is better for borrowing
        const diff = Math.abs(xoxnoRate - hatomRate);

        const xoxnoAvg = calculateAverageAPY(apyHistory, 'xoxno', asset, 'borrowApy');
        const hatomAvg = calculateAverageAPY(apyHistory, 'hatom', asset, 'borrow');

        console.log(`| ${asset.toUpperCase().padEnd(5)} | ${xoxnoRate.toFixed(2).padStart(5)}% | ${hatomRate.toFixed(2).padStart(5)}% | ${winner.padEnd(6)} | +${diff.toFixed(2)}% | ${xoxnoAvg.toFixed(2).padStart(9)}% | ${hatomAvg.toFixed(2).padStart(9)}% |`);
    });

    console.log('='.repeat(80));

    console.log(`\n🎯 RECOMMENDATION:`);
    console.log(`   💎 DELEGATE: ${tokenAnalysis.bestToken} in ${tokenAnalysis.bestProtocol}`);
    console.log(`   📈 APY: ${tokenAnalysis.bestRate.toFixed(2)}%`);
    console.log(`   ⏰ Next check: 15 minutes`);

    console.log(`${'='.repeat(80)}\n`);
}

function saveAPYData(xoxnoData, hatomData) {
    const timestamp = Date.now();

    apyHistory.xoxno.usdc.push({
        timestamp,
        supplyApy: xoxnoData.usdc.supplyApy,
        borrowApy: xoxnoData.usdc.borrowApy
    });

    apyHistory.xoxno.usdt.push({
        timestamp,
        supplyApy: xoxnoData.usdt.supplyApy,
        borrowApy: xoxnoData.usdt.borrowApy
    });

    apyHistory.hatom.usdc.push({
        timestamp,
        supply: hatomData.usdc.supply,
        borrow: hatomData.usdc.borrow
    });

    apyHistory.hatom.usdt.push({
        timestamp,
        supply: hatomData.usdt.supply,
        borrow: hatomData.usdt.borrow
    });
}

async function getXoxnoRates(tokenId, retries = 5) {
    const url = `${XOXNO_API}/lending/market/${tokenId}/profile`;
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            const response = await fetch(url);
            if (!response.ok)
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            const data = await response.json();

            const supplyApy = data.supplyApy ? data.supplyApy * 100 : null;
            const borrowApy = data.borrowApy ? data.borrowApy * 100 : null;
            if (supplyApy === null || borrowApy === null)
                throw new Error(`Incomplete data for ${tokenId}`);
            return { supplyApy, borrowApy };
        } catch (error) {
            console.error(
                `Error in attempt ${attempt} for XOXNO ${tokenId}: ${error.message}`,
            );
            if (attempt < retries) await delay(2000 * attempt);
            else
                throw new Error(
                    `XOXNO ${tokenId} failed after ${retries} attempts: ${error.message}`,
                );
        }
    }
}

async function scrapeHatomMarketsLend(debug = false) {
    const browser = await chromium.launch({
        headless: !debug,
        devtools: debug,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-web-security",
        ],
    });

    // Create context with user agent
    const context = await browser.newContext({
        userAgent:
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        viewport: { width: 1920, height: 1080 },
    });

    const page = await context.newPage();

    try {
        await page.goto("https://app.hatom.com/markets-lend", {
            waitUntil: "domcontentloaded",
            timeout: 60000,
        });

        // Wait for market cards to appear
        await Promise.race([
            page.waitForSelector('[class*="border-[1.4px]"]', { timeout: 15000 }),
            page.waitForSelector('img[src*="USDC"]', { timeout: 15000 }),
            page.waitForTimeout(10000),
        ]);

        // Scroll to activate lazy loading
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(2000);

        // Extract data directly from cards without modals
        const extractAssetDataFromCard = async (asset) => {
            const assetUpper = asset.toUpperCase();
            const wrappedAssetText = `Wrapped ${assetUpper}`;

            // Look specifically for the card containing "Wrapped USDC/USDT" title
            const card = page
                .locator('div[class*="border-[1.4px]"]')
                .filter({
                    has: page.locator(`h5:has-text("${wrappedAssetText}")`),
                })
                .first();

            if ((await card.count()) === 0) {
                throw new Error(`Card not found for ${wrappedAssetText}`);
            }

            let supply = null;
            let borrow = null;

            // Look for inline-flex elements with gap-1 containing labels
            const dataElements = card.locator(
                ".inline-flex.cursor-default.flex-col.gap-1",
            );
            const elementsCount = await dataElements.count();

            for (let i = 0; i < elementsCount; i++) {
                const element = dataElements.nth(i);
                const labelSpan = element.locator("span").first();
                const valueDiv = element.locator("div").last();

                const labelText = await labelSpan.textContent();
                const valueText = await valueDiv.textContent();

                if (labelText && valueText) {
                    if (labelText.toLowerCase().includes("supply apy") && !supply) {
                        const match = valueText.match(/([\d.]+)%/);
                        if (match) {
                            supply = parseFloat(match[1]);
                        }
                    } else if (
                        labelText.toLowerCase().includes("borrow apy") &&
                        !borrow
                    ) {
                        const match = valueText.match(/-([\d.]+)%/);
                        if (match) {
                            borrow = parseFloat(match[1]);
                        }
                    }

                    // Exit loop if we already have both values
                    if (supply && borrow) break;
                }
            }

            return { supply, borrow };
        };

        // Extract data for both assets
        const usdc = await extractAssetDataFromCard("USDC");
        const usdt = await extractAssetDataFromCard("USDT");

        const data = { usdc, usdt };

        // Strict validation
        if (
            !data.usdc.supply ||
            !data.usdc.borrow ||
            !data.usdt.supply ||
            !data.usdt.borrow
        ) {
            throw new Error(
                `Incomplete HATOM data. USDC: supply=${data.usdc.supply}, borrow=${data.usdc.borrow}. USDT: supply=${data.usdt.supply}, borrow=${data.usdt.borrow}`,
            );
        }

        await context.close();
        await browser.close();
        return data;
    } catch (error) {
        await context.close();
        await browser.close();
        throw new Error(`❌ SCRAPING HATOM MARKETS-LEND FAILED: ${error.message}`);
    }
}

async function scrapeHatomRates(debug = false) {
    const browser = await chromium.launch({
        headless: !debug,
        devtools: debug,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-web-security",
        ],
    });

    // Create context with user agent
    const context = await browser.newContext({
        userAgent:
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        viewport: { width: 1920, height: 1080 },
    });

    const page = await context.newPage();

    try {
        console.log("🚀 Navigating to https://app.hatom.com/lend...");

        // Interceptar requests para debug
        if (debug) {
            page.on("console", (msg) => console.log("PAGE LOG:", msg.text()));
            page.on("pageerror", (err) => console.log("PAGE ERROR:", err.message));
        }

        await page.goto("https://app.hatom.com/lend", {
            waitUntil: "domcontentloaded",
            timeout: 60000,
        });

        console.log("✅ Page loaded, waiting for dynamic content...");

        // Wait for multiple loading indicators
        await Promise.race([
            page.waitForSelector(".styles_TableRow__K1liQ", { timeout: 15000 }),
            page.waitForSelector('[data-testid*="borrowPopup"]', { timeout: 15000 }),
            page.waitForSelector('[data-testid*="supplyPopup"]', { timeout: 15000 }),
            page.waitForSelector(".supply-markets", { timeout: 15000 }),
            page.waitForTimeout(10000), // fallback timeout
        ]);

        console.log("📊 Detecting tables...");

        // Scroll to activate lazy loading
        await page.evaluate(() => {
            window.scrollTo(0, 0);
            window.scrollTo(0, document.body.scrollHeight);
            window.scrollTo(0, 500);
        });

        await page.waitForTimeout(3000);

        // Try to switch to Main Pool with multiple selectors
        console.log("🔄 Trying to switch to Main Pool...");
        const poolSwitchSelectors = [
            '[data-pool="main"]',
            ".pool-switch button",
            'button[data-testid*="main"]',
            'button:has-text("Main")',
            'button:has-text("main")',
        ];

        let poolSwitched = false;
        for (const selector of poolSwitchSelectors) {
            try {
                await page.click(selector, { timeout: 2000 });
                console.log(`✅ Pool switched with selector: ${selector}`);
                await page.waitForTimeout(2000);
                poolSwitched = true;
                break;
            } catch {
                // Continue with next selector
            }
        }

        if (!poolSwitched) {
            console.log("ℹ️ Pool switch not found, continuing...");
        }

        // Wait longer for data to load after switch
        await page.waitForTimeout(5000);

        // Debug: Analyze page structure
        console.log("🔍 Analyzing page structure...");
        const pageInfo = await page.evaluate(() => {
            const info = {
                totalElements: document.querySelectorAll("*").length,
                borrowPopupElements: document.querySelectorAll(
                    '[data-testid*="borrowPopup"]',
                ).length,
                supplyPopupElements: document.querySelectorAll(
                    '[data-testid*="supplyPopup"]',
                ).length,
                tableRows: document.querySelectorAll(".styles_TableRow__K1liQ").length,
                allDataTestIds: Array.from(document.querySelectorAll("[data-testid]"))
                    .map((el) => el.getAttribute("data-testid"))
                    .slice(0, 20),
                usdcMentions: Array.from(document.querySelectorAll("*")).filter(
                    (el) => el.textContent?.includes("USDC"),
                ).length,
                usdtMentions: Array.from(document.querySelectorAll("*")).filter(
                    (el) => el.textContent?.includes("USDT"),
                ).length,
            };
            return info;
        });

        console.log(
            "📋 Page information:",
            JSON.stringify(pageInfo, null, 2),
        );

        // Extraer datos haciendo click en modales para obtener APY base real
        console.log("📊 Extracting REAL data from modals (without boosters)...");

        const extractAssetData = async (asset) => {
            const assetUpper = asset.toUpperCase();
            const assetLower = asset.toLowerCase();

            console.log(`🎯 Extracting data from ${assetUpper}...`);

            let supply = null;
            let borrow = null;

            // 1. Extraer borrow APY de la fila directamente (esto ya funcionaba)
            const borrowRow = await page
                .locator(`[data-testid="borrowPopup:${assetLower}"]`)
                .first();
            if ((await borrowRow.count()) > 0) {
                const borrowSpans = borrowRow.locator("span");
                const spanCount = await borrowSpans.count();

                for (let i = 0; i < spanCount; i++) {
                    const text = await borrowSpans.nth(i).textContent();
                    if (
                        text?.includes("%") &&
                        (text.includes("-") || parseFloat(text) > 5)
                    ) {
                        borrow = Math.abs(
                            parseFloat(text.replace("%", "").replace("-", "")),
                        );
                        console.log(`✅ Borrow APY for ${assetUpper}: ${borrow}%`);
                        break;
                    }
                }
            }

            // 2. For supply APY: click on asset and open modal
            console.log(`🖱️  Clicking on ${assetUpper} to open modal...`);

            // Search for asset button/link in supply markets with multiple strategies
            let clicked = false;

            // Strategy 1: Direct data-testid
            try {
                const element = page.locator(
                    `[data-testid="supplyPopup:${assetLower}"]`,
                );
                if ((await element.count()) > 0) {
                    await element.click({ timeout: 5000, force: true });
                    console.log(`✅ Successful click on ${assetUpper} with data-testid`);
                    clicked = true;
                }
            } catch (error) {
                console.log(`⚠️  Data-testid failed: ${error.message}`);
            }

            // Strategy 2: Search in specific supply markets
            if (!clicked) {
                try {
                    const supplyRows = page
                        .locator(".styles_TableRow__K1liQ")
                        .filter({ hasText: assetUpper });
                    const rowCount = await supplyRows.count();

                    // Look for the row that is NOT borrow (first should be supply)
                    for (let i = 0; i < rowCount; i++) {
                        const row = supplyRows.nth(i);
                        const testId = await row.getAttribute("data-testid");

                        if (!testId || !testId.includes("borrowPopup")) {
                            await row.click({ timeout: 5000, force: true });
                            console.log(`✅ Successful click on ${assetUpper} supply row ${i}`);
                            clicked = true;
                            break;
                        }
                    }
                } catch (error) {
                    console.log(`⚠️  Supply rows failed: ${error.message}`);
                }
            }

            // Strategy 3: Search by more specific text
            if (!clicked) {
                try {
                    // Search for text containing "Wrapped" + asset (e.g. "Wrapped USDT")
                    const wrappedText = page.getByText(`Wrapped ${assetUpper}`, {
                        exact: false,
                    });
                    if ((await wrappedText.count()) > 0) {
                        await wrappedText.first().click({ timeout: 5000, force: true });
                        console.log(
                            `✅ Successful click on ${assetUpper} by 'Wrapped' text`,
                        );
                        clicked = true;
                    }
                } catch (error) {
                    console.log(`⚠️  Wrapped text failed: ${error.message}`);
                }
            }

            // Strategy 4: Click on any element containing the asset
            if (!clicked) {
                try {
                    const assetElements = page.getByText(assetUpper, { exact: false });
                    const count = await assetElements.count();

                    for (let i = 0; i < count; i++) {
                        try {
                            await assetElements.nth(i).click({ timeout: 3000, force: true });
                            console.log(`✅ Successful click on ${assetUpper} element ${i}`);
                            clicked = true;
                            break;
                        } catch {
                            // Continue with next element
                        }
                    }
                } catch (error) {
                    console.log(
                        `❌ All click strategies failed for ${assetUpper}: ${error.message}`,
                    );
                }
            }

            if (clicked) {
                // Wait for modal to appear
                await page.waitForTimeout(2000);

                // Extract base APY from modal
                console.log(`🔍 Searching for base APY in ${assetUpper} modal...`);

                // Search for base APY using Playwright locators
                let modalSupplyApy = null;

                // Wait a bit more for modal to load completely
                await page.waitForTimeout(1000);

                // Search for modal using different Playwright selectors
                const modalSelectors = [
                    ".modal",
                    '[role="dialog"]',
                    '[data-testid*="modal"]',
                    ".popup",
                    '[class*="modal"]',
                    '[class*="Modal"]',
                    '[class*="popup"]',
                ];

                for (const modalSelector of modalSelectors) {
                    try {
                        const modal = page.locator(modalSelector).first();
                        if ((await modal.count()) > 0) {
                            console.log(`📋 Modal found with selector: ${modalSelector}`);

                            // Buscar spans con % dentro del modal
                            const spans = modal
                                .locator("span, div, p")
                                .filter({ hasText: "%" });
                            const spanCount = await spans.count();

                            console.log(
                                `🔢 Elements with % found in modal: ${spanCount}`,
                            );

                            for (let i = 0; i < spanCount; i++) {
                                const text = await spans.nth(i).textContent();
                                if (text?.includes("%") && !text.includes("-")) {
                                    const match = text.match(/(\d+\.?\d*)%/);
                                    if (match) {
                                        const value = parseFloat(match[1]);
                                        // Buscar APY en rango razonable (6.21% que mencionaste)
                                        if (value > 3 && value < 15) {
                                            modalSupplyApy = value;
                                            console.log(
                                                `✅ Base Supply APY found: ${value}% (text: "${text}")`,
                                            );
                                            break;
                                        }
                                    }
                                }
                            }

                            if (modalSupplyApy) break;
                        }
                    } catch (error) {
                        // Continue with next selector
                        console.log(`⚠️  Error with selector ${modalSelector}: ${error.message}`);
                    }
                }

                // If not found in modal, search entire page for newly appeared elements
                if (!modalSupplyApy) {
                    console.log(`🔄 Searching for APY in newly appeared elements...`);
                    const allPercentages = await page
                        .locator("*")
                        .filter({ hasText: "%" })
                        .all();

                    for (const el of allPercentages) {
                        try {
                            const text = await el.textContent();
                            if (text?.includes("%") && !text.includes("-")) {
                                const match = text.match(/(\d+\.?\d*)%/);
                                if (match) {
                                    const value = parseFloat(match[1]);
                                    if (value > 3 && value < 15) {
                                        modalSupplyApy = value;
                                        console.log(
                                            `✅ Supply APY found on page: ${value}% (text: "${text}")`,
                                        );
                                        break;
                                    }
                                }
                            }
                        } catch {
                            // Continue
                        }
                    }
                }

                if (modalSupplyApy) {
                    supply = modalSupplyApy;
                    console.log(`✅ Base Supply APY for ${assetUpper}: ${supply}%`);
                }

                // Close modal more aggressively
                console.log(`🚪 Closing ${assetUpper} modal...`);

                // Method 1: Search and click close button
                const closeSelectors = [
                    '[aria-label="Close"]',
                    '[data-testid="close"]',
                    ".close-button",
                    'button:has-text("×")',
                    'button:has-text("Close")',
                    '[role="button"]:has-text("×")',
                ];

                let modalClosed = false;
                for (const closeSelector of closeSelectors) {
                    try {
                        const closeBtn = page.locator(closeSelector).first();
                        if ((await closeBtn.count()) > 0) {
                            await closeBtn.click();
                            await page.waitForTimeout(1000);
                            modalClosed = true;
                            console.log(`✅ Modal closed with selector: ${closeSelector}`);
                            break;
                        }
                    } catch {
                        // Continue
                    }
                }

                // Method 2: ESC
                if (!modalClosed) {
                    try {
                        await page.keyboard.press("Escape");
                        await page.waitForTimeout(1000);
                        modalClosed = true;
                        console.log(`✅ Modal closed with ESC`);
                    } catch {
                        // Continue
                    }
                }

                // Method 3: Click outside modal
                if (!modalClosed) {
                    try {
                        // Click multiple positions to ensure modal closes
                        await page.click("body", { position: { x: 10, y: 10 } });
                        await page.waitForTimeout(500);
                        await page.click("body", { position: { x: 50, y: 50 } });
                        await page.waitForTimeout(500);
                        console.log(`✅ Modal closed by clicking outside`);
                    } catch (error) {
                        console.log(`⚠️  Could not close modal: ${error.message}`);
                    }
                }

                // Wait for modal to close completely
                await page.waitForTimeout(2000);
            }

            console.log(
                `📊 Result ${assetUpper}: supply=${supply}, borrow=${borrow}`,
            );
            return { supply, borrow };
        };

        // Extract data for both assets
        const usdc = await extractAssetData("USDC");
        const usdt = await extractAssetData("USDT");

        const data = { usdc, usdt };

        // Debug: Print table HTML
        const rawHtml = await page.evaluate(() => ({
            supplyTable:
                document.querySelector('.supply-markets, [data-testid*="supplyPopup"]')
                    ?.innerHTML || "No supply table",
            borrowTable:
                document.querySelector('.borrow-markets, [data-testid*="borrowPopup"]')
                    ?.innerHTML || "No borrow table",
        }));
        console.log(
            "Raw HTML (Supply):",
            `${rawHtml.supplyTable.substring(0, 500)}...`,
        );
        console.log(
            "Raw HTML (Borrow):",
            `${rawHtml.borrowTable.substring(0, 500)}...`,
        );

        console.log(
            "✅ Data extracted successfully:",
            JSON.stringify(data, null, 2),
        );

        // Strict validation - DEBE tener todos los datos
        if (
            !data.usdc.supply ||
            !data.usdc.borrow ||
            !data.usdt.supply ||
            !data.usdt.borrow
        ) {
            throw new Error(
                `Incomplete HATOM data. USDC: supply=${data.usdc.supply}, borrow=${data.usdc.borrow}. USDT: supply=${data.usdt.supply}, borrow=${data.usdt.borrow}`,
            );
        }

        await context.close();
        await browser.close();
        return data;
    } catch (error) {
        await context.close();
        await browser.close();
        throw new Error(`❌ SCRAPING HATOM FAILED: ${error.message}`);
    }
}

async function analyzeArbitrage(hatomData, xoxnoData) {
    const opportunities = analyzeArbitrageOpportunities(xoxnoData, hatomData);

    if (opportunities.length > 0) {
        console.log(`\n💰 ARBITRAGE: ${opportunities.length} opportunity(ies) detected`);
        opportunities.forEach(opp => {
            console.log(`   ${opp.asset}: ${opp.strategy} (+${opp.profit.toFixed(1)}%)`);
        });
    }
}

async function fetchAllData() {
    console.log("🔄 Getting data from both protocols...\n");

    let xoxnoData;
    try {
        const usdcX = await getXoxnoRates(USDC_ID);
        const usdtX = await getXoxnoRates(USDT_ID);
        xoxnoData = { usdc: usdcX, usdt: usdtX };
    } catch (error) {
        console.error("❌ Error getting XOXNO data:", error.message);
        return null;
    }

    let hatomData;
    try {
        hatomData = await scrapeHatomMarketsLend();
    } catch (error) {
        console.error("❌ HATOM markets-lend failed:", error.message);
        console.log("🔄 Trying alternative method...");

        try {
            hatomData = await scrapeHatomRates();
        } catch (fallbackError) {
            console.error(
                "❌ Error getting HATOM data:",
                fallbackError.message,
            );
            return null;
        }
    }

    return { xoxnoData, hatomData };
}

async function startMonitoring() {
    console.log("🚀 Starting continuous APY monitoring...");
    console.log(`⏰ Check interval: ${CHECK_INTERVAL / 1000 / 60} minutes`);
    console.log("🛑 Press Ctrl+C to stop monitoring\n");

    let iteration = 0;

    while (isRunning.value) {
        try {
            iteration++;
            console.log(`\n🔄 Iteration #${iteration} - ${formatTimestamp(Date.now())}`);

            const data = await fetchAllData();

            if (data?.xoxnoData && data?.hatomData) {
                saveAPYData(data.xoxnoData, data.hatomData);
                displayAPYTable(data.xoxnoData, data.hatomData);
                await analyzeArbitrage(data.hatomData, data.xoxnoData);
            } else {
                console.log("⚠️ Could not get all data in this iteration");
            }

            if (isRunning.value) {
                console.log(`\n⏳ Waiting ${CHECK_INTERVAL / 1000 / 60} minutes until next check...`);
                await delay(CHECK_INTERVAL);
            }
        } catch (error) {
            console.error("❌ Error in iteration:", error.message);
            console.log("🔄 Retrying in 5 minutes...");
            await delay(5 * 60 * 1000);
        }
    }
}

function setupGracefulShutdown() {
    process.on('SIGINT', () => {
        console.log('\n\n🛑 Interrupt signal received. Stopping monitoring...');
        isRunning.value = false;

        console.log('\n📊 FINAL SUMMARY:');
        console.log(`Total XOXNO USDC measurements: ${apyHistory.xoxno.usdc.length}`);
        console.log(`Total XOXNO USDT measurements: ${apyHistory.xoxno.usdt.length}`);
        console.log(`Total HATOM USDC measurements: ${apyHistory.hatom.usdc.length}`);
        console.log(`Total HATOM USDT measurements: ${apyHistory.hatom.usdt.length}`);

        console.log('\n👋 Monitoring stopped. Goodbye!');
        process.exit(0);
    });

    process.on('SIGTERM', () => {
        console.log('\n🛑 Termination signal received. Stopping monitoring...');
        isRunning.value = false;
        process.exit(0);
    });
}

async function main() {
    console.log("=== Continuous DeFi Rate Monitoring: HATOM and XOXNO ===\n");

    // Setup signal handling
    setupGracefulShutdown();

    // Start monitoring
    await startMonitoring();
}

// Execute the program
main().catch(console.error);

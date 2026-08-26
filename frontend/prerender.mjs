/**
 * prerender.mjs — Post-build script that generates static HTML snapshots
 * for each public route using Puppeteer.
 *
 * This solves the #1 SEO problem: crawlers see empty <div id="root"></div>
 * instead of actual page content, titles, meta tags, and structured data.
 *
 * Usage: node prerender.mjs  (run after `vite build`)
 *
 * What it does:
 *   1. Serves the built dist/ folder locally
 *   2. Opens each route in a headless browser
 *   3. Waits for React to render
 *   4. Captures the final HTML (with all meta tags, content, JSON-LD)
 *   5. Writes it as the index.html in the corresponding dist subfolder
 *
 * The result: crawlers get fully-rendered HTML with correct per-page
 * <title>, <meta>, <link rel="canonical">, and structured data.
 */

import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import http from 'http'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.join(__dirname, 'dist')

// Public routes to pre-render (must match seoConfig.ts keys)
const ROUTES = [
  '/',
  '/pricing',
  '/contact',
  '/privacy',
  '/terms',
  '/blogs',
  '/blogs/patience-in-begetting-leads-to-transcendence',
]

// ── 1. Simple static file server ──
function createStaticServer(dir, port) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let filePath = path.join(dir, req.url === '/' ? 'index.html' : req.url)

      // SPA fallback: if file doesn't exist, serve index.html
      if (!fs.existsSync(filePath)) {
        filePath = path.join(dir, 'index.html')
      }

      const ext = path.extname(filePath)
      const mimeTypes = {
        '.html': 'text/html', '.js': 'application/javascript',
        '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml',
        '.json': 'application/json', '.woff2': 'font/woff2',
        '.woff': 'font/woff', '.ttf': 'font/ttf',
      }
      const contentType = mimeTypes[ext] || 'application/octet-stream'

      try {
        const content = fs.readFileSync(filePath)
        res.writeHead(200, { 'Content-Type': contentType })
        res.end(content)
      } catch {
        res.writeHead(404)
        res.end('Not found')
      }
    })

    server.listen(port, () => {
      console.log(`📦 Static server running on http://localhost:${port}`)
      resolve(server)
    })
  })
}

// ── 2. Main prerender logic ──
async function prerender() {
  // Check if dist exists
  if (!fs.existsSync(DIST_DIR)) {
    console.error('❌ dist/ not found. Run `npm run build` first.')
    process.exit(1)
  }

  // Try importing puppeteer
  let puppeteer
  try {
    puppeteer = await import('puppeteer')
  } catch {
    console.log('📥 Installing puppeteer...')
    execSync('npm install --no-save puppeteer', { stdio: 'inherit', cwd: __dirname })
    puppeteer = await import('puppeteer')
  }

  const PORT = 4173
  const server = await createStaticServer(DIST_DIR, PORT)

  const browser = await puppeteer.default.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  })

  console.log(`\n🚀 Pre-rendering ${ROUTES.length} routes...\n`)

  for (const route of ROUTES) {
    const page = await browser.newPage()
    const url = `http://localhost:${PORT}${route}`

    console.log(`  → Rendering ${route}...`)
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 })

    // Wait for React to hydrate and usePageSEO to update <head>
    await page.waitForSelector('h1', { timeout: 10000 }).catch(() => {
      console.warn(`    ⚠️  No <h1> found on ${route}, continuing anyway`)
    })

    // Small extra delay for JSON-LD injection
    await new Promise(r => setTimeout(r, 500))

    // Get the fully rendered HTML
    const html = await page.content()

    // Determine output path
    const outputDir = route === '/'
      ? DIST_DIR
      : path.join(DIST_DIR, route)

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true })
    }

    const outputFile = path.join(outputDir, 'index.html')
    fs.writeFileSync(outputFile, html, 'utf-8')
    console.log(`    ✅ Saved ${path.relative(DIST_DIR, outputFile)}`)

    await page.close()
  }

  // Also generate a 404.html with noindex
  console.log(`  → Rendering /404...`)
  const page404 = await browser.newPage()
  await page404.goto(`http://localhost:${PORT}/this-page-does-not-exist-404`, {
    waitUntil: 'networkidle0', timeout: 30000
  })
  await new Promise(r => setTimeout(r, 1000))
  const html404 = await page404.content()
  fs.writeFileSync(path.join(DIST_DIR, '404.html'), html404, 'utf-8')
  console.log(`    ✅ Saved 404.html`)
  await page404.close()

  await browser.close()
  server.close()

  console.log(`\n✨ Pre-rendering complete! ${ROUTES.length + 1} pages generated.\n`)
}

prerender().catch((err) => {
  console.error('❌ Prerender failed:', err)
  process.exit(1)
})

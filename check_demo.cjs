const fs = require('node:fs')
const assert = require('node:assert/strict')
const { Script } = require('node:vm')

const html = fs.readFileSync(process.argv[2] || 'BeatCode-Offline.html', 'utf8')
assert.doesNotMatch(html, /<script\b[^>]*\bsrc=|<link\b[^>]*href="(?!data:)/i)
const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/gi), m => m[1])
const sources = Array.from(fs.readFileSync('web/index.html', 'utf8')
  .matchAll(/<script defer src="([^"]+)"><\/script>/g), m => m[1])
assert.ok(sources.length > 0)
assert.equal(scripts.length, sources.length + 1)
scripts.forEach((code, i) => new Script(code, { filename: i ? sources[i-1] : 'embedded' }))
const lf = s => s.replace(/\r\n/g, '\n')
sources.forEach((file, i) => {
  assert.ok(lf(scripts[i+1]) === lf(fs.readFileSync('web/' + file, 'utf8')), file)
})
const data = JSON.parse(scripts[0].replace(/^const embedded=/, ''))
assert.ok(Object.keys(data.lib.examples).length > 0)
const ids = data.lib.assets
assert.ok(ids.length > 0)
for (const id of ids) {
  assert.match(data.wav[id], /^data:audio\/wav;base64,UklGR/)
}
assert.equal(data.runtime, lf(fs.readFileSync('runtime.h', 'utf8')))
console.log('PASS offline bundle:', sources.length, 'scripts and', ids.length, 'sound IDs')

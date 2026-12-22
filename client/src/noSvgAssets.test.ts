// The subject forbids SVG, including as a favicon or a CSS data URI. These checks
// cover what the build ships besides the React components, which the screen tests
// check for <svg>, <canvas> and <table>.
import { describe, expect, it } from 'vitest'
import indexHtml from '../index.html?raw'
import indexCss from './index.css?raw'

const publicFiles = Object.keys(import.meta.glob('/public/**/*', { query: '?url' }))
const sourceSvgFiles = Object.keys(import.meta.glob('/src/**/*.svg', { query: '?url' }))

describe('no SVG in the shipped app', () => {
  it('has an ICO favicon and no SVG file in public/', () => {
    expect(publicFiles).toContain('/public/favicon.ico')
    expect(publicFiles.filter((file) => /\.svg$/i.test(file))).toEqual([])
  })

  it('links from index.html only to files that exist in public/', () => {
    const linked = [...indexHtml.matchAll(/<link [^>]*href="([^"]+)"/g)].map((match) => match[1])
    expect(linked).toEqual([
      '/favicon.ico',
      '/favicon-96x96.png',
      '/apple-touch-icon.png',
      '/site.webmanifest',
    ])
    for (const href of linked) {
      expect(publicFiles).toContain(`/public${href}`)
    }
  })

  it('has no SVG file in src/', () => {
    expect(sourceSvgFiles).toEqual([])
  })

  it('references no SVG from index.html or the global stylesheet', () => {
    expect(indexHtml).not.toMatch(/svg/i)
    expect(indexCss).not.toMatch(/svg/i)
  })
})

// Paints a part of the page onto a picture, shape by shape, so a shared picture looks exactly like the design on screen.
// It knows only what the calendars use: boxes, borders, rings, turned things, text and drawings. No outside code, and nothing leaves the phone.

type Box = { x: number; y: number; w: number; h: number }
const boxOf = (el: Element): Box => {
  const { left: x, top: y, width: w, height: h } = el.getBoundingClientRect()
  return { x, y, w, h }
}
const px = (v: string) => parseFloat(v) || 0

function rounded(pen: CanvasRenderingContext2D, { x, y, w, h }: Box, radius: number) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2))
  pen.beginPath()
  pen.moveTo(x + r, y)
  pen.arcTo(x + w, y, x + w, y + h, r)
  pen.arcTo(x + w, y + h, x, y + h, r)
  pen.arcTo(x, y + h, x, y, r)
  pen.arcTo(x, y, x + w, y, r)
  pen.closePath()
}

/** "rgb(…) 0px 0px 0px 1px inset, …" as a list. The calendars use no blur. */
const ringsOf = (shadow: string) => (shadow === 'none' ? [] : shadow.split(/,(?![^(]*\))/).map((one) => {
  const color = /^\s*([a-z-]+\([^)]*\)|#\w+)/.exec(one)?.[1] ?? '#000'
  const [dx = 0, dy = 0, , spread = 0] = (one.replace(color, '').match(/-?[\d.]+px/g) ?? []).map(px)
  return { color, dx, dy, spread, inset: one.includes('inset') }
}))

function paintBox(pen: CanvasRenderingContext2D, el: Element, style: CSSStyleDeclaration) {
  const box = boxOf(el)
  const corner = style.borderTopLeftRadius
  const radius = corner.endsWith('%') ? (px(corner) / 100) * box.w : px(corner)
  const rings = ringsOf(style.boxShadow)
  const grown = (by: number, dx = 0, dy = 0): Box => ({ x: box.x - by + dx, y: box.y - by + dy, w: box.w + by * 2, h: box.h + by * 2 })
  for (const ring of rings.filter((r) => !r.inset).reverse()) {
    rounded(pen, grown(ring.spread, ring.dx, ring.dy), radius)
    pen.fillStyle = ring.color
    pen.fill()
  }
  pen.fillStyle = style.backgroundColor
  rounded(pen, box, radius)
  pen.fill()
  for (const ring of rings.filter((r) => r.inset && r.spread > 0)) {
    rounded(pen, grown(-ring.spread / 2), radius - ring.spread / 2)
    pen.setLineDash([])
    pen.lineWidth = ring.spread
    pen.strokeStyle = ring.color
    pen.stroke()
  }
  const [top, right, bottom, left] = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].map(px)
  const edge = (color: string, x: number, y: number, w: number, h: number) => {
    if (!w || !h) return
    pen.fillStyle = color
    pen.fillRect(x, y, w, h)
  }
  edge(style.borderTopColor, box.x, box.y, box.w, top)
  edge(style.borderBottomColor, box.x, box.y + box.h - bottom, box.w, bottom)
  edge(style.borderLeftColor, box.x, box.y, left, box.h)
  edge(style.borderRightColor, box.x + box.w - right, box.y, right, box.h)
}

function paintText(pen: CanvasRenderingContext2D, node: Text, style: CSSStyleDeclaration) {
  const all = node.data
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  pen.fillStyle = style.color
  pen.textAlign = 'left'
  pen.textBaseline = 'alphabetic'
  const spot = document.createRange()
  const write = (from: number, to: number) => {
    spot.setStart(node, from)
    spot.setEnd(node, to)
    const places = [...spot.getClientRects()]
    // A long word that is broken over two lines is written letter by letter.
    if (places.length > 1 && to - from > 1) {
      for (let i = from; i < to; i++) write(i, i + 1)
      return
    }
    const place = places[0]
    if (!place) return
    const size = pen.measureText('x')
    const rise = size.fontBoundingBoxAscent || px(style.fontSize)
    const drop = size.fontBoundingBoxDescent || px(style.fontSize) * 0.3
    pen.fillText(all.slice(from, to), place.left, place.top + (place.height - rise - drop) / 2 + rise)
  }
  for (const word of all.matchAll(/\S+/g)) write(word.index, word.index + word[0].length)
}

/** Draws every shape of a drawing at the size it has on the page. */
function paintDrawing(pen: CanvasRenderingContext2D, svg: SVGSVGElement) {
  const box = boxOf(svg)
  const view = svg.viewBox.baseVal
  let fit = new DOMMatrix([1, 0, 0, 1, box.x, box.y])
  if (svg.hasAttribute('viewBox') && view.width && view.height) {
    const [kx, ky] = [box.w / view.width, box.h / view.height]
    const k = Math.min(kx, ky)
    fit = svg.getAttribute('preserveAspectRatio') === 'none'
      ? new DOMMatrix([kx, 0, 0, ky, box.x - view.x * kx, box.y - view.y * ky])
      : new DOMMatrix([k, 0, 0, k, box.x + (box.w - view.width * k) / 2 - view.x * k, box.y + (box.h - view.height * k) / 2 - view.y * k])
  }
  const number = (el: Element, name: string, of = 0) => {
    const v = el.getAttribute(name) ?? '0'
    return v.endsWith('%') ? (px(v) / 100) * of : px(v)
  }
  const each = (parent: Element, matrix: DOMMatrix, faded: number) => {
    for (const el of parent.children as Iterable<Element & SVGGraphicsElement>) {
      const style = getComputedStyle(el)
      const turn = el.transform?.baseVal.consolidate()?.matrix
      const place = turn ? matrix.multiply(new DOMMatrix([turn.a, turn.b, turn.c, turn.d, turn.e, turn.f])) : matrix
      const alpha = faded * Number(style.opacity)
      if (el.tagName === 'g') {
        each(el, place, alpha)
        continue
      }
      const shape = el.tagName === 'path' ? new Path2D(el.getAttribute('d') ?? '') : new Path2D()
      if (el.tagName === 'circle') shape.arc(number(el, 'cx'), number(el, 'cy'), number(el, 'r'), 0, Math.PI * 2)
      if (el.tagName === 'ellipse') shape.ellipse(number(el, 'cx'), number(el, 'cy'), number(el, 'rx'), number(el, 'ry'), 0, 0, Math.PI * 2)
      if (el.tagName === 'rect') shape.rect(number(el, 'x'), number(el, 'y'), number(el, 'width', box.w), number(el, 'height', box.h))
      const line = new Path2D()
      line.addPath(shape, place)
      pen.save()
      pen.globalAlpha *= alpha
      if (style.fill !== 'none') {
        pen.fillStyle = style.fill
        pen.fill(line)
      }
      if (style.stroke !== 'none') {
        pen.strokeStyle = style.stroke
        pen.lineWidth = px(style.strokeWidth) * (style.vectorEffect === 'non-scaling-stroke' ? 1 : Math.sqrt(Math.abs(place.a * place.d - place.b * place.c)))
        pen.lineCap = style.strokeLinecap as CanvasLineCap
        pen.lineJoin = style.strokeLinejoin as CanvasLineJoin
        pen.setLineDash(style.strokeDasharray === 'none' ? [] : style.strokeDasharray.split(/[ ,]+/).map(px))
        pen.stroke(line)
      }
      pen.restore()
    }
  }
  each(svg, fit, 1)
}

/** Paints `el`, which must be on the page, with its upper left corner at x, y. */
export function paint(pen: CanvasRenderingContext2D, el: HTMLElement, x: number, y: number, scale: number) {
  // Places are measured with everything straight, and each turned thing is turned again while painting.
  const turned = new Map<Element, number>()
  for (const one of el.querySelectorAll('*')) {
    const by = getComputedStyle(one).rotate
    if (by && by !== 'none') turned.set(one, (parseFloat(by) * Math.PI) / 180)
  }
  el.classList.add('straight')
  const start = boxOf(el)
  const walk = (one: Element) => {
    const style = getComputedStyle(one)
    if (style.display === 'none') return
    pen.save()
    pen.globalAlpha *= Number(style.opacity)
    const turn = turned.get(one)
    if (turn) {
      const box = boxOf(one)
      pen.translate(box.x + box.w / 2, box.y + box.h / 2)
      pen.rotate(turn)
      pen.translate(-box.x - box.w / 2, -box.y - box.h / 2)
    }
    if (one instanceof SVGSVGElement) paintDrawing(pen, one)
    else {
      paintBox(pen, one, style)
      if (style.overflowX === 'hidden') {
        rounded(pen, boxOf(one), 0)
        pen.clip()
      }
      // As on a page: what has a place of its own lies over the rest.
      const layer = (kid: ChildNode) => {
        if (!(kid instanceof Element)) return 0
        const { position, zIndex } = getComputedStyle(kid)
        return position === 'static' ? 0 : 1 + (parseInt(zIndex) || 0)
      }
      for (const kid of [...one.childNodes].map((k) => [layer(k), k] as const).sort((a, b) => a[0] - b[0]).map(([, k]) => k)) {
        if (kid instanceof Text) paintText(pen, kid, style)
        else if (kid instanceof Element) walk(kid)
      }
    }
    pen.restore()
  }
  pen.save()
  pen.translate(x, y)
  pen.scale(scale, scale)
  pen.translate(-start.x, -start.y)
  walk(el)
  pen.restore()
  el.classList.remove('straight')
}

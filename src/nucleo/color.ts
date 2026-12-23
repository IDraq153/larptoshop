export function hexARgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbAHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** Tono 0–360, saturación y brillo 0–100. */
export interface Hsb { h: number; s: number; b: number }

export function hsbARgb({ h, s, b }: Hsb): [number, number, number] {
  const v = b / 100, c = v * (s / 100)
  const sector = ((((h % 360) + 360) % 360) / 60)
  const x = c * (1 - Math.abs((sector % 2) - 1))
  const [r, g, az] = sector < 1 ? [c, x, 0] : sector < 2 ? [x, c, 0] : sector < 3 ? [0, c, x]
    : sector < 4 ? [0, x, c] : sector < 5 ? [x, 0, c] : [c, 0, x]
  const m = v - c
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((az + m) * 255)]
}

export function rgbAHsb(r: number, g: number, b: number): Hsb {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b)
  const sector = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: sector * 60, s: max ? (d / max) * 100 : 0, b: (max / 255) * 100 }
}

/** Admite «#abc», «abc» y «#aabbcc»; devuelve «#aabbcc» o null. */
export function leerHex(texto: string): string | null {
  const t = texto.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{3}$/.test(t)) return '#' + [...t].map((c) => c + c).join('')
  return /^[0-9a-f]{6}$/.test(t) ? '#' + t : null
}

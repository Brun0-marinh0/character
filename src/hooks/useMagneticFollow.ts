import { useEffect, useRef, type RefObject } from 'react'

interface MagneticFollowOptions {
  /** distância (px) a partir da qual o puxão chega ao máximo */
  radius?: number
  /** margem morta (px) no centro antes de virar o espelho */
  threshold?: number
  /** quanto anda até o alvo a cada quadro (0 a 1) */
  ease?: number
  enabled?: boolean
}

/**
 * Puxa o elemento na direção do mouse, de forma suave.
 *
 * Escreve no elemento do ref:
 *  --mag-x / --mag-y  direção até o mouse, de -1 a 1 (chega a 1 a partir de `radius` px)
 *  --flip             -1 com o mouse à esquerda, 1 à direita
 *  data-flipped       presente quando --flip é -1
 */
export function useMagneticFollow({
  radius = 300,
  threshold = 12,
  ease = 0.12,
  enabled = true,
}: MagneticFollowOptions = {}): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    // desligado: volta para o centro, sem espelho
    if (!enabled) {
      el.style.removeProperty('--mag-x')
      el.style.removeProperty('--mag-y')
      el.style.removeProperty('--flip')
      el.removeAttribute('data-flipped')
      return
    }

    const target = { x: 0, y: 0 }
    const current = { x: 0, y: 0 }
    let flipped = false
    let frame = 0

    const tick = (): void => {
      current.x += (target.x - current.x) * ease
      current.y += (target.y - current.y) * ease

      el.style.setProperty('--mag-x', current.x.toFixed(4))
      el.style.setProperty('--mag-y', current.y.toFixed(4))

      const settled =
        Math.abs(target.x - current.x) < 0.001 && Math.abs(target.y - current.y) < 0.001
      frame = settled ? 0 : requestAnimationFrame(tick)
    }

    const start = (): void => {
      if (!frame) frame = requestAnimationFrame(tick)
    }

    const onMove = (event: PointerEvent): void => {
      const rect = el.getBoundingClientRect()
      const dx = event.clientX - (rect.left + rect.width / 2)
      const dy = event.clientY - (rect.top + rect.height / 2)
      const dist = Math.max(Math.hypot(dx, dy), radius)

      target.x = dx / dist
      target.y = dy / dist

      // margem morta no centro para não ficar virando com o mouse em cima do personagem
      if (dx < -threshold) flipped = true
      else if (dx > threshold) flipped = false
      el.style.setProperty('--flip', flipped ? '-1' : '1')
      el.toggleAttribute('data-flipped', flipped)

      start()
    }

    // mouse saiu da janela: volta para o centro
    const onLeave = (event: MouseEvent): void => {
      if (event.relatedTarget) return
      target.x = 0
      target.y = 0
      start()
    }

    window.addEventListener('pointermove', onMove)
    document.addEventListener('mouseout', onLeave)

    return () => {
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('mouseout', onLeave)
      cancelAnimationFrame(frame)
    }
  }, [radius, threshold, ease, enabled])

  return ref
}

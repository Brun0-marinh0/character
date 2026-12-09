import { useEffect, useRef, useState } from 'react'

/**
 * Controla quando e para onde o personagem anda:
 *  - clique à direita do personagem (mais para o lado do que para cima/baixo)
 *    → anda para a direita ('right')
 *  - clique à esquerda do personagem (idem) → vira para a esquerda ('left')
 *  - senão, clique abaixo do centro (fora dele) → anda para frente ('front')
 *  - senão, clique acima do centro (fora dele)  → anda para trás ('back')
 *  - mouse em cima do personagem → para e volta para a pose default (null)
 *
 * Devolve o ref para o elemento do personagem e a direção `walk`.
 */
export function useWalkTrigger() {
  const ref = useRef(null)
  const [walk, setWalk] = useState(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const onClick = (event) => {
      if (el.contains(event.target)) return
      const rect = el.getBoundingClientRect()
      const dx = event.clientX - (rect.left + rect.width / 2)
      const dy = event.clientY - (rect.top + rect.height / 2)

      if (Math.abs(dx) > Math.abs(dy)) setWalk(dx > 0 ? 'right' : 'left')
      else setWalk(dy > 0 ? 'front' : 'back')
    }

    const onEnter = () => setWalk(null)

    window.addEventListener('click', onClick)
    el.addEventListener('pointerenter', onEnter)

    return () => {
      window.removeEventListener('click', onClick)
      el.removeEventListener('pointerenter', onEnter)
    }
  }, [])

  return { ref, walk }
}

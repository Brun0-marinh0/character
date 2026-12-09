import { useEffect, useRef, useState } from 'react'

/**
 * Controla quando e para onde o personagem anda:
 *  - clique abaixo do centro do personagem (fora dele) → anda para frente ('front')
 *  - clique acima do centro do personagem (fora dele)  → anda para trás ('back')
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
      setWalk(event.clientY > rect.top + rect.height / 2 ? 'front' : 'back')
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

import { useEffect, useState } from 'react'

/**
 * Avança um índice de 0 a length-1 a cada `frameMs` enquanto `active` for true.
 * Quando inativo, devolve 0 (o primeiro quadro).
 */
export function useFrameCycle({ length, frameMs, active }) {
  const [frame, setFrame] = useState(0)

  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setFrame((f) => (f + 1) % length), frameMs)
    return () => {
      clearInterval(id)
      setFrame(0)
    }
  }, [active, length, frameMs])

  return active ? frame : 0
}

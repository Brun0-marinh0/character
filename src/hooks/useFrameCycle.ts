import { useEffect, useState } from 'react'

interface FrameCycleOptions {
  length: number
  frameMs: number
  active: boolean
}

/**
 * Avança um índice de 0 a length-1 a cada `frameMs` enquanto `active` for true.
 * Quando inativo, devolve 0 (o primeiro quadro).
 */
export function useFrameCycle({ length, frameMs, active }: FrameCycleOptions): number {
  const [frame, setFrame] = useState(0)

  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setFrame((f) => (f + 1) % length), frameMs)
    return () => {
      window.clearInterval(id)
      setFrame(0)
    }
  }, [active, length, frameMs])

  return active ? frame : 0
}

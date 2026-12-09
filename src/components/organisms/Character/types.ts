/** ponto em px, ou em fração da caixa do personagem (0 a 1), conforme o uso */
export interface Point {
  x: number
  y: number
}

/** direção da caminhada (e da animação) */
export type Walk = 'front' | 'back' | 'right' | 'left'

/**
 * segurando o mouse:
 *   reach    as mãos vão até point (0 a 1 na largura e na altura do personagem)
 *   hold     pendurado: braços na pose de segurar, mãos no ponto de pega
 *   release  soltou: braços voltando para o lugar
 */
export type Grab = { phase: 'reach'; point: Point } | { phase: 'hold' } | { phase: 'release' }

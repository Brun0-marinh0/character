import head from '../../../assets/image/character/head/head.svg'
import headWalkBack from '../../../assets/image/character/head/head_walk_back.svg'
import face from '../../../assets/image/character/head/face.svg'
import body from '../../../assets/image/character/body/upper_part/body.svg'
import arm from '../../../assets/image/character/body/upper_part/arm.svg'
import legDefault from '../../../assets/image/character/body/bottom_part/leg/Default.svg'
import legWalkFront from '../../../assets/image/character/body/bottom_part/leg/walk-front.svg'
import legWalkBack from '../../../assets/image/character/body/bottom_part/leg/walk-back.svg'
import { useMagneticFollow } from '../../../hooks/useMagneticFollow'
import { useFrameCycle } from '../../../hooks/useFrameCycle'
import './Character.css'

// largura de cada pose em unidades do SVG (a calça começa no mesmo x em todas)
const LEG_POSES = {
  default: { src: legDefault, width: 64 },
  // default achatada na vertical: a perna levantando antes do passo
  lift: { src: legDefault, width: 64, modifier: 'character__leg--lift' },
  walkFront: { src: legWalkFront, width: 71 },
  walkBack: { src: legWalkBack, width: 71 },
}

const IDLE_LEGS = { left: 'default', right: 'default' }

// uma perna de cada vez (levanta → passo), voltando para a default entre os passos
const walkCycle = (stepPose) => [
  { left: 'lift', right: 'default' },
  { left: stepPose, right: 'default' },
  { left: 'default', right: 'default' },
  { left: 'default', right: 'lift' },
  { left: 'default', right: stepPose },
  { left: 'default', right: 'default' },
]

const WALK_CYCLES = {
  front: walkCycle('walkFront'),
  back: walkCycle('walkBack'),
}

// O braço acompanha a perna do lado oposto, no mesmo passo e no mesmo tempo:
// enquanto a perna direita está default e a esquerda anima, o braço direito vai
// para trás em dois tempos, junto com a perna (meio caminho → todo para trás).
const ARM_POSE_FOR_OPPOSITE_LEG = {
  default: 'default',
  lift: 'swing',
  walkFront: 'back',
  walkBack: 'back',
}

const STEP_MS = 180

function Leg({ side, pose }) {
  const { src, width, modifier = '' } = LEG_POSES[pose]

  return (
    <img
      className={`character__part character__leg character__leg--${side} ${modifier}`}
      style={{ '--w': width }}
      src={src}
      alt=""
    />
  )
}

// o container encolhe (preso no ombro); a imagem gira a mão para trás e espelha
function Arm({ side, pose }) {
  return (
    <div className={`character__part character__arm character__arm--${side} character__arm--${pose}`}>
      <img className="character__arm-img" src={arm} alt="" />
    </div>
  )
}

/**
 * walk: 'front' (andando para frente), 'back' (andando para trás) ou null (parado)
 */
function Character({ walk = null, ref }) {
  const headRef = useMagneticFollow()
  const cycle = WALK_CYCLES[walk]
  const step = useFrameCycle({
    length: 6,
    frameMs: STEP_MS,
    active: Boolean(cycle),
  })
  const legs = cycle ? cycle[step] : IDLE_LEGS
  const arms = {
    left: ARM_POSE_FOR_OPPOSITE_LEG[legs.right],
    right: ARM_POSE_FOR_OPPOSITE_LEG[legs.left],
  }

  return (
    <div className="character" ref={ref} style={{ '--step-ms': `${STEP_MS}ms` }}>
      {/* pernas antes do tronco: o tronco fica por cima da cintura */}
      <Leg side="left" pose={legs.left} />
      <Leg side="right" pose={legs.right} />

      <Arm side="left" pose={arms.left} />
      <Arm side="right" pose={arms.right} />

      <img className="character__part character__body" src={body} alt="" />

      <div className="character__part character__head-slot" ref={headRef}>
        <div className="character__head">
          <div className="character__head-flip">
            {walk === 'back' ? (
              // de costas: nuca, sem rosto
              <img className="character__head-base character__head-base--back" src={headWalkBack} alt="" />
            ) : (
              <>
                <img className="character__head-base" src={head} alt="" />
                <img className="character__face" src={face} alt="" />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Character

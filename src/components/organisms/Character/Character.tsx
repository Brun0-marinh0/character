import head from "../../../assets/image/character/head/head.svg";
import headWalkBack from "../../../assets/image/character/head/head_walk_back.svg";
import face from "../../../assets/image/character/head/face.svg";
import body from "../../../assets/image/character/body/upper_part/body.svg";
import arm from "../../../assets/image/character/body/upper_part/arm.svg";
import legDefault from "../../../assets/image/character/body/bottom_part/leg/Default.svg";
import legWalkFront from "../../../assets/image/character/body/bottom_part/leg/walk-front.svg";
import legWalkBack from "../../../assets/image/character/body/bottom_part/leg/walk-back.svg";
import legWalkLeft from "../../../assets/image/character/body/bottom_part/leg/walk-left.svg";
import { useMagneticFollow } from "../../../hooks/useMagneticFollow";
import { useFrameCycle } from "../../../hooks/useFrameCycle";
import type { CSSProperties, Ref } from "react";
import type { Grab, Point, Walk } from "./types";
import "./Character.css";

// style com variáveis CSS (--w, --step-ms, ...)
type CSSVars = CSSProperties & Record<`--${string}`, string | number>;

interface LegPose {
  src: string;
  width: number;
  modifier?: string;
}

// largura de cada pose em unidades do SVG (a calça começa no mesmo x em todas)
const LEG_POSES = {
  default: { src: legDefault, width: 64 },
  // default achatada na vertical: a perna levantando antes do passo
  lift: { src: legDefault, width: 64, modifier: "character__leg--lift" },
  walkFront: { src: legWalkFront, width: 71 },
  walkBack: { src: legWalkBack, width: 71 },
  // de lado: default inclinando para frente → walk-left (perna de trás)
  tilt: { src: legDefault, width: 64, modifier: "character__leg--tilt" },
  walkSide: { src: legWalkLeft, width: 101, modifier: "character__leg--side" },
  // de lado parado: default, uma perna em cima da outra (posição e espelho no CSS)
  standFront: {
    src: legDefault,
    width: 64,
    modifier: "character__leg--stand-front",
  },
  standBack: {
    src: legDefault,
    width: 64,
    modifier: "character__leg--stand-back",
  },
  // andando para a direita (posição, espelho e deslocamento no CSS)
  rLift: {
    src: legDefault,
    width: 64,
    modifier: "character__leg--r-default character__leg--tilt-forward",
  },
  rLand: { src: legDefault, width: 64, modifier: "character__leg--r-default" },
  rPush: { src: legWalkLeft, width: 101, modifier: "character__leg--r-push" },
  rPushBack: {
    src: legWalkLeft,
    width: 101,
    modifier: "character__leg--r-push character__leg--tilt-back",
  },
  // pendurado no mouse: uma perna dobrada para frente, a outra solta
  hangFront: {
    src: legWalkFront,
    width: 71,
    modifier: "character__leg--hang-front",
  },
  hangDefault: {
    src: legDefault,
    width: 64,
    modifier: "character__leg--hang-default",
  },
} satisfies Record<string, LegPose>;

type LegPoseName = keyof typeof LEG_POSES;
type Side = "left" | "right";

// pose de cada perna num passo; bodyDown: o tronco está embaixo
interface LegsFrame {
  left: LegPoseName;
  right: LegPoseName;
  bodyDown?: boolean;
}

const IDLE_LEGS: LegsFrame = { left: "default", right: "default" };

// pendurado no mouse (grab hold): pernas soltas (posição e giro no CSS)
const HANGING_LEGS: LegsFrame = { left: "hangFront", right: "hangDefault" };

// direções de lado: desenhadas viradas para a direita; a esquerda é o
// personagem inteiro espelhado no CSS, com as mesmas poses e o mesmo ciclo
const SIDE_WALKS: readonly Walk[] = ["left", "right"];

// pose parada de cada direção (usada quando não há animação)
const SIDE_STANDING: LegsFrame = { left: "standFront", right: "standBack" };
const STATIC_LEGS: Partial<Record<Walk, LegsFrame>> = {
  left: SIDE_STANDING,
  right: SIDE_STANDING,
};

// Cada passo do ciclo diz a pose das pernas e se o tronco está embaixo
// (bodyDown): o tronco desce quando o pé pousa e sobe entre um passo e outro.

// uma perna de cada vez (levanta → passo), voltando para a default entre os passos
const walkCycle = (stepPose: LegPoseName): LegsFrame[] => [
  { left: "lift", right: "default" },
  { left: stepPose, right: "default", bodyDown: true },
  { left: "default", right: "default" },
  { left: "default", right: "lift" },
  { left: "default", right: stepPose, bodyDown: true },
  { left: "default", right: "default" },
];

// andando de lado (no lugar, como numa esteira), cada perna:
//   no chão o pé vai para trás: walk-left deslizando para trás → inclina para trás;
//   no ar o pé volta para frente: levanta inclinando para frente e avança até o
//   --hip-back → pousa reta
const RIGHT_LEG_PHASES: readonly LegPoseName[] = ["rPush", "rPushBack", "rLift", "rLand"];

// as duas pernas fazem o mesmo ciclo, a esquerda 2 passos depois da direita:
// quando uma troca para walk-left, a outra avança no ar até o --hip-back.
// Um pé pousa (rLand) a cada 2 passos, e é aí que o tronco desce.
const sideCycle = RIGHT_LEG_PHASES.map((pose, i): LegsFrame => {
  const left = RIGHT_LEG_PHASES[(i + 2) % RIGHT_LEG_PHASES.length];
  return { left, right: pose, bodyDown: left === "rLand" || pose === "rLand" };
});

const WALK_CYCLES: Record<Walk, LegsFrame[]> = {
  front: walkCycle("walkFront"),
  back: walkCycle("walkBack"),
  right: sideCycle,
  left: sideCycle,
};

// duração de cada passo do ciclo (frente/trás têm 6 passos; de lado, 4)
const STEP_MS = 120;
const STEP_MS_BY_WALK: Partial<Record<Walk, number>> = {
  right: 195,
  left: 195,
};

function Leg({ side, pose }: { side: Side; pose: LegPoseName }) {
  const { src, width, modifier = "" }: LegPose = LEG_POSES[pose];

  return (
    <img
      className={`character__part character__leg character__leg--${side} ${modifier}`}
      style={{ "--w": width } as CSSVars}
      src={src}
      alt=""
    />
  );
}

// Pegando o mouse (etapa reach): cada braço gira no centro do topo para
// apontar a mão para o ponto e, se não alcança (ou sobra braço), desliza na
// mesma direção até o centro da mão chegar lá. Clicando no alto os braços
// levantam; embaixo eles só se juntam na frente do corpo. Medidas em unidades.
const BOX = { width: 254, height: 310 } // caixa do personagem
const ARM_LENGTH = 111.5 // do topo do braço ao centro da mão (arm.svg)
const SHOULDERS: Record<Side, Point> = { left: { x: 22.5, y: 169 }, right: { x: 231.5, y: 169 } } // topo de cada braço
const HAND_GAP = 14 // do ponto ao centro de cada mão, para os lados (uma encosta na outra)
const POINT_TO_HANDS = 10 // o mouse fica em cima das mãos, não no meio

function reachStyle(side: Side, point: Point): CSSVars {
  const shoulder = SHOULDERS[side]
  const dx = point.x * BOX.width + (side === "left" ? -HAND_GAP : HAND_GAP) - shoulder.x
  const dy = point.y * BOX.height + POINT_TO_HANDS - shoulder.y
  const distance = Math.hypot(dx, dy) || 1
  const slide = (distance - ARM_LENGTH) / distance

  return {
    // rotate leva o "para baixo" do braço (0, 1) para (dx, dy)
    "--reach-rot": `${Math.atan2(-dx, dy)}rad`,
    "--reach-tx": dx * slide,
    "--reach-ty": dy * slide,
  }
}

// braço não balança ao andar, só sobe quando o tronco desce (up);
// a imagem faz o espelho do braço direito
function Arm({ side, up, reach }: { side: Side; up?: boolean; reach?: Point }) {
  return (
    <div
      className={`character__part character__arm character__arm--${side}${up ? " character__arm--up" : ""}`}
      style={reach ? reachStyle(side, reach) : undefined}
    >
      <img className="character__arm-img" src={arm} alt="" />
    </div>
  );
}

/**
 * walk: 'front' (para frente), 'back' (para trás), 'right' (para a direita),
 * 'left' (para a esquerda) ou null (parado)
 *
 * grab: segurando o mouse (null quando não segura)
 *   { phase: 'reach', point }  as mãos vão até point (0 a 1 na largura e na
 *                              altura do personagem)
 *   { phase: 'hold' }          braços na pose de segurar: mãos acima da
 *                              cabeça, no ponto de pega (.character__grip,
 *                              marcado com data-grip)
 *   { phase: 'release' }       soltou: braços voltando para o lugar
 *
 * animated: false desliga toda a animação (ciclos de passos, transições e o
 * efeito magnético da cabeça); cada direção mostra só a pose parada.
 */
interface CharacterProps {
  walk?: Walk | null;
  grab?: Grab | null;
  animated?: boolean;
  ref?: Ref<HTMLDivElement>;
}

function Character({ walk = null, grab = null, animated = true, ref }: CharacterProps) {
  const headRef = useMagneticFollow({ enabled: animated });
  const cycle = animated && walk ? WALK_CYCLES[walk] : undefined;
  const stepMs = (walk && STEP_MS_BY_WALK[walk]) ?? STEP_MS;
  const step = useFrameCycle({
    length: cycle ? cycle.length : 1,
    frameMs: stepMs,
    active: Boolean(cycle),
  });
  const legs =
    grab?.phase === "hold"
      ? HANGING_LEGS
      : cycle
        ? cycle[step % cycle.length]
        : ((walk && STATIC_LEGS[walk]) ?? IDLE_LEGS);
  const reachPoint = grab?.phase === "reach" ? grab.point : undefined;

  return (
    <div
      className={[
        "character",
        walk && `character--walk-${walk}`,
        walk && SIDE_WALKS.includes(walk) && "character--side",
        cycle && "character--walking",
        grab?.phase === "reach" && "character--reach",
        grab?.phase === "hold" && "character--held",
        grab?.phase === "release" && "character--releasing",
        !animated && "character--still",
      ]
        .filter(Boolean)
        .join(" ")}
      ref={ref}
      style={{ "--step-ms": `${stepMs}ms` } as CSSVars}
    >
      <span className="character__grip" data-grip="" />

      {/* pernas antes do tronco: o tronco fica por cima da cintura */}
      <Leg side="left" pose={legs.left} />
      <Leg side="right" pose={legs.right} />

      <Arm side="left" up={legs.bodyDown} reach={reachPoint} />
      <Arm side="right" up={legs.bodyDown} reach={reachPoint} />

      <img
        className={`character__part character__body${legs.bodyDown ? " character__body--down" : ""}`}
        src={body}
        alt=""
      />

      <div className="character__part character__head-slot" ref={headRef}>
        <div className="character__head">
          <div className="character__head-flip">
            {walk === "back" ? (
              // de costas: nuca, sem rosto
              <img
                className="character__head-base character__head-base--back"
                src={headWalkBack}
                alt=""
              />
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
  );
}

export default Character;

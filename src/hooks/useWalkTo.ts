import { useEffect, useRef, useState, type RefObject } from "react";
import type { Grab, Point, Walk } from "../components/organisms/Character";

// quanto tempo o clique fica pressionado em cima dele até ele segurar
const HOLD_MS = 1000;
// as mãos indo até o mouse (igual ao --grab-ms do CSS); também é o tempo
// de voltar ao soltar
const GRAB_MS = 250;
// o corpo descendo até a pose de segurar (igual ao --descend-ms do CSS)
const DESCEND_MS = 450;

// Física de pendurado: um pêndulo preso no ponto de pega (o mouse).
// A gravidade puxa o corpo para baixo e a aceleração do mouse empurra o corpo
// para o lado contrário: arrastando rápido para a direita as pernas ficam para
// trás e o corpo inclina para a direita; girando o mouse ele dá a volta.
const SWING = {
  gravity: 6200, // px/s²: maior = balança mais rápido e gira menos fácil
  damping: 1.2, // 1/s: quanto o balanço perde por segundo (maior = para antes)
  maxAccel: 40000, // px/s²: limite do empurrão do mouse (evita trancos)
  // s: suaviza o movimento do mouse antes de calcular a aceleração. Os eventos
  // do mouse não chegam um por quadro (às vezes dois, às vezes nenhum), e sem
  // isso a aceleração vira um vai e volta que se anula.
  smoothing: 0.04,
};

// direção da animação para andar (dx, dy) na tela: o eixo que mais anda decide
const directionTo = (dx: number, dy: number): Walk =>
  Math.abs(dx) > Math.abs(dy)
    ? dx > 0
      ? "right"
      : "left"
    : dy > 0
      ? "front"
      : "back";

const clampMagnitude = (v: Point, max: number): Point => {
  const length = Math.hypot(v.x, v.y);
  return length > max
    ? { x: (v.x / length) * max, y: (v.y / length) * max }
    : v;
};

// etapas internas do segurar (o grab que vai para o personagem é mais simples)
type HoldPhase = "reach" | "descend" | "hang";

interface WalkToOptions {
  /** velocidade da caminhada, em px por segundo */
  speed?: number;
}

interface WalkTo {
  stageRef: RefObject<HTMLElement | null>;
  walkerRef: RefObject<HTMLDivElement | null>;
  swingRef: RefObject<HTMLDivElement | null>;
  walk: Walk | null;
  grab: Grab | null;
}

/**
 * Faz o personagem andar até o ponto clicado no palco, segurar o mouse e ser
 * arrastado por ele.
 *
 *  stageRef   área onde se clica (o personagem fica preso dentro dela)
 *  walkerRef  elemento que leva o personagem; recebe a posição dos pés
 *             (centro da base) no `translate`
 *  swingRef   elemento dentro do walker que gira o personagem em volta do
 *             ponto de pega (o balanço de pendurado)
 *  walk       animação enquanto anda ('front', 'back', 'right', 'left'),
 *             null quando chega ou para
 *  grab       segurando o mouse, em duas etapas (null quando não segura):
 *               { phase: 'reach', point }  as mãos vão até o mouse; point é
 *                                         onde o mouse está no personagem,
 *                                         de 0 a 1 na largura e na altura
 *               { phase: 'hold' }          pendurado no mouse
 *               { phase: 'release' }       soltou: os braços voltando (GRAB_MS)
 *
 * Anda em linha reta, com velocidade constante (`speed`, em px por segundo).
 * Como a linha é reta, a direção não muda no caminho.
 *
 * Pressionar o clique em cima do personagem faz ele parar; mantendo
 * pressionado por HOLD_MS (1s), ele segura o mouse: primeiro as mãos vão até
 * onde o mouse está (reach), depois o corpo desce até o ponto de pega
 * ([data-grip], em cima das mãos) ficar no mouse (hold). Pendurado, ele vai
 * junto com o mouse e balança (SWING). Soltar o clique larga ele em pé ali.
 */
export function useWalkTo({ speed = 120 }: WalkToOptions = {}): WalkTo {
  const stageRef = useRef<HTMLElement>(null);
  const walkerRef = useRef<HTMLDivElement>(null);
  const swingRef = useRef<HTMLDivElement>(null);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [grab, setGrab] = useState<Grab | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const walker = walkerRef.current;
    const swing = swingRef.current;
    if (!stage || !walker || !swing) return;

    // começa no centro do palco
    const pos: Point = {
      x: stage.clientWidth / 2,
      y: (stage.clientHeight + walker.offsetHeight) / 2,
    };
    let target: Point | null = null;
    let frame = 0;
    let last = 0;

    // segurar
    let pressed = false; // clique pressionado em cima dele
    let justReleased = false; // o clique que vem logo depois de soltar não manda andar
    let phase: HoldPhase | null = null; // null (esperando o HOLD_MS) | 'reach' | 'descend' | 'hang'
    let timer = 0; // próxima etapa do segurar
    const pointer: Point = { x: 0, y: 0 }; // mouse, em px do palco
    let feetToGrip: Point = { x: 0, y: 0 }; // dos pés ao ponto de pega, sem girar

    // balanço
    let swingFrame = 0;
    let swingLast = 0;
    let length = 1; // do ponto de pega ao centro do corpo, em px
    let angle = 0; // rad; 0 = pendurado reto, positivo = pernas para a direita
    let angularVel = 0;
    let prevPivot: Point = { x: 0, y: 0 };
    let prevVel: Point = { x: 0, y: 0 };

    const place = (): void => {
      walker.style.translate = `${pos.x}px ${pos.y}px`;
    };

    // leva o personagem com transição (descer/largar); andar é sem transição
    const glideTo = (x: number, y: number, ms: number, easing: string): void => {
      walker.style.transition = `translate ${ms}ms ${easing}`;
      pos.x = x;
      pos.y = y;
      place();
    };

    // os pés só vão até onde o personagem inteiro continua dentro do palco
    const clampToStage = (x: number, y: number): Point => {
      const halfW = walker.offsetWidth / 2;
      return {
        x: Math.min(Math.max(x, halfW), stage.clientWidth - halfW),
        y: Math.min(Math.max(y, walker.offsetHeight), stage.clientHeight),
      };
    };

    const setPointer = (event: PointerEvent): void => {
      const rect = stage.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
    };

    // pés na posição em que o ponto de pega fica no mouse
    const hangFromPointer = (): void => {
      pos.x = pointer.x - feetToGrip.x;
      pos.y = pointer.y - feetToGrip.y;
      place();
    };

    const stop = (): void => {
      target = null;
      cancelAnimationFrame(frame);
      frame = 0;
      setWalk(null);
    };

    const tick = (now: number): void => {
      if (!target) return;
      // dt limitado: com a aba em segundo plano o rAF para e ele não deve teleportar
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;

      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const dist = Math.hypot(dx, dy);
      const move = speed * dt;

      if (dist <= move) {
        pos.x = target.x;
        pos.y = target.y;
        place();
        stop();
        return;
      }

      pos.x += (dx / dist) * move;
      pos.y += (dy / dist) * move;
      place();
      frame = requestAnimationFrame(tick);
    };

    const onClick = (event: MouseEvent): void => {
      // o clique que termina o segurar não manda andar (nem quando ele foi
      // arrastado e o botão soltou longe de onde foi pressionado)
      if (justReleased || walker.contains(event.target as Node)) return;

      const rect = stage.getBoundingClientRect();
      target = clampToStage(
        event.clientX - rect.left,
        event.clientY - rect.top,
      );
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      if (Math.hypot(dx, dy) < 1) {
        stop();
        return;
      }

      walker.style.transition = "";
      setWalk(directionTo(dx, dy));
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };

    // Pêndulo com o ponto de giro acelerado (o mouse). No referencial do mouse
    // a gravidade efetiva é g - a; o que gira o corpo é a parte dela na
    // direção do balanço:
    //   aceleração angular = (-ax·cos θ - (g - ay)·sin θ) / L - amortecimento·ω
    // O corpo gira -θ na tela (rotate positivo é horário).
    const swingTick = (now: number): void => {
      const dt = swingLast ? Math.min((now - swingLast) / 1000, 1 / 30) : 0;
      swingLast = now;

      // o personagem fica preso no mouse de verdade; só a física usa o suavizado
      const follow = dt > 0 ? 1 - Math.exp(-dt / SWING.smoothing) : 0;
      const pivot = {
        x: prevPivot.x + (pointer.x - prevPivot.x) * follow,
        y: prevPivot.y + (pointer.y - prevPivot.y) * follow,
      };
      if (dt > 0) {
        const vel = {
          x: (pivot.x - prevPivot.x) / dt,
          y: (pivot.y - prevPivot.y) / dt,
        };
        const accel = clampMagnitude(
          { x: (vel.x - prevVel.x) / dt, y: (vel.y - prevVel.y) / dt },
          SWING.maxAccel,
        );
        prevVel = vel;

        const angularAccel =
          (-accel.x * Math.cos(angle) -
            (SWING.gravity - accel.y) * Math.sin(angle)) /
            length -
          SWING.damping * angularVel;
        angularVel += angularAccel * dt;
        angle += angularVel * dt;
      }
      prevPivot = pivot;

      swing.style.rotate = `${-angle}rad`;
      hangFromPointer();
      swingFrame = requestAnimationFrame(swingTick);
    };

    // etapa 3: chegou na pose; daqui em diante vai junto com o mouse e balança
    const hang = (): void => {
      timer = 0;
      phase = "hang";
      walker.style.transition = "";
      angle = 0;
      angularVel = 0;
      prevPivot = { x: pointer.x, y: pointer.y };
      prevVel = { x: 0, y: 0 };
      swingLast = 0;
      swingFrame = requestAnimationFrame(swingTick);
    };

    // etapa 2: o corpo desce até o ponto de pega ficar no mouse, enquanto os
    // braços vão para a pose de segurar (as mãos ficam no lugar).
    // As medidas são feitas agora, nos elementos ainda sem giro.
    const descend = (): void => {
      const grip = walker.querySelector<HTMLElement>("[data-grip]");
      if (!grip) return;
      phase = "descend";
      const walkerRect = walker.getBoundingClientRect();
      const gripRect = grip.getBoundingClientRect();
      feetToGrip = {
        x: gripRect.left - (walkerRect.left + walkerRect.width / 2),
        y: gripRect.top - walkerRect.bottom,
      };

      // o balanço gira em volta do ponto de pega; o comprimento do pêndulo vai
      // até o centro do personagem
      const swingRect = swing.getBoundingClientRect();
      const gripInSwing = {
        x: gripRect.left - swingRect.left,
        y: gripRect.top - swingRect.top,
      };
      swing.style.transition = "";
      swing.style.transformOrigin = `${gripInSwing.x}px ${gripInSwing.y}px`;
      length = Math.hypot(
        swingRect.width / 2 - gripInSwing.x,
        swingRect.height / 2 - gripInSwing.y,
      );

      setGrab({ phase: "hold" });
      glideTo(
        pointer.x - feetToGrip.x,
        pointer.y - feetToGrip.y,
        DESCEND_MS,
        "ease-in-out",
      );
      timer = window.setTimeout(hang, DESCEND_MS);
    };

    // etapa 1: as mãos vão até onde o mouse está no personagem
    const reach = (): void => {
      phase = "reach";
      const stageRect = stage.getBoundingClientRect();
      const rect = walker.getBoundingClientRect();
      setGrab({
        phase: "reach",
        point: {
          x: (pointer.x + stageRect.left - rect.left) / rect.width,
          y: (pointer.y + stageRect.top - rect.top) / rect.height,
        },
      });
      timer = window.setTimeout(descend, GRAB_MS);
    };

    // pressionar em cima dele: para de andar e começa a contar o HOLD_MS.
    // O pointer capture mantém os eventos chegando mesmo fora da janela.
    const onPointerDown = (event: PointerEvent): void => {
      if (event.button !== 0 || pressed) return;
      event.preventDefault();
      stop();
      pressed = true;
      phase = null;
      window.clearTimeout(timer); // ainda soltando da vez anterior
      setGrab(null);
      walker.setPointerCapture(event.pointerId);
      stage.classList.add("stage--grabbing"); // cursor de mão fechada (App.css)
      setPointer(event);
      timer = window.setTimeout(reach, HOLD_MS);
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (!pressed) return;
      // enquanto as mãos vão até o ponto, ele fica parado
      if (phase === "reach") return;
      setPointer(event);
      // descendo: muda o destino da descida (a transição continua de onde está)
      if (phase === "descend") hangFromPointer();
      // pendurado: o swingTick lê o mouse a cada quadro
    };

    // soltar (em qualquer lugar da tela): antes do tempo não segura;
    // pendurado, larga ele em pé onde está e o balanço volta a zero
    const onPointerUp = (): void => {
      if (!pressed) return;
      pressed = false;
      justReleased = true;
      window.setTimeout(() => {
        justReleased = false;
      });
      stage.classList.remove("stage--grabbing");
      window.clearTimeout(timer);
      timer = 0;
      cancelAnimationFrame(swingFrame);
      swingFrame = 0;

      if (phase === "descend" || phase === "hang") {
        // volta pelo caminho mais curto (de cabeça para baixo tanto faz o lado)
        const turns = Math.round(angle / (2 * Math.PI));
        angle -= turns * 2 * Math.PI;
        swing.style.transition = "none";
        swing.style.rotate = `${-angle}rad`;
        swing.getBoundingClientRect(); // aplica o ângulo antes de animar para 0
        swing.style.transition = `rotate ${GRAB_MS}ms ease-out`;
        swing.style.rotate = "0rad";
        angle = 0;
        angularVel = 0;

        const landing = clampToStage(pos.x, pos.y);
        glideTo(landing.x, landing.y, GRAB_MS, "ease-out");
      }

      // as mãos já tinham pegado: avisa que está soltando (os braços voltam
      // com transição) e depois de GRAB_MS fica sem segurar
      if (phase) {
        setGrab({ phase: "release" });
        timer = window.setTimeout(() => {
          timer = 0;
          setGrab(null);
        }, GRAB_MS);
      } else {
        setGrab(null);
      }
      phase = null;
    };

    // janela mudou de tamanho: traz o personagem de volta para dentro
    const onResize = (): void => {
      if (pressed) return;
      Object.assign(pos, clampToStage(pos.x, pos.y));
      if (target) target = clampToStage(target.x, target.y);
      place();
    };

    // sem o "arrastar imagem" do navegador ao pressionar em cima das partes
    const onDragStart = (event: DragEvent): void => event.preventDefault();

    place();
    stage.addEventListener("click", onClick);
    stage.addEventListener("dragstart", onDragStart);
    walker.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("resize", onResize);

    return () => {
      stage.removeEventListener("click", onClick);
      stage.removeEventListener("dragstart", onDragStart);
      walker.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(swingFrame);
      window.clearTimeout(timer);
    };
  }, [speed]);

  return { stageRef, walkerRef, swingRef, walk, grab };
}

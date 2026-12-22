import { Circle, Line, Rect, Txt, makeScene2D } from "@motion-canvas/2d";
import { all, createRef, easeOutCubic, waitFor } from "@motion-canvas/core";

export default makeScene2D(function* (view) {
  view.fill("#090909");

  const panel = createRef<Rect>();
  const title = createRef<Txt>();
  const subtitle = createRef<Txt>();
  const accent = createRef<Rect>();
  const orbit = createRef<Circle>();
  const underline = createRef<Line>();

  view.add(
    <>
      <Circle
        ref={orbit}
        x={480}
        y={-210}
        size={420}
        stroke={"#4a1717"}
        lineWidth={2}
        opacity={0}
      />
      <Rect
        ref={panel}
        width={1480}
        height={760}
        radius={34}
        fill={"#121010"}
        stroke={"#382020"}
        lineWidth={2}
        opacity={0}
      />
      <Rect
        ref={accent}
        x={-540}
        y={-205}
        width={12}
        height={0}
        radius={6}
        fill={"#ff3434"}
      />
      <Txt
        ref={title}
        text={"EFFECTORY"}
        x={-80}
        y={-55}
        fontFamily={"Arial"}
        fontSize={112}
        fontWeight={900}
        letterSpacing={8}
        fill={"#ffffff"}
        opacity={0}
      />
      <Txt
        ref={subtitle}
        text={"CREATIVE AUTOMATION  /  MOTION SYSTEMS"}
        x={-30}
        y={75}
        fontFamily={"Arial"}
        fontSize={26}
        fontWeight={600}
        letterSpacing={4}
        fill={"#b9aaaa"}
        opacity={0}
      />
      <Line
        ref={underline}
        points={[[-650, 190], [-650, 190]]}
        stroke={"#ff3434"}
        lineWidth={6}
        lineCap={"round"}
      />
    </>
  );

  yield* all(
    panel().opacity(1, 0.6),
    panel().scale(1, 0.6, easeOutCubic),
    orbit().opacity(0.7, 0.8),
    orbit().rotation(35, 1.2),
    title().opacity(1, 0.8),
    title().x(-80, 0.8, easeOutCubic),
    accent().height(300, 0.7, easeOutCubic)
  );
  yield* all(
    subtitle().opacity(1, 0.6),
    underline().points([[-650, 190], [650, 190]], 0.9, easeOutCubic)
  );
  yield* waitFor(2);
});

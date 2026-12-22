import type React from "react";
import { Composition } from "remotion";
import { EffectoryIntro, type EffectoryIntroProps } from "./video";

export const EffectoryRoot: React.FC = () => (
  <Composition
    id="EffectoryIntro"
    component={EffectoryIntro}
    durationInFrames={150}
    fps={30}
    width={1280}
    height={720}
    defaultProps={{
      title: "Effectory Motion Studio",
      subtitle: "Creative automation, locally rendered",
      project: "Effectory"
    } satisfies EffectoryIntroProps}
  />
);
